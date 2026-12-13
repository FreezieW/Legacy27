# Optional: run once interactively. Windows stores task credentials in its
# own scheduler, not in GitHub or in the local config. A real Windows account
# password is required, not the Windows Hello PIN. No elevated game process.
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA 'LEGACY27'
$node=(Get-Content -LiteralPath (Join-Path $root 'node-path.txt') -Raw).Trim()
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$cred=Get-Credential -UserName $identity.Name -Message 'Windows-Kontopasswort für optionalen Start vor der Anmeldung (lokal)'
if (!$cred -or $cred.UserName -ine $identity.Name) { throw 'Nur das aktuelle Installationskonto zulässig.' }
$action=New-ScheduledTaskAction -Execute $node -Argument ('"'+(Join-Path $root 'hosting\manager.mjs')+'" daemon') -WorkingDirectory $root
$trigger=New-ScheduledTaskTrigger -AtStartup
$settings=New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2) -MultipleInstances IgnoreNew -StartWhenAvailable
$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($cred.Password)
try {
 $password=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
 Register-ScheduledTask -TaskName 'LEGACY27-ControlCenter' -Action $action -Trigger $trigger -Settings $settings -User $cred.UserName -Password $password -RunLevel Limited -Force | Out-Null
 Write-Host 'Boot-Autostart registriert. PC-Neustart und Test erforderlich.'
} finally { $password=$null; [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
