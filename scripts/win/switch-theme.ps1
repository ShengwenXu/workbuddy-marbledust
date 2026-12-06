# Switch preset theme or import custom image as WebGL particle background (Windows)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
if ($args.Count -gt 0 -and $args[0] -eq '--list') {
  Invoke-WbmdCli @('list')
} else {
  Invoke-WbmdCli (@('switch') + $args)
}
