param([Parameter(Mandatory=$true)][string]$Config)
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
& npm.cmd run tauri dev -- --config $Config
exit $LASTEXITCODE
