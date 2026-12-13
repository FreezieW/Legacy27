param([string]$SourceRoot = (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent))
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or -not [Environment]::Is64BitOperatingSystem) { throw 'Windows x64 erforderlich.' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'INSTALL.bat normal (nicht als Administrator) starten. WinGet fragt bei Bedarf selbst nach UAC.' }
$root = Join-Path $env:LOCALAPPDATA 'LEGACY27'
$SourceRoot = [IO.Path]::GetFullPath($SourceRoot)
if (!(Test-Path (Join-Path $SourceRoot 'build-info.json'))) { throw 'Bitte das vollständige geprüfte Installations-ZIP entpacken; der reine GitHub-Quellcode enthält keine Paketmetadaten.' }
$os = Get-CimInstance Win32_OperatingSystem
$ram = [Math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$drive = Get-PSDrive -Name ([IO.Path]::GetPathRoot($root).Substring(0,1))
Write-Host "Windows: $($os.Caption) | RAM: $ram GB | Freier Speicher: $([Math]::Round($drive.Free/1GB,1)) GB"
if ($ram -lt 4 -or $drive.Free -lt 5GB) { throw 'Mindestens 4 GB RAM und 5 GB freier Speicher für den privaten Installationstest erforderlich. Für Datenrettung/Updates kann mehr benötigt werden.' }
if (Test-Path (Join-Path $root 'config.json')) { throw 'Bestehende Installation erkannt. Control Center / UPDATE.bat benutzen. Keine vorhandene Datenbank überschrieben.' }
New-Item -ItemType Directory -Force -Path $root | Out-Null
& icacls.exe $root '/inheritance:r' '/grant:r' ("*"+$identity.User.Value+":(OI)(CI)F") '*S-1-5-18:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Privater Verzeichnisschutz konnte nicht gesetzt werden.' }
function Refresh-Path {
 $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
}
function Find-Node {
 $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
 if ($cmd) { $v = & $cmd.Source --version; if ($v -match '^v22\.') { return $cmd.Source } }
 $p = Join-Path $env:ProgramFiles 'nodejs\node.exe'
 if (Test-Path $p) { if ((& $p --version) -match '^v22\.') { return $p } }
 return $null
}
function Find-Pg {
 $p = Join-Path $env:ProgramFiles 'PostgreSQL\16\bin'
 if ((Test-Path (Join-Path $p 'initdb.exe')) -and (Test-Path (Join-Path $p 'pg_dump.exe'))) { return $p }
 $cmd = Get-Command pg_config.exe -ErrorAction SilentlyContinue
 if ($cmd -and ((& $cmd.Source --version) -match '^PostgreSQL 16\.')) { return (& $cmd.Source --bindir).Trim() }
 return $null
}
function Install-Dependency([string]$id,[bool]$interactive) {
 if (!(Get-Command winget.exe -ErrorAction SilentlyContinue)) { throw "WinGet fehlt. Installiere $id über die offizielle Herstellerseite und starte INSTALL.bat erneut." }
 $opts = @('install','--id',$id,'--exact','--source','winget','--accept-package-agreements','--accept-source-agreements')
 if ($interactive) { $opts += '--interactive' }
 & winget.exe @opts
 if ($LASTEXITCODE -ne 0) { throw "Installation von $id nicht abgeschlossen. Herstellerinstallation nutzen und erneut starten." }
 Refresh-Path
}
$node = Find-Node
if (!$node) { Install-Dependency 'OpenJS.NodeJS.22' $false; $node = Find-Node }
if (!$node) { throw 'Node.js 22 nicht gefunden.' }
$pg = Find-Pg
if (!$pg) {
 Write-Host 'PostgreSQL-16-Installationsassistent: Standardinstallation verwenden. Ein ggf. abgefragtes PostgreSQL-Standardpasswort selbst sicher verwahren. Das Spiel erzeugt einen getrennten privaten Cluster.'
 Install-Dependency 'PostgreSQL.PostgreSQL.16' $true
 $pg = Find-Pg
}
if (!$pg) { throw 'PostgreSQL 16 nicht gefunden. Offizielle PostgreSQL-16-Windows-Installation erforderlich.' }
foreach ($tool in @('postgres','initdb','pg_ctl','pg_dump','pg_restore','psql')) {
 if (!(Test-Path (Join-Path $pg ($tool+'.exe')))) { throw "PostgreSQL-Komponente fehlt: $tool" }
}
Copy-Item -Path (Join-Path $SourceRoot 'hosting') -Destination $root -Recurse -Force
Get-ChildItem (Join-Path $SourceRoot '*.bat') | Copy-Item -Destination $root -Force
$node | Set-Content -LiteralPath (Join-Path $root 'node-path.txt') -Encoding ASCII
$env:LEGACY_HOME = $root
& $node (Join-Path $root 'hosting\manager.mjs') initialize $SourceRoot $pg
if ($LASTEXITCODE -ne 0) { throw "Lokale Einrichtung nicht vollständig. Logs: $root\logs\manager.log. Vorhandene Dateien nicht löschen." }
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop 'LEGACY 27 Server Control Center.lnk'))
$shortcut.TargetPath = Join-Path $root 'CONTROL_CENTER.bat'
$shortcut.WorkingDirectory = $root
$shortcut.Description = 'Private lokale Serververwaltung'
$shortcut.Save()
# Default: start local manager at user logon, no credentials stored by scripts.
$action = New-ScheduledTaskAction -Execute $node -Argument ('"'+(Join-Path $root 'hosting\manager.mjs')+'" daemon') -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2) -MultipleInstances IgnoreNew -StartWhenAvailable
try {
 Register-ScheduledTask -TaskName 'LEGACY27-ControlCenter' -Action $action -Trigger $trigger -Principal $taskPrincipal -Settings $settings -Force | Out-Null
 Write-Host 'Autostart nach Windows-Anmeldung eingerichtet. Boot-Autostart ohne Anmeldung separat in der Anleitung.'
} catch { Write-Warning 'Autostart konnte nicht registriert werden. Siehe Anleitung.' }
Write-Host 'Private Einrichtung abgeschlossen. Kein öffentlicher Server freigegeben. Alte Spielerdaten müssen zuerst importiert und geprüft werden.'
& (Join-Path $root 'CONTROL_CENTER.bat')
