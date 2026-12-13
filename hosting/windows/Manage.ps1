param([Parameter(Mandatory=$true)][string]$Action)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'LEGACY27'
$env:LEGACY_HOME=$root
$node=(Get-Content -LiteralPath (Join-Path $root 'node-path.txt') -Raw).Trim()
if (!(Test-Path $node)) { throw 'Node.js 22 nicht gefunden.' }
& $node (Join-Path $root 'hosting\manager.mjs') $Action
exit $LASTEXITCODE
