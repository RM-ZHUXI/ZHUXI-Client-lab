[CmdletBinding()]
param([switch]$PlanOnly, [switch]$CommitPreparedChanges)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$targetUrl = 'https://github.com/RM-ZHUXI/ZHUXI-Client-lab.git'
$remoteName = 'zhuxi'
$branches = @('season-2027', 'main', 'wip/milestone-8-field-profile')
$preparedFiles = @(
    '.github/workflows/ci.yml',
    '.gitignore',
    'AGENTS.md',
    'PROJECT_RECOVERY.md',
    'README.md',
    'docs/recovery-baseline.md',
    'package.json',
    'package-lock.json',
    'CHANGELOG.md',
    'CONTRIBUTING.md',
    'LICENSE',
    'LICENSES/LGPL-3.0.txt',
    'LICENSES/Orbitron-OFL.txt',
    'LICENSES/ShareTechMono-OFL.txt',
    'SECURITY.md',
    'THIRD_PARTY_NOTICES.md',
    'docs/README.md',
    'docs/repository-migration.md',
    'scripts/sync-zhuxi.ps1'
)

function Assert-PreparedChanges {
    $changed = @(Invoke-Git -GitArgs @('diff', '--name-only', '--no-renames', 'HEAD'))
    $changed += @(Invoke-Git -GitArgs @('ls-files', '--others', '--exclude-standard'))
    foreach ($file in $changed) {
        if ($preparedFiles -notcontains $file) { throw "Unrelated change detected: $file. Review and preserve it separately." }
    }
}

function Invoke-Git {
    param([string[]]$GitArgs)
    $result = & git @GitArgs
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') failed ($LASTEXITCODE)." }
    return $result
}

function Invoke-Check {
    param([string]$Program, [string[]]$CheckArgs)
    & $Program @CheckArgs
    if ($LASTEXITCODE -ne 0) { throw "$Program $($CheckArgs -join ' ') failed ($LASTEXITCODE). Nothing was pushed." }
}

Push-Location -LiteralPath $repoRoot
try {
    foreach ($branch in $branches) {
        $sha = Invoke-Git -GitArgs @('rev-parse', '--verify', "refs/heads/$branch")
        Write-Host "$branch -> $sha"
    }
    Invoke-Git -GitArgs @('lfs', 'fsck', '--objects')
    Write-Host "Target: $targetUrl"
    Write-Host 'Plan: run required checks, upload LFS, push three branches and local tags without force, then compare remote SHAs.'
    if ($PlanOnly) { return }

    if ((Invoke-Git -GitArgs @('branch', '--show-current')) -ne 'season-2027') {
        throw 'Run this script on season-2027.'
    }
    $needsCommit = [bool](Invoke-Git -GitArgs @('status', '--porcelain'))
    if ($needsCommit) {
        if (-not $CommitPreparedChanges) { throw 'Commit source changes first, or use -CommitPreparedChanges for the reviewed synchronization files.' }
        if (Invoke-Git -GitArgs @('diff', '--cached', '--name-only')) { throw 'Existing staged changes detected. Review them before using automatic commit.' }
        Assert-PreparedChanges
    }

    # Repository storage policy: never redirect large artifacts back to C:.
    $env:CARGO_HOME = 'D:\Dev\caches\cargo'
    $env:CARGO_TARGET_DIR = 'D:\Dev\caches\cargo-target'
    $env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
    $env:CFLAGS = '-g0'
    $env:CXXFLAGS = '-g0'
    $env:TEMP = 'D:\Users\Temp'
    $env:TMP = 'D:\Users\Temp'
    $env:npm_config_cache = 'D:\Dev\caches\npm'

    Invoke-Check -Program 'npm.cmd' -CheckArgs @('test')
    Invoke-Check -Program 'npm.cmd' -CheckArgs @('run', 'typecheck')
    $schemaPath = Join-Path $repoRoot 'src/generated/mqtt-proto.json'
    $schemaBytes = [IO.File]::ReadAllBytes($schemaPath)
    try {
        Invoke-Check -Program 'npm.cmd' -CheckArgs @('run', 'build')
        $before = [Text.Encoding]::UTF8.GetString($schemaBytes).Replace("`r`n", "`n")
        $after = [IO.File]::ReadAllText($schemaPath).Replace("`r`n", "`n")
        if ($before -ne $after) { throw 'Frozen MQTT schema changed. Review before syncing.' }
    } finally {
        # Restore only generator line-ending changes, never schema content changes.
        $before = [Text.Encoding]::UTF8.GetString($schemaBytes).Replace("`r`n", "`n")
        $after = [IO.File]::ReadAllText($schemaPath).Replace("`r`n", "`n")
        if ($before -eq $after) { [IO.File]::WriteAllBytes($schemaPath, $schemaBytes) }
    }
    # MinGW windres cannot read absolute icon paths containing non-ASCII characters.
    # Use byte-identical icon copies for this check, without changing tracked config.
    $savedTauriConfig = $env:TAURI_CONFIG
    try {
        if ($repoRoot -match '[^\x00-\x7F]') {
            $iconDir = Join-Path 'D:\Dev\temp' ('zhuxi-winres-icons-' + [Guid]::NewGuid().ToString('N'))
            New-Item -ItemType Directory -Force -Path $iconDir | Out-Null
            $baseConfig = Get-Content -LiteralPath (Join-Path $repoRoot 'src-tauri/tauri.conf.json') -Raw | ConvertFrom-Json
            $override = if ([string]::IsNullOrWhiteSpace($savedTauriConfig)) { [pscustomobject]@{} } else { $savedTauriConfig | ConvertFrom-Json }
            if (-not $override.PSObject.Properties['bundle']) { $override | Add-Member -NotePropertyName bundle -NotePropertyValue ([pscustomobject]@{}) }
            $icons = if ($override.bundle.PSObject.Properties['icon']) { @($override.bundle.icon) } else { @($baseConfig.bundle.icon) }
            $checkIcons = @()
            for ($i = 0; $i -lt $icons.Count; $i++) {
                $sourceIcon = if ([IO.Path]::IsPathRooted($icons[$i])) { $icons[$i] } else { Join-Path (Join-Path $repoRoot 'src-tauri') $icons[$i] }
                $checkIcon = Join-Path $iconDir ($i.ToString() + '-' + [IO.Path]::GetFileName($sourceIcon))
                Copy-Item -LiteralPath $sourceIcon -Destination $checkIcon
                if ((Get-FileHash -LiteralPath $sourceIcon).Hash -ne (Get-FileHash -LiteralPath $checkIcon).Hash) { throw 'Icon copy hash mismatch.' }
                $checkIcons += $checkIcon
            }
            $override.bundle | Add-Member -NotePropertyName icon -NotePropertyValue $checkIcons -Force
            $env:TAURI_CONFIG = $override | ConvertTo-Json -Compress -Depth 20
            Write-Host 'Checking Rust with identical icon bytes on an ASCII path for windres.'
        }
        Invoke-Check -Program 'cargo' -CheckArgs @('check', '--locked', '--offline', '--manifest-path', 'src-tauri/Cargo.toml')
    } finally {
        $env:TAURI_CONFIG = $savedTauriConfig
    }
    if ($needsCommit) {
        Assert-PreparedChanges
        Invoke-Git -GitArgs (@('add', '--') + $preparedFiles)
        Invoke-Git -GitArgs @('commit', '-m', 'docs: prepare complete ZHUXI client repository')
    }
    if (Invoke-Git -GitArgs @('status', '--porcelain')) { throw 'Checks changed source files. Review before syncing.' }

    $remotes = @(Invoke-Git -GitArgs @('remote'))
    if ($remotes -contains $remoteName) {
        $existingUrl = Invoke-Git -GitArgs @('remote', 'get-url', $remoteName)
        if ($existingUrl -ne $targetUrl) { throw "Remote $remoteName points elsewhere; refusing to change it." }
    } else {
        Invoke-Git -GitArgs @('remote', 'add', $remoteName, $targetUrl)
    }
    Invoke-Git -GitArgs @('fetch', '--no-tags', $remoteName)
    $remoteHeads = @(Invoke-Git -GitArgs @('ls-remote', '--heads', $remoteName))
    foreach ($branch in $branches) {
        $ref = "refs/heads/$branch"
        $existing = @($remoteHeads | Where-Object { ($_ -split "\s+")[1] -eq $ref })
        if ($existing.Count -gt 0) {
            $remoteSha = ($existing[0] -split "\s+")[0]
            & git merge-base --is-ancestor $remoteSha $ref
            if ($LASTEXITCODE -ne 0) { throw "Target $branch has different history. Refusing to overwrite." }
        }
    }
    Invoke-Git -GitArgs @('lfs', 'push', '--all', $remoteName)
    # On an empty repository, publish the development branch first.
    if ($remoteHeads.Count -eq 0) {
        Invoke-Git -GitArgs @('push', $remoteName, 'refs/heads/season-2027:refs/heads/season-2027')
    }
    $refspecs = @($branches | ForEach-Object { 'refs/heads/{0}:refs/heads/{0}' -f $_ })
    $tags = @(Invoke-Git -GitArgs @('tag', '--list'))
    $refspecs += @($tags | ForEach-Object { 'refs/tags/{0}:refs/tags/{0}' -f $_ })
    Invoke-Git -GitArgs (@('push', '--atomic', $remoteName) + $refspecs)
    $published = @(Invoke-Git -GitArgs @('ls-remote', '--heads', $remoteName))
    foreach ($branch in $branches) {
        $localSha = Invoke-Git -GitArgs @('rev-parse', "refs/heads/$branch")
        $matching = @($published | Where-Object { ($_ -split "\s+")[1] -eq "refs/heads/$branch" })
        if ($matching.Count -ne 1 -or ($matching[0] -split "\s+")[0] -ne $localSha) {
            throw "Remote verification failed for $branch."
        }
    }
    Write-Host 'Source branches and LFS upload completed; branch SHAs match.'
    Write-Host 'Check GitHub default branch is season-2027 and inspect Actions results.'
    Write-Host 'Existing origin/upstream remotes were preserved.'
} finally {
    Pop-Location
}
