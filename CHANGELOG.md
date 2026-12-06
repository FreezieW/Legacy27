# V41 deployment recovery candidate (06.12.2026)

Render deploy dep-dcabr8l9el5s738s4b90 (b6b762b) failed at 03:01:13 MEZ. Build passed at 02:43:10, preflight last logged isolated application start at 02:43:23, port scan timed out at 02:58:15. Both isolated DB connections disconnected around 02:43:25; no child startup error or OOM event captured, so the precise reason for the abrupt interruption is unconfirmed. Production V40.2.1 remains last confirmed live. Recovery candidate adds a fail-closed temporary HTTP 503 listener on the Render port during mandatory integration, bounded preflight and safe child diagnostics. No gameplay, account, countdown, schema, security, or hosting-plan change. All real integration assertions preserved; the application starts only after successful preflight and test-schema cleanup. Render build and actual integration/health/live verification still required. No test against public user data. Do not mark live until verified.

---

# V41 – Advanced Gameplay Mechanics: build verified, deployment pending (06.12.2026)

Candidate `b6b762bf3cbbc96e47ec4dcad59304ab1239f082`, Render deploy `dep-dcabr8l9el5s738s4b90`. Render build completed successfully at 02:43:10 MEZ. Full npm test passed: immutable V39 SHA-256, three simulated match-start regressions, V40 rule/authority/store/roster/gateway/presentation/parity suites, V40.2.1 release gate HTTP tests and all V41 fixtures. Audit 0 known vulnerabilities. V41 fixtures cover original flat pass/through, upward swipe and normal tap, actual airborne ball movement, side 0/1 lofts, three direct finishes with deterministic RNG, offside touch, higher block and counter retreat, nearest midfielder pressure, model-sized keeper contact and misses, sprint turnover/recovery, defensive header, authoritative snapshot projection. Mock rendering and DOM, not browser gameplay or measured FPS.

Real PostgreSQL/WebSocket preflight is required (V40_PREFLIGHT=1). It created an isolated test schema and reached "start actual application in isolated schema" at 02:43:23 MEZ. Latest verified status update_in_progress; no successful real V41 WebSocket flight test or test-schema cleanup confirmed yet. V40.2.1 remains last confirmed live. Do not mark V41 live or disable preflight until logs prove completion. Investigate test child startup if this stalls; never bypass the gate or modify public user tables. No economy/schema/competitive/release gate changes. New offside check applies to lofted pass touch only, since original general offside implementation was not found. Direct-finish poses are procedural in existing primitive renderer; visual quality, actual touch device behavior and frame rate remain owner acceptance items. Deadline 07.12.2026 09:35 Europe/Berlin unchanged, free hosting unchanged.

---

# LEGACY 27 Changelog

## V41 – Advanced Gameplay Mechanics (release candidate)

## V41 – Advanced Gameplay Mechanics (staging)
Shared V41 patch is applied to immutable repaired original for offline and after V40 two-controller adaptation for server authority. Pass/through arrows and intentional upward gestures, free ballistic crosses/high through passes, attribute/pressure dispersion, aerial-target runs, defensive headers and keeper claims, direct header/volley/rare bicycle pose, compact higher defensive shape and counter retreat, body-sized keeper contact, real loose sprint touches and recovery. No economy, release gate, competitive rules, accounts or schema changes. Original V39 archive unchanged. Original engine has no discovered general offside implementation; V41 adds offside-on-touch for new loft passes, not a comprehensive new offside system for flat passes or interference. Animation poses use the existing primitive renderer, visual realism needs owner acceptance. Actual browser performance not measured. Headless V41 and previous V40.1 parity tests passed on original source; additional recovery and network flight tests pending Render. Full real integration gate required before live.
