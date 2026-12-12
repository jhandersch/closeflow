# CloseFlow Release Acceptance Matrix

## Aktuelle Freigabe — 2026-12-05

- Bewerteter PR-Head: `ecad4112837376b60561afc0b8914263c268adbc` auf Draft-PR [#19](https://github.com/jhandersch/closeflow/pull/19). CI [#116](https://github.com/jhandersch/closeflow/actions/runs/47578755359) und CodeQL [#124](https://github.com/jhandersch/closeflow/actions/runs/47578755265) sind erfolgreich; die Vercel-Preview ist READY. CI umfasst Build, Typecheck, Tenancy-Guard, Unit-/Security-Tests, Audit/Lizenzen, SBOM, Crawler-Smoke und passiven ZAP; das ZAP-Artifact [15957478281](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15957478281) ist bis 2027-01-04 verfügbar. Separater Snyk-Status wird hier nicht behauptet.
- GitHub-Ruleset „Protect main“ wurde am 2026-12-05 per UI geändert und nach Reload/API-Read bestätigt: Pull Request erforderlich; erforderliche Reviews `0`; CI und CodeQL unverändert als Statuschecks; Admin-Bypass `always` unverändert. Das erzwingt den PR-Weg, aber weder ein unabhängiges Review noch eine zweite Freigabe. Vercel-Promotion-Gate und strikter Branchstand bleiben unbelegt.
- Der isolierte PostgreSQL-17-Test `npm run test:local-public-restore` bestätigte, dass der `public`-Restore Zeilenzahlabweichungen vor Änderungen zurückweist und den passenden synthetischen Dump erfolgreich wiederherstellt. Ein vollständiger DB/Auth/Storage-Restore, PITR, Produktions-RPO/RTO, noch nicht angewandte Sicherheitsmigrationen, Produktions-/Provider-Negativtests, Datenschutz-/Vertragsnachweise, unabhängiger Pentest und namentliche Freigaben bleiben offen oder teilweise.
- Das Register führt 1 Kontrolle als **Erfüllt**, 156 als **Teilweise**, 24 als **Offen** und 1 als **N/A**. Diese Zahlen sind keine Releasequote; das Release bleibt gesperrt.
- **Releaseentscheidung: NO-GO.** PR bleibt Draft; keine Produktionsmigration, Promotion oder Veröffentlichung durch diesen Auditstand.

## Update 2026-12-04 — Upload-Dateitypen

- Branch-Allowlist beschränkt neue Workspace-Dateien auf PDF, PNG, JPEG und UTF-8-TXT; Endung und Inhaltssignatur/Textkodierung werden serverseitig geprüft. Browser-MIME wird ignoriert, Download erfolgt als `application/octet-stream`-Anhang. Nicht unterstützte Dateien erhalten 415.
- `test:workspace-file-policy` (2/2), Upload- und CI-Contracts sowie TypeScript bestehen lokal. Remote [CI](https://github.com/jhandersch/closeflow/actions/runs/47422445520) und CodeQL bestanden; ZAP: 0 FAIL, 64 PASS, 4 Warnungskategorien; Snyk und Vercel erfolgreich. Produktionsbucket bleibt bis zum Rollout bei 20 MiB; Malware-Scanning, Inventar bestehender Dateien über 4 MiB und authentifizierte Cross-Tenant-Tests bleiben offen. Release weiter **NO-GO**.

## Update 2026-12-05 — Vercel Firewall

- Die erneute read-only Abfrage der aktiven Konfiguration meldet `configured: false`; es gibt keine projektspezifische WAF-Konfiguration und die Standardfirewall gilt. Automatische DDoS-Mitigation ist laut [Vercel-Dokumentation](https://vercel.com/docs/vercel-firewall) planübergreifend enthalten. 05.05 bleibt teilweise; 05.03 und 05.06 bleiben offen.
- Keine Firewall-Regel wurde erstellt, verändert oder veröffentlicht. Die Vercel-CLI fehlt lokal; die OWASP-Regelsatzverfügbarkeit hängt vom Tarif ab. Vor einer Aktivierung sind Tarif/Featurezugriff zu bestätigen, eine enge Log-Regel zu prüfen und ihre Treffer im Dashboard auf legitimen Traffic zu kontrollieren. Produktionsschutz wird bis zu einer überprüfbaren Log-/Preview-Phase nicht verändert. Release bleibt **NO-GO**.

## Update 2026-12-03 — Remote CI und passive DAST-Baseline

- Draft PR [#19](https://github.com/jhandersch/closeflow/pull/19), Upload-Hardening-Commit `e4fe7926839a36207ba34c4f48b0ca7bc9cdfc53`: GitHub CI [47221435017](https://github.com/jhandersch/closeflow/actions/runs/47221435017) und CodeQL 47221435067 erfolgreich; Snyk und Vercel ebenfalls erfolgreich. Build, Typecheck, Tenancy-Guard, Unit-/Security-Tests, Produktions-Dependency-Audit, Lizenzcheck, SBOM sowie ZAP-Berichterstellung bestanden.
- Passive, unauthentifizierte ZAP-Baseline gegen den lokalen Production-Mode-Build: **0 FAIL, 64 PASS, 4 Warnungskategorien**. Die HTML-/JSON-Berichte sind im Artifact `zap-baseline-report` (30 Tage); SBOM-Artifact (90 Tage). Warnungen: Non-Storable Content (9 URLs, darunter 404 für `robots.txt`/`sitemap.xml`), CSP Wildcard (7), Modern Web Application (4 heuristische Treffer), fehlender/ungültiger COEP (7). Das sind offene Triagierungspunkte und keine bestätigten Exploits.
- Abnahmeumfang: keine Authentifizierung im ZAP-Lauf, kein Production-CDN-/Headernachweis, kein unabhängiger Pentest. Die noch offenen Warnungen und weiteren GO-Gates blockieren die Freigabe nicht weniger; Entscheidung bleibt **NO-GO**. Es wurden weder Production noch Datenbankmigrationen verändert.

Use this matrix for final production release decisions.

## Update 2026-12-05 — aktuelle automatisierte PR-Prüfung

- PR-Head `2270b00745b270f158ebe83b1ca23cd86b9a24a0`: [CI #101](https://github.com/jhandersch/closeflow/actions/runs/47541454635), [CodeQL #109](https://github.com/jhandersch/closeflow/actions/runs/47541454616), Snyk und Vercel erfolgreich. CI umfasste Production-Mode-Build, TypeScript, Tenancy-Guard, vollständige Unit-/Security-Tests, Dependency-Audit, Lizenzcheck, SBOM, Crawler-Smoke und passiven ZAP.
- Das bestätigt die automatisierte Prüfung dieses PR-Commits (12.02). Es ist kein finales Releaseartefakt, keine namentliche Freigabe und kein Produktions-, authentifizierter Tenant-Negativ- oder unabhängiger Pentest-Nachweis. Status bleibt **NO-GO**.

## Update 2026-12-04 — SBOM-Abdeckung

- [CI 47423788348](https://github.com/jhandersch/closeflow/actions/runs/47423788348) und [CodeQL 47423788199](https://github.com/jhandersch/closeflow/actions/runs/47423788199) bestanden; Snyk und Vercel sind erfolgreich. Getrennte CycloneDX-SBOMs für vollständigen Build-Baum und Production-Runtime wurden remote erzeugt, jeweils 90 Tage archiviert. Lokaler npm-11.20.0-Vergleich: 435 gegenüber 81 Komponenten; Workflow-Contract 7/7.
- SBOM-Artefakte: [sbom-full](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15889147097) und [sbom-runtime](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15889203320). Der ZAP-Bericht [15889972251](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15889972251) wurde ebenfalls erstellt; in diesem Lauf bestanden alle Schritte. Release bleibt **NO-GO**.

## Update 2026-12-04 — ZAP-Triage und Crawler-Routen

- [CI 47427742759](https://github.com/jhandersch/closeflow/actions/runs/47427742759) und CodeQL 47427743158 bestanden; Snyk und Vercel erfolgreich. Der HTTP-Smoke im Production-Build bestätigt `/robots.txt` und `/sitemap.xml` mit 200; ZAP 2.17.1 prüfte 87 URLs: **0 FAIL, 63 PASS, 5 Warnklassen**. Die beiden zuvor fehlenden Routen sind damit verfügbar.
- Die aktuellen Hinweise: Content-Type fehlt auf 3 Weiterleitungen (`/api/`, `/auth/`, `/feedback/`); Non-Storable (9), CSP Wildcard (9, hCaptcha-Quellen), Modern Web Application (5, Heuristik), COEP fehlt (11). Robots-Direktiven sind keine Zugriffskontrolle; authentifizierter DAST, Production-CDN und Pentest bleiben offen. Release bleibt **NO-GO**.

## Update 2026-12-04 — Supabase Auth Helpers entfernt

- Das ungenutzte und von Supabase abgekündigte `@supabase/auth-helpers-nextjs` wurde aus Manifest und Lockfile entfernt; `@supabase/ssr@0.12.5` bleibt. Offizielle [Supabase-Migrationsanleitung](https://supabase.com/docs/guides/auth/server-side/migrating-to-ssr-from-auth-helpers) bestätigt den Wechsel.
- Head `037566727315657a3525084b0a91c68b1baf78ea`: [CI 47433172669](https://github.com/jhandersch/closeflow/actions/runs/47433172669), [CodeQL 47433172645](https://github.com/jhandersch/closeflow/actions/runs/47433172645), Snyk und Vercel erfolgreich. CI bestand inklusive Build, Unit-/Security-Tests, SBOM und ZAP. Artefakte: [SBOM vollständig](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15893034681), [SBOM Runtime](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15892989941), [ZAP-Bericht](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15895730182). Ein CodeQL-Hinweis zu dynamischem Regex-Escaping im Supabase-Grant-Contract wurde behoben. Release bleibt **NO-GO**.

## Update 2026-12-04 — Signierte Release-Artefakte

- `.github/workflows/release-signing.yml` erstellt bei einem veröffentlichten semantischen GitHub Release ein signiertes Quellarchiv, zwei CycloneDX-SBOMs und SHA256SUMS. Ein read-only Buildjob ist vom OIDC-Signierjob getrennt; Cosign signiert und prüft jedes Artefakt gegen das konkrete Workflow-/Tag-Zertifikat und lädt Sigstore-Bundles an das Release.
- Workflow-Contract und SHA-Pinning-Contract bestehen lokal und in [CI 47436035391](https://github.com/jhandersch/closeflow/actions/runs/47436035391); [CodeQL 47436035344](https://github.com/jhandersch/closeflow/actions/runs/47436035344), Snyk und Vercel erfolgreich. Es wurde kein Release veröffentlicht; der echte OIDC-/Rekor-Signatur- und Verifikationslauf, Review-/Branchschutz, Produktionsartefakt und Produktionsfreigabe bleiben offen. 06.13 wird als teilweise geführt; Release bleibt **NO-GO**.

## Update 2026-12-04 — Reproduzierbare Builds

- Next.js-Build-ID ist an die vollständige Commit-SHA gebunden und wird in CI/Release gegen `GITHUB_SHA` geprüft. CI und Release vergleichen zwei Quellarchive desselben Commits byteweise; CI archiviert das Quellarchiv samt SHA-256-Manifest für 90 Tage.
- Build-ID-/Archiv-Contract-Tests (6/6), Signier-Contract (3/3), CI-/Pinning-Contract (11/11), TypeScript und lokaler Archiv-Doppelvergleich bestanden. Remote [CI #66](https://github.com/jhandersch/closeflow/actions/runs/47439771369) und [CodeQL #74](https://github.com/jhandersch/closeflow/actions/runs/47439771347) bestanden auf `c27a411c`; Snyk und Vercel ebenfalls erfolgreich. Remote-Build, Build-ID-Vergleich, doppelte Archivgleichheit, volle Unit-/Security-Suite und ZAP bestanden. Artifact [reproducible-source-archive](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15898250465) läuft am 2027-03-04 ab. Die Anwendungsausgabe (`.next`/Vercel) wird nicht als bytegleich über Umgebungen hinweg behauptet; unabhängiger Provenance-Nachweis bleibt offen. Release weiter **NO-GO**.

## Update 2026-12-04 — CI/CD-Berechtigungen

- GitHub-CI benötigt nur `contents: read`, CodeQL zusätzlich `security-events: write`; der Health-Check erhält keine GitHub-Tokenrechte. Release-Material wird mit `contents: read` gebaut; ausschließlich der isolierte Signierjob erhält `actions: read`, `contents: write` und `id-token: write`.
- Workflow-Contract (12/12) und YAML-Parsing bestanden. Remote [CI #68](https://github.com/jhandersch/closeflow/actions/runs/47440814216), [CodeQL #76](https://github.com/jhandersch/closeflow/actions/runs/47440814232), Snyk und Vercel sind für `dd6c0f53` erfolgreich. In den Workflows gibt es keinen Vercel-Deploy-Token oder CLI-Deploybefehl. Vercel listet den Commit als READY-Git-Deployment. Die genaue GitHub-App-Berechtigung, Vercel-Mitglieder/Token und Produktionsfreigaberegeln bleiben separat nachzuweisen. 06.15 teilweise; Release **NO-GO**.

## Update 2026-12-04 — Branch- und Produktionsfreigaben

- Aktives Ruleset `Protect main` verlangt CI und CodeQL und sperrt Löschen/non-fast-forward. Es verlangt jedoch weder PR noch Review, erlaubt einem `RepositoryRole`-Actor einen `always`-Bypass und verlangt keinen aktuellen Branchstand (`strict_required_status_checks_policy: false`). Die [GitHub Rulesets API](https://api.github.com/repos/jhandersch/closeflow/rulesets/26640424) zeigt den Stand read-only; der direkte Branch-Protection-Endpunkt war der Connector-Integration nicht zugänglich.
- Die Vercel-Projektabfrage zeigt SSO-Zugriffsschutz für nicht-custom Domains; die aktuelle Git-Deployment-Quelle ist READY und `target: null`. Vercel-Checks vor Production-Promotion sind mit den verfügbaren Projektabfragen nicht belegt. Freigabesperre/PR-Review und Vercel-Promotion-Gate bleiben vor Release offen; 06.16 **Offen**, Release **NO-GO**.

## Update 2026-12-04 — Rollback und Wiederherstellung

- Vercel-Team `jhandersch's projects` ist Hobby; die API listet fünf jüngste Production-Deployments mit `READY`, darunter aktuelles `main`. Laut [Vercel](https://vercel.com/docs/deployments/rollback-production-deployment) ist auf Hobby nur der vorherige Production-Stand rollbackfähig; die Traffic-Umschaltung baut nicht neu und ändert die Datenbank nicht.
- `disaster-recovery.md` beschreibt nun Wartungsmodus, Rollback-Status, Alias-/Health-/Auth-/5xx-Nachprüfung und separate DB-Wiederherstellung. Backup/Restore-Guard-Contract (2 Checks) bestanden. Eine Vercel-Rückschaltung wurde nicht ausgeführt; geübter Prod-Rollback und Restore aus extern getrenntem Backup bleiben offen. 06.17 teilweise; Release **NO-GO**.

## Update 2026-12-05 — Drittanbieter-Updates

- Dependabot prüft npm/GitHub Actions wöchentlich; CI hat Production-`npm audit` High+-Gate, Lizenzcheck und zwei SBOMs; Snyk prüft PRs. Lokaler Dependency-Review-Contract 3/3; Remote [CI #72](https://github.com/jhandersch/closeflow/actions/runs/47443523971), [CodeQL #80](https://github.com/jhandersch/closeflow/actions/runs/47443523934), Snyk und Vercel auf `93d6a1c9` erfolgreich. Der Lauf enthielt Production-Build, volle Tests, Audit, Lizenzcheck, SBOMs, Crawler-Smoke und ZAP; Bericht [Artifact 15899046685](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15899046685).
- GitHub-Connector blockt den Dependabot-Alert-Endpunkt, daher sind aktuelle Alerts nicht ausgelesen und nicht triagiert; ZAP-Bericht ist noch manuell zu sichten. Firmenverantwortliche sind nach Gründung einzutragen. 06.18 teilweise; Release **NO-GO**.

## Update 2026-12-05 — Zentrale Logquellen

- Lesende Supabase-Logs zeigen die Quellen `auth_logs`, `edge_logs` und `postgres_logs`; Vercel hat für `closeflow` keinen Log Drain. Die aggregierte Produktionsabfrage fand in den letzten 45 Minuten keine Runtime-Einträge; der Vercel-Connector weist für den Hobby-Plan maximal eine Stunde Runtime-Log-Aufbewahrung aus.
- Ein Vercel-Drain braucht einen freigegebenen externen Endpoint. Provider, DPA, PII-Filter, Zugriff und Aufbewahrung sind nicht festgelegt. 07.01 bleibt teilweise; zentraler, längerfristiger und korrelierter Logempfang bleibt Release-Gate.

## Update 2026-12-05 — Audit-Log-Grants und Logschutz

- Produktivabfrage zeigte für `audit_logs` breite Grants an `anon`/`authenticated`, einschließlich UPDATE/DELETE/TRUNCATE, bei aktivierter RLS ohne entsprechende Mutationspolicies. Es wurden keine Daten geändert; Least-Privilege-Migration ist erforderlich und mangels lokal erreichbarer Supabase-CLI/Docker noch nicht erstellt.
- Resend-Providerfehler und Invite-Cleanup-Fehler werden im Anwendungscode nun nicht roh geloggt oder an API-Aufrufer weitergegeben. Regressionstest 2/2, `tsc` und ESLint bestanden. Vollständige Log-Sink-/PII-Prüfung bleibt offen; 07.02 und 07.13 teilweise, Release **NO-GO**.

## Update 2026-12-02 — MFA session revocation gap

- A local negative test found that an old AAL2 access token could still regenerate recovery codes after a verified-factor reset. A signed JWT remains verifiable until expiry unless its session is revoked and the application checks the session record.
- Added migration `20261202100000_require_active_session_for_privileged_access.sql` and an API AAL2 check that fails closed. Locally applied migration and passed tests for active/revoked/mismatched session claims, 20 workspace-scoped tables, 35 public-table leak checks, and static API contracts.
- The Windows build generated all 109 pages in a temporary single-worker/worker-thread mode; `tsc --noEmit` passed separately and that temporary build config was removed. The prescribed `verify:release` command still encounters Windows `spawn EPERM` in Next's page/type worker. The Linux-container retry could not download Next SWC.
- The first HTTP recovery test reproduced the remaining gap: factor deletion alone left the old AAL2 session active. Recovery now explicitly calls Supabase Admin `signOut(accessToken, 'global')` after factor deletion and fails with 503 if session revocation fails.
- Passed on the restarted local Supabase stack: `test:local-privileged-mfa` verifies AAL2 recovery-code generation, one-time consumption under concurrency, factor reset, rejection of the old AAL2 token, audit without secrets, and replay rejection. The synthetic user and factors were cleaned up by the test.
- Added `npm run build` to GitHub CI before the unit/security suites; the workflow contract tests pass 2/2 locally. The first remote CI result is still pending.
- Migration is not deployed to production. The prescribed `verify:release` still hits Windows Next.js `spawn EPERM`; the build generated all 109 pages in a temporary worker-thread mode and separate `tsc --noEmit` passed. Release remains **NO-GO** for the other open gates and because the standard release command is not green.

## Update 2026-12-02 — Vercel read-only check

- Confirmed through the Vercel connector: one Production deployment is `READY` from `main` at commit `704b1f32701a54b74c6823538daec41bd8ed9f98`; its function region is `iad1`.
- Confirmed: `closeflowapp.de`, `www.closeflowapp.de`, and `closeflow-green.vercel.app` are verified project domains; Vercel configures an HTTP 308 redirect from the apex to `www`.
- Confirmed: no custom Vercel firewall config is active (`configured: false`); default firewall applies. Vercel SSO protects deployment URLs except custom domains; Trusted IP and password protection are disabled.
- Not confirmed: public production TLS/header/browser smoke (the available fetch tool could not reach the URLs), regional/legal approval for `iad1`, DDoS/WAF plan coverage, DNSSEC, production cron/log/alert delivery, deployment approvals and current build/scan evidence.
- No production setting or deployment was changed. These observations do not pass any blocking gate. Decision remains **NO-GO**.

## Update 2026-12-02 — DNSSEC audit

- Read-only public DNS checks found no `DS` answer for `closeflowapp.de` via `1.1.1.1` and `8.8.8.8`; the earlier direct `.de` authoritative lookup also returned no DS, and the IONOS child nameserver returned no DNSKEY.
- The domain uses IONOS standard nameservers. IONOS lists `.de` as DNSSEC-compatible, but requires DNS Pro or Domain Guard and disabled Secondary DNS. Those account prerequisites are not verified.
- DNSSEC remains open. No DNS setting was changed; enable only after account prerequisites are confirmed, then validate DS/DNSKEY/RRSIG and successful validation from independent resolvers. Decision remains **NO-GO**.

## Update 2026-12-03 — Supabase security advisor

- The read-only project check reports the Free plan and three findings: leaked-password protection disabled, 23 `SECURITY DEFINER` functions executable by `authenticated`, and a mutable `search_path` on `public.update_updated_at_column()`.
- A read-only catalog query confirmed all 29 public functions have a fixed `search_path`, no `PUBLIC`/anonymous execution, and no `CREATE` privilege for client roles on the schema. First-pass body review is complete for all 23 authenticated-callable functions and six service-role/trigger functions. Route, RLS, cron, and integration caller mapping plus runtime negative tests still need evidence; the advisor warning alone does not justify revoking app RPCs in bulk.
- The timestamp function body only assigns `NEW.updated_at := now()` and runs as invoker. An additive migration pins its `search_path`; its repository contract test and local PostgreSQL execution pass. Docker is now available for local verification. The migration has not been applied to production because earlier repository migrations remain outstanding.
- Supabase documents leaked-password protection as Pro-and-above. No plan change was ordered. The 23 callable `SECURITY DEFINER` functions need an individual grants/guard review; revoking them as a batch could break intended app RPCs. Release remains **NO-GO**.
- Migration reconciliation snapshot: 51 versions are recorded in the live project versus 67 migration files in the branch; no live-only versions, 16 branch migrations pending. All 67 migrations passed in order in a separate local database. Apply and verify the 16 pending migrations in order as one reviewed release sequence, not out of order. Migration `20261203130000` revokes the unused onboarding workspace RPC, `20261203140000` restricts import-lock RPCs to write roles, `20261203150000` revokes two unused task-only lead RPCs, and `20261203160000` caps workspace files at 4 MiB; production remains unchanged.
- The direct production function definition for `create_workspace_invite_with_limit` has a manager-role check but no AAL2/session check; `create_organization_invite` also remains executable by `authenticated` without AAL2. No live AAL1 probe was attempted. Local transactional tests pass: AAL1 direct invite denied, active AAL2 allowed, and the legacy organization RPC denied after the branch migration. These fixes remain pending in Production until the ordered migration release.

## Update 2026-12-03 — Vercel branch smoke

- Commit `093b8897` built as a `READY` branch Preview (`target: null`, region `iad1`). `/login` returned 200; `/api/admin/overview` and `/api/me/security-status` returned 401 without a session.
- `/login` and the tested API responses included CSP, HSTS, `nosniff`, frame denial, and API `private, no-store` cache control. `/api/health` returned 503/degraded with database `ok` and configuration `fail` because Preview variables are incomplete.
- GET-only checks; no user or database writes and no Production changes. This does not close the logged-in browser, Production CDN/header, or DAST gates.

## Update 2026-12-03 — latest branch Preview

- Commit `b32de0df` (`Revoke unused task-only lead RPCs`) is `READY` as a branch Preview (`target: null`, region `iad1`); the Vercel check is successful. GitHub Actions reports no push workflow run for this commit.
- Authenticated Preview fetches returned `/login` 200 and unauthenticated `/api/me/security-status` and `/api/admin/overview` 401. Responses included CSP, HSTS, `nosniff`, frame denial, and `private, no-store` on API responses.
- `/api/health` remains 503/degraded (`database: ok`, `config: fail`) because Preview configuration is incomplete. GET-only; no login, mutation, or Production change. Logged-in browser, DAST, and Production CDN checks remain open.

## Update 2026-12-03 — scheduled cron authorization

- The contract test now asserts that the four scheduled paths in `vercel.json` match the four cron handlers whose `CRON_SECRET` guards and timing-safe comparisons are checked.
- On the READY Preview for commit `fa10bffd`, all four cron GET endpoints returned 401 without authorization and `Cache-Control: private, no-store`; no job ran. Local cron/health contracts passed 2/2.
- This verifies unauthorized rejection only. Authenticated delivery, secret configuration/rotation, successful cron execution, alerts, and Production settings remain open; GitHub Actions reported no push workflow run.

## Update 2026-12-02 — Local DAST image pull

- Retried the pinned ZAP 2.17.1 image pull to run the passive scan locally. Docker reported the bulk of its layers as already present, then made no further progress for more than two minutes; the pull was canceled before any scanner container started.
- No scan report was produced, and no application or production data was changed. Control 06.07 remains open pending a successful scan and report triage; the first remote CI scan also requires a PR or push to `main`.

## Update 2026-12-02 — Local release and security checks

- Passed: `npm run lint:tenancy` after allowlisting the self-only membership lookup in `/api/me/security-status`; the lookup is restricted to the authenticated `user.id` and only feeds that user's MFA gate.
- Passed after the dependency fix: `npm run lint` in the Node 24 Linux container with 0 errors and 126 warnings. Two newly introduced unused-variable warnings were removed before the run; the remaining warnings are existing project warnings and are not counted as resolved.
- Passed: `tsc --noEmit`.
- Passed: 14/14 selected security contracts using `node --test --test-isolation=none` (API auth/cache, calendar and abuse limits, cron authentication/failure handling, MFA recovery, RLS grants, storage/realtime, GitHub Actions pinning). This mode avoids the Windows worker-spawn `EPERM` seen with default Node test isolation.
- Passed: `npm run verify:release` after a read-only network-enabled build retry fetched the existing Manrope and Space Grotesk font assets from `fonts.googleapis.com`; the tenancy guard, optimized production build, TypeScript build phase, and 109 generated pages all completed. This proves the current local source builds; it does not prove that these changes are deployed to Vercel.
- Re-run after the `cross-spawn` lockfile fix: `npm run verify:release` passed in the Node 24 Linux container with the repository mounted read-only and isolated build output; tenancy guard, optimized Next.js build, TypeScript check, and 109 static pages passed.
- Passed after package-lock update: all 52 Unit/Security scripts from `.github/workflows/ci.yml` in the official Node 24 Linux container with normal test worker isolation. The first Windows run could not spawn Node test workers (`EPERM`) and did not execute those tests; the Linux run passed all 52.
- Passed: full `npm audit` after upgrading transitive development dependency `cross-spawn` from 7.0.6 to 7.1.2 (0 vulnerabilities); the CI production dependency audit (`--omit=dev --audit-level=high`) also reports 0 vulnerabilities. License check passed for 88 production packages, and CycloneDX SBOM generation produced 82 components.
- Passed locally on loopback: roles/workspace (14), MFA/privileged migrations (7), RLS cross-tenant matrix (20 workspace tables), RLS leak check (33/33 fixture tables; 35/35 meaningful table checks), Stripe webhook (10), Stripe route authorization (15), MFA recovery (3), Cron auth (8 unauthorized requests), account deletion RPC (3), onboarding/account deletion (15), duplicate lead RPC (5), legacy API ACL (40 grants), lead import/export (13), customer import concurrency (4), and import limits (5). The tests used synthetic `.invalid` accounts; transacted RLS checks rolled back and HTTP fixture scripts clean up. No remote DB was used.
- Remaining: production/staging negative RLS, real provider/webhook delivery, legal/privacy approvals, production backup/restore, external DAST/pentest, and monitoring window. No production change or live payment was made.
- Decision remains **NO-GO**: the local build and local test gates now pass; target-system integration, provider and privacy evidence, restore proof, independent DAST/pentest, the observation window, and formal release sign-off remain open.

## Update 2026-12-02 — Stripe provider check

- The connected Stripe account list contains one `CloseFlow` account and it is test mode (`livemode: false`). Per user direction, Stripe Live setup is deferred until the company exists; no live account or credentials are expected before then.
- A read-only list of classic webhook endpoints in that test account returned 0 endpoints; the V2 event-destination list also returned 0.
- No Stripe mutations, test payments, or live requests were made. Production webhook, live keys/prices, event delivery/replay, and payment/refund smoke remain unverified and block commercial billing/go-live; they are intentionally deferred until company formation. The current NO-GO also has independent security, privacy, provider, restore, monitoring, and sign-off blockers.

## Gate Status Definitions

- GO: All blocking checks pass.
- CONDITIONAL GO: Non-blocking issues exist with approved owner and due date.
- NO-GO: Any blocking gate fails.

## Blocking Gates

1. Build and tenancy integrity
- Command: `npm run verify:release`
- Pass criteria: exit code `0`
- Failure impact: NO-GO

2. Cross-tenant negative suite
- Command: `npm run test:cross-tenant:suite`
- Pass criteria: all negative tests pass for isolation checks
- Failure impact: NO-GO

3. Supabase schema health
- Command: run `supabase/schema-health-check.sql` in target environment
- Pass criteria: no missing required table/column/policy/function, RLS enabled for required tables
- Failure impact: NO-GO

4. Core smoke test
- Scope: lead lifecycle, task lifecycle, calendar lifecycle, pipeline drag/drop
- Pass criteria: all core flows complete without data regressions
- Failure impact: NO-GO

## Non-Blocking Gates

1. Monitoring noise
- Scope: no sustained P2/P3 spikes after smoke run
- Pass criteria: stable error volume and no unknown critical signatures
- Failure impact: CONDITIONAL GO

2. UX polish items
- Scope: minor copy/alignment/spacing issues
- Pass criteria: issues tracked with owner and ETA
- Failure impact: CONDITIONAL GO

## Decision Table

- All blocking gates pass + non-blocking acceptable -> GO
- All blocking gates pass + non-blocking open with owner/ETA -> CONDITIONAL GO
- Any blocking gate fails -> NO-GO

## Release Sign-Off Record

Current decision record (2026-10-28):

- Release version: closeflow@0.1.0; latest Production health version `3e5a97b` (race-safe lead duplicates, invite and workspace-management RLS hardening, viewer read-only UI, stale-workspace fallback)
- Date/time: 2026-10-28
- Environment: local stack, one Preview deployment and Production (marked throwaway fixtures only). Latest Production deployment `closeflow-30ako5mit-jhanderschs-projects.vercel.app` is Ready and aliased to `https://www.closeflowapp.de`; health reports version `3e5a97b`, database/config OK. Monitoring window restarted 2026-10-28 ca. 09:53 CET after this deployment.
- Incident channel: pending assignment
- Commander: pending assignment
- Engineering approver: pending assignment
- Product approver: pending assignment
- Result: **NO-GO** (historical decision from 2026-10-28; production smoke passed, while its observation window and sign-off remained open. Stripe Live is separately deferred until company formation.)
- Notes:
	- Passed 2026-10-28: `npm run verify:release`; extended live app smoke against `www.closeflowapp.de` (ALL PASS, including B17 post-delete and cross-workspace file isolation; fixture cleanup 0 users/0 workspaces); health endpoint reports version `3e5a97b`, database/config OK; immediate 1-hour monitoring snapshot reports zero errors/test leftovers and reachable DB (not the final 24–48-hour observation).
	- Previously passed 2026-10-27/28: `npm run test:ai-cost` (16/16); `npm run test:ai-routes` (6/6); `npm run test:workflow-automations` (3/3); `npm run test:local-lead-duplicates` (5/5); `npm run test:local-import-export` (12/12); `npm run test:local-permissions` (13/13); preview smoke (12/12); schema-health check (0 problems); browser UI run on Production for permissions, workspace switching, mobile, tasks, calendar and invitations.
	- Fixed: invite privilege escalation (20261027020000); workspace management RLS (20261027030000); race-safe duplicate protection (migration 10); viewer read-only UI; stale workspace fallback; mixed locale and language.
	- Done: duplicate migration and app code deployed; preview smoke passed. The file-upload cache-control change and health version field were deployed from the local working tree for this smoke retest; the reported version is the current Git HEAD, not a clean-commit attestation.
	- Commercial billing gate (deferred): Stripe Live configuration/payment is intentionally postponed until company formation. Before enabling paid plans, add live keys and price IDs, configure and verify the live webhook, approve a test amount and refund procedure, and smoke-test event delivery/replay. Real paid provider calls are evidenced only for /api/ai/email-generator; the other AI routes are covered by the static contract test.
	- Blocking: observe 24–48 hours after the latest deployment (restarted 2026-10-28 ca. 09:53 CET; run `npm run monitor:snapshot -- 24` and `-- 48`; next cron run in this window is 2026-10-29 06:00 UTC) and capture the final sign-off.
	- Non-blocking, owner only: platform `/admin` check with a platform-admin account, Safari and real devices, OAuth/PKCE and mail deliverability across more providers, weekly backup calendar entry, Vercel bypass secret rotation, Backup/PITR and alerting (Supabase plan).

## Update 2026-11-01 (local gates after Azure OpenAI migration)

- Code: all AI routes migrated to Azure OpenAI (`gpt-4.1-mini`, Global Standard, resource in Germany West Central); no OpenAI fallback; German AI output follows fixed terminology and pipeline stage rules; privacy policy section 6 added; i18n module restored.
- Passed locally: `npm run verify:release`; `test:ai-cost` (16/16), `test:ai-routes` (7/7), `test:csv`, `test:feedback-token`, `test:usage-quota`, `test:workspace-auth`, `test:workflow-automations`, `test:workspace-capacity`.
- Passed: `npm run test:cross-tenant:suite` (7/7 isolation checks; local app against Production with marked fixtures, cleaned up, monitoring shows 0 leftover test users).
- Production: health OK, `monitor:snapshot -- 1` reports no findings; manual live test of the AI routes OK (owner, 2026-11-01).
- Open: monitoring window (`-- 24` on 2026-11-02 21:00, `-- 48` on 2026-11-03 21:00), Stripe Live and legal page details (blocked until the company exists), Azure price check against the official page, sign-off.
- Done 2026-11-01: Azure prices verified against the official Azure Retail Prices API (Germany West Central, gpt-4.1-mini Global Standard: 0.40 USD input / 1.60 USD output per 1M tokens; matches the configured values). Data Zone would be 0.44 / 1.76 USD per 1M tokens.
- Done 2026-11-01: Azure budget `closeflow-monatlich` (20 EUR/month, email alerts at 50% and 100%, owner-configured; alerts only, no spending cap).
- Done 2026-11-01: Google integration (Gmail send, Calendar create and manual import) built and live-tested by the owner in Production (mail arrived via Gmail, calendar import worked). Slack was built and removed again. Setup in `docs/integrations-setup.md`. Pushes on this day restarted the monitoring window. Privacy policy still needs a Google section (legal, after company formation); Google app verification is needed for users beyond the 100 unverified-user limit.
- Done 2026-11-01: Maintenance mode (`MAINTENANCE_MODE`, `docs/maintenance-mode.md`) enabled in Production; all pages and `/api/**` return 503 except `/api/health`, `/api/cron/*` and the Stripe webhook.
- Done 2026-11-03: Monitoring window closed without findings. `monitor:snapshot -- 24` (2026-11-02) and `-- 48` (2026-11-03): health 200, 0 error events, database reachable, 0 leftover test users. The only warning (`/login` 503) is the intended maintenance mode. Note: no real user traffic during the window (app locked), so it shows idle stability only. Overall status stays NO-GO (company formation, legal texts, Stripe Live, Google verification).

- Done 2026-11-05: Notifications and automations. Unit tests `test:workflow-automations` (5/5) and new `npm run test:automations-e2e` (local app against Production Supabase, marked fixtures, cleaned up) pass: `lead.created` creates a task and notification, `lead.stage.contacted` notifies, `lead.status.update` sets the status with a timeline entry and no loop, `task.overdue` notifies, repeated loads do not duplicate. Browser check: sidebar counter shows unseen items and resets after opening Notifications, also after reload. Privacy policy section 7 covers email notifications. NOT verified: Vercel cron runs and delivery from the own sender domain. Done 2026-11-05: email delivery verified locally (cron `/api/cron/notifications` with consent: 1 email sent via Resend from `onboarding@resend.dev`, arrived in the inbox; second run sent 0, no duplicate; request without secret returns 401; consent and test data restored afterwards). Still needs the maintenance mode lifted or a Preview deployment: Vercel cron execution, `EMAIL_FROM` with a verified domain.

- Done 2026-11-05: Security hardening. Security review found one issue (platform admin by unconfirmed email), fixed in `src/lib/platformAdmin.ts` (confirmed email required, MFA kept). Security headers (HSTS, nosniff, frame-ancestors, referrer, permissions) in `next.config.ts`; `npm audit` for production dependencies: 0 (zod fixed; 8 moderate remain in dev tooling only); Dependabot configured; rate limits added for recovery-code verification and error reports; unused `/api/debug-auth` removed; request body limit (1 MB, 413) in `src/proxy.ts` with `test:input-limits` (3/3); email templates escape user text, no user-controlled `dangerouslySetInnerHTML`. Incident plan: `docs/incident-plan.md`. Open: full `script-src` CSP (needs nonces and browser tests), per-field length limits in the database (needs migration approval), header check on the deployed app (after maintenance mode), owner tasks (2FA on all portals, GitHub secret scanning, Supabase "Confirm email", - Done 2026-11-05: Audit trail. `src/lib/auditLog.ts` writes append-only entries to `audit_logs` (service role; no update/delete policy; credential-like keys dropped, strings capped) for role changes, member removal, invite created/revoked/accepted, lead/customer exports, automation create/update/delete, plan changes and Google disconnect. Read access: `GET /api/audit-logs` (owner/admin only), shown under Settings > Monitoring. Unit test `tests/audit-log.test.mjs`. NOT verified against the live database in a browser. Limits: logins only in Supabase Auth logs, platform-admin actions have no workspace and are not logged, logs are removed with the workspace.

- Done 2026-11-05: Error alerting. Daily Vercel cron `/api/cron/alerts` (07:30, Bearer `CRON_SECRET`) emails `CLOSEFLOW_ALERT_EMAIL` when `error.*` events in 24 h reach `CLOSEFLOW_ALERT_ERROR_THRESHOLD` (default 25); mail has counts only. Spike logic unit-tested (`test:alerting`, 3/3). Uptime alerts already come from the 15-minute GitHub health check. NOT verified: cron run on Vercel and email delivery (needs both env vars set in Vercel). Failed logins are not alerted by the app; use the Supabase Auth logs.## Remaining Steps to Move NO-GO -> GO

- Done 2026-11-05: CSRF and SSRF review. SSRF: all server-side outbound requests go to fixed hosts (Google APIs, Resend, own origin for the demo seed); redirects use fixed paths; no server route fetches user-supplied URLs. The earlier browser-side avatar preview was removed in the 2026-11-06 repository change; profile APIs now reject non-empty avatar URLs and do not return stored values (DF-10). Production deployment and browser-network verification are still pending. CSRF: Google OAuth state is signed and bound to the user; new cross-site write check in `src/proxy.ts` (`src/lib/csrf.ts`: `Sec-Fetch-Site: cross-site` or foreign `Origin` on POST/PUT/PATCH/DELETE to `/api` returns 403; bearer calls, Stripe webhook and cron exempt). `test:csrf` (3/3); checked locally with curl (cross-site 403, same-origin reaches auth 401). NOT browser-tested with the full UI flow.
- Checked 2026-11-05 against production (maintenance mode, 503): HSTS (2 years, includeSubDomains), nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, restrictive CSP (frame-ancestors/base-uri/object-src) present; HTTP redirects 308 to HTTPS; `/api/cron/alerts` without bearer returns 401. Not yet checked: full app headers behind maintenance, cron execution on Vercel, email delivery, DAST.- Done 2026-11-06: CI workflow `.github/workflows/ci.yml` (typecheck, tenancy guard, 13 unit suites, `npm audit`, license check `scripts/check-licenses.mjs`, CycloneDX SBOM artifact). Checked locally; first GitHub run still to be confirmed. Documents added: `security-policy.md`, `disaster-recovery.md` (RPO up to 7 days, RTO about 4 h, estimates), `risk-register.md`. Open: audit-log retention, timed restore test, add "CI" as required check.
- Done 2026-11-05: static RLS/function audit of all 41 migrations (second ChatGPT handbook saved as `docs/security-audit-handbook.md`, its suggested next step). All 32 tables have RLS enabled. Six tables have no policy and are therefore closed to normal users (`lead_memory`, `lead_scores`, `team_members`, `rate_limit_buckets`, `user_integrations`, `workspace_import_locks`); only `lead_scores` is touched by user-client code (insert in `ai/lead-score`, silently fails, table is never read, harmless). All 25 `SECURITY DEFINER` functions set `search_path`. `delete_account_data` and `check_rate_limit` are `service_role` only; RPCs granted to `authenticated` enforce `auth.uid()` and workspace checks. FINDING: `soft_delete_task`, `soft_delete_lead_dependents`, `restore_lead_dependents`, `soft_delete_lead_tasks`, `restore_lead_tasks` checked membership only, so a read-only viewer could soft-delete or restore tasks via RPC, bypassing the viewer RLS. Fix written as `supabase/migrations/20261105200000_viewer_read_only_rpcs.sql` (switches to `can_write_workspace`). NOT applied to production and NOT yet tested: no local database available (Docker not running); needs a viewer RPC test case in `tests/rls-cross-tenant-matrix.mjs` and explicit approval before applying.
- Done 2026-11-05: Viewer-RPC fix verified locally (Docker Supabase, all migrations via supabase/local-test/apply-local.mjs). tests/rls-cross-tenant-matrix.mjs now has 5 RPC checks: on the old functions 4/5 FAIL (gap proven), with migration 20261105200000 all 5 PASS. NOT yet applied to production (needs explicit approval).
- Done 2026-11-05: migration 20261105200000 APPLIED to production (transaction; pg_proc check: all 5 RPCs now use can_write_workspace). Rolled-back RLS matrix on production: only pre-existing FAIL is lead_automations insert-into-B no-op (to investigate); viewer RPC checks are skipped there because the generic task seed is blocked, so production proof is the function-definition check plus the local 5/5 PASS.
- Done 2026-11-05: lead_automations finding analysed: prod-only table (no migration), insert policy checked lead owner but not workspace_id. Migration 20261105210000_lead_automations_workspace_guard.sql written; local matrix all PASS (insert into B now blocked, 42501). APPLIED to production; rolled-back prod matrix now has 0 FAIL.
- Done 2026-11-05: handbook parts 2/4/5 reviewed against code. All 72 API routes enforce auth (session, Bearer CRON_SECRET, Stripe signature, or signed feedback token); no server secrets or admin clients in client files; the only dangerouslySetInnerHTML is a static theme script. FINDING fixed: login/onboarding
- Done 2026-11-05: handbook part 7 (Google/Resend) reviewed. Google tokens: AES-256-GCM with random IV, table user_integrations service-role only, OAuth state HMAC + user binding + 10 min TTL, disconnect revokes then deletes + audit event; Resend: JSON API, escapeHtml in templates. FINDING fixed: account deletion removed the token rows but did not revoke the Google refresh token (grant stayed in the user's Google account); src/app/api/profile/delete/route.ts now revokes after a successful cleanup. Updated 2026-12-10: code supports separate `INTEGRATIONS_STATE_HMAC_KEY`; Production still falls back to `INTEGRATIONS_ENCRYPTION_KEY` because provisioning the Vercel Production Secret requires an explicit approval after automatic review rejected the transfer. No key rotation procedure; state replayable within 10 min for the same user. Not tested against live Google.
- Done 2026-11-05: strict nonce CSP implemented (src/lib/csp.ts, proxy.ts per-request nonce for pages, layout reads x-nonce, pages now dynamic). script-src 'self' 'nonce-…' 'strict-dynamic' without unsafe-inline/unsafe-eval; style-src keeps 'unsafe-inline' (React style attributes cannot carry nonces); img-src https:; connect-src self + Supabase (https/wss); API routes keep the static headers. Verified locally on a production build in real Edge (not the embedded browser, which ignores CSP): /, /login, /pricing, /datenschutz load with 0 violations, React hydrates, theme script runs, inline onerror handler and javascript: URL are blocked. tests/csp.test.mjs in test:csrf (CI). NOT verified: logged-in dashboard pages (no test login) and Vercel deployment. Switch CSP_REPORT_ONLY=1 sends the policy as Report-Only for the go-live rollout.
ext redirect accepted /\evil.com (open redirect); three duplicate sanitizers replaced by src/lib/safeRedirect.ts (origin + backslash + control-char checks), tests/safe-redirect.test.mjs (in test:csrf, run by CI). Not browser-tested.

- Done 2026-11-05: ChatGPT assessment saved (`docs/chatgpt-security-assessment.md`, checklist `docs/security-checklist-182.md`) and its code-checkable points verified. Google tokens: AES-256-GCM at rest, key rotation not documented. Stripe webhook: signature via `constructEvent`; all handlers only set state and ignore events older than `last_stripe_event_at`, no side effects, so replays are harmless (no event-id table needed). Service-role review: all uses are server-only; integration store, feedback (HMAC token plus rate limit), account deletion (AAL2 plus confirmation), admin routes (platform admin plus AAL2), onboarding (workspace created via RPC for the caller) and crons (bearer secret) checked, no missing tenant or authorization check found; fixed `profile/delete` returning raw database error text. Noted, not changed: feedback links never expire and use the service-role key as HMAC secret (rotating the key invalidates links). Prompt injection: no defence existed; `withAiInjectionGuard` in `src/lib/aiCost.ts` now prepends a system rule to every chat-completions request (all 14 AI routes use that client); `tests/ai-injection-guard.test.mjs` (3/3), `test:ai-cost` 19/19, `test:ai-routes` 7/7. This lowers but does not remove injection risk; no live-model red-team was done.
- Done 2026-11-05: local production build (`next build` + `next start`) probe. Security headers present on app pages; `X-Powered-By` removed (`poweredByHeader: false`). Unauthenticated API calls (leads, customers export, audit-logs, cron) return 401; cross-site POST 403; `.env`, `.git/config`, `package.json`, source maps return 404 and no `.map` files are shipped; unauthenticated `/dashboard` serves only a static shell without data or keys. Basic manual probes only, NOT a full DAST scan (ZAP) and NOT Vercel-hosted.- Done 2026-11-06: CI workflow `.github/workflows/ci.yml` (typecheck, tenancy guard, 13 unit suites, `npm audit`, license check `scripts/check-licenses.mjs`, CycloneDX SBOM artifact). Checked locally; first GitHub run still to be confirmed. Documents added: `security-policy.md`, `disaster-recovery.md` (RPO up to 7 days, RTO about 4 h, estimates), `risk-register.md`. Open: audit-log retention, timed restore test, add "CI" as required check.## Remaining Steps to Move NO-GO -> GO
1. DONE 2026-10-27: migrations applied to Production (direct exception, no staging clone; schema-health 0 problems).
2. DONE 2026-10-27: code deployed, Preview smoke and live app smoke pass.
3. DONE 2026-10-28: execute the extended release smoke test in Production, including B17 file deletion and cross-workspace isolation:
	- `docs/production-smoke-run-2026-08-04.md`
	- Result: ALL PASS after the latest deployment; marked fixtures cleaned (0 users/0 workspaces). B17 failure before deployment was retested successfully after cache-control was deployed.
4. Configure and verify Stripe Live only after the owner confirms the live amount and refund procedure; capture webhook delivery evidence.
5. Observe a 24–48-hour monitoring window with no unresolved P0/P1 signatures.
6. Fill commander/approver fields and change the result to `GO` only when every blocking gate is evidenced.

## Manual Evidence Artifacts

- Schema health SQL output (screenshot/log)
- Completed smoke protocol: `docs/production-smoke-run-2026-08-04.md`
- Monitoring window summary (P0/P1 count, API error rate, auth/db anomalies)

## GO Promotion Rule

Promote `Result` from `CONDITIONAL GO` to `GO` only when all are true:
- Schema health: PASS
- Production smoke protocol: PASS
- Monitoring window: PASS

Keep `CONDITIONAL GO` if any required evidence artifact is missing.

- Done 2026-11-12: Supabase live function-grant hardening. Exact signatures for `can_write_workspace(uuid)`, `create_onboarding_workspace(text, text, text, text)`, `is_workspace_manager(uuid)`, `is_workspace_member(uuid)` and `update_updated_at_column()` were identified. `public`/`anon` execution was revoked, `authenticated` execution was retained, and a follow-up live query returned no `anon` rows for these functions. Negative authenticated/anonymous RPC tests and the remaining provider/release gates are still open.
- Done 2026-11-12: Supabase Realtime geprüft. Die Live-Publication `supabase_realtime` enthält 0 Tabellen; im Repository gibt es keine Nutzung von `supabase.channel()` oder `postgres_changes`. Realtime bleibt damit bewusst deaktiviert und wird nicht ohne fachliche Anforderung aktiviert.
- Done 2026-11-12/13: hCaptcha-Integration implementiert und lokal browserseitig verifiziert. Die Login-Seite übergibt CAPTCHA-Tokens bei Login, Registrierung, Magic Link und Passwort-Reset; bei fehlender öffentlicher Sitekey-Konfiguration wird fail-closed abgebrochen. Der private Secret-Wert wird nicht in der Anwendung verwendet. Lokaler Test: CAPTCHA gelöst, Login akzeptiert, Dashboard geladen. Produktions-Sitekey/Deployment und Produktionsbrowser-Test bleiben wegen des deaktivierten Deployments offen.
- Done 2026-11-15: Lokale Supabase-/Auth-Trennung verifiziert (App und Auth auf Loopback, lokale Schlüssel, `CLOSEFLOW_LOCAL_DB=1`; Auth-Health HTTP 200). Synthetische `.invalid`-Registrierung mit manuell gelöstem hCaptcha lieferte eine lokale Session und führte zum Onboarding. Am 2026-11-17 wurde mit lokal aktivierter hCaptcha-Test-Konfiguration ein ungültiger Token als HTTP 400/`invalid-input-response` abgewiesen und ein gültiger Test-Token als HTTP 200 bestätigt; der Test erzeugte eine lokale Recovery-Mail. Die Test-Konfiguration wurde danach wieder deaktiviert. Magic-Link- und Reset-Mailzustellung wurden lokal mit manuell gelöstem hCaptcha getestet. Neue Contract-Suite: `npm run test:hcaptcha-auth-contract` (3/3).
- Done 2026-11-15: Aktueller `public`-Restore-Test gegen lokale Supabase-Instanz bestanden. Transaktionaler Restore des unmittelbar vorher gesicherten Dumps: 33 Tabellen, 0 Zeilenabweichungen, Rechte 970/970 identisch, RLS 33/33 und 85 Policies. Temporärer Dump entfernt. Provider-Backup/PITR und ein frischer Produktions-Restore bleiben offen.
- Done 2026-11-15: Lokale Auth-/Profilprüfung deckte fehlende Schema-Abdeckung für `profiles.username` auf; die Profil-API erwartete außerdem eine nicht vorhandene `profiles.role`-Spalte. Die additive Migration `20261115182300_add_profile_username.sql` wurde ausschließlich lokal auf Loopback angewendet (die lokale Migrationshistorie existiert nicht; deshalb kein `migration up`). Die Profil-API liefert danach HTTP 200 und liest das optionale Rollenfeld aus `app_metadata`. Auth-/Profil-Contracts (7/7) und `npm run verify:release` bestehen. Passwort-Reset und Magic-Link wurden danach für das synthetische Konto `security-check-20261115@example.invalid` mit manuell gelöstem hCaptcha lokal ausgelöst. Mailpit fing jeweils eine Nachricht ab. Der Passwort-Reset setzte `auth.users.recovery_sent_at` und einen Recovery-Token. Am 2026-11-17 wurde ein neuer „Your CloseFlow sign-in link“ abgefangen und über den lokalen PKCE-Callback geöffnet; der Browser erreichte `/onboarding` mit aktiver lokaler Session. Serverseitige hCaptcha-Ablehnung wurde separat mit Test-Konfiguration nachgewiesen: ungültiger Token HTTP 400/`invalid-input-response`, gültiger Test-Token HTTP 200. Es wurde keine externe E-Mail versendet und die lokale Test-Konfiguration wurde wieder deaktiviert. Produktions- und Vercel-Umgebungen wurden nicht geändert.
- Point 4 2026-11-18: Read-only provider and operations review. Billing/Google OAuth integration, cron authentication, CSP/CSRF and integration crypto contracts pass 15/15. Existing evidence confirms Supabase eu-central-1, private Storage, private/local backup constraints, Resend verified closeflowapp.de domain, Google external OAuth app/2 web clients and Azure gpt-4.1-mini Global Standard. Live evidence remains open for Vercel runtime region/log retention, provider retention/DPA settings, Google scope verification, Resend live cron delivery, Stripe Live and Azure endpoint/abuse-monitoring/retention.
- Point 5 2026-11-18: Privacy and organization gate remains P0 open. src/app/datenschutz/page.tsx still contains the explicit placeholder warning and placeholder controller identity/address/privacy email; a real legal review and approved final texts are required. AVVs, a processing inventory, TOMs, retention/deletion rules and responsible persons also remain open. No legal details were inferred or published.
- Point 6 2026-11-18: The Next.js upgrade was validated in a separate worktree at commit abfbc6f3 and adopted into the main checkout. There, `npm run verify:release` passes on Next 16.4.6 and the tenancy guard passes. The local RLS matrix and leak check pass after applying migration 20261118120000_enforce_viewer_read_only_contract.sql. Production migration reconciliation was completed on 2026-11-19 (see Point 13); production negative RPC tests remain open. Local browser smoke partially passes: Pricing and Onboarding render, health is HTTP 200, unauthenticated API reads/writes return 401, and security headers are present. The current local test user has not completed onboarding, so dashboard data flows were not tested or modified; production browser smoke remains open.
- Point 7 2026-11-18: Final sign-off remains NO-GO. Blockers include placeholder privacy/legal text, unresolved provider/live evidence, production negative RPC/live browser evidence, as well as approved release sign-off roles and monitoring. Key rotation is intentionally deferred until this blocking work is complete.
- Point 8 2026-11-18: Main-checkout dependency manifests now resolve `next` and `eslint-config-next` to 16.4.6; `experimental.agentUpgrade: "security"` enables future security-upgrade reminders. Main-checkout `npm run verify:release` passes; `npm run lint` exits 0 with 127 warnings and no errors. `npm audit` reports 0 vulnerabilities after compatible TypeScript ESLint/minimatch updates. Production and Vercel were not changed.
- Point 9 2026-11-18: Local browser smoke on the Next 16.4.6 build: `/pricing` and the authenticated-but-not-yet-onboarded `/onboarding` form render; `/api/health` returns 200 with database/config OK; unauthenticated leads/customer exports and audit-log reads plus lead import, account delete and checkout writes return 401. Login response includes HSTS, nonce-based CSP, X-Frame-Options DENY, and no X-Powered-By header. No onboarding or business-data writes were made. Full authenticated dashboard smoke and any production browser test remain open.
- Point 10 2026-11-18: At that time, the authorized local synthetic dashboard fixture could not be completed because the Supabase containers were unhealthy and Docker Desktop failed to start its WSL engine. No fixture-state file was written, so a possible partial test Auth user could not then be verified. The local stack was later recovered; see Points 17 and 18 for current RLS, permissions, workspace-switching, onboarding and deletion test evidence. A full authenticated browser/UI smoke and confirmation of any partial fixture from that earlier attempt remain open. No production service was touched.
- Point 11 2026-11-18: hCaptcha login-mode transitions now clear the previous token and reset the widget in the transition handler rather than synchronously setting state from an effect. All mode changes use the same handler. `test:hcaptcha-auth-contract` passes 3/3; targeted ESLint reports 0 errors and only the pre-existing OAuth query-error state-effect warning; `npm run verify:release` passes with 105 generated pages.
- Point 12 2026-11-18: Static viewer-RLS contract coverage now includes the `customers`, `ai_conversations`, `revenue_events`, and `usage` policy splits, the authenticated-only usage RPC grant, and guards on all five SECURITY DEFINER task/lead RPCs; `test:supabase-function-grant-contract` passes 3/3. The RLS matrix now fails on unexpected RPC SQL errors instead of counting any error as a successful denial. Its database integration rerun remains blocked by Docker/WSL; no production or remote test was run.
- Point 13 2026-11-19: Reconciled the production Supabase migration ledger with live schema state. Seventeen migrations whose effects were already present were marked applied; the only missing migrations were `20261109220000_atomic_mfa_recovery_code_consume.sql` and `20261109222000_require_confirmed_email_for_workspace_invites.sql`, and both were applied with Supabase CLI after a dry-run showed exactly those two. The remote ledger now matches all 50 local migration files. Read-only catalog checks confirm the atomic recovery-code consume function and confirmed-email invite guard, with no anon execution grants; targeted MFA (2/2), invite (1/1), and grant/viewer contract tests (3/3) pass. The repository's `[db.migrations].enabled = false` setting was restored after the CLI operation. No production RLS matrix or live browser test was run; those remain open.
- Point 14 2026-11-21: GitHub Actions supply-chain hardening added. `actions/checkout`, `actions/setup-node`, `actions/upload-artifact`, and `github/codeql-action` are pinned to immutable commit SHAs in CI/CodeQL workflows. `test:github-actions-pinning-contract` verifies every `uses:` action in those workflows has a 40-character SHA. The test is included in the CI workflow. No provider, live deployment, or production database action was performed for this step.
- Point 15 2026-11-21: Localized the audit-log page for German users. Known event types, payload field labels, and stable role/format/plan values are translated while unknown event types, identifiers, and user-defined values are preserved. `test:audit-log-presentation` passes 3/3; targeted ESLint and `npx tsc --noEmit` pass. The original issue-list item is marked complete; no external or production system was changed.
- Point 16 2026-11-21: The operator approved a 12-month audit-log retention period. A read-only impact query found 0 expired production rows. Migration `20261121170000_audit_log_retention_12_months.sql` was applied; production catalog verification confirmed the index, execution grant for `service_role` only, and the migration ledger entry. A safe function probe with batch size 1 deleted 0 rows. The timing-safe authenticated daily cron route is capped at 20,000 deletions per run. Retention tests (5/5), cron auth contract (1/1), release build/typecheck, and targeted ESLint pass. The Vercel cron schedule will activate after the approved main deployment; first scheduled run and monitoring remain open.
- Point 17 2026-11-21: Local Docker/Supabase was recovered and `CLOSEFLOW_LOCAL_DB=1 npm run test:rls-matrix` plus `test:rls-leak` pass. The cross-tenant matrix seeded all 20 workspace tables; the leak check seeded all 31 applicable foreign-tenant tables and confirmed meaningful data in all 33 public tables. The `user_integrations` fixture now uses an allowed provider, and the leak check fails if any applicable table cannot be seeded. All fixtures were in rolled-back transactions; no remote or production database was accessed.
- Point 18 2026-11-21: The recovered local DB was behind on two existing workspace-security migrations; the legacy policies and invite RPC were confirmed read-only before applying `20261027030000_harden_workspace_management_rls.sql` and `20261027020000_restrict_privileged_workspace_invites.sql` locally in transactions. The first loopback permissions run exposed those stale policies; after migration reconciliation, `test:local-permissions` passes all 13 checks, including owner-only workspace changes, invite-role limits, direct membership-write denial and workspace switching. `test:local-onboarding-delete` (15), `test:local-lead-duplicates` (5), `test:local-delete-rpc` (3), and `test:local-legacy-invite` (10) also pass. Synthetic test users/workspaces were cleaned up. No production DB or provider was accessed; browser UI and production negative-RLS checks remain open.
- Point 19 2026-11-21: Authenticated local browser smoke on loopback. `/dashboard` rendered the synthetic user's session and dashboard metrics. `/leads` initially remained in a session-loading state and API calls returned 401; subsequent `/api/profile` returned 200, and using the page's Retry control loaded the marked synthetic lead and its metrics. This is a successful local UI/data-flow check with a transient initial auth failure noted, not a clean first-load result. The exact marked user, workspace and lead were deleted in a local transaction and their absence verified. No production system, external mail or provider was accessed; production browser and release gates remain open / NO-GO.
- Point 20 2026-11-21: API responses now receive `Cache-Control: private, no-store` through the Next.js header configuration, while public pages and static assets are unchanged. The existing CI API-surface contract asserts this policy. Next.js 16 Route Handlers are not cached by default; this adds explicit browser/CDN cache protection for sensitive and authenticated API responses. The successful production build was started locally against Loopback Supabase; `/api/profile` returned 401 and `/api/health` returned 200, both with the expected cache header. The configured production CDN's deployed response headers still require post-deployment verification; no production deployment or request was made.

## Final Production Approval Block

- Production approved: YYYY-MM-DD
- Approved by: <name>
- Commander: <name>
- Incident channel: <channel>
