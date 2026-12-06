# V40.1 – Gameplay Parity / 06.12.2026

Release candidate `a0bb4278cd4d30b6a72e1f395d244a2accb604d8`, main and v40-1-gameplay-parity. Render deploy `dep-dcab17rm8hqs73ar9lcg` started 01:47 MEZ. Last confirmed status: update_in_progress; V40 `17d27bf94ad9a77b98bd538d94b19c90ab092c34` remains last confirmed live. Do not mark V40.1 live until Render confirms ready.

- Removed separate match markup, controls, touch/key handlers and match CSS. Authenticated HTML now uses guarded decorateParity patch of original startMatch; same match-root, game-canvas, minimap, renderer, original input handlers and HUD. Original archive and /offline response unchanged. Original player metadata enriched from local catalog, server roster/chemistry authoritative.
- parity.js is a network-only adapter; original game instance renders server snapshots, own team is blue for both perspectives, away coordinates/indices and inputs transformed. Original touch sensitivity, charging, keyboard movement, second defender, pass/shoot/skill swipes forwarded; original tick is disabled only for network replicas. No physics constants, competition settings, reward logic or schema changed. Per-side auto-switch preserved. Intro ready handshake with 15-second maximum; replay skipping requires both players. Online pause menu is local, server clock continues; full pause-menu highlights and substitutions remain unsupported online. Online fixed match duration/difficulty unchanged from V40.
- Headless parity tests (actual original HUD/handler byte equality, actual button and swipe functions, original movement and action comparison with fixed RNG, replica event de-duplication, input forwarding and perspective, decorated inline JS syntax) passed in JS runtime and Render full Node build. V39 SHA and Blackscreen regression passed; all V40 suites and audit (0 vulnerabilities) passed.
- Real isolated integration preflight reached the PostgreSQL progression stage at 01:48:15 MEZ after real account registration, authenticated assets, social, invites, new controls/intro handshake, reconnect, concurrent WebSocket matches and shortened match through normal final whistle. Final PostgreSQL checks and test-schema removal are NOT yet confirmed in logs. The gate must finish before release. V40_PREFLIGHT=1 on this candidate; do not bypass the gate. External SQL connector blocked by private database allowlist (correct, do not change). Check Render deploy/logs for completion or failure. After successful live verification set V40_PREFLIGHT=0 for subsequent normal startups, retaining V40_ENABLED=1.
- No user data modified by fixture tests (isolated random schema). No new hosting or paid plan. No interactive browser/GPU or touch-device test; owner to compare all four modes visually after live. Free DB expiry unchanged.

---

# Aktueller Produktionsstand — V40 / 06.12.2026

**V40 (The Competitive Era, 40.0.0) ist live.** Dieser Stand ersetzt frühere Staging- und Freigabehinweise weiter unten.

- Live-Commit: `17d27bf94ad9a77b98bd538d94b19c90ab092c34`. Render-Deploy: `dep-dcaajnou01pc73cfoh7g`, Status live seit 01:19:15 MEZ. URL: https://legacy27.onrender.com
- Render-Logs bestätigen databaseConfigured:true, competitiveEnabled:true, migration_ready und v40_ready (maxMatches:4). /health verlangt DB- und V40-Bereitschaft. Beide bestehenden Ressourcen sind unverändert Free/Frankfurt. DATABASE_URL bleibt intern. V40_ENABLED=1; V40_PREFLIGHT=0 nach bestandenem Preflight. Keine neuen Dienste und keine destruktiven Migrationen.
- Auf Render zweimal echte isolierte PostgreSQL-/WebSocket-Integrationstests bestanden. Letzter Testdeploy: `dep-dcaaj2flk1mc739jmkdg`; Testabschluss 01:18:08 MEZ, isoliertes Schema anschließend entfernt. Vier temporäre registrierte Konten, API-Save, Cookie-Authentifizierung, Origin/unauth rejection, Freundschaft, Einladung, Live-Präsenz, zwei gleichzeitige Räume, identische Snapshots, Wiederverbindung, gefälschtes Ergebnis abgelehnt, Forfeit und Aufräumen, vollständiges verkürztes Online-Match mit Halbzeit/Abpfiff. PostgreSQL-Transaktionen für Rivals-Aufstieg/Checkpoint, Wochenreset, einmalige Belohnung, Champions-Qualifikation, 10 Play-offs und 20 Finals, Rang II mit 74 Punkten, persistierte Ergebnisse, konkurrierende doppelte Ergebnis-/Reward-Claims. Champions-Ergebnisse im DB-Test sind kontrollierte Fixtures, keine 30 real ausgespielten Matches.
- Finaler Produktionsbuild: npm test inklusive V39 Blackscreen-Regression, V40 Rules/Authority/Store/Roster-Shootout/Gateway/Presentation und npm audit erfolgreich, 0 bekannte npm-Schwachstellen. ws auf 8.23.1 aktualisiert. Original-SHA-256 unverändert bd8bef011952cdfc348526d386e64a931fefbc6ef48ade444f72706bfdcf4e. Offline-Route exakt dieselbe korrigierte V39-HTML im Integrationstest.
- Offene Abnahme: interaktiver Browser-/Grafik-/Touchtest auf der öffentlichen Website durch Eigentümer; keine echten Browser- oder Langzeit-Lasttests behaupten. Vier parallele Matches konfiguriert, zwei real gleichzeitig getestet. Alte V39-Inventar-/Coin-Save-API ist weiterhin client-trusted, nicht vollständig manipulationssicher. Keine vollständige Economy-Anti-Cheat-Garantie. Bei Reconnect/Render-Restart können laufende Matches abgebrochen werden; keine doppelte kompetitive Ergebnis-/Reward-Verarbeitung. Browserlokale Vereine unter /offline, keine automatische Kontomigration. Datenbankablauf 04.01.2027, 23:31 MEZ; vor Ablauf Backup/Migration planen. Keine Testkonten oder Fixture-Ergebnisse in öffentlichen Nutzertabellen.
- Nächste Schritte: Eigentümer testet zwei echte Browserkonten, Offline-Match, visuelle Engine/Steuerung, Friends-Overlay, News und Wiederverbindung. Bei Fehler nur gezielt patchen, Tests und Live-Status erneut überprüfen, HANDOVER aktualisieren. Keine neue Engine oder eigenmächtige Gameplay-/Ökonomieänderung.

---

# LEGACY 27 – Projektdokumentation

Stand: 5. Dezember 2026. Einstieg für jeden neuen Entwicklungs-Chat: zuerst diese Datei, [HANDOVER.md](HANDOVER.md) und [FOUNDATION.md](FOUNDATION.md) lesen. GitHub und Render sind die maßgeblichen Quellen; ältere Chatversionen sind kein Ersatz.

## Aktueller Stand
- Grundlage: originales Fußball-Browsergame V39, Version 39.0.0. Kein Gameplay-Rework in der Foundation.
- Repository: https://github.com/FreezieW/Legacy27 (öffentlich, Branch main).
- Produktion: https://legacy27.onrender.com – Render Free, Frankfurt; Node.js 22, PostgreSQL 16, pg.
- Das Original ist in 12 Teilen unter `original/parts/` archiviert. `scripts/restore-original.mjs` rekonstruiert `public/index.html` beim Build und prüft SHA-256; Server prüft erneut. Archiv niemals überschreiben. Die generierte Datei nicht als dauerhaft editierbaren Quellcode behandeln. Für beauftragte Gameplay-Updates zuerst gezielt die relevanten Stellen identifizieren und eine separate, nachvollziehbare Änderungsmethode wählen, die das unveränderte Archiv erhält; nicht eigenständig Hash-Prüfungen umgehen.
- `server/index.mjs`: HTTP-Server, Konto/Sitzung, Spielauslieferung, Save-API, DB-Initialisierung, Health-Endpunkte.
- `server/bridge.js`: Browser-Speicherbrücke für Konto-Spielstände, ausstehende Saves, Revisionen, Konflikte.
- `server/schema.sql`: Tabellen legacy_users, legacy_sessions, legacy_clubs (JSONB-Spielstand mit Revision), legacy_save_ops (Operationen).
- `package.json`, `render.yaml`: Build/Start und Hosting-Konfiguration. Tatsächliche Render-Einstellungen separat verifizieren.
- Routen: /, /game, /offline (V39 ohne Konto, mit dokumentiertem Matchstartfix), /account, /login, /register, /logout, /bridge.js, PUT /api/save, /health (inkl. DB), /health/live (Prozess).
- Offline-Matches laufen browserseitig. Umfang echter Multiplayer-Funktionalität und einzelner V39-Spielmodi noch nicht geprüft.

## Verbindliche Entwicklungsregeln
1. Nur den explizit beauftragten Umfang ändern. Originales Gameplay niemals eigenmächtig verändern.
2. Direkt GitHub und Render verwenden, kein vscode.dev. Nur relevante Codeabschnitte suchen/lesen; nie unnötig den gesamten Quellcode in den Chat laden. Gezielte Patches statt vollständiger Neuschreibungen.
3. Bestehende Nutzerkonten, Spielstände, Karten, Münzen, Revisionen und Sitzungen schützen. Keine Datenbank-Resets, destruktiven Migrationen oder unangeforderten Infrastrukturänderungen. Keine Zugangsdaten, Verbindungsstrings, Tokens oder Nutzerdaten in GitHub/Chats/Logs. Kostenlose Tarife beibehalten, kostenpflichtige Änderungen nur nach Freigabe.
4. Vor Deployment: aktuelle Branch- und Live-Commit-SHAs vergleichen, relevante Diff prüfen, Tests auf isolierter Grundlage ausführen; npm test, bei Bedarf gezielte Funktions-/Regressionstests. Bei fehlender Testmöglichkeit oder Fehlern nicht als erfolgreich getestet ausgeben und keine ungetesteten Codeänderungen deployen.
5. Nach Deployment: Render-Status live und Commit prüfen, /health sowie betroffene Funktionen kontrollieren, keine Produktionsdaten als Testdaten verwenden. Fehler transparent melden; nicht blind erneut deployen. Bei Codefehlern sicheren Rollback erwägen, niemals Daten zurücksetzen.
6. Nach jedem Update diese Projektdokumentation und HANDOVER.md aktualisieren: Version, geänderte Dateien, Funktionen, Tests, Live-Commit, offene Fehler und nächste Schritte. Dokumentation und Code möglichst gemeinsam committen; tatsächlich verifizierten Live-Stand nachtragen, ohne endlose reine Dokumentationsdeployments auszulösen.
7. Ohne konkreten Update-Auftrag keine weiteren Änderungen.

## Tests und Betrieb
`npm install --omit=dev`; `npm test` prüft Syntax von Server und Bridge und rekonstruiert das Original mit Hash-Prüfung. `npm start` startet den Server. Diese Basistests ersetzen keine Browser-/Gameplay- oder DB-Integrationstests. Render-Build laut render.yaml: npm install --omit=dev && npm test. DATABASE_URL ausschließlich intern über Render bereitstellen.

**Wichtig:** Die kostenlose Datenbank läuft laut Render am 4. Januar 2027 um ca. 23:31 MEZ ab. Rechtzeitig sicheren Export und Migration/Verlängerungsoption mit Eigentümer abstimmen. Backups nicht im öffentlichen Repository ablegen. Ein erfolgreiches Backup wurde noch nicht nachgewiesen.

## Critical Blackscreen Fix – 06.12.2026
- Ursache im unveränderten V39-Archiv (original/parts/004.part, MatchGame-Konstruktor): ein //-Kommentar verschluckt die restliche Initialisierung derselben Zeile, einschließlich formSpots, players, ball, Kamera und boundFrame. game.start() wirft dadurch TypeError (reading '9'). Reproduziert mit der tatsächlichen archivierten Engine und simulierten Browser-APIs.
- Fix: server/match-start-fix.mjs ersetzt genau einen Kommentar durch einen Blockkommentar. server/index.mjs wendet den Fix erst nach erfolgreicher Original-SHA-256-Prüfung auf die ausgelieferte HTML-Kopie an (/offline, / ohne DB, /game mit Konto). Originalteile und Prüfsumme bleiben unverändert. Kein Austausch von Renderer, Physik, KI, Kamera oder Steuerung; keine Datenbankänderung.
- Vor Push: Regression mit tatsächlichem Engine-Code, simuliertem WebGL/Canvas, 22 Spielern, Ball, Kamera, erstem Frame, Steuerungsimpuls, Uhr, Halbzeit und Ende in drei verkürzten simulierten Partien bestanden. scripts/test-match-start.mjs wiederholt diese Prüfung in npm test. Kein echter Browsertest oder visueller Nachweis; Produktions-HTTP/DNS aus lokaler Umgebung nicht verfügbar. Eigentümer übernimmt praktischen Gameplay-Test auf Live-Website (Start, vollständige Partie, Wiederholung, Reload, Sichtprüfung und Konsole). Bis dahin nicht als endgültig abgeschlossen bewerten.
- Render vor Fix: letzter verfügbarer Deploy 7af3a33b628584c877d424aa4adcabb8decb9454 live; Startlog databaseConfigured:false. Dies ist ein separater Befund, nicht Ursache des reproduzierten Matchstartfehlers. Keine DB-Einstellungen geändert. Nach Push tatsächlichen Deploy-Commit und Build-/Startlogs prüfen; nicht aus dem GitHub-Commit auf Live-Status schließen.

## V40 development branch
See [V40.md](docs/V40.md). Staged development only; no V40 production release.

V40 staged components now include the authenticated transport, authoritative online adapter, additive DB store, client UI and news asset. See docs/V40.md for tests and release blockers. Production is unchanged.

V40 staging verification: all seven stored regression suites executed in the available JS runtime; no real PostgreSQL/network/browser test or full npm run. See docs/V40.md for current blockers and plan. Existing local clubs remain accessible through /offline after DB connection; no automatic import.

## 06.12.2026 – Render database connection verified (supersedes earlier missing DATABASE_URL blocker)
- Owner explicitly approved reviewed Blueprint sync `exe-dcaa618u01pc73cee2u0`; applied via Render. Blueprint in_sync; same existing web service and PostgreSQL resource IDs, no new services or paid plan. Environment keys now include DATABASE_URL. No secret values fetched or stored.
- V39 deploy `dep-dcaadhek1f9s739akg6g`, commit `9759aea9c100dba4aefd58efcd622c7d75236aeb`, confirmed live at 01:05:57 MEZ. Render npm test including original archive and match-start regression succeeded; app logs confirm databaseConfigured:true and migration_ready. This verifies V39 DB connectivity and base schema migration, not V40 integration. No destructive data operations performed.
- V40 remains staged, not enabled/deployed. Next: verify V40 full Node build, real PostgreSQL and WebSocket integration using isolated test fixtures, account/save reconciliation and two real browser accounts; then release. Local tool runtime cannot resolve production hostname and external DB access remains restricted. Do not relax the allowlist. No practical browser test performed. Browser-local V39 clubs remain under /offline; no automatic import.

## V40 release gate
Added real isolated PostgreSQL and localhost WebSocket integration preflight, using actual app registration/save/session/HTTP routes, two simultaneous matches, friend/invite and reconnect, and transactional progression/reward tests. Only a random isolated test schema is created and removed. Run when V40_PREFLIGHT=1; feature remains disabled in production until real gate passes. No changes to original archive. V40 release candidate version 40.0.0.

## Security and release verification
Render staged commit 845435f passed full npm test and all real isolated PostgreSQL/WebSocket integration checks, including four registered fixture accounts, simultaneous matches, friend/invite, reconnect, forged result rejection, progression and concurrent claim idempotency. Test schema removed. It ran with V40 disabled on the public server. npm reported a high dependency advisory; upgraded ws to 8.23.1 (GitHub advisories GHSA-37g9-w4hg-h9qr and GHSA-96hv-2xvq-fx4p) and added mandatory npm audit --omit=dev --audit-level=high. Added full shortened network match and goal fixture checks; production health now requires successful V40 initialization when enabled. Re-run all gates before public activation. The shorter duration is restricted to randomly named isolated test schema in NODE_ENV=test; public duration stays two minutes per half.

## V40.1 Gameplay Parity release candidate
User screenshots confirmed duplicate V40 HUD, controls and joystick. Replaced duplicate client match markup, controls and rendering setup with the original V39 startMatch, canvas, HUD, original input/gesture handlers, renderer and callbacks. Only network replica intercepts action/tick and applies snapshots, projects away side to own blue team, retains original sensitivity, keyboard axes, second defender, charge, swipes and personal auto-switch; original lineup intro coordinated via ready gate (15s maximum), synchronized replay skip requires both players. Competitive scoring, timing, rewards and schema unchanged. Existing match pause is local only (online clock continues); online substitutions and full pause-menu highlights are not implemented. Offline route unchanged. Added headless parity tests and updated real PostgreSQL/WebSocket preflight. Visual/touch acceptance by owner required. No claim of browser test. Candidate pending Render gate.
