<#
.SYNOPSIS
    Antigravity「每日名画」主题轮换脚本（零依赖，PowerShell 5.1 / 7 通用）
.DESCRIPTION
    从 assets/catalog.json（30 幅公有领域/CC0 名画）按本机日期选取当日作品，
    原子写入 themes/daily-gallery.json（UTF-8 无 BOM），保持 id / label / mode 恒定不变。
.PARAMETER Next
    手动顺延一幅（写入 state.json 偏移量）
.PARAMETER Prev
    手动回退一幅（写入 state.json 偏移量）
.PARAMETER Index
    手动跳转到指定索引（0..29，写入 state.json 偏移量）
.PARAMETER Reset
    清除手动偏移量，恢复默认按日期轮换
.PARAMETER DryRun
    仅打印将要切换的作品，不修改文件
#>
[CmdletBinding()]
param(
    [switch]$Next,
    [switch]$Prev,
    [int]$Index = -1,
    [switch]$Reset,
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$PluginRoot = Split-Path -Parent $PSScriptRoot
$CatalogPath = Join-Path $PluginRoot 'assets\catalog.json'
$StatePath = Join-Path $PluginRoot 'assets\state.json'
$ThemePath = Join-Path $PluginRoot 'themes\daily-gallery.json'
$TmpPath = "$ThemePath.tmp"

function Read-JsonFile {
    param([string]$Path)
    $raw = [System.IO.File]::ReadAllText($Path, $Utf8NoBom)
    return $raw | ConvertFrom-Json
}

function Write-Utf8FileAtomic {
    param([string]$TargetPath, [string]$Content)
    $dir = Split-Path -Parent $TargetPath
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }
    $tmp = "$TargetPath.tmp"
    [System.IO.File]::WriteAllText($tmp, $Content, $Utf8NoBom)
    # 写入后立即二次校验 JSON 可解析，防止损坏主题文件
    $null = [System.IO.File]::ReadAllText($tmp, $Utf8NoBom) | ConvertFrom-Json
    Move-Item -LiteralPath $tmp -Destination $TargetPath -Force
}

if (-not (Test-Path -LiteralPath $CatalogPath)) {
    throw "Missing catalog: $CatalogPath"
}
$rawCatalog = Read-JsonFile -Path $CatalogPath
$catalog = if ($rawCatalog -is [System.Array]) { $rawCatalog } else { @($rawCatalog) }
$count = $catalog.Count
if ($count -eq 0) {
    throw "Catalog is empty."
}

# 读取或初始化偏移状态与对话背景透明度偏好（默认 0.4）
$offset = 0
$chatOpacity = 0.4
if (Test-Path -LiteralPath $StatePath) {
    try {
        $st = Read-JsonFile -Path $StatePath
        if ($null -ne $st.PSObject.Properties['offset'] -and $null -ne $st.offset) {
            $offset = [int]$st.offset
        }
        if ($null -ne $st.PSObject.Properties['chatOpacity'] -and $null -ne $st.chatOpacity) {
            $parsedOp = [double]$st.chatOpacity
            if ($parsedOp -lt 0) { $parsedOp = 0 }
            if ($parsedOp -gt 1) { $parsedOp = 1 }
            $chatOpacity = [Math]::Round($parsedOp, 2)
        }
    } catch {
        $offset = 0
        $chatOpacity = 0.4
    }
}

# 以 2026-12-20 为基准第 0 天（Day 1《星月夜》），按本机日历天数循环
$epoch = [datetime]::new(2026, 12, 20)
$today = [datetime]::Now.Date
$baseDays = [int](($today - $epoch).TotalDays)

if ($Reset) {
    $offset = 0
} elseif ($Index -ge 0) {
    $offset = (($Index - $baseDays) % $count + $count) % $count
} elseif ($Next) {
    $offset = ($offset + 1) % $count
} elseif ($Prev) {
    $offset = (($offset - 1) % $count + $count) % $count
}

$targetIdx = (($baseDays + $offset) % $count + $count) % $count
$entry = $catalog[$targetIdx]

# 校验对应图片文件存在且在插件目录内
$imgFullPath = Join-Path $PluginRoot ($entry.file -replace '/', '\')
if (-not (Test-Path -LiteralPath $imgFullPath -PathType Leaf)) {
    throw "Artwork file missing: $imgFullPath"
}

if ($DryRun) {
    Write-Output ("[DRYRUN] Date={0} | Index={1}/{2} | Offset={3} | {4} - {5} ({6}) | {7}" -f `
        $today.ToString('yyyy-MM-dd'), ($targetIdx + 1), $count, $offset, $entry.title_cn, $entry.artist, $entry.year, $entry.file)
    exit 0
}

# 幂等保护：若目标画作与对话透明度均一致且非手动命令，跳过写盘
$isManual = ($Next -or $Prev -or $Reset -or ($Index -ge 0))
if (-not $isManual -and (Test-Path -LiteralPath $ThemePath)) {
    try {
        $cur = Read-JsonFile -Path $ThemePath
        $curHasChat = ($null -ne $cur.wallpapers.PSObject.Properties['chat'])
        $chatMatches = if ($chatOpacity -le 0) {
            -not $curHasChat
        } else {
            $curHasChat -and ($cur.wallpapers.chat.src -eq $entry.file) -and ([Math]::Abs([double]$cur.wallpapers.chat.opacity - $chatOpacity) -lt 0.001)
        }
        if ($cur.wallpapers.home.src -eq $entry.file -and $chatMatches -and $cur.label -eq 'Daily Gallery' -and $cur.id -eq 'daily-gallery') {
            Write-Output ("[OK] Already showing today's artwork #{0}: {1} ({2}) | chatOpacity={3}" -f ($targetIdx + 1), $entry.title_cn, $entry.artist, $chatOpacity)
            exit 0
        }
    } catch {
        # 现存文件损坏则继续覆盖修复
    }
}

# 构建符合 Antigravity theme schema 的主题对象（opacity=0 时省略 chat 字段，避免非法值）
$wallpapers = [ordered]@{
    home = [ordered]@{
        src       = [string]$entry.file
        rendering = 'auto'
        opacity   = 1
    }
}
if ($chatOpacity -gt 0) {
    $wallpapers['chat'] = [ordered]@{
        src       = [string]$entry.file
        rendering = 'auto'
        opacity   = $chatOpacity
    }
}

$themeObj = [ordered]@{
    id         = 'daily-gallery'
    label      = 'Daily Gallery'
    mode       = 'dark'
    seeds      = $entry.seeds
    syntax     = $entry.syntax
    wallpapers = $wallpapers
}

$themeJson = $themeObj | ConvertTo-Json -Depth 6
Write-Utf8FileAtomic -TargetPath $ThemePath -Content $themeJson

$stateObj = [ordered]@{
    offset      = $offset
    chatOpacity = $chatOpacity
    lastDate    = $today.ToString('yyyy-MM-dd')
    currentIdx  = $targetIdx
    currentSlug = [string]$entry.slug
    currentName = [string]$entry.title_cn
    artist      = [string]$entry.artist
    updatedAt   = [datetime]::Now.ToString('yyyy-MM-ddTHH:mm:ssK')
}
$stateJson = $stateObj | ConvertTo-Json -Depth 4
Write-Utf8FileAtomic -TargetPath $StatePath -Content $stateJson

Write-Output ("[ROTATED] #{0}/{1}: {2} ({3}, {4}) | bg={5} primary={6}" -f `
    ($targetIdx + 1), $count, $entry.title_cn, $entry.artist, $entry.year, $entry.seeds.background, $entry.seeds.primary)
