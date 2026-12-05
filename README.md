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
- Routen: /, /game, /offline (unverändertes Original ohne Konto), /account, /login, /register, /logout, /bridge.js, PUT /api/save, /health (inkl. DB), /health/live (Prozess).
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
