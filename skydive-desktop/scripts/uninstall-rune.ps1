<#
.SYNOPSIS
  从 OpenCode (Rune) 配置中移除 skydive-desktop MCP 条目（保留备份）。
#>
[CmdletBinding()]
param(
  [string]$RuneConfigPath = "",
  [switch]$RemoveVenv
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$PluginRoot = Split-Path -Parent $PSScriptRoot

function Find-RuneConfig {
  $cands = @(
    $env:OPENCODE_CONFIG,
    (Join-Path $env:USERPROFILE ".config\opencode\opencode.json"),
    (Join-Path $env:APPDATA "opencode\opencode.json"),
    (Join-Path $env:APPDATA "opencode-rune\opencode.json"),
    "D:\Software\opencode\opencode.json"
  ) | Where-Object { $_ }
  foreach ($c in $cands) { if (Test-Path $c) { return (Resolve-Path $c).Path } }
  return $null
}

if (-not $RuneConfigPath) { $RuneConfigPath = Find-RuneConfig }
if (-not $RuneConfigPath -or -not (Test-Path $RuneConfigPath)) {
  Write-Host "[Skydive] 未找到配置文件，无需卸载 MCP 条目。" -ForegroundColor Yellow
} else {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $bak = "$RuneConfigPath.bak-skydive-uninstall-$stamp"
  Copy-Item $RuneConfigPath $bak -Force
  $escaped = $RuneConfigPath.Replace("\\", "\\\\").Replace("'", "''")
  $py = @"
import json
from pathlib import Path
p = Path(r'$escaped')
data = json.loads(p.read_text(encoding='utf-8'))
mcp = data.get('mcp') or {}
removed = False
if isinstance(mcp, dict):
  if 'skydive-desktop' in mcp:
    mcp.pop('skydive-desktop', None)
    removed = True
  servers = mcp.get('servers')
  if isinstance(servers, dict) and 'skydive-desktop' in servers:
    servers.pop('skydive-desktop', None)
    removed = True
data['mcp'] = mcp
p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + chr(10), encoding='utf-8')
print('removed' if removed else 'absent')
"@
  # 注意：这里用可扩展字符串，运行时替换 $escaped
  $py = $py.Replace("Path(r'$escaped')", "Path(r'" + $RuneConfigPath.Replace("'", "''") + "')")
  $tmp = Join-Path $env:TEMP "skydive-unmerge.py"
  Set-Content $tmp $py -Encoding UTF8
  $python = "python"
  $venvPy = Join-Path $PluginRoot ".venv\Scripts\python.exe"
  if (Test-Path $venvPy) { $python = $venvPy }
  $result = & $python $tmp
  Write-Host "[Skydive] 配置处理: $result；备份于 $bak" -ForegroundColor Green
}

if ($RemoveVenv) {
  $venv = Join-Path $PluginRoot ".venv"
  if (Test-Path $venv) {
    Remove-Item -Recurse -Force $venv
    Write-Host "[Skydive] 已删除 .venv" -ForegroundColor Green
  }
}

Write-Host "[Skydive] 卸载完成。未触碰任何开机自启项（本来就不会添加）。" -ForegroundColor Green
