# Show WorkBuddy MarbleDust runtime status (Windows)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-WbmdCli (@('status') + $args)
