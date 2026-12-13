# Run only after deciding to use direct HTTPS with Caddy and setting the router.
# Requires a deliberate elevated invocation. Never opens Node or PostgreSQL.
param([Parameter(Mandatory=$true)][string]$CaddyExe)
$ErrorActionPreference='Stop'
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Diese Datei nur für die zwei Firewallregeln erhöht starten.' }
$CaddyExe=[IO.Path]::GetFullPath($CaddyExe)
if (!(Test-Path -LiteralPath $CaddyExe) -or [IO.Path]::GetFileName($CaddyExe) -ine 'caddy.exe') { throw 'Caddy.exe nicht gefunden.' }
if ((Read-Host 'Nur TCP 80/443 für Caddy freigeben? Eingabe OEFFNEN') -cne 'OEFFNEN') { throw 'Abgebrochen.' }
foreach ($port in @(80,443)) {
 $name='LEGACY27-Caddy-TCP-'+$port
 if (Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue) { Remove-NetFirewallRule -Name $name }
 New-NetFirewallRule -Name $name -DisplayName "LEGACY 27 Caddy HTTPS TCP $port" -Direction Inbound -Action Allow -Protocol TCP -LocalPort $port -Program $CaddyExe -Profile Private -EdgeTraversalPolicy Block | Out-Null
}
Write-Host 'Nur Caddy TCP 80/443 auf privatem Windows-Netzwerkprofil freigegeben. Router-Freigaben separat konfigurieren.'
