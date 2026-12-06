# Launch or restart WorkBuddy with MarbleDust skin injected (Windows)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-WbmdCli (@('start') + $args)
