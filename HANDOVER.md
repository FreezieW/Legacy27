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

## Critical Blackscreen Fix – 06.12.2026
- Ursache im unveränderten V39-Archiv (original/parts/004.part, MatchGame-Konstruktor): ein //-Kommentar verschluckt die restliche Initialisierung derselben Zeile, einschließlich formSpots, players, ball, Kamera und boundFrame. game.start() wirft dadurch TypeError (reading '9'). Reproduziert mit der tatsächlichen archivierten Engine und simulierten Browser-APIs.
- Fix: server/match-start-fix.mjs ersetzt genau einen Kommentar durch einen Blockkommentar. server/index.mjs wendet den Fix erst nach erfolgreicher Original-SHA-256-Prüfung auf die ausgelieferte HTML-Kopie an (/offline, / ohne DB, /game mit Konto). Originalteile und Prüfsumme bleiben unverändert. Kein Austausch von Renderer, Physik, KI, Kamera oder Steuerung; keine Datenbankänderung.
- Vor Push: Regression mit tatsächlichem Engine-Code, simuliertem WebGL/Canvas, 22 Spielern, Ball, Kamera, erstem Frame, Steuerungsimpuls, Uhr, Halbzeit und Ende in drei verkürzten simulierten Partien bestanden. scripts/test-match-start.mjs wiederholt diese Prüfung in npm test. Kein echter Browsertest oder visueller Nachweis; Produktions-HTTP/DNS aus lokaler Umgebung nicht verfügbar. Eigentümer übernimmt praktischen Gameplay-Test auf Live-Website (Start, vollständige Partie, Wiederholung, Reload, Sichtprüfung und Konsole). Bis dahin nicht als endgültig abgeschlossen bewerten.
- Render vor Fix: letzter verfügbarer Deploy 7af3a33b628584c877d424aa4adcabb8decb9454 live; Startlog databaseConfigured:false. Dies ist ein separater Befund, nicht Ursache des reproduzierten Matchstartfehlers. Keine DB-Einstellungen geändert. Nach Push tatsächlichen Deploy-Commit und Build-/Startlogs prüfen; nicht aus dem GitHub-Commit auf Live-Status schließen.

## V40 development branch
See [docs/V40.md](docs/V40.md) for verified scope, tests, production blocker and remaining tasks. V39 live commit: 9759aea9c100dba4aefd58efcd622c7d75236aeb.

V40 staging updated through client/UI integration; read docs/V40.md before continuing. Pending reviewed Render Blueprint plan exe-dcaa618u01pc73cee2u0 for existing DB connection; no approval yet.

## Staging verification — 6 December 2026
- V40 remains on `v40-competitive-era`; verified Render production is V39 commit `9759aea9c100dba4aefd58efcd622c7d75236aeb` (deploy `dep-dca9qfrm8hqs73anokk0`, live). No production data or infrastructure mutated.
- Executed stored regression assertions from the branch in available JS runtime: V39 match-start, V40 core/rules, authority, canonical roster and shootout, mock SQL store, mock WebSocket gateway, menu injection/client syntax; all passed. Used actual relevant archived source sections, not a new game engine. Full Node/npm build, real network, real PostgreSQL, visual browser, load and production end-to-end testing remain unverified. Minor final queue rejection/invite expiry/result UI guards syntax-checked only.
- Release blockers: explicit approval for reviewed Render Blueprint plan `exe-dcaa618u01pc73cee2u0`; connect the existing internal DB, set `/health`, clear obsolete staticPublishPath. Root `/` becomes account entry after DB connection; existing browser-local club remains available at `/offline`, not automatically imported into a new account. No overwrite of server clubs. Verify safe account/save handling, schema migration, two real accounts, reconnect, result/claim persistence, before enabling V40_ENABLED=1 and merging/releasing. Do not claim V40 is live until verified. Legacy V39 inventory/coin saves remain client-trusted; result/grant controls are not a complete economy anti-cheat. Free hosting capacity limit initially four concurrent matches; not load-tested.

## 06.12.2026 – Render database connection verified (supersedes earlier missing DATABASE_URL blocker)
- Owner explicitly approved reviewed Blueprint sync `exe-dcaa618u01pc73cee2u0`; applied via Render. Blueprint in_sync; same existing web service and PostgreSQL resource IDs, no new services or paid plan. Environment keys now include DATABASE_URL. No secret values fetched or stored.
- V39 deploy `dep-dcaadhek1f9s739akg6g`, commit `9759aea9c100dba4aefd58efcd622c7d75236aeb`, confirmed live at 01:05:57 MEZ. Render npm test including original archive and match-start regression succeeded; app logs confirm databaseConfigured:true and migration_ready. This verifies V39 DB connectivity and base schema migration, not V40 integration. No destructive data operations performed.
- V40 remains staged, not enabled/deployed. Next: verify V40 full Node build, real PostgreSQL and WebSocket integration using isolated test fixtures, account/save reconciliation and two real browser accounts; then release. Local tool runtime cannot resolve production hostname and external DB access remains restricted. Do not relax the allowlist. No practical browser test performed. Browser-local V39 clubs remain under /offline; no automatic import.

## V40 release gate
Added real isolated PostgreSQL and localhost WebSocket integration preflight, using actual app registration/save/session/HTTP routes, two simultaneous matches, friend/invite and reconnect, and transactional progression/reward tests. Only a random isolated test schema is created and removed. Run when V40_PREFLIGHT=1; feature remains disabled in production until real gate passes. No changes to original archive. V40 release candidate version 40.0.0.

## Security and release verification
Render staged commit 845435f passed full npm test and all real isolated PostgreSQL/WebSocket integration checks, including four registered fixture accounts, simultaneous matches, friend/invite, reconnect, forged result rejection, progression and concurrent claim idempotency. Test schema removed. It ran with V40 disabled on the public server. npm reported a high dependency advisory; upgraded ws to 8.23.1 (GitHub advisories GHSA-37g9-w4hg-h9qr and GHSA-96hv-2xvq-fx4p) and added mandatory npm audit --omit=dev --audit-level=high. Added full shortened network match and goal fixture checks; production health now requires successful V40 initialization when enabled. Re-run all gates before public activation. The shorter duration is restricted to randomly named isolated test schema in NODE_ENV=test; public duration stays two minutes per half.
