# WorkBuddy MarbleDust: Windows One-Click Installer
# Local usage:  powershell -ExecutionPolicy Bypass -File .\install.ps1 [-Theme gallery-monochrome] [-Detached]
# Remote usage: $env:WBMD_REPO_URL="https://github.com/<owner>/workbuddy-marbledust.git"; irm <raw-url>/install.ps1 | iex
param(
  [string]$Theme = '',
  [int]$Port = 0,
  [switch]$Detached,
  [switch]$NoRestart,
  [switch]$SkipVerify,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'

$scriptRoot = if ($PSScriptRoot) { $PSScriptRoot } else { '' }
$installDir = if ($env:WBMD_INSTALL_DIR) { $env:WBMD_INSTALL_DIR } else { Join-Path $env:USERPROFILE '.workbuddy-marbledust' }
$repoUrl = $env:WBMD_REPO_URL

if ($scriptRoot -and (Test-Path (Join-Path $scriptRoot 'cli.mjs'))) {
  $targetDir = $scriptRoot
} else {
  if (-not $repoUrl) {
    throw 'Run install.ps1 inside the cloned repository, or set $env:WBMD_REPO_URL first.'
  }
  if (Test-Path (Join-Path $installDir '.git')) {
    Write-Host "[workbuddy-marbledust] Updating existing installation at $installDir..."
    git -C $installDir pull --ff-only
  } else {
    Write-Host "[workbuddy-marbledust] Cloning repository to $installDir..."
    git clone --depth 1 $repoUrl $installDir
  }
  $targetDir = $installDir
}

$cliArgs = @()
if ($Theme) { $cliArgs += @('--id', $Theme) }
if ($Port -gt 0) { $cliArgs += @('--port', [string]$Port) }
if ($Detached) { $cliArgs += '--detached' }
if ($NoRestart) { $cliArgs += '--no-restart' }
if ($SkipVerify) { $cliArgs += '--skip-verify' }
if ($Json) { $cliArgs += '--json' }

& (Join-Path $targetDir 'scripts\win\start.ps1') @cliArgs
exit $LASTEXITCODE
