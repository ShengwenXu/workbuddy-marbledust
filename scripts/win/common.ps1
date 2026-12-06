# WorkBuddy MarbleDust: Windows shared Node.js (>= 20) discovery helper
$ErrorActionPreference = 'Stop'

function Find-WbmdNode {
  $candidates = @()
  if ($env:WBMD_NODE) { $candidates += $env:WBMD_NODE }
  if ($env:WBPS_NODE) { $candidates += $env:WBPS_NODE }

  $cmdNode = Get-Command node -ErrorAction SilentlyContinue
  if ($cmdNode) { $candidates += $cmdNode.Source }

  $candidates += @(
    "$env:ProgramFiles\nodejs\node.exe",
    "${env:ProgramFiles(x86)}\nodejs\node.exe",
    "$env:LOCALAPPDATA\Programs\nodejs\node.exe"
  )

  # Fallback: WorkBuddy's own bundled Node 22 binary
  $wbNodeRoot = Join-Path $env:USERPROFILE '.workbuddy\binaries\node\versions'
  if (Test-Path $wbNodeRoot) {
    $wbBins = Get-ChildItem -Path $wbNodeRoot -Filter 'node.exe' -Recurse -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending
    foreach ($b in $wbBins) { $candidates += $b.FullName }
  }

  foreach ($c in ($candidates | Where-Object { $_ } | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $c)) { continue }
    try {
      $major = & $c -p "process.versions.node.split('.')[0]" 2>$null
      if ([int]$major -ge 20) {
        return $c
      }
    } catch {}
  }

  throw "Node.js >= 20 not found. Install Node.js 20+ (https://nodejs.org) or set WBMD_NODE."
}

function Invoke-WbmdCli {
  param([string[]]$CliArgs)
  $root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
  $node = Find-WbmdNode
  $cli = Join-Path $root 'cli.mjs'
  & $node $cli @CliArgs
  exit $LASTEXITCODE
}
