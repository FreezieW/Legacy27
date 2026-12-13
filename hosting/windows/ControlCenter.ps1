# Native Windows UI; administrative API is authenticated and loopback-only.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$root=Join-Path $env:LOCALAPPDATA 'LEGACY27'
$env:LEGACY_HOME=$root
$cfg=Get-Content -LiteralPath (Join-Path $root 'config.json') -Raw | ConvertFrom-Json
$node=(Get-Content -LiteralPath (Join-Path $root 'node-path.txt') -Raw).Trim()
$base='http://127.0.0.1:'+$cfg.controlPort
$headers=@{Authorization='Bearer '+$cfg.controlToken}
function Call-Local([string]$route,$body=$null){
 if($null -eq $body){return Invoke-RestMethod -Uri ($base+$route) -Method Get -Headers $headers -TimeoutSec 4}
 return Invoke-RestMethod -Uri ($base+$route) -Method Post -Headers $headers -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 8 -Compress) -TimeoutSec 4
}
try{[void](Call-Local '/status')}catch{
 & $node (Join-Path $root 'hosting\manager.mjs') ensure
 if($LASTEXITCODE -ne 0){[void][Windows.Forms.MessageBox]::Show('Lokaler Manager nicht verfügbar. Siehe Logs.');exit 1}
}
$bg=[Drawing.ColorTranslator]::FromHtml('#10151D')
$panel=[Drawing.ColorTranslator]::FromHtml('#19232F')
$text=[Drawing.ColorTranslator]::FromHtml('#F1F6FA')
$muted=[Drawing.ColorTranslator]::FromHtml('#9CAFC3')
$accent=[Drawing.ColorTranslator]::FromHtml('#C8F94E')
$nl=[Environment]::NewLine
$form=New-Object Windows.Forms.Form
$form.Text='LEGACY 27 – Server Control Center';$form.StartPosition='CenterScreen'
$form.Size=New-Object Drawing.Size(1120,830);$form.MinimumSize=New-Object Drawing.Size(880,700)
$form.BackColor=$bg;$form.ForeColor=$text;$form.Font=New-Object Drawing.Font('Segoe UI',10)
$layout=New-Object Windows.Forms.TableLayoutPanel
$layout.Dock='Fill';$layout.ColumnCount=1;$layout.RowCount=5;$layout.Padding=New-Object Windows.Forms.Padding(18)
foreach($h in @(75,46)){[void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute,$h)))}
[void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Percent,60)))
[void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute,174)))
[void]$layout.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Percent,40)))
$form.Controls.Add($layout)
$title=New-Object Windows.Forms.Label
$title.Text='LEGACY 27  /  SERVER CONTROL CENTER';$title.Font=New-Object Drawing.Font('Segoe UI',24,[Drawing.FontStyle]::Bold)
$title.ForeColor=$accent;$title.Dock='Fill';$title.TextAlign='MiddleLeft';$layout.Controls.Add($title,0,0)
$notice=New-Object Windows.Forms.Label
$notice.Dock='Fill';$notice.ForeColor=$muted;$notice.TextAlign='MiddleLeft';$notice.Text='Private lokale Verwaltung';$layout.Controls.Add($notice,0,1)
$metrics=New-Object Windows.Forms.ListView
$metrics.View='Details';$metrics.FullRowSelect=$true;$metrics.HeaderStyle='Nonclickable';$metrics.Dock='Fill';$metrics.BackColor=$panel;$metrics.ForeColor=$text;$metrics.BorderStyle='None'
[void]$metrics.Columns.Add('LIVE-MESSUNG',285);[void]$metrics.Columns.Add('WERT',730);$layout.Controls.Add($metrics,0,2)
$buttons=New-Object Windows.Forms.FlowLayoutPanel
$buttons.Dock='Fill';$buttons.WrapContents=$true;$buttons.AutoScroll=$true;$buttons.Padding=New-Object Windows.Forms.Padding(0,8,0,0);$layout.Controls.Add($buttons,0,3)
$tabs=New-Object Windows.Forms.TabControl;$tabs.Dock='Fill'
$logTab=New-Object Windows.Forms.TabPage('Serverlogs');$notesTab=New-Object Windows.Forms.TabPage('Updates / Datenrettung')
$logs=New-Object Windows.Forms.TextBox;$notes=New-Object Windows.Forms.TextBox
foreach($tb in @($logs,$notes)){$tb.Multiline=$true;$tb.ReadOnly=$true;$tb.ScrollBars='Vertical';$tb.Dock='Fill';$tb.BackColor=$panel;$tb.ForeColor=$text}
$logs.Font=New-Object Drawing.Font('Consolas',9)
$logTab.Controls.Add($logs);$notesTab.Controls.Add($notes);$tabs.TabPages.Add($logTab);$tabs.TabPages.Add($notesTab);$layout.Controls.Add($tabs,0,4)
function Ask([string]$label,[string]$initial='', [bool]$masked=$false){
 $d=New-Object Windows.Forms.Form
 $d.Text='LEGACY 27 – Eingabe';$d.StartPosition='CenterParent';$d.Size=New-Object Drawing.Size(650,180)
 $d.FormBorderStyle='FixedDialog';$d.MaximizeBox=$false;$d.MinimizeBox=$false;$d.BackColor=$bg;$d.ForeColor=$text
 $l=New-Object Windows.Forms.Label;$l.Text=$label;$l.SetBounds(14,12,610,44);$d.Controls.Add($l)
 $i=New-Object Windows.Forms.TextBox;$i.Text=$initial;$i.UseSystemPasswordChar=$masked;$i.SetBounds(14,59,610,24);$d.Controls.Add($i)
 $ok=New-Object Windows.Forms.Button;$ok.Text='OK';$ok.DialogResult='OK';$ok.SetBounds(438,91,90,30);$d.Controls.Add($ok)
 $cancel=New-Object Windows.Forms.Button;$cancel.Text='Abbrechen';$cancel.DialogResult='Cancel';$cancel.SetBounds(534,91,90,30);$d.Controls.Add($cancel)
 $d.AcceptButton=$ok;$d.CancelButton=$cancel;$value=$null
 if($d.ShowDialog($form) -eq 'OK'){$value=$i.Text};$d.Dispose();return $value
}
function Command([string]$action,$argsMap=@{}){
 $r=Call-Local '/command' @{action=$action;args=$argsMap};$notice.Text='Vorgang: '+$action+' | '+$r.id
}
function Add-Action([string]$name,[scriptblock]$action){
 $b=New-Object Windows.Forms.Button;$b.Text=$name;$b.Tag=$action;$b.Width=161;$b.Height=38;$b.FlatStyle='Flat';$b.BackColor=$panel;$b.ForeColor=$text
 $b.Margin=New-Object Windows.Forms.Padding(0,0,6,6)
 $b.Add_Click({param($sender,$eventArgs) try{& ($sender.Tag)}catch{[void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'LEGACY 27 – Hinweis')}})
 $buttons.Controls.Add($b)
}
function Select-File([string]$filter){
 $d=New-Object Windows.Forms.OpenFileDialog;$d.Filter=$filter;$d.CheckFileExists=$true
 $p=$null;if($d.ShowDialog($form) -eq 'OK'){$p=$d.FileName};$d.Dispose();return $p
}
Add-Action 'STARTEN' {Command 'start'}
Add-Action 'STOPPEN' {Command 'stop'}
Add-Action 'NEUSTART' {Command 'restart'}
Add-Action 'WARTUNG EIN' {Command 'maintenance' @{enabled=$true}}
Add-Action 'WARTUNG AUS' {Command 'maintenance' @{enabled=$false}}
Add-Action 'DIAGNOSE' {Command 'diagnostics'}
Add-Action 'HTTPS TEST' {Command 'public-test'}
Add-Action 'BACKUP + RESTORETEST' {Command 'backup' @{verify=$true}}
Add-Action 'BACKUP PRÜFEN' {Command 'verify-backup'}
Add-Action 'BACKUP EINSTELLUNGEN' {
 $days=Ask 'Aufbewahrung täglicher Backups (7–365 Tage)' '30';if($null -eq $days){return}
 $dest=Ask 'Optionaler externer Ordner (leer = deaktiviert)' '';if($null -eq $dest){return}
 Command 'backup-settings' @{days=[int]$days;external=$dest}
}
Add-Action 'UPDATE SUCHEN' {Command 'check-update';$tabs.SelectedTab=$notesTab}
Add-Action 'UPDATE INSTALLIEREN' {
 if([Windows.Forms.MessageBox]::Show('Freigegebenes GitHub-Release mit Backup und isolierter DB-Kopie installieren?','Update','YesNo') -eq 'Yes'){Command 'update'}
}
Add-Action 'CODE-ROLLBACK' {
 $v=Ask 'Vorherigen Code mit Kopie der AKTUELLEN Daten prüfen. ROLLBACK eingeben.'
 if($v -ceq 'ROLLBACK'){Command 'rollback' @{confirm=$v}}
}
Add-Action 'DUMP IMPORTIEREN' {$f=Select-File 'PostgreSQL custom dump (*.dump)|*.dump';if($f){Command 'import' @{file=$f};$tabs.SelectedTab=$notesTab}}
Add-Action 'IMPORT ÜBERNEHMEN' {
 $v=Ask 'Import privat übernehmen; bisherige DB bleibt erhalten. WIEDERHERSTELLEN eingeben.'
 if($v -ceq 'WIEDERHERSTELLEN'){Command 'use-restored' @{confirm=$v}}
}
Add-Action 'DATEN FREIGEBEN' {
 $s=Call-Local '/status'
 if($s.dataStatus -eq 'imported'){
  $v=Ask 'Konten, Karten, Coins und Fortschritt privat geprüft? DATEN GEPRUEFT eingeben.'
  if($v -ceq 'DATEN GEPRUEFT'){Command 'approve-import' @{confirm=$v}}
 }elseif($s.dataStatus -eq 'pending'){
  $v=Ask 'WARNUNG: nur bei ausdrücklich gewolltem NEUSTART ohne alte Daten. NEUER LEERER BESTAND eingeben.'
  if($v -ceq 'NEUER LEERER BESTAND'){Command 'approve-empty' @{confirm=$v}}
 }
}
Add-Action 'ALTES SERVER-SECRET' {
 $v=Ask 'Optional: bisheriges LEGACY_RELEASE_SECRET aus Render. Server vorher stoppen.' '' $true
 if($v){Command 'secret' @{value=$v}}
}
Add-Action 'NETZWERK KONFIGURIEREN' {
 $mode=Ask 'Netzmodus: none (privat), caddy (Portfreigabe), cloudflare (Named Tunnel)' 'none'
 if($null -eq $mode){return};$mode=$mode.ToLowerInvariant()
 if($mode -eq 'none'){Command 'network' @{proxy='none'};return}
 if($mode -notin @('caddy','cloudflare')){throw 'Ungültiger Netzmodus.'}
 $origin=Ask 'Feste HTTPS-Adresse ohne abschließenden Schrägstrich' 'https://';if(!$origin){return}
 $confirm=Ask 'Router/DNS/Tunnel laut Netzwerkanleitung vorbereitet? OEFFENTLICH eingeben.'
 if($confirm -cne 'OEFFENTLICH'){return}
 $a=@{proxy=$mode;origin=$origin;confirm=$confirm}
 if($mode -eq 'caddy'){
  $f=Select-File 'Caddy executable (caddy.exe)|caddy.exe';if(!$f){return};$a.caddyExe=$f
  $token=Ask 'Optionaler DuckDNS-Token (leer bei Router-DDNS)' '' $true
  if($null -eq $token){return};$a.duckToken=$token
 }
 Command 'network' $a
}
Add-Action 'SPIEL ÖFFNEN' {$s=Call-Local '/status';Start-Process $s.origin}
Add-Action 'BACKUP-ORDNER' {Start-Process explorer.exe (Join-Path $root 'backups')}
Add-Action 'DOKUMENTATION' {$s=Call-Local '/status';Start-Process notepad.exe (Join-Path (Join-Path (Join-Path $root 'versions') $s.commit) 'docs\V49.0-Windows.md')}
function Fmt-Bytes($n){if($null -eq $n){return '—'};if($n -ge 1GB){return ('{0:N2} GB' -f ($n/1GB))};return ('{0:N1} MB' -f ($n/1MB))}
function Fmt-Number($n,$suffix=''){if($null -eq $n){return '—'};return ('{0:N1}{1}' -f $n,$suffix)}
function Fmt-Time($n){if($null -eq $n){return '—'};return ([TimeSpan]::FromSeconds([double]$n)).ToString('d\.hh\:mm\:ss')}
function Row([string]$k,$v){$i=New-Object Windows.Forms.ListViewItem($k);if($null -eq $v -or [string]$v -eq ''){$v='—'};[void]$i.SubItems.Add([string]$v);[void]$metrics.Items.Add($i)}
$script:lastLogRead=[DateTime]::MinValue
function Refresh-Dashboard {
 try{
  $s=Call-Local '/status';$g=$s.game;$db=$s.db;$sys=$s.system
  $metrics.BeginUpdate();$metrics.Items.Clear()
  $status=if(!$s.processRunning){'GESTOPPT'}elseif($s.healthy.status -eq 'ok' -and !$g.locked){'BETRIEBSBEREIT'}elseif($g.locked){'STARTPRÜFUNG'}else{'DEGRADIERT / STARTET'}
  Row 'Gameserver' $status
  Row 'Datenbank' $(if($db.ok){'VERBUNDEN'}else{'nicht bestätigt'})
  Row 'Version / Gameplay-Engine' ("V"+$s.version+" / "+$s.engine+" | "+$s.channel)
  Row 'Spieladresse' $s.origin
  Row 'Öffentliche Erreichbarkeit' $(if($s.proxy -eq 'none'){'Nur lokal'}elseif($null -eq $s.publicCheck){'Noch nicht geprüft'}elseif($s.publicCheck.ok){'HTTPS vom PC erreichbar; Mobilfunk-Test offen'}else{'HTTPS vom PC nicht bestätigt'})
  Row 'Datenrettung' $s.dataStatus
  Row 'Wartungsmodus' $(if($s.maintenance){'AKTIV'}else{'AUS'})
  Row 'Serverlaufzeit' (Fmt-Time $g.uptimeSeconds)
  Row 'CPU – gesamter PC' (Fmt-Number $sys.cpuPercent ' %')
  Row 'CPU – Node (1 Kern = 100%)' (Fmt-Number $g.cpuPercent ' %')
  Row 'RAM – PC / Node-RSS' ((Fmt-Bytes $sys.ramUsedBytes)+' / '+(Fmt-Bytes $sys.ramTotalBytes)+' | Node: '+(Fmt-Bytes $g.rssBytes))
  Row 'Freier Festplattenspeicher' (Fmt-Bytes $sys.disk.freeBytes)
  Row 'Datenbankgröße' (Fmt-Bytes $db.bytes)
  Row 'WS-Nutzdaten gesendet / empfangen' ((Fmt-Bytes $g.wsSentBytes)+' / '+(Fmt-Bytes $g.wsReceivedBytes))
  Row 'Verbundene Spieler (WebSocket)' $g.players
  Row 'Laufende Online-Matches' $g.matches
  Row 'Matchmaking-Warteschlange' $g.queue
  Row 'Registrierte Konten' $db.users
  Row 'Gemessene Tickrate' (Fmt-Number $g.tickRate ' Hz')
  Row 'Mittlere aktive Tickverarbeitung' (Fmt-Number $g.processingMs ' ms')
  Row 'DB-Pool belegt / wartend' $(if($g.pool){[string]($g.pool.total-$g.pool.idle)+' / '+$g.pool.waiting}else{'—'})
  Row 'Letztes Backup' $s.lastBackup.createdAt
  Row 'Letzte verifizierte Wiederherstellung' $s.lastVerified.at
  Row 'Letzter Fehler' $s.error
  $metrics.EndUpdate()
  if($s.operation){$notice.Text='AKTIVER VORGANG: '+$s.operation.action+' | seit '+$s.operation.startedAt}
  elseif($s.lastOperation){$notice.Text=$(if($s.lastOperation.ok){'ERFOLGREICH: '}else{'FEHLER: '})+$s.lastOperation.action+' | '+$s.lastOperation.at}
  else{$notice.Text='Nur lokale Verwaltung • '+$s.dataStatus+' • '+$status}
  $report="INSTALLIERTE VERSION: $($s.version)"+$nl+"Commit: $($s.commit)"+$nl+"Datenstatus: $($s.dataStatus)"+$nl
  if($s.availableRelease){$report+=$nl+"VERFÜGBARES RELEASE: $($s.availableRelease.version)"+$nl+$s.availableRelease.notes}
  else{$report+=$nl+'Kein neueres freigegebenes Release gemeldet. UPDATE SUCHEN startet die Abfrage.'}
  if($s.pendingRestore){
   $report+=$nl+$nl+"IMPORT IN SEPARATER DB: $($s.pendingRestore.database)"+$nl+"Quellmanifest vorhanden: $($s.pendingRestore.sourceManifest)"+$nl
   foreach($r in $s.pendingRestore.counts){$report+="$($r.schema).$($r.table) : $($r.count)"+$nl}
  }
  $notes.Text=$report
  if(([DateTime]::Now-$script:lastLogRead).TotalSeconds -ge 5){$logs.Text=(Call-Local '/logs').text;$script:lastLogRead=[DateTime]::Now;$logs.SelectionStart=$logs.TextLength;$logs.ScrollToCaret()}
 }catch{$notice.Text='Lokaler Manager nicht erreichbar: '+$_.Exception.Message}
}
$timer=New-Object Windows.Forms.Timer;$timer.Interval=2500;$timer.Add_Tick({Refresh-Dashboard})
$form.Add_Shown({Refresh-Dashboard;$timer.Start()})
$form.Add_FormClosed({$timer.Stop();$timer.Dispose()})
[Windows.Forms.Application]::Run($form)
