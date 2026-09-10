param(
    [string]$OutputRoot = 'D:\Dev\temp\rm-video-test'
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if (-not [IO.Path]::IsPathRooted($OutputRoot) -or $OutputRoot -notlike 'D:\*') { throw 'OutputRoot must be an absolute D:\ path' }
if (-not (Test-Path (Join-Path $OutputRoot 'source-validation.json'))) { throw 'Run prepare.ps1 to independently validate the source first' }
$validation = Get-Content (Join-Path $OutputRoot 'source-validation.json') -Raw | ConvertFrom-Json
if ((Get-FileHash (Join-Path $OutputRoot 'source.h265')).Hash -ne $validation.Hash) { throw 'Validated source changed; do not start client' }
if (Test-Path (Join-Path $OutputRoot 'events.jsonl')) { throw 'Use a fresh output directory to preserve previous evidence' }
if (Get-NetUDPEndpoint -LocalPort 3334 -ErrorAction SilentlyContinue) { throw 'UDP port 3334 is occupied' }
foreach ($port in @(1420,9222)) {
    if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) { throw "Port $port is occupied; refusing to attach to an existing application" }
}
$env:CARGO_HOME = 'D:\Dev\caches\cargo'
$env:CARGO_TARGET_DIR = 'D:\Dev\caches\cargo-target'
$env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
$env:CFLAGS = '-g0'; $env:CXXFLAGS = '-g0'
$env:TEMP = 'D:\Users\Temp'; $env:TMP = 'D:\Users\Temp'
$env:TAURI_DEV_HOST = '127.0.0.1'
$env:CARGO_NET_OFFLINE = 'true'
$env:PATH = 'D:\mingw64\bin;' + $env:PATH
$output = $OutputRoot
New-Item -ItemType Directory -Path $output -Force | Out-Null
$base = Get-Content (Join-Path $repo 'src-tauri/tauri.conf.json') -Raw | ConvertFrom-Json
$window = $base.app.windows[0]
$window | Add-Member -NotePropertyName url -NotePropertyValue 'about:blank' -Force
$window | Add-Member -NotePropertyName additionalBrowserArgs -NotePropertyValue '--remote-debugging-port=9222' -Force
$window.title = 'SharkClient Video Acceptance'
$config = Join-Path $output 'tauri.json'
@{app=@{windows=@($window)}} | ConvertTo-Json -Depth 12 | Set-Content $config -Encoding utf8
$protected = @(Get-ChildItem (Join-Path $repo 'src'),(Join-Path $repo 'src-tauri/src'),(Join-Path $repo 'resources') -Recurse -File)
$protected += @(Get-Item (Join-Path $repo 'UDP-MQTT Server/proto/messages.proto'),(Join-Path $repo 'src-tauri/Cargo.toml'),(Join-Path $repo 'src-tauri/Cargo.lock'),(Join-Path $repo 'package.json'),(Join-Path $repo 'package-lock.json'))
$hashes = @($protected | ForEach-Object { @{ path=$_.FullName; hash=(Get-FileHash -LiteralPath $_.FullName).Hash } })
$hashes | ConvertTo-Json | Set-Content (Join-Path $output 'source-before.json') -Encoding utf8
$process = $null
$result = 1
try {
    $launch = Join-Path $PSScriptRoot '../mqtt-acceptance/start-tauri.ps1'
    $process = Start-Process powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+$launch+'"'),'-Config',('"'+$config+'"')) -WindowStyle Hidden -RedirectStandardOutput (Join-Path $output 'tauri.stdout.log') -RedirectStandardError (Join-Path $output 'tauri.stderr.log') -PassThru
    $runnerArgs = @((Join-Path $PSScriptRoot 'verify.mjs'), $output)
    Write-Host "Evidence: $output"
    & node @runnerArgs
    $result = $LASTEXITCODE
} finally {
    # Stop only descendants of the launcher created by this invocation.
    if ($process) {
        $all = @(Get-CimInstance Win32_Process)
        $owned = [Collections.Generic.List[int]]::new()
        $owned.Add($process.Id)
        for ($i=0; $i -lt $owned.Count; $i++) {
            foreach ($child in $all | Where-Object ParentProcessId -eq $owned[$i]) { if(-not $owned.Contains([int]$child.ProcessId)){ $owned.Add([int]$child.ProcessId) } }
        }
        for ($i=$owned.Count-1; $i -ge 0; $i--) { Stop-Process -Id $owned[$i] -ErrorAction SilentlyContinue }
    }
    $changed = @($hashes | Where-Object { -not (Test-Path -LiteralPath $_.path) -or (Get-FileHash -LiteralPath $_.path).Hash -ne $_.hash })
    @{checked=$hashes.Count; changed=$changed} | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $output 'source-after.json') -Encoding utf8
    if ($changed.Count) { Write-Error 'Production files changed during acceptance'; $result = 1 }
}
exit $result
