<#
.SYNOPSIS
  为 OpenCode (Rune) 安装 Skydive 桌面操控 MCP（简体中文）。
.DESCRIPTION
  - 在插件目录创建 .venv 并安装依赖
  - 备份并合并 opencode.json（V1: mcp.skydive-desktop / V2: mcp.servers.skydive-desktop）
  - 绝不添加开机自启
.PARAMETER RuneConfigPath
  OpenCode (Rune) 的 opencode.json 路径。省略则自动探测。
#>
[CmdletBinding()]
param(
  [string]$RuneConfigPath = "",
  [string]$PluginRoot = ""
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Write-Info($msg) { Write-Host "[Skydive] $msg" -ForegroundColor Cyan }
function Write-Ok($msg) { Write-Host "[Skydive] $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "[Skydive] $msg" -ForegroundColor Yellow }

if (-not $PluginRoot) { $PluginRoot = Split-Path -Parent $PSScriptRoot }
$PluginRoot = (Resolve-Path $PluginRoot).Path
Write-Info "插件目录: $PluginRoot"

$python = $null
foreach ($c in @("python", "py -3.12", "py -3.11", "py -3.10", "py -3")) {
  try {
    $ver = & cmd /c "$c --version" 2>$null
    if ($LASTEXITCODE -eq 0 -and $ver -match 'Python 3\.(\d+)') {
      $minor = [int]$Matches[1]
      if ($minor -ge 10) { $python = $c; break }
    }
  } catch {}
}
if (-not $python) { throw "未找到 Python 3.10+。请先安装 Python 并勾选 Add to PATH。" }
Write-Info "使用解释器: $python"

$venv = Join-Path $PluginRoot ".venv"
$venvPy = Join-Path $venv "Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
  Write-Info "创建虚拟环境 .venv ..."
  & $python -m venv $venv
  if (-not (Test-Path $venvPy)) { throw "创建 .venv 失败" }
}
Write-Info "安装依赖..."
function Test-SkydiveImports {
  & $venvPy -c "import mcp, PIL, mss, uiautomation, skydive_mcp; from mcp.server import MCPServer" 2>$null
  return ($LASTEXITCODE -eq 0)
}
& $venvPy -m pip install -e $PluginRoot
& $venvPy -m pip install uiautomation pillow mss mcp
if (-not (Test-SkydiveImports)) {
  # 常见原因：pip 配置的镜像不可达，或系统代理（如 127.0.0.1:7897）未生效。改用官方 PyPI 并显式走系统代理重试。
  Write-Warn "默认识源安装失败，改用 https://pypi.org/simple 重试..."
  $proxy = $null
  $ie = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
  if ($ie -and $ie.ProxyEnable -eq 1 -and $ie.ProxyServer -and ($ie.ProxyServer -notmatch '=')) { $proxy = "http://$($ie.ProxyServer)" }
  $proxyArgs = @()
  if ($proxy) { $proxyArgs = @('--proxy', $proxy); Write-Info "使用系统代理: $proxy" }
  & $venvPy -m pip install @proxyArgs -i https://pypi.org/simple setuptools wheel
  & $venvPy -m pip install @proxyArgs -i https://pypi.org/simple uiautomation pillow mss mcp
  & $venvPy -m pip install @proxyArgs -i https://pypi.org/simple --no-build-isolation --no-deps -e $PluginRoot
}
if (-not (Test-SkydiveImports)) {
  throw "依赖安装失败：无法导入 mcp/Pillow/mss/uiautomation/skydive_mcp。请检查网络或代理后重试。未修改 OpenCode 配置。"
}
Write-Ok "依赖安装完成并通过导入检查"

function Find-RuneConfig {
  $cands = @(
    $env:OPENCODE_CONFIG,
    (Join-Path $env:USERPROFILE ".config\opencode\opencode.json"),
    (Join-Path $env:APPDATA "opencode\opencode.json"),
    (Join-Path $env:APPDATA "opencode-rune\opencode.json"),
    "D:\Software\opencode\opencode.json",
    "D:\Software\opencode\config\opencode.json"
  ) | Where-Object { $_ -and $_.Trim() -ne "" }
  foreach ($c in $cands) { if (Test-Path $c) { return (Resolve-Path $c).Path } }
  $defaultDir = Join-Path $env:APPDATA "opencode"
  if (-not (Test-Path $defaultDir)) { New-Item -ItemType Directory -Path $defaultDir | Out-Null }
  return (Join-Path $defaultDir "opencode.json")
}

if (-not $RuneConfigPath) { $RuneConfigPath = Find-RuneConfig }
Write-Info "配置文件: $RuneConfigPath"

if (Test-Path $RuneConfigPath) {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $bak = "$RuneConfigPath.bak-skydive-$stamp"
  Copy-Item $RuneConfigPath $bak -Force
  Write-Ok "已备份原配置 -> $bak"
}

$mergePy = @'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
venv_py = sys.argv[2]
raw = path.read_text(encoding="utf-8") if path.exists() else "{}"
data = json.loads(raw) if raw.strip() else {}
entry = {
  "type": "local",
  "command": [venv_py, "-m", "skydive_mcp"],
  "enabled": True,
  "environment": {"PYTHONUTF8": "1", "SKYDIVE_HIGHLIGHT_BEFORE_ACTION": "1"},
}
mcp = data.setdefault("mcp", {})
def _is_v1(m):
  # 仅当 mcp 下直接挂着带 type 的服务对象时才视为 V1；否则按 Rune（V2）的 mcp.servers 写入
  if not isinstance(m, dict) or isinstance(m.get("servers"), dict):
    return False
  return any(isinstance(v, dict) and "type" in v for k, v in m.items() if k not in ("timeout",))
if isinstance(mcp, dict) and not _is_v1(mcp):
  e2 = dict(entry)
  e2.pop("enabled", None)
  e2["disabled"] = False
  if not isinstance(mcp.get("servers"), dict):
    mcp["servers"] = {}
  mcp["servers"]["skydive-desktop"] = e2
  mode = "v2"
else:
  if not isinstance(mcp, dict):
    data["mcp"] = {}
    mcp = data["mcp"]
  mcp["skydive-desktop"] = entry
  mode = "v1"
data.setdefault("$schema", "https://opencode.ai/config.json")
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + chr(10), encoding="utf-8")
print(mode)
'@

$tmpPy = Join-Path $env:TEMP "skydive-merge-opencode.py"
Set-Content -Path $tmpPy -Value $mergePy -Encoding UTF8
$mode = & $venvPy $tmpPy $RuneConfigPath $venvPy
Write-Ok "已写入 mcp 条目（格式: $mode）-> skydive-desktop"

$agentsSrc = Join-Path $PluginRoot "docs\AGENTS-skydive.zh-CN.md"
$agentsDstDir = Split-Path $RuneConfigPath
if (Test-Path $agentsSrc) {
  Copy-Item $agentsSrc (Join-Path $agentsDstDir "AGENTS-skydive.zh-CN.md") -Force
  Write-Info "已复制中文行为指引 AGENTS-skydive.zh-CN.md"
}

Write-Host ""
Write-Ok "安装完成。"
Write-Host "  - 未添加任何开机自启项；随 OpenCode (Rune) 按需启停、不常驻后台。" -ForegroundColor Green
Write-Host "  - 请重启 OpenCode (Rune)，在 MCP 列表中应看到 skydive-desktop。"
Write-Host "  - 自检: $venvPy -m skydive_mcp --doctor"
Write-Host "  - 卸载: .\scripts\uninstall-rune.ps1 -RuneConfigPath $RuneConfigPath"
