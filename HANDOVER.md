# LEGACY 27 – HANDOVER

Stand: 5. Dezember 2026 (MEZ). Lies zuerst [README.md](README.md) und [FOUNDATION.md](FOUNDATION.md). Verbindlich sind die dortigen Arbeitsregeln und der aktuelle GitHub-/Render-Stand.

## Letzter abgeschlossener Entwicklungsstand (vor diesem reinen Dokumentationscommit)
- Foundation V39 (39.0.0), Original archiviert, serverseitige Konten und Save-Anbindung vorhanden.
- GitHub main: `9ca60183b07878fcb240b025855a93e98847010d` (Render-Blueprint hinzugefügt).
- Letzter von Render als live bestätigter Deploy bei der Bestandsaufnahme: `7af3a33b628584c877d424aa4adcabb8decb9454`, Status live, 05.12.2026 ca. 23:39 MEZ. Vergleich ergab nur zusätzliches render.yaml auf main; keine Gameplay-Differenz. Nach Dokumentationscommit aktuellen Deploy-Stand erneut abrufen.
- Live-URL: https://legacy27.onrender.com. Render-Workspace: Fabi's workspace; Webservice Legacy27, Datenbank Legacy27-DB; beide Free, Frankfurt. Datenbankstatus available. Render Auto-Deploy laut Service yes; tatsächlicher Health-Check-Pfad war leer, während render.yaml /health vorsieht. Abweichung nur dokumentiert, nicht geändert.
- Datenbankablauf: 04.01.2027, ca. 23:31 MEZ. Backup/Export und Migration vor Ablauf mit Eigentümer planen; kein Backup in diesem Schritt erstellt oder überprüft.

## Dokumentationsupdate
- README.md und HANDOVER.md ergänzt, FOUNDATION.md unverändert.
- Keine Änderung am Spiel, Backend, Datenbankschema, Datenbankinhalt oder Render-Konfiguration.
- Geprüft: vorhandene Dokumentation, Repository-Struktur, gezielte Server-/Bridge-/Schema-Abschnitte, Build-/Restore-Skript, Render-Service und letzter Live-Deploy. Kein vollständiger Gameplay-Code geladen.
- Keine neuen funktionalen Tests ausgeführt; reine Markdown-Änderung. Vor jedem künftigen Code-Deployment tatsächliche Tests ausführen. Live-Status und HTTP-Health nach dem Commit separat prüfen.
- Ungeprüft: Browser-Gameplay, tatsächliche Online-Match-Funktionalität, vollständige Datenpersistenz, Backup-Wiederherstellung. Nicht aus früheren Chats als implementiert annehmen.

## Nächster Schritt
Auf konkreten Update-Auftrag des Eigentümers warten. Keine eigenständigen Gameplay-, Infrastruktur- oder Datenänderungen. Bei jedem Auftrag zuerst relevanten Code gezielt lokalisieren, kleinsten sicheren Patch erstellen, Tests und Deployment verifizieren und beide Dokumente fortschreiben.

## Übergabeprotokoll für künftige Updates
Datum / Version / Auftrag / betroffene Dateien und Funktionen / Testbefehle und Ergebnisse / GitHub-Commit / Render-Deploy und Live-Prüfung / bekannte Risiken / nächste Schritte. Keine Geheimnisse oder Nutzerinformationen eintragen.
