param(
    [string]$OutputRoot = 'D:\Dev\temp\rm-video-test',
    [string]$Ffmpeg = 'D:\AgentReach\ffmpeg\ffmpeg-9.0.1-essentials_build\bin\ffmpeg.exe'
)
$ErrorActionPreference = 'Stop'
if ($OutputRoot -notmatch '^D:\\') { throw 'Output must be on D:' }
New-Item -ItemType Directory -Force $OutputRoot | Out-Null
$source = Join-Path $OutputRoot 'source.h265'
if (Test-Path $source) { throw 'Use a fresh output directory; source already exists' }
& $Ffmpeg -v error -y -f lavfi -i 'testsrc2=size=640x360:rate=20' -t 10 -c:v libx265 -preset ultrafast -tune zerolatency -x265-params 'aud=1:repeat-headers=1:keyint=20:min-keyint=20:scenecut=0:bframes=0:log-level=error' -pix_fmt yuv420p -f hevc $source 2> (Join-Path $OutputRoot 'generate.log')
if ($LASTEXITCODE) { throw 'Source generation failed; do not start client' }
& (Join-Path (Split-Path $Ffmpeg) 'ffprobe.exe') -v error -count_frames -show_streams -of json $source > (Join-Path $OutputRoot 'probe.json')
if ($LASTEXITCODE) { throw 'Source probe failed; do not start client' }
& $Ffmpeg -v error -y -i $source -f framemd5 (Join-Path $OutputRoot 'source.framemd5')
if ($LASTEXITCODE) { throw 'Independent source decode failed; do not start client' }
$frames = @(Get-Content (Join-Path $OutputRoot 'source.framemd5') | Where-Object {$_ -notmatch '^#' -and $_.Trim()})
$probe = (Get-Content (Join-Path $OutputRoot 'probe.json') -Raw | ConvertFrom-Json).streams[0]
if ($frames.Count -ne 200 -or $probe.codec_name -ne 'hevc' -or $probe.width -ne 640 -or $probe.height -ne 360) { throw 'Unexpected source format' }
if (@($frames | ForEach-Object { ($_ -split ',')[-1].Trim() } | Sort-Object -Unique).Count -lt 190) { throw 'Source frames do not change' }
Get-FileHash $source | Select-Object Path,Hash | ConvertTo-Json | Set-Content (Join-Path $OutputRoot 'source-validation.json')
Write-Host 'PASS: independently decoded 200 changing H.265 frames, 640x360, generated at 20 FPS.'
