# Restore official WorkBuddy appearance and disable CDP (Windows)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
Invoke-WbmdCli (@('restore') + $args)
