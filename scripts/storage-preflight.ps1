# Storage Preflight - 开发存储健康检查
# 用法:  powershell -ExecutionPolicy Bypass -File scripts/storage-preflight.ps1
# 只检查、不删除任何文件。

$ErrorActionPreference = 'SilentlyContinue'

$C_WARN_GB  = 20
$C_CRIT_GB  = 10

function Get-FreeGB($drive) {
    $d = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.Name -eq $drive }
    if ($d -and $d.IsReady) { return [math]::Round($d.TotalFreeSpace / 1GB, 2) }
    return $null
}

function Get-DirSizeGB($path) {
    if (-not (Test-Path -LiteralPath $path)) { return 0 }
    $sum = 0
    try {
        $files = [System.IO.Directory]::EnumerateFiles($path, '*', [System.IO.SearchOption]::AllDirectories)
        foreach ($f in $files) { try { $sum += (New-Object System.IO.FileInfo($f)).Length } catch {} }
    } catch {}
    return [math]::Round($sum / 1GB, 2)
}

Write-Host "===== Storage Preflight =====" -ForegroundColor Cyan

# 1. 磁盘剩余空间
$cFree = Get-FreeGB 'C:\'
$dFree = Get-FreeGB 'D:\'
Write-Host ("C: free = {0} GB" -f $cFree)
Write-Host ("D: free = {0} GB" -f $dFree)

if ($null -eq $cFree) { Write-Host "C: 无法读取!" -ForegroundColor Red }
elseif ($cFree -lt $C_CRIT_GB) { Write-Host "CRITICAL: C: 剩余 < ${C_CRIT_GB} GB!" -ForegroundColor Red }
elseif ($cFree -lt $C_WARN_GB) { Write-Host "WARNING: C: 剩余 < ${C_WARN_GB} GB" -ForegroundColor Yellow }
else { Write-Host "OK: C: 空间充足 (>= ${C_WARN_GB} GB)" -ForegroundColor Green }

# 2. Cargo 相关路径
Write-Host "`n----- Cargo -----"
$cargoHome   = [Environment]::GetEnvironmentVariable('CARGO_HOME', 'User')
$cargoTarget = [Environment]::GetEnvironmentVariable('CARGO_TARGET_DIR', 'User')
Write-Host "CARGO_HOME (user)      = $cargoHome"
Write-Host "CARGO_TARGET_DIR (user)= $cargoTarget"

$bad = $false
if (-not $cargoTarget -or $cargoTarget -like 'C:*') {
    Write-Host "CRITICAL: CARGO_TARGET_DIR 未设置或指向 C:" -ForegroundColor Red
    $bad = $true
} elseif (-not (Test-Path -LiteralPath $cargoTarget)) {
    Write-Host "WARNING: CARGO_TARGET_DIR 目录不存在（将自动创建）" -ForegroundColor Yellow
}
if (-not $cargoHome -or $cargoHome -like 'C:*') {
    Write-Host "CRITICAL: CARGO_HOME 未设置或指向 C:" -ForegroundColor Red
    $bad = $true
}
if (-not $bad) { Write-Host "OK: Cargo 路径已重定向到非 C: 盘" -ForegroundColor Green }

# 当前会话环境变量（新终端可能未刷新）
Write-Host "CARGO_TARGET_DIR (session) = $env:CARGO_TARGET_DIR"
if ($env:CARGO_TARGET_DIR -and $env:CARGO_TARGET_DIR -like 'C:*') {
    Write-Host "CRITICAL: 当前会话 CARGO_TARGET_DIR 仍指向 C:！" -ForegroundColor Red
}

# 3. npm cache
Write-Host "`n----- npm -----"
$npmCache = npm config get cache 2>$null
Write-Host "npm cache = $npmCache"
if ($npmCache -like 'C:*') {
    Write-Host "CRITICAL: npm cache 指向 C:！" -ForegroundColor Red
} else {
    Write-Host "OK: npm cache 在非 C: 盘" -ForegroundColor Green
}

# 4. 项目位置与仓库内 target 是否意外出现在 C:
Write-Host "`n----- Project -----"
$repoRoot = Split-Path -Parent $PSScriptRoot
Write-Host "repo = $repoRoot"
$repoDrive = (Get-Item $repoRoot).PSDrive.Name
if ($repoDrive -eq 'C') { Write-Host "WARNING: 仓库位于 C: 盘" -ForegroundColor Yellow }
else { Write-Host "OK: 仓库位于 $repoDrive`: 盘" -ForegroundColor Green }

foreach ($rel in @('src-tauri\target', 'target', 'node_modules')) {
    $p = Join-Path $repoRoot $rel
    if (Test-Path -LiteralPath $p) {
        $size = Get-DirSizeGB $p
        Write-Host ("{0,-24} {1,8} GB" -f $rel, $size)
    }
}

Write-Host "`n===== Preflight done =====" -ForegroundColor Cyan
