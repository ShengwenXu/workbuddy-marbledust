# WorkBuddy MarbleDust: Windows One-Click Installer
# Local usage:  powershell -ExecutionPolicy Bypass -File .\install.ps1 [-Theme gallery-monochrome] [-Detached]
# Remote usage: irm https://raw.githubusercontent.com/ShengwenXu/workbuddy-marbledust/main/install.ps1 | iex
param(
  [string]$Theme = '',
  [int]$Port = 0,
  [switch]$Detached,
  [switch]$NoRestart,
  [switch]$SkipVerify,
  [switch]$Json
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$defaultRepoUrl = 'https://github.com/ShengwenXu/workbuddy-marbledust.git'
$defaultZipUrl = 'https://github.com/ShengwenXu/workbuddy-marbledust/archive/refs/heads/main.zip'
$scriptRoot = if ($PSScriptRoot) { $PSScriptRoot } else { '' }
$installDir = if ($env:WBMD_INSTALL_DIR) { $env:WBMD_INSTALL_DIR } else { Join-Path $env:USERPROFILE '.workbuddy-marbledust' }
$repoUrl = if ($env:WBMD_REPO_URL) { $env:WBMD_REPO_URL } else { $defaultRepoUrl }
$isPipedIex = [string]::IsNullOrEmpty($MyInvocation.MyCommand.Path)

if ($scriptRoot -and (Test-Path (Join-Path $scriptRoot 'cli.mjs'))) {
  $targetDir = $scriptRoot
} else {
  $gitCmd = Get-Command git -ErrorAction SilentlyContinue
  if ($gitCmd) {
    if (Test-Path (Join-Path $installDir '.git')) {
      Write-Host "[workbuddy-marbledust] Updating existing installation at $installDir..."
      & git -C $installDir pull --ff-only
    } else {
      Write-Host "[workbuddy-marbledust] Cloning repository to $installDir..."
      if (Test-Path $installDir) { Remove-Item -LiteralPath $installDir -Recurse -Force }
      & git clone --depth 1 $repoUrl $installDir
    }
  } else {
    # Fallback when git is not installed: download and extract GitHub ZIP natively
    Write-Host "[workbuddy-marbledust] Downloading release archive to $installDir..."
    $tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("wbmd-" + [System.Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null
    try {
      $zipFile = Join-Path $tmpDir 'repo.zip'
      Invoke-WebRequest -Uri $defaultZipUrl -OutFile $zipFile -UseBasicParsing
      Expand-Archive -LiteralPath $zipFile -DestinationPath $tmpDir -Force
      $extracted = Get-ChildItem -Path $tmpDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'cli.mjs') } | Select-Object -First 1
      if (-not $extracted) { throw 'Failed to locate cli.mjs inside downloaded archive.' }
      if (Test-Path $installDir) { Remove-Item -LiteralPath $installDir -Recurse -Force }
      Move-Item -LiteralPath $extracted.FullName -Destination $installDir
    } finally {
      if (Test-Path $tmpDir) { Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue }
    }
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

. (Join-Path $targetDir 'scripts\win\common.ps1')
$node = Find-WbmdNode
& $node (Join-Path $targetDir 'cli.mjs') 'start' @cliArgs
$code = $LASTEXITCODE
if (-not $isPipedIex) {
  exit $code
}
if ($code -ne 0) {
  throw "WorkBuddy MarbleDust installer exited with code $code."
}
