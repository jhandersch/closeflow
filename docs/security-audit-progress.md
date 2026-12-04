# Fortschritt: ChatGPT-Sicherheitsumsetzungshandbuch

## Zentrale Logquellen – 2026-12-05

Read-only-Abfrage der Supabase Unified Logs zeigt die Quellen `auth_logs`, `edge_logs` und `postgres_logs` im selben Supabase-Logstream. Die Anfrage lieferte nur `distinct source`; keine Logzeilen mit möglichen Nutzerdaten wurden abgerufen. Für Vercel `closeflow` ist kein Log Drain eingerichtet. Eine aggregierte Abfrage der letzten 45 Minuten nach Loglevel ergab keine Produktions-Runtime-Einträge; diese Stichprobe belegt weder Vollständigkeit noch Verfügbarkeit. Der Connector weist darauf hin, dass Hobby Runtime Logs nur eine Stunde aufbewahrt.

Vercel dokumentiert Log Drains für die Weiterleitung an externe Endpunkte ([Vercel Log Drains](https://vercel.com/docs/drains)); es gibt hier aber keinen ausgewählten/vertraglich freigegebenen Zielanbieter. Vor einer Aktivierung müssen Datenfelder/Secret- und PII-Filter, EU-Verarbeitung, Rollen/Zugriff, Aufbewahrung, Löschfristen, Alarmzustellung und Kosten geklärt sein. Der bestehende Trail und Providerlogs bleiben bis dahin getrennte Systeme. 07.01 bleibt **Teilweise**; kein externer Logexport wurde eingerichtet.

## Audit-Log-Grants – 2026-12-05

Read-only-Produktionsabfragen zu `public.audit_logs` bestätigen aktivierte RLS mit `audit_logs_member_select` und `audit_logs_manager_insert`, aber ohne UPDATE-/DELETE-Policy. `information_schema.role_table_grants` zeigt trotzdem alle Tabellenrechte einschließlich UPDATE, DELETE und TRUNCATE für `anon` und `authenticated`; RLS blockiert diese Operationen derzeit, die Grants sind aber unnötig breit. `service_role` hat ebenfalls alle Rechte; die 12-Monats-Purge-Funktion ist separat auf service-role-EXECUTE beschränkt. Keine Produktionsdaten wurden geändert. Migration `20261204232738_restrict_audit_log_table_privileges.sql` wurde mit dem vorgeschriebenen Supabase-CLI-Generator erzeugt: sie entzieht `PUBLIC`, `anon`, `authenticated` und `service_role` die bisherigen Tabellenrechte und gewährt danach ausschließlich SELECT/INSERT an `authenticated` und `service_role`. Ein lokaler transaktionaler Integrationstest bestätigt nach Anwendung der Migration fehlende Rechte für anon sowie UPDATE/DELETE/TRUNCATE-Sperren für beide Rollen; authenticated kann unter der bestehenden AAL2-Manager-Policy anhängen/lesen, service_role kann anhängen und die separate Retention-Funktion bleibt nur service_role ausführbar. `test:local-privileged-security-migrations` besteht 15/15, der Grants-Contract 11/11. Die Migration ist noch nicht auf Production angewandt. Externer WORM-Export und Alarm bei Loglücken fehlen; 07.02 bleibt **Teilweise**.

## Login-/Logout-Protokollierung – 2026-12-05

Die bisherige Policy verließ sich für Login auf providerinterne Supabase-Auth-Logs und hatte keinen app-eigenen Logout-Eintrag. Der neue Endpoint `/api/security/session-events` verifiziert den Bearer-Token über `getRouteUser`, leitet `actor_user_id` ausschließlich aus der verifizierten Identität ab, begrenzt Aufrufe und nimmt nur `auth.login.succeeded` oder `auth.logout.requested` an. Passwort-/MFA-Anmeldung wird nach erfolgreicher Authentisierung protokolliert; OAuth-/E-Mail-Callbacks protokollieren nach Code-/OTP-Verifikation (Recovery-Callbacks sind ausgeschlossen). Alle App-Sign-out-Stellen schreiben vor dem Sign-out einen best-effort Logout-Antrag. Es werden keine E-Mail, IP, User-Agent- oder Tokenwerte in `security_events` gespeichert. Migration `20261204234125_audit_auth_session_events.sql` erweitert die Event-Constraint. Lokal bestanden der Session-Event-Contract 2/2, die transaktionale Rollen-/Constraint-Suite 16/16, die Session-/MFA-Verträge 7/7, TypeScript und gezieltes ESLint (0 Fehler; 15 vorhandene Warnungen in betroffenen Bestandsdateien). Remote CI [#79](https://github.com/jhandersch/closeflow/actions/runs/47450055658) sowie CodeQL [#87](https://github.com/jhandersch/closeflow/actions/runs/47450055791) bestanden auf `395b16fd`; CI schloss Production-Build, volle Test-/Security-Suite, Audit, Lizenzcheck, SBOM, Crawler-Smoke und passiven ZAP ein. Snyk und Vercel sind erfolgreich. Produktionsmigration ist nicht angewandt. Der Logout-Antrag beweist nicht den Providerabschluss; fehlgeschlagene Loginversuche, `security_events`-Retention und Alarmierung bleiben provider-/betriebsseitig offen. 07.03 bleibt **Teilweise**.

## Überwachung fehlgeschlagener Anmeldungen – 2026-12-05

Die Supabase Unified Logs-Abfrage lief read-only über genau 24 Stunden (`auth_logs`) und gab ausschließlich nach Komponente, HTTP-Methode/Pfad, Status und Level aggregierte Zähler zurück; sie enthielt einen `GET /`-Eintrag mit HTTP 200 und keine Login-/Fehlversuch-Ereignisse. Das ist eine leere Stichprobe, kein Nachweis, dass Loginfehler nicht auftreten oder vollständig protokolliert werden. Der Stream stellt zusätzlich identifier-/IP-Felder bereit; Rohzeilen werden deshalb für diesen Nachweis nicht exportiert. Es ist kein Schwellenwertalarm an Betreiber oder ein SIEM belegt. Ein belastbarer Auth-Event-/Alertnachweis und getestete Zustellung bleiben offen; 07.04 bleibt **Teilweise**.

## Redaction von Providerfehlern – 2026-12-05

`src/lib/email.ts` gab die vollständige Resend-Fehlerantwort für Workspace-Einladungen aus und warf anschließend deren Providertext weiter. Alle drei E-Mail-Pfade protokollieren jetzt nur noch feste Eventlabels und ersetzen rohe Fehler mit einer generischen Exception, auch wenn der SDK-Aufruf selbst rejected wird. Die Workspace-Invite-Route protokolliert Mail-/Cleanup-Fehlerobjekte ebenfalls nicht mehr. `security-error-contract` besteht lokal 2/2 mit `node --test-isolation=none --test ...` (der Windows-Runner-Aufruf ohne `--test-isolation=none` scheitert in der Sandbox an `spawn EPERM`); `npx tsc --noEmit` und gezieltes ESLint für geänderte Dateien bestanden. Weitere Konsolenpfade, Client-Stack/User-Agent-Details und Providerlogs bleiben im Scope; 07.13 bleibt **Teilweise**.

## Datei-Upload-Request-Grenze – 2026-12-03

Der Route-Handler `/api/files` puffert den Request nun vor dem Multipart-Parsing begrenzt: maximal 4,5 MiB Gesamtbody, geprüft gegen `Content-Length` und zusätzlich während des tatsächlichen Stream-Lesens. Der Parser akzeptiert genau eine Datei und höchstens eine Workspace-ID; unaufgeforderte/duplizierte Felder werden verworfen. Eine serverseitige Allowlist akzeptiert PDF, PNG, JPEG und UTF-8-TXT, prüft Endung plus Dateisignatur bzw. Textkodierung und ignoriert den Browser-MIME-Typ. Auch vorhandene Storage-MIME-Metadaten werden beim Download verworfen; Dateien werden stets als `application/octet-stream` mit `attachment`, `nosniff` und `private, no-store` ausgeliefert. Die bestehende 4-MiB-Dateigrenze und Mitglieder-/Viewer-Rechte bleiben bestehen. Die Dateiauswahl zeigt die freigegebenen Formate.

Verifiziert: `npm run test:input-limits` (5/5), `npm run test:workspace-file-policy` (2/2), `tests/export-file-security-contract.test.mjs` (1/1), GitHub-Actions-Contracts (6/6), `npx tsc --noEmit` und `git diff --check`. GitHub-CI [47422445520](https://github.com/jhandersch/closeflow/actions/runs/47422445520) und CodeQL 47422445441 bestanden auf Commit `7a4b219e4474734ee3e8a214996c4e0b45448a8a`: Production-Build, komplette Unit-/Security-Suite, Audit, Lizenzcheck, SBOM und ZAP. ZAP meldet 0 FAIL/64 PASS/4 Warnungskategorien. Snyk und Vercel stehen auf `success`. Der normale Windows-`verify:release`-Build scheiterte separat beim Next.js TypeScript-Workerstart mit Sandbox-`spawn EPERM`; der isolierte Node-24-Container konnte `npm ci` wegen `UNABLE_TO_VERIFY_LEAF_SIGNATURE` nicht beenden; TLS-Validierung wurde nicht abgeschwächt. Malware-Scanning, Cross-Tenant-/Rollen-Live-Negativtests und Storage-Backup bleiben offen; keine Produktionsmigration oder Produktionsänderung wurde vorgenommen.

## Vollständigkeit der SBOM-Artefakte – 2026-12-04

Die bisherige CI-SBOM ließ Entwicklungs-/Build-Abhängigkeiten durch `--omit=dev` weg. Lokal mit npm 11.20.0 erzeugt der vollständige CycloneDX-Baum 435 Komponenten und die Runtime-SBOM 81 Komponenten. CI archiviert jetzt beide getrennt als `sbom-full` und `sbom-runtime`, jeweils 90 Tage. Ein Workflow-Contract deckt Befehle, Pfade und Retention ab; lokal bestanden 7/7 GitHub-Actions-Contracts.

Remote bestätigt auf Code-Commit `d5e5ed67c00282c7b2c40a045b7978546fe79118`: [CI-Run 47427742759](https://github.com/jhandersch/closeflow/actions/runs/47427742759) und [CodeQL-Run 47427743158](https://github.com/jhandersch/closeflow/actions/runs/47427743158) erfolgreich; Snyk und Vercel ebenfalls `success`. CI-Artefakte: `sbom-full` ID `15891258191` (SHA-256 `add036db542a4786c6df71ff3c9dcc4719185304b907fbbdf47e256bd0777478`), `sbom-runtime` ID `15892500428` (SHA-256 `86408bab7b9360f1f6208a1db0e5ddc69dd0979ece033090adaed484c4fc24f8`), gültig bis 2027-03-04. Der ZAP-Bericht `15890494195` (SHA-256 `6d265f2aa43ca9272e24d816d5d938ee56212ac20658a6518280e70c7258fb09`) ist bis 2027-01-03 aufbewahrt. Release-SBOM-Archivierung über diese CI-Retention hinaus bleibt offen.

## ZAP-Warnungen und öffentliche Crawler-Routen – 2026-12-04

Das Protokoll des gepinnten ZAP-2.17.1-Laufs `47423788348` bestätigt 24 geprüfte URLs, 0 FAIL, 64 PASS und vier Warnklassen: Non-Storable Content (9), CSP Wildcard Directive (7), Modern Web Application (4) und fehlender/ungültiger COEP (7). `robots.txt` und `sitemap.xml` lieferten 404. Der Wildcard-Hinweis betrifft die in `src/lib/csp.ts` explizit benötigten hCaptcha-Quellen; ZAPs SPA-Erkennung ist heuristisch. Non-Storable gilt auf öffentlichen Seiten, Next.js-Assets und nicht vorhandenen Endpunkten; das private/no-store-Verhalten von API-Daten wird nicht gelockert. COEP wird nicht blind aktiviert, da Cross-Origin-Einbettungen mit hCaptcha und Auth-Flows Kompatibilitätstests benötigen.

Neu ergänzt: `/robots.txt` erlaubt öffentliche Seiten und sperrt API-, Auth-, Feedback-Token- sowie CRM-Routen für regelkonforme Crawler; die Sitemap listet nur Startseite, Pricing und Rechtstexte. Das ist keine Zugriffskontrolle. Lokale Policytests bestanden 2/2; Typecheck und Workflow-Contract 9/9 bestanden. Lokaler Next.js-Serverstart scheiterte in dieser Windows-Sandbox mit `spawn EPERM`. Remote [CI 47427742759](https://github.com/jhandersch/closeflow/actions/runs/47427742759) bestand den HTTP-Smoke im Production-Build und erzeugte ZAP-Ergebnis 87 URLs, 0 FAIL, 63 PASS, 5 Warnklassen. `robots.txt`/`sitemap.xml` liefern nun 200; die vorherigen 404 sind weg. Die zusätzlichen URL-Funde zeigen Content-Type-Hinweise nur auf 308-Weiterleitungen für `/api/`, `/auth/`, `/feedback/`; CSP/COEP- und Heuristikbefunde bleiben zur Kompatibilitäts- bzw. Hosting-Triage offen. Authentifizierter DAST, Production-CDN-Prüfung und Pentest bleiben offen.

## Vercel Firewall-Abgleich – 2026-12-03

Read-only Projektabfrage für `closeflow` (`jhandersch`): `get_firewall_config(active)` liefert `configured: false`; laut Antwort greift die Vercel-Standardfirewall. Die aktuelle [Vercel Firewall-Dokumentation](https://vercel.com/docs/vercel-firewall) beschreibt automatische DDoS-Mitigation als planübergreifend verfügbar. Deshalb ist DDoS-Schutz in 05.05 von „Offen“ auf „Teilweise“ korrigiert; Custom-Domain-Laufzeitnachweis, Alarmierung und getestete Incident-Reaktion fehlen weiterhin. 05.06 (projektspezifische WAF-Regeln/Managed Rules) und 05.03 (Least-Privilege-Regeln) bleiben offen. Es wurde keine Konfiguration geändert oder veröffentlicht. Die Firewall-CLI ist lokal nicht installiert und das Repo nicht mit Vercel verlinkt; insbesondere wurde keine sofort wirksame Konfigurationsmutation vorgenommen.

## Remote CI und erster DAST-Nachweis – 2026-12-03

Der Draft-Pull-Request [#19](https://github.com/jhandersch/closeflow/pull/19) bestand auf Commit `7a4b219e4474734ee3e8a214996c4e0b45448a8a` den Remote-CI-Lauf [47422445520](https://github.com/jhandersch/closeflow/actions/runs/47422445520) und CodeQL-Lauf 47422445441. Typecheck, Tenancy-Guard, Produktionsbuild, alle Unit-/Security-Tests einschließlich Dateityp-Policy, Production-Dependency-Audit, Lizenzprüfung und CycloneDX-SBOM-Erzeugung waren erfolgreich. Snyk und Vercel meldeten ebenfalls `success`. CI verwendet für Build/DAST ausschließlich synthetische Platzhalter für optionale Provider-Schlüssel, keine Live-Secrets.

Der passive, unauthentifizierte ZAP-Baseline-Scan lief gegen den lokalen Production-Mode-Build: **0 FAIL, 64 PASS, 4 Warnungskategorien**. Das aktuelle Artifact `zap-baseline-report` enthält HTML-/JSON-Berichte und ist 30 Tage aufbewahrt; das SBOM-Artifact ist 90 Tage aufbewahrt. Warnungen: Non-Storable Content (9 URLs, darunter fehlende `robots.txt`/`sitemap.xml`), CSP Wildcard (7 Treffer; die hCaptcha-Integration benötigt dokumentierte `https://hcaptcha.com`- und `https://*.hcaptcha.com`-Quellen für bestimmte CSP-Direktiven), Modern Web Application (4 heuristische Treffer) sowie fehlender/ungültiger COEP-Header (7 Treffer). Das ist eine wiederholte Baseline ohne ZAP-Fail-Befund, keine vollständige DAST-Freigabe. Die Report-Warnungen sind anhand konkreter App-/Providerpfade nachzuverfolgen; ein authentifizierter DAST-Lauf, Production-CDN-Prüfung und unabhängiger Pentest bleiben offen. Release bleibt **NO-GO**.

Der lokale ZAP-Pull-Abbruch vom 2026-12-02 und die damalige Aussage, es gäbe noch keinen Remote-Scan, sind durch diesen späteren erfolgreichen CI-Lauf überholt. Die älteren Abschnitte darunter bleiben als Verlauf dokumentiert.

## MFA-Sessionwiderruf – Nachweisstand 2026-12-02

Die Recovery-Negativprüfung zeigte, dass ein altes AAL2-Access-Token nach bestätigtem Faktor-Reset weiterhin Recovery-Codes erzeugen konnte. Ursache: Ein signiertes Supabase-JWT bleibt bis zum Ablauf kryptografisch gültig. Die additive Migration `20261202100000_require_active_session_for_privileged_access.sql` bindet privilegierte AAL2-Entscheidungen an eine passende, nicht abgelaufene Zeile in `auth.sessions`; RLS-, Invite- und Storage-Grenzen nutzen diesen Check. Der gemeinsame API-Guard prüft denselben RPC und fällt bei Fehler auf AAL1 zurück.

Die Migration wurde lokal angewandt. Tests für aktive, widerrufene und nutzerfremde Session-IDs, 20 Workspace-Tabellen, 35 öffentliche Tabellen und den statischen API-Vertrag bestanden. Der erste HTTP-Test bewies die verbleibende Lücke: Faktorreset allein ließ die Session aktiv. Der Recovery-Handler widerruft nun nach dem Faktorreset explizit alle Sessions über den Supabase-Admin-Signout mit `scope: global` und meldet Abschluss erst danach. `test:local-privileged-mfa` besteht: altes AAL2-Token abgewiesen, parallele Recovery-Code-Einlösung nur einmal erfolgreich, Audit ohne Geheimnisse und Replay abgewiesen. Der Windows-Produktionsbuild erzeugte alle 109 Seiten im temporären Worker-Threads-Modus; separate `tsc --noEmit`-Prüfung bestanden, temporäre Buildkonfiguration entfernt. Der erste direkte `verify:release`-Lauf scheiterte mit Next.js `spawn EPERM`; ein nachfolgender Node-24-Linux-Containerlauf mit isoliertem Buildoutput bestand laut aktuellem Nachweis vollständig. Migration ist nicht in Produktion angewandt. Release bleibt **NO-GO**.

**CI-Build- und Test-Gate:** Der GitHub-CI-Workflow führt nach Typecheck/Tenancy `npm run build` aus, bevor die Unit-/Security-Suiten starten. Commit `77e771d0` nimmt außerdem die vorhandenen Profil-Avatar- und hCaptcha-Regressionstests in CI auf, die zuvor nur lokal verfügbar waren. Lokal bestanden `test:profile-avatar` (2/2), `test:hcaptcha-auth-contract` (3/3) und der GitHub-Actions-Workflow-Contract (4/4; inklusive Build-Reihenfolge, Testabdeckung und gepinntem DAST-Image). Der direkte parallele Node-Testlauf scheitert unter der aktuellen Windows-Sandbox mit `spawn EPERM`; die beiden Suiten bestanden mit `--test-isolation=none`. Beim damaligen Branch-Commit `2ed682c3` meldete GitHub keine Actions-Workflow-Runs und nur den Vercel-Status `success`; ein Pull Request wurde nicht gefunden. Remote-Tests, erfolgreiche `main`-Abnahme und Release bleiben offen.

**Vollständiger Unit-/Security-Testlauf (2026-12-03):** Alle 54 `npm run test:*`-Suites aus dem CI-Workflow bestanden lokal. Der Windows-Runner musste mit `NODE_OPTIONS=--test-isolation=none` ausgeführt werden, da Node-Testworker sonst in der Sandbox mit `spawn EPERM` scheitern, bevor Tests starten. Der Lauf deckte einen veralteten Contract auf, der noch 5 MiB für CSV-Importe erwartete; er wurde auf das gemeinsame 4-MiB-Limit samt vollständigem JSON-Body-Check aktualisiert. Der erneute Gesamtlauf bestand mit 0 Fehlern. Das ist kein Remote-GitHub-CI-Lauf; der Branch-Push hatte weiterhin nur den Vercel-Check.

**Signierte Artefakte (06.13, aktualisiert 2026-12-04):** Für private GitHub-Repositories ist der Enterprise-Plan für Artifact Attestations im Projekt nicht belegt. Deshalb wurde eine alternative keyless Cosign-/Sigstore-Route in `.github/workflows/release-signing.yml` ergänzt. Der read-only Buildjob erstellt Quellarchiv, vollständige und Runtime-SBOM sowie SHA256SUMS; ein separater Job ohne Checkout erhält OIDC- und Release-Schreibrechte, signiert und verifiziert jede Datei und lädt Sigstore-Bundles zum Release. Contract- und SHA-Pinning-Tests sowie Remote-CI/CodeQL bestanden laut späterem Update unten. Es wurde noch kein Release veröffentlicht: echter OIDC-/Rekor-Lauf, Release-Verifikation und Produktionsartefakt bleiben offen; 06.13 ist teilweise erfüllt.

**Reproduzierbare Builds (06.14, 2026-12-04):** Next.js verwendet eine vollständige Commit-SHA als Build-ID; Vercel- und GitHub-SHA werden validiert, lokale Builds lesen HEAD auch in detached-/worktree-/packed-ref-Setups ohne einen Git-Prozess zu starten. CI und Release vergleichen die erzeugte Build-ID mit `GITHUB_SHA`. Beide Workflows erstellen zweimal ein deterministisch präfixiertes Git-Quellarchiv und verlangen bytegleiche Archive; CI lädt Archiv und SHA256SUMS 90 Tage hoch. Lokal bestanden Build-ID-/Workflow-Contracts, TypeScript und der direkte Doppelvergleich von `git archive`. Remote auf Commit `c27a411ce807debaae09803c62ac8dbc2bbab07c` bestanden [CI #66 (Run 47439771369)](https://github.com/jhandersch/closeflow/actions/runs/47439771369), [CodeQL #74 (Run 47439771347)](https://github.com/jhandersch/closeflow/actions/runs/47439771347), Snyk und Vercel. CI bestätigte Production-Build, Commit-Build-ID, doppelten Quellarchivvergleich, Test-/Security-Suite, Audit, SBOM, Crawler-Smoke und ZAP. Artifact [reproducible-source-archive](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15898250465) (SHA-256 `f15b1161a0701e64a926cba7924deed71831f7126dce6a048f4580938839c937`) ist bis 2027-03-04 verfügbar. Das beweist weder bytegleiche `.next`-Ausgaben noch Cross-Runner-Reproduzierbarkeit oder unabhängige Provenance; 06.14 bleibt teilweise.

**Getrennte CI/CD-Berechtigungen (06.15, 2026-12-04):** Alle GitHub-Workflows haben explizite Rechte. CI nutzt nur `contents: read`, CodeQL ergänzt `security-events: write`, der reine Health-Check benötigt mit `permissions: {}` kein GitHub-Token. Die Release-Signierung setzt auf global leere Rechte und trennt read-only Build (`contents: read`) von Signier-/Upload-Job (`actions: read`, `contents: write`, `id-token: write`). Workflow-Contract prüft diese Rechte und das Fehlen von Vercel-Token/-Deploy-Kommandos; lokal bestanden 12/12 Contracts und Parsing aller YAML-Dateien. Remote auf `dd6c0f53c85c8b098c0b0341517a82b51dae5fc4` bestanden [CI #68](https://github.com/jhandersch/closeflow/actions/runs/47440814216), [CodeQL #76](https://github.com/jhandersch/closeflow/actions/runs/47440814232), Snyk und Vercel. Vercel hat denselben Commit als READY-Git-Deployment protokolliert; Git-Integration ist damit der beobachtete Deploy-Pfad. Die konkrete GitHub-App-Autorisierung, Vercel-Teammitglieder, Tokeninventar und Production-Freigabegates sind im verfügbaren Project Read nicht enthalten. 06.15 bleibt teilweise.

**GitHub-/Vercel-Freigaben (06.16, 2026-12-04):** Die read-only-Abfrage `/repos/jhandersch/closeflow/rulesets/26640424` liefert ein aktives Ruleset „Protect main“ auf `~DEFAULT_BRANCH`: Branch löschen/non-fast-forward verbieten und Pflichtstatus `CI / verify`, `CodeQL/analyze`. Es gibt keine `pull_request`-Regel und keine Review-Anzahl; `strict_required_status_checks_policy` ist `false`. `bypass_actors` enthält `RepositoryRole` actor ID 5 mit Modus `always`; die API meldet auch für den aktuellen Aufrufer `current_user_can_bypass: always`. Die [GitHub REST-Dokumentation](https://docs.github.com/en/rest/repos/rules?apiVersion=2022-11-28) definiert `always` als uneingeschränkten Bypassmodus für den angegebenen Actor. Vercel-Read zeigt den Branch-Commit als READY-Git-Deployment, `target: null`, und SSO-Schutz für alle außer Custom Domains; das belegt keinen Approval- oder Promotionsblock. Der Branch-Protection-Endpunkt selbst liefert 403, und die angemeldete GitHub-Webseite ist im App-Browser nicht verfügbar; die Ruleset-Lese-API lieferte dennoch den konkreten Stand. Deployment-Checks sind im Connector nicht sichtbar. 06.16 bleibt **Offen**; PR-/Review-Pflicht, eingeschränkter Bypass und eine echte Vercel-Promotionsperre müssen vor Release eingerichtet und geprüft werden.

**Drittanbieter-Updates (06.18, 2026-12-05):** `.github/dependabot.yml` plant npm- und GitHub-Actions-Aktualisierungen wöchentlich; npm-Minor-/Patch-PRs gruppiert es. CI prüft Produktionsabhängigkeiten auf High+, daneben Lizenzstatus und vollständige/Runtime-SBOM; Snyk läuft als PR-Check. Die Security-Policy nennt den Betreiber als zuständige Person und definiert 7-Tage-Sichtung/Behebung für Updates bzw. kritische/hohe Laufzeitlücken, monatliche offene Befunde/EOL-Sichtung, vierteljährliche Paketinventur, Vorab-Kompatibilitätsprüfung für Majors und befristete Ausnahmen. Der neue Contract besteht lokal 3/3; CI-Pinning-/Rechte-Contract 12/12 und Restore-Safety-Contract 2/2. Remote [CI #72](https://github.com/jhandersch/closeflow/actions/runs/47443523971), [CodeQL #80](https://github.com/jhandersch/closeflow/actions/runs/47443523934), Snyk und Vercel bestanden auf `93d6a1c9`; CI bestätigt Produktionsbuild, vollständige Tests, npm-Audit, Lizenzcheck, beide SBOMs, Crawler-Smoke und passiven ZAP-Scan. Der ZAP-Bericht liegt als [Artifact 15899046685](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15899046685) bis 2027-01-03 vor; Befund-Triage bleibt gesondert erforderlich. Die GitHub-Connector-Policy erlaubt keinen Zugriff auf die Dependabot-Alert-API; aktive Alertlisten und spätere Firmenrollen sind daher nicht ausgelesen. 06.18 bleibt teilweise.

**DAST-CI (06.07):** `.github/workflows/ci.yml` startet nach Build und Tests den Production-Mode-Server lokal auf Loopback und führt den passiven ZAP-Baseline-Scan im gepinnten ZAP-2.17.1-Image aus. Der Scan verändert keine Daten und lädt HTML-/JSON-Berichte 30 Tage als GitHub Artifact hoch; ZAP-Warnungen werden zunächst berichtet, nicht als CI-Fehler gewertet, bis eine erste Report-Triage die abgestimmten Fail-Regeln liefert. Der Workflow-Contract besteht 4/4; der vorhandene Build antwortete lokal auf `/login` mit 200. Ein erneuter lokaler Image-Pull am 2026-12-02 erkannte den Großteil der Layer wieder, meldete anschließend aber über zwei Minuten keinen weiteren Fortschritt und wurde abgebrochen; das Image lag danach nicht vollständig vor und kein Scannercontainer startete. Ohne Pull Request oder `main`-Push gibt es keinen Remote-CI-Scan; 06.07 bleibt bis zum ersten Report und dessen Triage offen.

**Vercel-Preview-Smoke 2026-12-02:** Das Branch-Deployment antwortete auf `/login` mit 200. Drei geschützte GET-Routen (`/api/admin/overview`, `/api/me/permissions`, `/api/security/recovery-codes/status`) antworteten ohne Nutzer-Token mit 401. `/api/health` antwortete mit 503/degraded: Datenbankprüfung `ok`, Konfigurationsprüfung `fail`; der lesende Vercel-Umgebungsabgleich zeigt 5 Preview-Variablen gegenüber 13 für den vollständigen Health-Check geforderten Variablen, während alle 13 Schlüssel für Production vorhanden sind. Es wurden weder Nutzer noch DB-Daten angelegt oder geändert. Der Lead-Export-Endpunkt wurde vom automatischen Sicherheitsreview wegen möglicher PII-Ausgabe blockiert und nicht wiederholt. Das ist ein begrenzter Smoke-Test und kein vollständiger DAST-Scan; 06.07 bleibt **Offen**.

### Supabase-Sicherheitsprüfung vom 2026-12-03 (Connector, lesend)

Das Projekt `closeflow` ist `ACTIVE_HEALTHY`, Region `eu-central-1`; die Supabase-Organisation nutzt den Free-Tarif. Der Security Advisor meldet (a) deaktivierten Schutz vor bekannten kompromittierten Passwörtern, (b) 23 für `authenticated` ausführbare `SECURITY DEFINER`-Funktionen und (c) eine mutable `search_path`-Einstellung bei `public.update_updated_at_column()`. Eine read-only Abfrage aller 23 `pg_proc`-Einträge bestätigte `search_path`-Einstellungen sowie Ausführung nur für `authenticated`/`service_role`; für keine Funktion besteht `anon`-Ausführung. Der Linterhinweis ist deshalb ein Reviewhinweis, nicht allein ein nachgewiesener Missbrauch. Die Funktionskörper und ihre App-/RLS-Guards sind weiterhin im Einzelabgleich. Eine direkte Abfrage der Timestamp-Funktion zeigt `SECURITY INVOKER`, keinen `proconfig`/Search-Path und einen Body, der nur `NEW.updated_at := now()` setzt. Die neue Migration `20261203120000_harden_update_timestamp_search_path.sql` pinnt die Auflösung auf `pg_catalog, pg_temp`; Contract-Test und lokale PostgreSQL-Ausführung bestehen. Die Migration wurde in einer isolierten lokalen Umgebung geprüft, ist aber wegen der 12 früheren, noch nicht live angewandten Branch-Migrationen nicht separat in Produktion ausgerollt. Supabase dokumentiert den Schutz vor kompromittierten Passwörtern als Pro-Plan-Funktion; es wurde kein Tarifupgrade beauftragt. [Supabase Passwortsicherheit](https://supabase.com/docs/guides/auth/password-security), [PostgreSQL ALTER FUNCTION](https://www.postgresql.org/docs/17/sql-alterfunction.html).

**Direkter RPC-Review (2026-12-03):** Die produktive `create_workspace_invite_with_limit`-Definition ist `SECURITY DEFINER`, besitzt `authenticated`-EXECUTE, prüft `auth.uid()` und Workspace-Managerrolle, aber weder JWT-AAL2 noch eine aktive AAL2-Session. Die Legacy-Funktion `create_organization_invite` hat ebenfalls `authenticated`-EXECUTE und eine Owner/Admin-Rollenprüfung ohne AAL2. Zusätzlich besitzt `create_onboarding_workspace` produktiv weiterhin `authenticated`-EXECUTE; ihr altes „ein Workspace pro Nutzer“-Muster serialisiert parallele Aufrufe nicht. `main` und der Production-Commit rufen sie nicht auf, sondern verwenden `create_workspace_with_limit`; Migration `20261203130000` entzieht den Legacy-RPC aus der Browser-API. Es wurden keine direkten Produktionsaufrufe ausgeführt. Lokale Tests bestätigen den AAL1/AAL2-Einladungsfall und, dass die Legacy-Onboarding-Funktion im unvollständigen lokalen Schema fehlt; der Grant-Entzug ist hier durch Contract-Test geprüft, Laufzeitprüfung nach einer sauberen Baseline und Produktionsanwendung bleiben offen.

**Saubere Migrationssequenz (2026-12-03):** Alle 67 Branch-Migrationen wurden in einer eigens angelegten, danach gelöschten lokalen PostgreSQL-Datenbank chronologisch ausgeführt; 67/67 bestanden. Für `auth`/`storage` wurde ausschließlich lokales Schema-DDL ohne Daten kopiert; zwei vor der Repo-Historie live angelegte Funktionen (`create_onboarding_workspace` und `update_updated_at_column`) wurden durch ein als `LOCAL TEST ONLY` markiertes Fixture an der historischen Grant-Migration bereitgestellt. `supabase/local-test/apply-local.mjs` setzt dasselbe Fixture vor der historischen Grant-Migration ein. Katalogchecks in der Wegwerf-DB bestätigten sowohl die RPC-Entzüge für `soft_delete_lead_tasks`/`restore_lead_tasks` als auch die 4-MiB-Grenze des privaten `closeflow-files`-Buckets; die DB wurde danach gezielt gelöscht. Das belegt die Sequenz unter dem lokalen Supabase-Schema, aber kein Staging-/Produktionsdeployment und keine vollständige Wiederherstellbarkeit aus einem produktiven Backup.

**SECURITY DEFINER-Katalog (2026-12-03):** Die Produktionsabfrage fand 29 Funktionen im Schema `public`; 23 haben `authenticated`-EXECUTE, keine `anon`-EXECUTE. Alle 29 besitzen eine Funktions-`search_path`-Einstellung; ACLs enthalten keine `PUBLIC`-EXECUTE-Grants. `anon` und `authenticated` haben auf `public` nur `USAGE`, kein `CREATE`. Die sechs übrigen Funktionen (`check_rate_limit`, `consume_workspace_usage_member`, `delete_account_data`, `enforce_workspace_lead_capacity`, `purge_expired_audit_logs`, `workspace_plan_tier`) sind nicht für `authenticated` ausführbar. Erste Body-/ACL-Prüfung ist für alle 29 abgeschlossen: 23 authenticated-callable Bodies und sechs service-role-/Triggerfunktionen wurden einzeln gelesen; die geprüften Caller-/Rollenbefunde folgen unten. Die offene Funktionsrechte-, Session- und Legacy-RPC-Gegenmaßnahmen stehen in den Abschnitten oben. Methoden-/Aufrufer-/RLS-Abstimmung, Live-Negativtests und formelle Einzelabnahmen bleiben teilweise offen; die Advisor-Zahl ist allein kein Grund, beabsichtigte RPC-Grants pauschal zu entziehen.

**Abgleich der sechs nicht browser-exponierten Funktionen (2026-12-03):** `check_rate_limit`, `consume_workspace_usage_member`, `delete_account_data`, `enforce_workspace_lead_capacity`, `purge_expired_audit_logs` und `workspace_plan_tier` haben laut Live-ACL ausschließlich `postgres`-/`service_role`-EXECUTE und feste Function-Search-Paths. Der Nutzungs-Helper prüft zusätzlich `auth.uid()`, zulässige Bucket-/Monats-/Request-Key-Formate und Workspace-Mitgliedschaft; der authentifizierte Wrapper sperrt Viewer für AI-Verbrauch. Die Löschroute übergibt ausschließlich die durch `getRouteUser` verifizierte User-ID, verlangt AAL2, Rate-Limit und die explizite Bestätigung `DELETE`; die Datenbankfunktion selbst bleibt service-only. Das Retention-RPC hat eine Batchobergrenze, und sein Cron-Handler verlangt `CRON_SECRET` mit Längenprüfung plus `timingSafeEqual`; Trigger- und Tarif-Helper haben keinen Client-Grant. Fokustests bestanden (14/14 statische/Unit-Contracts, 3/3 lokale Lösch-RPC-Prüfungen einschließlich Auth-/Anon-Sperre und Transaktions-Rollback). Keine neue direkte Client-Umgehung in diesen sechs Pfaden festgestellt; Betriebsnachweise (Cron-Konfiguration/Alarm, Live-Negativmatrix) bleiben offen.

**Authenticated-RPC-Funktionskörper, nächste Gruppe (2026-12-03):** `accept_workspace_invite_with_limit` verlangt eine bestätigte E-Mail, vergleicht sie mit dem Invite, sperrt Invite und Workspace bei konkurrierender Annahme und reserviert Teamplätze unter dem Workspace-Lock. `create_workspace_with_limit` bindet den Owner an `auth.uid()` und serialisiert parallele Kapazitätsprüfungen per Advisory Lock. `create_lead_with_duplicate_check` bindet `p_user_id` an `auth.uid()`, verlangt Workspace-Mitgliedschaft und Schreibrolle und nimmt den Workspace-Lock. Die Lead-/Task-Soft-Delete- und Restore-Helper verlangen dieselbe Schreibgrenze und verknüpfen die Lead-ID mit der angegebenen Workspace-ID. `consume_mfa_recovery_code` verbraucht ausschließlich einen ungenutzten Hash für `auth.uid()` atomar. `can_access_workspace_file_folder` bindet den UUID-Ordner an die eigene Workspace-Mitgliedschaft. Für die Import-Lock-RPCs bestätigte der Produktionsbody den Viewer-Blocker; Branch-Migration `20261203140000` ändert beide Funktionen auf `can_write_workspace`, und der direkte lokale Viewer-Negativtest besteht. Keine neue direkte Mandanten- oder Rollen-Umgehung in diesen geprüften Bodies festgestellt; die vollständige 23er-Aufrufer-/RLS-Matrix bleibt in Arbeit.

**Legacy-Organisation-Hook und Release-Build (2026-12-03):** Die globale Suche fand keine Importstelle für `useTeamWorkspace`, aber das ungenutzte Modul enthielt weiterhin direkte RPC- und Tabellenzugriffe auf `organizations`, einschließlich `accept_organization_invite`. Das Modul wurde aus dem Branch entfernt; es gibt nun keine solchen App-Quellaufrufe. Der Produktivkatalog erlaubt diese alten Tabellen und RPCs weiterhin für `authenticated`, bis Migration `20261130100000_disable_legacy_organization_api.sql` sequenziell ausgerollt und negativ geprüft wird. `npm run verify:release` bestand nach Entfernung des Moduls mit Tenancy-Guard, Next.js-Produktionsbuild, TypeScript und 109 statischen Seiten. Der erste Windows-Lauf war nur an gesperrtem Google-Font-Netzzugriff gescheitert; der wiederholte freigegebene Netzlauf lud die bestehenden Assets und bestand.

**Vercel-Preview nach Hook-Bereinigung (2026-12-03):** Commit `cd19dcd8` steht als Preview `READY` (`target: null`, Region `iad1`). Der geschützte GET-Smoke lieferte `/login` 200 mit CSP/HSTS/nosniff/frame-deny, `/api/me/security-status` und `/api/admin/overview` ohne Session 401 mit `private, no-store`. `/api/health` blieb 503/degraded: Datenbankprüfung `ok`, Konfigurationsprüfung `fail` wegen fehlender Preview-Variablen. GET-only, keine Nutzer- oder Datenbankänderungen; dies ist kein Production-, eingeloggter Flow- oder Providerbeleg. GitHub Actions meldete für diesen Push keinen Workflow-Lauf.

**Migrationsabgleich Produktion ↔ Repository (2026-12-03):** Die Supabase-Migrationstabelle enthält 51 Versionen; `supabase/migrations` im Branch enthält nun 67 Dateien. Es gibt keine produktive Version ohne Repository-Datei, aber 16 Repository-Migrationen sind noch nicht in Produktion protokolliert und müssen vor einem Release in Reihenfolge geprüft/angewandt werden:

- `20261130100000_disable_legacy_organization_api.sql`
- `20261130110000_require_aal2_for_workspace_admin_mutations.sql`
- `20261130120000_reassert_workspace_write_helper_grants.sql`
- `20261130130000_require_aal2_for_privileged_storage.sql`
- `20261130140000_enforce_storage_write_roles.sql`
- `20261130150000_require_aal2_for_privileged_workspace_data.sql`
- `20261130160000_add_service_only_security_events.sql`
- `20261130170000_atomic_stripe_checkout_apply.sql`
- `20261130180000_gate_platform_admin_rls_with_aal2.sql`
- `20261130190000_order_equal_timestamp_stripe_events.sql`
- `20261202100000_require_active_session_for_privileged_access.sql`
- `20261203120000_harden_update_timestamp_search_path.sql`
- `20261203130000_revoke_legacy_onboarding_workspace_rpc.sql`
- `20261203140000_require_write_role_for_workspace_import_locks.sql`
- `20261203150000_revoke_unused_task_only_lead_rpcs.sql`
- `20261203160000_limit_workspace_files_to_4mib.sql`

Dies ist ein Katalogabgleich, keine Aussage darüber, ob Schemaänderungen manuell außerhalb der Migrationstabelle erfolgten. Keine der 16 Migrationen wurde in Produktion angewandt; einzelne Migrationen wurden auf der unvollständigen lokalen Datenbank gezielt angewandt und mit lokalen Katalog-/Transaktionstests geprüft. Vor Produktion braucht es weiterhin eine vollständige lokale/Staging-Abnahme, Backup/Restore-Readiness und einen genehmigten sequenziellen Change-Plan.

**Migrationsreihenfolge und Kompatibilität (2026-12-03):** Der statische Review aller 15 SQL-Dateien ist in [`security-release-plan.md`](./security-release-plan.md#41-produktionsmigrationen-sequenz--und-auswirkungsreview) dokumentiert. Zusätzlich entzieht Migration `20261203130000` dem ungenutzten Onboarding-Legacy-RPC `authenticated`-EXECUTE; Main und Production nutzen bereits `create_workspace_with_limit`. Wichtigster Deployment-Vertrag: Migration `20261130190000` ersetzt das Stripe-RPC mit fünf Parametern durch eine Sechs-Parameter-Version; der aktuelle Branch-Webhooksender benötigt sie. Die aktuelle Vercel-Production stammt aus `main` (`704b1f32`) und schreibt Checkout-Abschlüsse noch direkt in die Subscriptions-Tabelle. Daher beide Stripe-Migrationen `20261130170000` und `20261130190000` vollständig vor dem Branch-Code-Deploy anwenden; niemals zwischen ihnen deployen. Außerdem muss die vertrauenswürdige Plattformadmin-ID-Zuordnung für `20261130180000` vorbereitet und die Re-Authentifizierung nach dem Session-Gate geplant sein. Vollständige Sequenz, Staging, Rollback-Probe und produktive Abnahme sind offen; keine Produktionsmigration wurde ausgeführt.

**Import-Lock-RPC-Review (2026-12-03):** Die produktiven `acquire_workspace_import_lock`-/`release_workspace_import_lock`-Funktionen sind `SECURITY DEFINER`, für `authenticated` ausführbar und prüfen im Funktionskörper nur Workspace-Mitgliedschaft. Ein Viewer kann deshalb direkt über PostgREST eine Import-Sperre mit bis zu 600 Sekunden Laufzeit setzen, obwohl die HTTP-Import-Routen Schreibrechte prüfen. Migration `20261203140000` verlangt `can_write_workspace` für Sperren und Freigabe. Statische Vertragsprüfung und lokaler AAL1-Viewer-Negativtest für beide RPCs bestehen; Produktionsgrant und produktive Negativprobe bleiben offen. Es wurden keine direkten Produktionsaufrufe ausgeführt.

**Vercel-Preview für `b32de0df` (2026-12-03, GET-only):** Commit `b32de0df` („Revoke unused task-only lead RPCs“) wurde als Branch-Preview `READY` gebaut (`target: null`, Region `iad1`); der Vercel-Status ist `success`, GitHub Actions meldet keinen Push-Workflow-Lauf. Der geschützte Preview-Smoke lieferte `/login` 200 sowie `/api/me/security-status` und `/api/admin/overview` ohne Session 401. Geprüfte Antworten enthielten CSP, HSTS, `nosniff`, Frame-Denial und `private, no-store` für die API. `/api/health` antwortete 503/degraded: Datenbank `ok`, Konfiguration `fail`, entsprechend unvollständigen Preview-Variablen. Keine Anmeldung, Mutation oder Produktionsänderung. Das ist kein eingeloggter Flow-, DAST- oder Produktionsnachweis.

**Cron-Preview-Negativtest für `fa10bffd` (2026-12-03):** Der Build der Preview mit dem Cron-/Kontrakttest-Commit ist `READY` (`target: null`, Region `iad1`). Alle vier in `vercel.json` geplanten GET-Routen (`automations`, `notifications`, `alerts`, `audit-log-retention`) wurden ohne Authorization-Header angefragt und antworteten mit 401 sowie `private, no-store`; damit wurde kein Job ausgeführt. Lokale statische Cron-/Health-Contracts bestehen 2/2, und der geordnete `vercel.json`-zu-Handler-Contract sichert, dass alle konfigurierten Cron-Pfade in der Auth-Prüfung enthalten sind. GitHub Actions meldet keinen Push-Workflow-Lauf. Erfolgreiche authentifizierte Cron-Ausführung, Secret-Verfügbarkeit/-Rotation, produktive Zeitpläne und Alarmierung bleiben offen.

### Vercel-Branch-Smoke vom 2026-12-03 (Connector, GET-only)

Commit `093b8897` wurde als Vercel-Branch-Deployment `READY` gebaut (`target: null`, daher kein Production-Deployment; Region `iad1`). Der lesende HTTP-Smoke bestätigte `/login` mit 200; `/api/admin/overview` und `/api/me/security-status` lieferten ohne Session jeweils 401. Auf `/login` und den geprüften API-Antworten waren HSTS, CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` sichtbar; API-Antworten hatten `Cache-Control: private, no-store`. `/api/health` lieferte 503/degraded mit DB `ok` und Konfiguration `fail`, konsistent mit den unvollständigen Preview-Variablen. Keine Anmeldung, Mutation oder Produktionsänderung wurde vorgenommen. GitHub Actions hat für den Branch-Push keinen Lauf gemeldet. Diese Branch-Smokes ersetzen keinen DAST, eingeloggten Browser-Test oder Produktions-CDN-Test; 03.08, 03.11 und 06.07 bleiben offen/teilweise.

## Abgleich mit der 182-Punkte-Release-Checkliste (2026-12-03)

Der vollständige Projektüberblick und phasenweise Releaseplan stehen in [`security-release-plan.md`](./security-release-plan.md). Das Einzelregister [`security-control-register.md`](./security-control-register.md) ordnet der 182-Punkte-Liste [`security-checklist-182.md`](./security-checklist-182.md) stabile IDs zu. Am 2026-12-03 sind alle 182 Kontrollen einzeln vorläufig eingestuft; 0 bleiben ungeprüft. Keine Kontrolle ist als erfüllt gezählt; eine Kontrolle (ISO-27001-ISMS) ist mit dokumentierter Scope-Begründung als N/A eingestuft. Admin-Konten, Berechtigungsreviews und DNSSEC bleiben mangels Nachweis offen; zusätzlich ist der Supabase-Hinweis zur Passwort-Leak-Prüfung mangels Pro-Tarif offen. „Vorgeprüft“ bedeutet nicht bestanden: Datenschutz-, Produktions-, Provider-, Restore-, Incident- und unabhängige Prüfungsnachweise bleiben vielfach offen. Der historische Zähler 0/182 in der Quelldatei bleibt unverändert, bis belastbare Belege einzelne Häkchen rechtfertigen. Die Kapitel unten dokumentieren Fortschritt eines anderen Dokuments und dürfen nicht als 182 erledigte Kontrollen gezählt werden.

**Erste Abarbeitung:** Repository-/Architekturbaseline erfasst; technisch erkennbare Artefakte und P0-Abnahmegrenzen sind in [`security-release-plan.md`](./security-release-plan.md) dokumentiert. Der aktuelle statische Methoden-/Guard-Abgleich umfasst 75 API-Routen: [`api-route-inventory.md`](./api-route-inventory.md). AAL2 wird im AuthGuard und an Workspace-RLS-Grenzen erzwungen; MFA-Einschreibung, Challenge und Recovery-Faktorersatz sind implementiert. Zehn gezielte Migrationen wurden lokal angewandt und katalogverifiziert; 49 Workspace-Policies nutzen die gehärteten Helfer. Die Plattformadmin-Tabelle ist leer; Test-IDs wurden transaktional zurückgerollt. Lokale Recovery-HTTP- und RLS-/Stripe-RPC-Tests bestanden; parallele Recovery-Code-Einlösung und gleichzeitige Stripe-Events mit stabilem Event-ID-Tie-Breaker wurden ergänzt. Die lokale DB bleibt eine unvollständige Baseline ohne Migrationshistorie; vollständiger Migrationskettenabgleich, Plattformadmin-Provisionierung, Service-Role-/API-Restreview, vollständige Recovery-Negativmatrix und Produktionsnachweise bleiben offen. Der Umsetzungsentwurf steht in [`privileged-mfa-remediation.md`](./privileged-mfa-remediation.md). Keine Produktionsänderung oder externe Konsole wurde vorgenommen. Release bleibt **NO-GO**.

**Nächste Abarbeitung:** Direkte Service-Role-Verwendungen in 12 API-Handlern und sechs indirekte Integrationspfade sind statisch inventarisiert: [`security-service-role-route-audit.md`](./security-service-role-route-audit.md). Onboarding-PII-Logs/Leadstatus-Eingaben wurden korrigiert; Google-Token-Widerruf wird vor Disconnect/Kontolöschung bestätigt. Die atomare Stripe-Migration, der stabile Tie-Breaker für gleiche Event-Zeitstempel und die Recovery-Auditmigration sind lokal angewandt und durch Transaktions-/HTTP-Tests geprüft. Lokale Webhook- und Billing-Routenintegrationen bestanden. Offen bleiben die tatsächliche fachliche Reihenfolge verschiedener Stripe-Ereignistypen innerhalb derselben Sekunde, vollständige Service-Role-Negativmatrix, Admin-PII-Minimierung, Feedback-Replay, Cron-Scope und produktive Provider-/DB-Nachweise.

| Checklistenbereich | Erste Repo-Einstufung | Vorhandene Belegbasis | Noch nötiger Abschluss |
|---|---|---|---|
| 1 Identität und Zugriffsschutz | Teilweise / P0-Lücke | Supabase Auth, Session-/MFA-/Recovery-/hCaptcha- und Login-/Session-Contracts; AAL2-Guards bei ausgewählten privilegierten Aktionen | MFA-Pflicht auch für privilegierte Sitzungen/Datenzugriffe sicher erzwingen; Enrollment-/Recovery-Pfad; Rollen-/Kontenabgleich; Produktions- und Providerabnahme |
| 2 Datenbanksicherheit | Teilweise | Workspace-RLS/RPC-Migrationen, Policy-/Schema-Checks, lokale Cross-Tenant-Matrix, Restore-Skript | Produktions-Negativmatrix, Rollen/Netzwerk/Backup/PITR/Storage-/Restorebelege, Aufbewahrungs- und Löschabnahme |
| 3 Anwendungssicherheit | Teilweise bis weit fortgeschritten | CSP, CSRF, Redirect-/Input-/Fehler-Contracts, Header, API-Cache-Regel, lokale Headerproben laut Historie | Vollständige Zuweisung jeder Kontrolle, Produktions-CDN-/eingeloggte-Seiten-Prüfung, externer DAST/Pentest |
| 4 API-Sicherheit | Teilweise bis weit fortgeschritten | 75 Routen inventarisiert; Auth-, Schema-, Rate-Limit-, Objekt-/Abuse- und Webhook-Contracts | Beleg pro Route/Objekt/Rolle, Live-Verteilungs-/Replay-/Timeoutprüfungen, unabhängiger DAST |
| 5 Infrastruktur und Hosting | Offen bis teilweise | Vercel-Projekt lesend bestätigt: Production-Deployment `READY` auf `main`, Funktionsregion `iad1`; drei Projekt-Domains `verified`, Apex leitet per 308 auf `www`; keine projektspezifische Firewallkonfiguration, Default gilt | Datenresidenz/Transferfolgen der US-Funktionsregion, TLS-/Header-Smoke, Default-WAF/DDoS/Tarif, DNS/DNSSEC, Logs, IAM, Runtime- und Deployschutz sowie Staging-/Production-Trennung bestätigen |
| 6 DevSecOps und Lieferkette | Teilweise bis weit fortgeschritten | CI, CodeQL, Dependabot, `npm audit`, Lizenzprüfung, CycloneDX-SBOM, gepinnte GitHub Actions | Branch-/Review-/MFA-/Deployschutz, Secret-Scanning, Artefaktsignatur, getrennte Berechtigungen und aktuelle Läufe belegen |
| 7 Monitoring und Erkennung | Teilweise | Health-Check, Error-/Alert-/Audit-Contracts, Cron-Auth; 12-Monats-Audit-Log-Policy technisch dokumentiert | Produktions-Crons/Alarme/Log-Drain und Retention, Login-/Admin-Signale, Zeitsync und Reaktion praktisch nachweisen |
| 8 Backup und Wiederherstellung | Teilweise | DR-/Backup-Artefakte und lokaler transaktionaler Restore dokumentiert | Automatische/verschlüsselte/isolierte Provider-Backups, Storage-Abdeckung, PITR, zeitgemessener Restore sowie bestätigte RPO/RTO |
| 9 Datenschutz und DSGVO | Offen / P0 | 15 Einzelkontrollen geprüft; Datenflüsse, KI-Datenminimierung und Incident-/Löschpfade dokumentiert | Musterangaben in Datenschutzerklärung; Verzeichnis, Rechtsgrundlagen, AVVs/Transfers, DSFA-Entscheidung sowie Lösch-/Betroffenenprozesse freigeben |
| 10 Organisation und Governance | Offen / P0 | 14 Einzelkontrollen teilweise/offen bewertet, 1 begründet N/A; Security Policy, Risiko- und Architekturregister vorhanden | Verantwortliche/Vertretung, Assets/Klassifizierung, Schulung, Vereinbarungen, Reviews, Ausnahmen und interne/externe Prüfung |
| 11 Incident Response | Teilweise | 11 Einzelkontrollen geprüft; Incident-/DR-Unterlagen und Secret-/Cron-/Alertpfade vorhanden | Eskalationsrollen/Kontakte, Beweissicherung/Kommunikation, Rotation praktisch üben und dokumentieren |
| 12 Qualitätssicherung und Penetrationstests | Teilweise / NO-GO | 12 Einzelkontrollen geprüft; CI-Sicherheitscontracts, historische RLS-/Leak-/Auth-/Integrationsprüfungen | Aktuelle CI-/Zielsystembelege, Scans, unabhängiger Pentest, Behebung/Nachtest und Abschlussbericht |

Die kapitelweise Einstufung oben ist vorläufig. Das Einzelregister ist vollständig mit 182 eindeutigen Kontroll-IDs abgeglichen. Die drei zuvor ungeprüften Punkte (gemeinsame Admin-Konten, tatsächlicher Berechtigungsreview, DNSSEC-Status) sind jetzt mangels Nachweis als offen eingestuft. Statusbewertung ersetzt keine Releaseabnahme und macht aus dokumentierten Implementierungen keine erfüllten Kontrollen.

### Vercel-Prüfung vom 2026-12-02 (Connector, lesend)

Im Vercel-Team `jhandersch's projects` wurde das Projekt `closeflow` gefunden. Ein Git-Production-Deployment von `main` (Commit `704b1f32701a54b74c6823538daec41bd8ed9f98`) ist `READY` und meldet Runtime-Region `iad1`; ein separates neueres Deployment hat `target: null` und wurde nicht als Produktion gezählt. Vercel meldet `closeflowapp.de`, `www.closeflowapp.de` und `closeflow-green.vercel.app` als verifiziert; für `closeflowapp.de` ist eine Weiterleitung mit Status 308 auf `www.closeflowapp.de` konfiguriert. Die aktive Firewallabfrage ergab `configured: false` (keine Custom-Regeln, Default gilt). SSO schützt nicht-custom Deploymentdomains; Custom Domains sind ausgenommen, Trusted IPs und Passwortschutz sind deaktiviert. Der Produktionsstand wurde weder geändert noch promotet. Die öffentliche HTTP-/TLS-/Security-Header-Prüfung schlug über das verfügbare Recherchewerkzeug mit „URL is not accessible“ fehl; daher gibt es hierzu keinen neuen Smoke-Nachweis. Diese Befunde schließen keine Sicherheitskontrolle; besonders US-Funktionsregion, Firewall-/DDoS-Tarifumfang, Logs/Cron/Alarme, IAM/Deployschutz und DNS/TLS-Smokes bleiben offen. Release unverändert **NO-GO**.

### DNSSEC-Prüfung vom 2026-12-02 (öffentliches DNS, lesend)

Für `closeflowapp.de` liefern die rekursiven Resolver `1.1.1.1` und `8.8.8.8` bei einer DS-Abfrage keinen DS-Record; die Antwort enthält nur den SOA-Nachweis der übergeordneten `.de`-Zone. Die zuvor ausgeführte direkte Abfrage beim autoritativen `.de`-Nameserver `a.nic.de` lieferte ebenfalls keinen DS-Record. Die Child-Zone antwortete beim autoritativen IONOS-Nameserver `ns1097.ui-dns.de` ohne DNSKEY. Zusammen mit den vier delegierten IONOS-Standard-Nameservern belegt dies den derzeit nicht signierten Delegationspfad; eine DNSSEC-Validierung besteht damit nicht. IONOS dokumentiert für die automatische Aktivierung die Voraussetzungen DNS Pro oder Domain Guard, unterstützte TLD, Standard-Nameserver und deaktiviertes Secondary DNS; `.de` steht in der unterstützten Liste. Der Vertragszusatz und Secondary-DNS-Status konnten ohne Kontoprüfung nicht bestätigt werden. Es wurde keine DNS-Einstellung geändert. Kontrolle 05.08 bleibt **Offen**, bis die Voraussetzungen im IONOS-Konto vorliegen, DNSSEC aktiviert wurde und DS/DNSKEY/RRSIG sowie erfolgreiche Validierung extern belegt sind. [IONOS-Anleitung](https://www.ionos.de/hilfe/domains/dns-pro/dnssec-einrichten-und-verwalten/), [TLD-Liste](https://www.ionos.de/hilfe/domains/domain-guard/domain-endungen-mit-dnssec-unterstuetzung/).

### Lokale Gates und Sicherheitstests vom 2026-12-02

Der Tenancy-Guard fand zunächst den Self-Service-Filter im neuen MFA-Status-Endpunkt nicht in seiner Allowlist. Der Endpunkt fragt ausschließlich `workspace_members` für die serverseitig authentifizierte `user.id` ab und verwendet die Antwort nur zur MFA-Anforderung; deshalb wurde der Pfad mit Kommentar als expliziter Self-only-Fall aufgenommen. Danach bestanden `lint:tenancy`, die vollständige CI-Unit-/Security-Testliste (52/52 Skripte) im Node-24-Linux-Container, `tsc --noEmit` und der vollständige `npm run lint`-Lauf mit 0 Fehlern und 126 Warnungen. Die Windows-Ausführung der Tests scheiterte zuvor vor Teststart an `spawn EPERM`; die Linux-Ausführung verwendete danach die CI-übliche Worker-Isolation. Die zwei neu eingeführten ungenutzten Variablen wurden vor dem Lint-Lauf entfernt; verbleibende ESLint-Warnungen sind nicht als behoben bewertet.

`verify:release` bestand vollständig: Tenancy-Guard, Next.js-Produktionsbuild, TypeScript-Buildphase und Generierung von 109 Seiten. Für den Build wurden ausschließlich die bereits verwendeten Google Fonts Manrope und Space Grotesk lesend abgerufen; es gab keine Bereitstellung. Die volle Abhängigkeitsprüfung fand zunächst `cross-spawn@7.0.6` als kritische transitive Dev-Schwachstelle; das Lockfile wurde auf `cross-spawn@7.1.2` aktualisiert und danach meldete der vollständige `npm audit` 0 Schwachstellen. Produktionsabhängigkeits-Audit, Lizenzprüfung (88 Produktionspakete, keine gesperrten Lizenzen) und CycloneDX-SBOM-Erzeugung (82 Komponenten) bestanden ebenfalls. Auf dem lokalen Loopback-Stack bestanden danach: MFA-/RLS-/Stripe-RPC-Negativmatrix (7 Prüfpunkte), Rollen-/Workspace-HTTP-Matrix (14), RLS-Cross-Tenant-Matrix (20 Workspace-Tabellen), RLS-Leak-Check (33/33 Fixture-Tabellen und 35/35 sinnvolle anon/authenticated Tabellenprüfungen), Stripe-Webhook (10), Stripe-Routenberechtigungen (15), MFA-Recovery (3), Cron-Auth (8 fehlende/falsche Tokenanfragen), Account-Delete-RPC (3), Onboarding-/Account-Löschpfade (15), Lead-Duplikat-/Concurrency-RPC (5), Legacy-API-ACL (40 Tabellen-/Funktionsrechte), Lead-Import/Export (13), Customer-Import-Concurrency (4) und Importlimits (5). Der Onboarding-Retry-Test deckte auf, dass AAL1 die Workspace-Zeile wegen der AAL2-RLS-Grenze nicht lesen durfte und der Fehler zur erneuten RPC-Erstellung führte; der Handler nutzt jetzt ausschließlich die eigene Membership (AAL1-sicher) und besteht den Regressionstest. Alle Integrationen verwendeten synthetische Konten und Loopback-Ziele; RLS-Prüfungen liefen transaktional, API-Fixtures wurden bereinigt, Cron-Jobs wurden nicht ausgeführt. Produktions-/Provider-Abnahme, Datenschutz, Restore, externe DAST/Pentest, 24–48h Beobachtung und formelle Freigabe bleiben offen. Release weiter **NO-GO**.

### Stripe-Prüfung vom 2026-12-02 (Connector, lesend)

Die verbundene Kontenliste enthält nur `CloseFlow` im Testmodus (`livemode: false`), kein Live-Konto. Die klassische Webhook-Endpunktliste und die V2-Event-Destination-Liste enthalten jeweils 0 Einträge. Es wurden weder Zahlungen noch Änderungen durchgeführt. Der Nutzer richtet Stripe Live erst nach der Unternehmensgründung ein; bis dahin sind Live-Keys, Produkt-/Preiszuordnung, produktiver Webhook/Signatur, Zustellung/Replay, Erstattungsablauf und autorisierte Live-Smokes bewusst zurückgestellt. Das ist ein Gate für kommerzielle Abrechnung und den entsprechenden Go-live, nicht für die jetzt ausgeführten lokalen Sicherheitsprüfungen. Datenschutz-, Provider-, Restore-, Pentest- und formelle Freigabegates bleiben davon unabhängig offen.

Stand: 2026-11-12. Original: [`security-audit-handbook.md`](./security-audit-handbook.md), exakt übernommener Text mit 1.057 Zeilen. Die Statusangaben unten bewerten den Abgleich dieses Handbuchs, nicht die separate 182-Punkte-Checkliste. Ein Kapitel gilt nur dann als abgeschlossen, wenn alle darin genannten Kontrollen belegt sind; ein Code-Review allein ist keine Produktionsabnahme.

## Kapitelstatus

| Teil | Bereich | Status | Bisheriger Abgleich und offene Punkte |
|---|---|---|---|
| 1 | Sicherheitsarchitektur und Bedrohungsmodell | 🟡 Repository-Abgleich abgeschlossen; externe Abnahme offen | 13 Datenflüsse, 13 Vertrauensgrenzen, Datenklassen, Secrets-Namen, 75 API-Routen, Admin-Zugänge und THR-001–014 dokumentiert: [`security-architecture-inventory.md`](./security-architecture-inventory.md). Supabase-Projekt `closeflow` bestätigt `eu-central-1`; in der Auth-Konsole sind E-Mail-Bestätigung sowie Google- und Azure-Provider aktiviert. 0 Edge Functions und die übrigen Supabase-Einstellungen müssen noch separat verifiziert werden. Resend bestätigt verifizierte Domain in Ireland und keine Webhooks. Avatar-URL-Ausleitung im Repository blockiert; Deployment und Netzwerktest fehlen. Vercel-Projekt-Datenfreigabe für KI-Modelltraining deaktiviert, gespeichert und nach Reload geprüft; Teamoption unverändert. Stripe-Sandbox/Testansicht geöffnet; Produktionskonto nicht verifiziert. Google Cloud zeigt OAuth extern/„In Produktion“, 1/100 Nutzer und zwei Webclients, aber keine registrierten sensiblen/eingeschränkten Scopes; Integrations-Client und Callback sind bestätigt, produktive Zuordnung und Einwilligung offen. Azure-Ressource `closeflow-openai-de` ist im Tenant sichtbar, aktiv, vom Typ OpenAI, im Resource Group `closeflow-rg`, in `Germany West Central` und im Tarif `Standard`; die Konsole weist `gpt-4.1-mini` als Global Standard aus. Globale Inferenz und ihre Datenschutzfolgen sowie die produktive Endpoint-/Deployment-Zuordnung müssen weiterhin entschieden bzw. verifiziert werden. Vercel-Funktionsregion/Logs, frühere KI-Empfänger/Retention, Azure-/SMTP-Aufbewahrung und Stripe-Live-Konfiguration bleiben offen. |
| 2 | Identität und Authentifizierung | 🟡 Teilweise | Authentifizierungswege und API-Auth stichprobenartig geprüft; lokaler hCaptcha-Login und lokale Registrierung bis zur Onboarding-Session im isolierten Supabase-Stack getestet. Passwort-Reset und Magic-Link-Zustellung wurden lokal mit synthetischem `.invalid`-Konto und manuell gelöstem hCaptcha bestätigt; beide E-Mails wurden von Mailpit abgefangen. Der frische Magic-Link wurde am 2026-11-17 über den lokalen Auth-Callback geöffnet und führte zur aktiven Onboarding-Seite. Für den Passwort-Reset ist zusätzlich der lokale Recovery-Token registriert. Am 2026-11-17 wurde lokal mit hCaptcha-Test-Sitekey/Test-Secret geprüft: ungültiger Token wurde HTTP 400/`invalid-input-response` abgewiesen, gültiger Test-Token lieferte HTTP 200 und eine lokale Recovery-Mail. Die Test-Konfiguration wurde danach wieder deaktiviert; MFA/E-Mail-Bestätigung, Passkey-Entscheidung und vollständige Anbieter-Abnahme bleiben offen. |
| 3 | Workspace-Isolation und Multi-Tenant-Sicherheit | 🟡 Weit fortgeschritten | RLS- und `SECURITY DEFINER`-Review, lokale RLS-Matrix und Produktionsmatrix durchgeführt. Viewer-RPC-Lücke und `lead_automations`-Workspace-Policy behoben; die zurückgerollte Produktionsmatrix hatte danach 0 FAIL. Am 2026-11-18 wurde Migration `20261118120000_enforce_viewer_read_only_contract.sql` lokal angewandt und die komplette RLS-Matrix sowie der Leak-Check bestanden. Am 2026-11-19 wurde der Produktions-Migrationsverlauf mit dem Live-Schema abgeglichen: 17 bereits vorhandene Migrationseffekte im Ledger nachgetragen und die zwei fehlenden Sicherheitsmigrationen mit Supabase CLI angewandt; alle lokalen Migrationen sind nun im Remote-Ledger verzeichnet. Der Read-only-Katalogcheck bestätigte die MFA-Consume- und E-Mail-Bestätigungs-Guards. Am 2026-11-21 wurden nach Wiederherstellung von Docker/Supabase die lokalen Migrationen `20261027030000_harden_workspace_management_rls.sql` und `20261027020000_restrict_privileged_workspace_invites.sql` abgeglichen. RLS-Matrix, Leak-Check, Rollen-/Workspace-Switching-, Invite-, Lösch- und Onboarding-Integrationen bestanden lokal. Eine neue Produktions-RLS-Negativmatrix wurde nicht ausgeführt; Produktions- und externe Abnahme bleiben offen. |
| 4 | Next.js 16 und Anwendungssicherheit | 🟡 Weit fortgeschritten | Security-Header, CSRF/SSRF, Request-Limits, Open-Redirect-Fix, Client/Server-Secrets und Nonce-CSP geprüft. Öffentliche Seiten unter CSP lokal getestet; eingeloggte Seiten auf Vercel fehlen. Alle `/api/*`-Antworten erhalten jetzt `Cache-Control: private, no-store`; ein CI-Contract-Test sichert die Regel. Die tatsächlichen CDN-/Produktionsantworten müssen nach einem freigegebenen Deployment noch geprüft werden. |
| 5 | API- und Webhook-Sicherheit | 🟡 Weit fortgeschritten | Auth-/Guard-Marker für 75 API-Routen statisch erfasst; Stripe-Signatur und Webhook-Verhalten geprüft; Feedback-HMAC läuft nach 30 Tagen ab und bleibt bis dahin wiederverwendbar; Fehler-/CSRF-/SSRF-Kontrollen sowie lokale Schema-/Missbrauchsverträge bestanden. Marker sind keine vollständige Autorisierungsabnahme. Verteilte Live-Rate-Limit-Prüfung, DAST und externe Abnahme aller Routen bleiben offen. |
| 6 | KI-Sicherheit mit Azure OpenAI | 🟡 Code-Prüfung abgeschlossen, Abnahme offen | Gemeinsamer Prompt-Guard, Workspace-Lead-Prüfung, Datenminimierung, Request-/Token-Limits und Telemetrie verbessert; `test:ai-cost` 21/21, `test:ai-routes` 10/10, Typecheck, Lint, GitHub-CI und CodeQL erfolgreich. Live-Red-Team, Azure-Datenschutz-/Region-/Aufbewahrungsprüfung und vollständige Ausgabevalidierung offen. Details: [`ai-security-review.md`](./ai-security-review.md). |
| 7 | Stripe, Google OAuth und Resend | 🟡 Teilweise | Google-Token-Verschlüsselung, OAuth-State und Widerruf geprüft; fehlender Widerruf bei Kontolöschung behoben. Im Google-Cloud-Projekt `closeflow-503114` sind zwei Web-OAuth-Clients und die produktive Callback-URI sichtbar; Gmail API und Google Calendar API sind aktiviert. Resend-Templates geprüft. Lokale Stripe-, Google-Integrations-, Billing-, CSP-, CSRF- und Cron-Contracts bestanden (15/15). Am 2026-12-02 meldete der verbundene Stripe-Connector nur ein Testmodus-Konto und 0 klassische/V2-Webhooks; Stripe Live bleibt unbelegt. Google-Verifizierungsstatus, beantragte Scope-Klassifizierung, Resend-Absender-Domain im Live-Betrieb und Provider-Retentions-/Log-Nachweise bleiben offen. |
| 8 | Infrastruktur und Lieferkette | 🟡 Teilweise | GitHub Actions CI, CodeQL, Dependabot, SBOM und Lizenzprüfung vorhanden; CI und CodeQL für den KI-Sicherheitscommit erfolgreich. Am 2026-11-21 wurden die in Workflows verwendeten Actions auf unveränderliche Commit-SHAs gepinnt und ein eigener Contract-Test ergänzt. Audit-Log-Oberfläche und bekannte Ereignis-/Payload-Bezeichnungen sind lokalisiert und mit Tests abgesichert. Der Security-Upgrade von Next 16.4.1 auf 16.4.6 wurde zunächst in separater Worktree validiert und anschließend in den Haupt-Checkout übernommen. `npm run verify:release` besteht aktuell (2026-12-02); `npm run lint` endet mit 0 Fehlern und 126 Warnungen. Der letzte dokumentierte `npm audit`-Lauf meldete 0 Schwachstellen nach kompatiblen TypeScript-ESLint-/minimatch-Updates. Anbieter-Tarife, Firewall/DDoS, vollständige Secret-/Zugriffsverwaltung und Betriebsparameter nicht vollständig unabhängig bestätigt. |
| 9 | Datenschutz und organisatorische Sicherheit | ⏳ Offen / P0 | Die Datenschutzerklärung enthält noch Platzhalter für Firma, Anschrift und Datenschutzkontakt und bezeichnet die Fertigstellung selbst als vor Produktivfreigabe erforderlich. Es fehlen belastbare Betreiberangaben, AVVs/Unterauftragsverarbeiter, Verarbeitungsverzeichnis, TOM-/DSFA-Entscheidungen, Verantwortliche und das übergreifende Löschkonzept. Die Aufbewahrung von `audit_logs` wurde auf 12 Monate festgelegt und die technische, begrenzte Bereinigung vorbereitet; produktiver Rollout und Prüfung bleiben offen. Keine gesetzlichen Angaben wurden erfunden; produktive Nutzung bleibt gesperrt. |
| 10 | Backup, Monitoring und Notfallmanagement | 🟡 Teilweise | DR-/Incident-Dokumentation, Health-Checks, Alerting und ein aktueller transaktionaler lokaler `public`-Restore (33 Tabellen, 0 Abweichungen, Rechte identisch, RLS 33/33) vorhanden. Eine 12-monatige Audit-Log-Aufbewahrung mit begrenzter täglicher Bereinigung ist implementiert; die Produktionsmigration wurde am 2026-11-21 angewandt und read-only verifiziert (0 abgelaufene Zeilen, 0 gelöschte Zeilen im Funktionstest, Ausführung nur für `service_role`). Der Vercel-Cron wird mit dem Code-Deployment aktiviert; erster Lauf und Alarmzustellung sind offen. Provider-Backups/PITR, externe/verschlüsselte Kopien und zeitgemessener Produktions-Restore sind nicht vollständig abgenommen. |
| 11 | Finale Go-live-Abnahme | ⏳ Offen / NO-GO | Die Produktionsfreigabe bleibt NO-GO: rechtliche und organisatorische P0-Punkte, Live-/Provider-Tests, neue Produktions-RLS-Negativmatrix sowie Betriebs-/Sign-off-Nachweise fehlen. Die dokumentierte Produktions-Migrationshistorie wurde am 2026-11-19 abgeglichen und am 2026-11-21 wurde die Audit-Log-Retention-Migration angewandt; ein Release-Rollout und die anschließenden Laufzeit-/CDN-/Cron-Prüfungen sind davon getrennte Nachweise. Wartungsmodus bleibt laut letztem dokumentierten Stand aktiv; Schlüsselrotation bleibt bis zur abgeschlossenen Freigabevorbereitung am Ende. |

## Zusammenfassung

- **Kein seriöser Prozentwert:** Die 11 Teile enthalten unterschiedlich viele und unterschiedlich gewichtige Kontrollen. „5 von 11“ würde fälschlich suggerieren, ganze Kapitel seien abgeschlossen.
- **Tief technisch bearbeitet:** Teile 3 bis 7, aber in keinem davon sind alle Abnahmepunkte bereits geschlossen.
- **Teil 6:** Code-Härtung und automatisierte Prüfungen sind erledigt; der echte Modell-/Azure- und Datenschutznachweis fehlt.
- **Go-live:** Nicht freigegeben. Teil 9 und 11 sind ausdrücklich offen; Teil 1 ist repo-seitig abgeglichen, die externe Produktionsabnahme fehlt. Teile 2, 8 und 10 bleiben teilweise geprüft.

Die Originaldatei ist unverändert. Dieses Dokument ist der Statusbegleiter und wird nach weiteren Prüfungen aktualisiert.

## Abgleich mit dem Security Masterplan

Stand: 2026-11-09. Die nachfolgende Einordnung bezieht sich auf die zusätzlich bereitgestellte
„vollständige Security- und Penetrationstest-Checkliste“. Ein grüner Repository-Test ersetzt
keine Prüfung der Live-Konfiguration, keine Datenschutzfreigabe und keinen unabhängigen
Penetrationstest.

### Aktuell reproduzierbar nachgewiesene Repository-Kontrollen

| Bereich | Nachweis | Ergebnis |
|---|---|---|
| Workspace-Tenancy | `npm run lint:tenancy` | Bestanden |
| CSP, CSRF und sichere Redirects | `npm run test:csrf` | 9/9 bestanden |
| Workspace-Auth und Rollenauflösung | `npm run test:workspace-auth` | 2/2 bestanden |
| Workspace-Kapazitätsgrenzen | `npm run test:workspace-capacity` | 4/4 bestanden |
| KI-Route-Auth, Quoten, Telemetrie und Prompt-Schutzvertrag | `npm run test:ai-routes` und `npm run test:ai-cost` | 10/10 bzw. 25/25 bestanden |
| OAuth-/Google-Integration und Token-Kryptografie | `npm run test:integrations` | 6/6 bestanden |
| API-Request-Limits | `npm run test:input-limits` | 3/3 bestanden |
| Workflow-Idempotenz und Automation-Deduplizierung | `npm run test:workflow-automations` | 5/5 bestanden |
| Workspace-Usage-Quoten und idempotente Reservierung | `npm run test:usage-quota` | 6/6 bestanden |
| Release-Gate | `npm run verify:release` | Kein vollständiger grüner Standardlauf: Windows-Node-Runner scheitert mit `spawn EPERM`; `tsc --noEmit` bestand separat und der Build erzeugte mit temporärer Worker-Threads-Konfiguration 109 Seiten |
| CI-Grundschutz | `.github/workflows/ci.yml`, `.github/workflows/codeql.yml` | Typecheck, Tenancy-Guard, Production-Build vor Tests, Sicherheits-Tests einschließlich Profil-Avatar/hCaptcha, Audit, SBOM, Lizenzprüfung und CodeQL konfiguriert; Remote-Lauf noch ausstehend |
| MFA-Recovery-Code-Verbrauch | `npm run test:mfa-recovery` plus atomisches Supabase-RPC | 2/2 bestanden; Migration muss noch in jeder Zielumgebung angewendet und live getestet werden |
| Session-Widerruf nach Passwortänderung | `npm run test:auth-session-security` | 2/2 bestanden; globale Sessions werden nach erfolgreicher Passwortänderung beendet |
| Fehlerantworten bei Invite-Akzeptanz | `npm run test:security-error-contract` | 1/1 bestanden; unerwartete Exception-Texte werden nicht an Clients zurückgegeben |
| Inaktivitäts-Session-Timeout | `npm run test:session-timeout` | 1/1 bestanden; authentifizierte Dashboard-Sessions werden nach 30 Minuten Inaktivität lokal abgemeldet |
| E-Mail-Bestätigung bei Invite-Annahme | `npm run test:invite-email-confirmation` | 1/1 bestanden; der atomare Invite-RPC verlangt bestätigte E-Mail, bindet den Invite an die Account-Adresse und löscht ihn nach Annahme |
| Rate-Limit-Ausfallverhalten | `npm run test:rate-limit-fail-closed` | 1/1 bestanden; in Produktion werden Requests bei nicht verfügbarem gemeinsamem Rate-Limiter blockiert statt durch einen lokalen Fallback unlimitiert weiterzulaufen |
| Kritische Billing-/Account-Mutationen | `npm run test:critical-rate-limit-coverage` | 1/1 bestanden; Account-Löschung und Stripe-Planänderung besitzen serverseitige Rate-Limits, Billing-DB-Fehler werden generisch beantwortet |
| JSON-Schema-Grundprüfung kritischer Writes | `npm run test:request-schema-contract` | 1/1 bestanden; Profil- und Workspace-Management-Routen akzeptieren nur JSON-Objekte und weisen ungültige Payloads mit 400 zurück |
| Feldvalidierung kritischer Writes | `npm run test:field-validation-contract` | UUIDs, Invite-E-Mail-Adressen und Profilfeld-Längen werden serverseitig begrenzt |
| Onboarding-, Lead- und Import-Payloads | `npm run test:write-route-validation-contract` | JSON-Objekte, Onboarding-Feldlängen und die vollständige CSV-Import-JSON-Anfrage (max. 4 MiB UTF-8 inklusive JSON-Escaping) werden serverseitig validiert |
| Kalender-, Automations-, Billing- und Datei-Payloads | `npm run test:remaining-write-validation-contract` | Kalender- und Automationsfelder, Stripe-Plan, Datei-Workspace und Dateipfad werden serverseitig begrenzt |
| Abuse-Limits für Kalender und Automationen | `npm run test:write-abuse-limit-contract` | Kalenderänderungen und Automationsmutationen sind pro Benutzer serverseitig rate-limited |
| Kalender-Event-Löschung | `npm run test:write-abuse-limit-contract`; `tests/local-permissions-matrix.mjs` | DELETE erhält ein 60/10-Minuten-Benutzerlimit und UUID-Validierung; lokale AAL2-Matrix bestätigt 400 bei ungültiger ID, 404 ohne Änderung bei fremdem Workspace-Event sowie Soft-Delete des eigenen Events |
| Privilegierte Workspace-Mutationen | `npm run test:privileged-workspace-abuse-contract` | Workspace-Löschung, Invite-Widerruf, Rollenänderung, Mitgliederentfernung und Event-Restore besitzen Rate-Limits und UUID-Guards |
| Audit-Log-Zugriff | `npm run test:audit-log-access-contract` | Owner/Admin-Zugriff bleibt workspace-begrenzt, Ergebnisse sind auf 200 Einträge begrenzt und Abfragen rate-limited |
| Cron-Authentifizierung | `npm run test:cron-auth-contract` | Alert-, Automation- und Notification-Crons fail-closed bei fehlendem Secret und verwenden length-geprüften `timingSafeEqual`-Vergleich |
| Cron HTTP-Negativtests | `npm run test:local-cron-auth` | 8 Loopback-Requests an die vier Cron-Routen wurden mit fehlendem/falschem Secret abgelehnt (401); kein Cron-Job wurde ausgeführt |
| Fehlertransparenz des Notification-Crons | `npm run test:cron-notification-failure-contract` | Fehler beim `user_metadata`-Statuswrite und Erreichen von Nutzer-/Workspace-Grenzen werden jetzt als Fehler/Truncation statt als stiller Erfolg gemeldet |
| Export-Fehlerverträge | `npm run test:export-error-contract` | Fallback-Datenbankfehler beim Lead-Export werden geloggt, aber nicht an Clients zurückgegeben |
| Backup-/Restore-Skript-Schutz | `npm run test:backup-restore-safety-contract` | Backup-Prüfsummen, Storage-Abbruch, Passwortbereinigung, Production-Sperre, Leerzielprüfung und Pre-Restore-Sicherungsdump sind statisch abgesichert |
| API-Auth-Oberflächenvertrag | `npm run test:api-auth-surface-contract` | Jede API-Route hat einen expliziten Auth-Marker oder ist als bewusst öffentliche/signaturgeschützte Sonderroute klassifiziert |
| Monitoring-Fehlerroute | `npm run test:monitoring-error-contract` | Fehler-POSTs akzeptieren nur Objekt-Payloads mit begrenzten Typen; Monitoring-Reads und -Writes sind rate-limited |
| Integrations-/Demo-/Feedback-Abuse-Schutz | `npm run test:integration-abuse-contract` | Demo-Seeding, Google-Kalenderimport und authentifizierte Feedback-Abfragen sind serverseitig rate-limited; Demo-Payloads werden als JSON-Objekt validiert |
| Verbleibende Mutations-Abuse-Kontrollen | `npm run test:remaining-mutation-abuse-contract` | Google-Widerruf, Papierkorb-Leerung und Avatar-Änderung sind rate-limited; Recovery-Verifikation und Avatar-Änderung validieren Objekt-Payloads |
| Activity-Schreibschutz | `npm run test:activity-abuse-contract` | Activity-Erstellungen sind pro Benutzer rate-limited und akzeptieren nur Objekt-Payloads; Metadaten-Arrays werden verworfen |
| Billing-/OAuth-Integrationsschutz | `npm run test:billing-integration-security-contract` | Stripe-Portal und Google-OAuth-Verbindungen sind rate-limited; Stripe-Datenbankfehler werden generisch beantwortet |
| Profil-/Onboarding-/Invite-Abuse-Schutz | `npm run test:profile-onboarding-invite-abuse-contract` | Onboarding, Profiländerungen, Präferenzen und Invite-Annahme sind pro Benutzer serverseitig rate-limited |
| KI-Ausgabevalidierung | `npm run test:ai-output-validation-contract` | Priority-Analysis, Priority-AI, Follow-up-E-Mail, Lead-Memory, Activity-Analysis, Meeting-Prep, Chat, Sales-Copilot und Lead-Follow-up akzeptieren nur begrenzte Ergebnisobjekte und fail-closed bei ungültigem Modell-Output |
| Vollständige lokale API-Security-Contracts | `node --test tests/*contract.test.mjs` | 44 Tests in 31 Contract-Dateien bestanden; umfasst Auth-Surface, Request-/Feldvalidierung, Rate-Limits, Abuse-Schutz, Fehlerleaks, KI-Ausgaben, Exporte, Dateien, Kalender, Workspaces, Health und Cron |
| Lead-Analyse-/Berechnungs-Endpunkte | `npm run test:lead-analysis-security-contract` | Lead-Analyse gibt keine internen Exception-Texte aus; Analyse, Next-Action und Score sind gegen wiederholte Requests rate-limited |
| Benachrichtigungs-/Usage-Reads | `npm run test:notifications-usage-security-contract` | Notifications gibt keine internen Exception-Texte aus; Benachrichtigungs- und Usage-Reads sind rate-limited |
| Datenintensive und privilegierte Reads | `npm run test:data-read-abuse-contract` | Search ist auf 100 Treffer je Abfrage begrenzt; Forecast, Workspaces und Platform-Admin-Reads sind rate-limited |
| Exporte und Dateien | `npm run test:export-file-security-contract` | Lead-/Customer-Exporte und Datei-Reads/-Deletes sind rate-limited; Branch-API und Storage-Bucket begrenzen Dateien auf 4 MiB |
| Kalender-, Automations- und Mitglieder-Reads | `npm run test:calendar-workspace-security-contract` | Kalender- und Automations-Reads sind rate-limited; Workspace-Members validiert die UUID und begrenzt Requests |
| Allgemeine Reads und OAuth-Callback | `npm run test:general-api-read-security-contract` | Leads-, Activity- und Permissions-Reads sowie der Google-OAuth-Callback sind rate-limited |
| Verbleibende KI-/Lead-E-Mail-Eingaben | `npm run test:remaining-ai-input-security-contract` | AI-Insight, AI-Lead-Score, E-Mail-Generator und Lead-E-Mail validieren JSON-Objekte, Eingaben bzw. Ausgabegrenzen und Rate-Limits |
| Health-/Cron-Sonderrouten | `npm run test:health-cron-security-contract` | Öffentliche Health-Pings sind IP-rate-limited; Alerts, Automations und Notifications verlangen weiterhin constant-time geprüfte Cron-Secret-Autorisierung |
| AI-Chat-/Lead-Follow-up-Eingaben | `npm run test:ai-chat-followup-input-contract` | AI-Chat und Lead-Follow-up akzeptieren nur JSON-Objekte, validieren IDs und parsen Provider-Output typisiert |
| Supabase Storage-/Realtime-Repositoryvertrag | `npm run test:supabase-storage-realtime-contract` | Storage-Bucket privat; Migration `20261203160000` setzt 4 MiB; Ordnerzugriff nur für authentifizierte Workspace-Mitglieder; lokale API-/Realtime-/Storage-Limits statisch geprüft |
| Supabase-RLS-Helper-Grants | `npm run test:supabase-function-grant-contract` | Organization-/Workspace-RLS-Helper sowie die drei ergänzenden öffentlichen Funktionen sind nicht mehr für `anon`, sondern nur für `authenticated` ausführbar |

Die RLS-Matrix, der RLS-Leak-Check und der Automation-Idempotenztest wurden gegen
unbeabsichtigte Remote-Ausführung gehärtet: `CLOSEFLOW_LOCAL_DB=1` ist der sichere lokale
Pfad; ein Remote-Test benötigt weiterhin die explizite Freigabe
`CLOSEFLOW_ALLOW_REMOTE_RLS_TEST=YES`. Im lokalen Pfad verwendet der Automation-Test die
Loopback-Postgres-Verbindung und liest `.env.local` nicht.

Die zentralen Workspace-RLS-Hilfsfunktionen `is_workspace_member` und
`is_workspace_manager` sowie `can_write_workspace`, `create_onboarding_workspace` und
`update_updated_at_column` sind durch Migrationen auf `authenticated` beschränkt;
`public` und `anon` erhalten keine RPC-Ausführungsrechte mehr.

### Nicht als erledigt zu markieren

- **RLS und Datenbankrechte:** Repository-Migrationen und lokale Tests sind kein Beleg für den
  aktuellen Live-Schema-, Grant-, Storage- oder Realtime-Zustand. Dafür braucht es einen
  reproduzierbaren Produktions-/Staging-Abgleich und negative Tests mit zwei Test-Workspaces.
- **Authentifizierung:** MFA, E-Mail-Bestätigung, Login-/Recovery-Limits, Session-Widerruf und
  privilegierte Provider-Konten müssen zusätzlich in den jeweiligen Konsolen und mit einer
  autorisierten Testmatrix verifiziert werden.
- **CSP:** Die Anwendung verwendet eine nonce-basierte CSP für Seiten. Eingeloggte Seiten und
  das reale Vercel-Deployment sind noch nicht vollständig browserseitig geprüft.
- **Provider und Datenresidenz:** Azure, Vercel, Supabase, Google, Resend, Stripe und GitHub
  haben jeweils eigene Live-Konfigurationen, Logs, Speicherorte, Unterauftragsverarbeiter und
  Vertragsgrundlagen. Der Repository-Code kann diese Nachweise nicht ersetzen.
- **Azure-Prüfung vom 2026-11-12:** Die Anmeldung mit MFA wurde erfolgreich abgeschlossen und
  die Ressource `closeflow-openai-de` schreibgeschützt geöffnet. Bestätigt sind Status
  `Active`, API-Kind `OpenAI`, Tarif `Standard`, Resource Group `closeflow-rg` und Region
  `Germany West Central` unter dem Abonnement `CloseFlow`. Die Foundry-Ansicht konnte in der
  Portal-Session wegen eines clientseitigen IndexedDB-/Ladefehlers nicht belastbar ausgewertet
  werden. Deshalb bleiben konkreter Deploymentname, tatsächlicher Endpoint, Modellrouting,
  Global-Standard-/Regionalmodus, Logging/Retention, Netzwerkzugriff und Budgetalarme offen.
- **Supabase-Prüfung vom 2026-11-12:** Das Projekt `closeflow` ist im Organisationskonto
  `jhandersch` erreichbar und zeigt die Region `eu-central-1`. In
  `Authentication → Sign In / Providers` sind „Confirm email“, Google und Azure aktiviert;
  Telefon, SAML und die übrigen nicht benötigten Provider sind deaktiviert. In
  `Authentication → Multi-Factor` ist TOTP aktiviert, maximal sind 10 Faktoren pro Nutzer
  zulässig, SMS-MFA ist wegen des Free-Plans deaktiviert und die Begrenzung von AAL1-Sessions
  auf 15 Minuten ist aktiviert. Die Session-Seite zeigt Access-Tokens mit 3.600 Sekunden,
  aktivierte Erkennung und Widerruf kompromittierter Refresh-Tokens sowie ein
  Wiederverwendungsfenster von 10 Sekunden. Globale Sessiondauer und Inaktivitätslimit sind
  im Free-Plan nicht konfigurierbar und stehen auf „never“. Die Auth-Rate-Limits sind
  30 E-Mails/Stunde, 150 Token-Refreshes/5 Minuten, 30 Token-Verifikationen/5 Minuten,
  30 Sign-in-/Sign-up-Anfragen/5 Minuten und 60 Sekunden Mindestabstand pro Nutzer.
  CAPTCHA-Schutz wurde am 2026-11-12 im Supabase-Dashboard aktiviert. Die Login-Seite
  verwendet den öffentlichen `NEXT_PUBLIC_CAPTCHA_SITE_KEY` und übergibt hCaptcha-Tokens
  bei Login, Registrierung, Magic Link und Passwort-Reset; das private Secret bleibt
  ausschließlich in Supabase. Der lokale Browser-End-to-End-Test wurde am 2026-11-13
  erfolgreich durchgeführt: CAPTCHA gelöst, Login akzeptiert und Dashboard mit der
  Test-Session geladen. Die Produktionskonfiguration und ein Produktionsbrowser-Test
  bleiben wegen des derzeit deaktivierten Deployments offen. Der Schutz gegen
  bekannte/geleakte Passwörter bleibt im Free-Plan deaktiviert. Am 2026-11-14 wurde
  `.env.local` von der gehosteten Supabase-URL auf `http://127.0.0.1:54321` umgestellt.
  Publishable-, anon- und service-role-Schlüssel stammen nun aus der lokalen
  Supabase-CLI; lokale Testvariablen sind auf Loopback und `CLOSEFLOW_LOCAL_DB=1` gesetzt.
  Die lokale Auth-Health-Prüfung gab HTTP 200 zurück. Am 2026-11-15 wurde zusätzlich
  ein synthetisches `.invalid`-Testkonto lokal registriert; hCaptcha wurde manuell gelöst,
  Supabase stellte eine Session aus und die Anwendung leitete in das Onboarding weiter.
  Beim folgenden lokalen Auth-Test fiel ein `profiles.username`-Schemafehler auf: Die
  Profil-API erwartete die Spalte, in den Migrationen fehlte sie. Migration
  `20261115182300_add_profile_username.sql` ergänzt die optionale Spalte. Da in der
  lokalen Datenbank die Supabase-Migrationshistorie fehlt, wurde ausschließlich diese
  additive Änderung direkt auf der Loopback-Datenbank angewendet; die Profil-API liefert
  danach HTTP 200. Die Rollenspalte wird nicht aus der Datenbank gelesen; die API erhält
  das optionale Rollenfeld aus `app_metadata`. Produktionsdatenbank und Hosting wurden
  nicht verändert.
  Die lokale Instanz hat `auth.captcha` nicht aktiviert; dieser Test belegt daher den
  Client-Tokenpfad und den Session-/Onboardingpfad, nicht die serverseitige Ablehnung
  ungültiger CAPTCHA-Tokens. Ein Testvertrag deckt die CAPTCHA-Weitergabe für Login,
  Signup, Magic Link und Passwort-Reset ab. Session-Sicherheits-Contracts für globalen
  Sessionwiderruf nach Passwortänderung sowie 30-Minuten-Inaktivitäts-Timeout bestanden
  (3/3). Am 2026-11-15 wurde der lokale Passwort-Reset mit dem synthetischen Konto
  `security-check-20261115@example.invalid` und manuell gelöstem hCaptcha durchgeführt.
  Die Anwendung bestätigte den Versand; Mailpit fing genau eine Recovery-Mail für dieses
  Konto ab und `auth.users.recovery_sent_at` sowie ein gesetzter Recovery-Token bestätigten
  den lokalen Auth-Vorgang. Kein externer Mailversand, keine Produktions- oder
  Vercel-Änderung. Am 2026-11-15 wurde anschließend auch ein Magic Link für dasselbe
  synthetische Konto angefordert; Mailpit fing genau eine Nachricht mit dem Betreff
  „Your CloseFlow sign-in link“ ab. Am 2026-11-17 wurde ein neuer Link angefordert,
  abgefangen und über `127.0.0.1:54321/auth/v1/verify` mit aktiviertem PKCE geöffnet.
  Der Callback leitete auf `127.0.0.1:3000/onboarding` weiter; die Onboarding-Seite
  wurde mit aktiver lokaler Session erreicht. Die lokale GoTrue-Instanz hat
  `auth.captcha` nicht aktiviert; die serverseitige Ablehnung ungültiger
  CAPTCHA-Tokens bleibt daher unbelegt. Produktionsabnahme bleibt offen.
  Die Datenbankansicht zeigt für die gelisteten `public`-Tabellen jeweils „Disable RLS“,
  damit ist RLS dort aktiviert. Der Storage-Bucket `closeflow-files` ist privat konfiguriert,
  hat drei Policies und ein 20-MB-Limit. Geplante Backups/PITR sind im Free-Plan nicht
  verfügbar. Die Storage-Policy-Ansicht bestätigt für `closeflow-files` genau drei Policies:
  `SELECT`, `INSERT` und `DELETE`, jeweils ausschließlich für `authenticated`; unter
  `storage.objects` und `storage.buckets` sind keine zusätzlichen Policies angelegt.
  Die Database-Functions-Ansicht listet die produktiven Funktionen und markiert die
  `SECURITY DEFINER`-Funktionen als „Definer“. Die zuvor schreibgeschützt festgestellten
  `anon`-EXECUTE-Grants auf `can_write_workspace`, `create_onboarding_workspace`,
  `is_workspace_manager`, `is_workspace_member` und `update_updated_at_column` wurden
  am 2026-11-12 kontrolliert widerrufen. Eine nachfolgende Grant-Abfrage bestätigt für
  diese Funktionen keine `anon`-Zeile und weiterhin `authenticated`-Ausführungsrechte.
  Die Datenbankansicht
  „Pipelines“ zeigt keine konfigurierten externen Pipelines. Eine direkte Abfrage von
  `pg_publication_tables` ergab 0 Tabellen in `supabase_realtime`; damit ist derzeit
  keine Realtime-Tabelle veröffentlicht. Die Repository-Prüfung findet ebenfalls keine
  Nutzung von `supabase.channel()` oder `postgres_changes`; Realtime ist für die aktuelle
  Anwendung daher bewusst nicht aktiviert. Eine spätere Realtime-Einführung benötigt eine
  separate Tabellen-/Publication-Prüfung.
- **Backup/Restore, Monitoring und Incident Response:** Ein lokaler oder manueller Test ist
  kein Nachweis für automatisierte Backups, Storage-Sicherung, Alarmzustellung, RPO/RTO oder
  eine isolierte Wiederherstellung.
- **Externer Penetrationstest:** API-, Web-, Cloud-, Auth-, KI- und Business-Logic-Tests
  müssen ausdrücklich autorisiert, in einer freigegebenen Umgebung durchgeführt und
  anschließend unabhängig nachgetestet werden.

### Freigabeentscheidung

Der Status bleibt **NO-GO**. Es wurden im Rahmen dieses Abgleichs keine Azure-Deployments,
Produktionsvariablen, Provider-Konfigurationen oder Live-Daten geändert. Eine Freigabe ist
erst möglich, wenn die offenen P0-Nachweise, die Datenschutz-/Vertragsprüfung, Backup/Restore,
die Live-Konfigurationsprüfung und der externe Retest abgeschlossen und dokumentiert sind.

Die geprüften Workspace-, Profil-, MFA-, Billing-, Stripe-, Automations-, Import-,
Kalender-, Aktivitäts-, Export-, Onboarding- und Löschrouten geben bei Datenbankfehlern
nur noch generische Fehler aus und protokollieren die technische Ursache serverseitig.
Die verbleibenden sichtbaren Fehlermeldungen stammen aus Autorisierungs-/Rate-Limit-
Helfern oder zentralen User-Facing-Sanitizern.

Die lokalen Integrationsnachweise wurden ohne Produktionszugriff gegen die lokale Supabase-
Umgebung (`127.0.0.1`) und einen lokalen Next.js-Server ausgeführt:

- `test:local-permissions`: alle Owner-/Admin-/Member-/Viewer-, Workspace-Wechsel- und
  Tenant-Isolationsprüfungen bestanden.
- `test:rls-matrix` und `test:rls-leak`: alle Cross-Tenant-Schreib- und Leseprüfungen
  bestanden; keine Fremd-Workspace-Daten sichtbar.
- `test:local-import-limits` und `test:local-import-export`: Quoten, Parallelimporte,
  Duplikatvermeidung, XLSX-Export, CSV-Fehlerfälle und Tenant-Isolation bestanden.
- `test:local-lead-duplicates`, `test:local-customer-import` und
  `test:local-legacy-invite`: atomare Duplikatlogik, parallele Customer-Imports und
  Invite-Akzeptanz einschließlich Replay-/Rollenprüfungen bestanden.
- `test:local-delete-rpc` und `test:local-onboarding-delete`: transaktionale Löschung,
  Rollback, MFA-AAL2, Onboarding und Shared-Workspace-Schutz bestanden.
- `test:automation-idempotency`: lokale Deduplizierung, Status-Update und Cross-Workspace-
  Blockade bestanden.

Die lokalen Integrationsnachweise ersetzen weiterhin keine Live-/Staging-Prüfung; die 44
statischen Tests in 31 lokalen Security-Contract-Dateien sind davon unabhängig bestanden.

Eine verteilte Rate-Limit-/Live-Prüfung aller API-Routen sowie DAST und Provider-Live-Nachweise
bleiben offen.

Am 2026-11-21 wurden nach Wiederherstellung der lokalen Docker-/Supabase-Datenbank
`test:rls-matrix` und `test:rls-leak` erneut ausschließlich lokal ausgeführt. Die
Cross-Tenant-Matrix bestand für alle 20 Workspace-Tabellen; der Leak-Check konnte
synthetische Fremd-Tenant-Zeilen in 31/31 geprüften Tabellen anlegen und prüfte mit
vorhandenen Testzeilen alle 33 `public`-Tabellen. Dabei wurde eine vorherige Fixture-Lücke
für `user_integrations` geschlossen; künftig schlägt der Test fehl, wenn eine Tabelle
unbepflanzt bleibt. Alle Testdaten wurden transaktional zurückgerollt. Produktions- und
Remote-RLS-/Browserprüfungen bleiben offen.

Im selben lokalen Stack war die Berechtigungsdatenbank noch vor den Workspace-Hardening-
Migrationen. Nach deren lokaler, transaktionaler Anwendung bestanden `test:local-permissions`
(13 Prüffälle) und `test:local-onboarding-delete` (15 Prüffälle) gegen eine Loopback-Next.js-
Instanz. Zusätzlich bestanden `test:local-lead-duplicates` (5), `test:local-delete-rpc` (3)
und `test:local-legacy-invite` (10). Damit wurden Rollenrechte, direkte Schreibsperren,
Workspace-Wechsel, Invite-Replay, Lösch-Rollback, AAL2 und Tenant-Erhalt erneut lokal belegt.
Die Testkonten und Workspaces wurden durch die Skripte bereinigt.

Am 2026-11-21 wurde außerdem der authentifizierte Browser-Smoke lokal über Loopback
abgeschlossen: Das Dashboard zeigte die erwartete Test-Session und Kennzahlen; unter
`/leads` wurde der synthetische Lead nach einem anfänglichen 401 und einem erfolgreichen
Retry vollständig angezeigt. Ein anschließender Profilabruf lieferte HTTP 200. Die
Browserprobe hatte somit einen vorübergehenden Auth-Fehler, der nach dem Retry nicht
reproduziert wurde. Das markierte Testkonto, der Workspace und der Lead wurden danach
gezielt gelöscht und ihre Abwesenheit verifiziert. Produktionsbrowser-, Remote-RLS- und
Providerprüfungen sowie die organisatorische Freigabe bleiben offen; der Produktionsstatus
ist weiterhin **NO-GO**.

**Supabase-Auth-Abhängigkeit (2026-12-04):** Repository-Suche und `npm explain`
zeigten keine Verwendung von `@supabase/auth-helpers-nextjs`; es war nur direkte
Root-Abhängigkeit. Gemäß der offiziellen
[Supabase-Migrationsanleitung](https://supabase.com/docs/guides/auth/server-side/migrating-to-ssr-from-auth-helpers)
wurde das abgekündigte Paket aus `package.json` und Lockfile entfernt. `@supabase/ssr`
bleibt als SSR-Paket bei 0.12.5. Ein neuer Dependency-Policy-Test kontrolliert Manifest,
Lockfile und CI-Aufruf. Der Removal-Commit `e63ba94383d876c8ab216cee589e90410706904a`
bestand bereits in Remote-CI, CodeQL, Snyk und Vercel; ZAP meldete 0 FAIL bei 87 URLs.
Der zusätzliche Policy-Test besteht lokal sowie remote in [CI 47433172669](https://github.com/jhandersch/closeflow/actions/runs/47433172669); CodeQL [47433172645](https://github.com/jhandersch/closeflow/actions/runs/47433172645), Snyk und Vercel waren ebenfalls erfolgreich. Die Pipeline bestand `npm ci`, Typecheck, Tenancy-Guard, Production-Build, Unit-/Security-Tests, Audit, Lizenzcheck, SBOM-Erstellung, Crawler-Smoke und passiven ZAP-Lauf. Die aktuellen Artefakte sind [ZAP](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15895730182), [SBOM vollständig](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15893034681) und [SBOM Runtime](https://api.github.com/repos/jhandersch/closeflow/actions/artifacts/15892989941). Ein bestehender CodeQL-Regex-Escaping-Hinweis im Supabase-Grant-Contract wurde durch feste Muster behoben; der Contract besteht lokal 10/10 und CodeQL für den Folgecommit ist grün.

Der Windows-Node-Test-Runner meldet beim parallelen Start einzelner Dateien `spawn EPERM`; die fokussierten Auth-/MFA-/hCaptcha-Suiten wurden deshalb mit Node-Test-Isolation `none` erneut ausgeführt und bestanden 8/8. Kein Produktionssystem wurde durch diese Änderungen verändert; Go-live bleibt **NO-GO**.

Am 2026-11-21 wurde die Cache-Sicherheitsprüfung fortgesetzt: Next.js 16 cached Route
Handler standardmäßig nicht, dennoch setzte die Anwendung für API-Antworten bislang keine
einheitliche HTTP-Cache-Anweisung. `next.config.ts` versieht deshalb alle `/api/*`-Routen
mit `Cache-Control: private, no-store`; öffentliche Seiten und statische Assets bleiben
unverändert. Der API-Surface-Contract prüft diese Konfiguration in CI. Nach erfolgreichem
Release-Build bestätigte ein lokaler `next start`-Test die Header tatsächlich auf `/api/profile`
(401) und `/api/health` (200). Eine Prüfung der Antwortheader im Produktions-CDN ist
weiterhin nicht erfolgt.

**Produktions-RLS-/Aufruferabgleich (2026-12-03):** Live-`pg_policies` zeigt 21 Policies über `is_workspace_member`, 24 über `can_write_workspace`, vier über `is_workspace_manager`, drei über `workspace_role_of` und drei Storage-Policies über `can_access_workspace_file_folder`. Die aktuellen Live-Bodies von `is_workspace_member`, `is_workspace_manager`, `can_write_workspace` und `workspace_role_of` prüfen weder JWT-AAL2 noch eine aktive AAL2-Session. Daraus folgt statisch: direkter REST/RLS-Zugriff kann derzeit für Owner/Admin auf diese workspaceweiten Daten zugreifen bzw. schreiben, obwohl die Branch-Migrationen `20261130150000`, `20261202100000` und `20261130180000` die AAL2-/Session-Grenzen ergänzen. Es wurden keine schreibenden Live-Probes ausgeführt. Die vier Organisationstabellen haben zusätzlich zehn alte Manager-/Mitglieds-Policies über `is_organization_member`/`is_organization_manager`; für den entfernten App-Hook existiert keine Quellaufrufstelle, die Tabellen-/RPC-Grants sind live aber bis `20261130100000` offen. Aktive App-Aufrufstellen sind in Routes/Libraries für Invite-Annahme/-Erstellung, Workspace-Erstellung, Import-Lock, Lead-Duplikat-/Trash-Operationen, Recovery-Code-Verbrauch, Kontolöschung, Rate-Limits, Usage-Quota und Audit-Retention lokalisiert. Zwei Task-only-RPCs (`soft_delete_lead_tasks`, `restore_lead_tasks`) haben keinen App-Aufrufer; Migration `20261203150000` entzieht ihnen Browser-EXECUTE. Die vollständige methoden-/objektbezogene Route-Matrix und Zielsystem-Negativtests bleiben offen.

**Release-Artefakt-Signierung (2026-12-04):** Da GitHub Artifact Attestations für private Repositories Enterprise Cloud voraussetzen (Tarif im Projekt nicht belegt), wurde eine alternative Sigstore/Cosign-Keyless-Route in `.github/workflows/release-signing.yml` hinzugefügt. Sie läuft erst bei `release: published`, baut aus dem getaggten Commit ein Quellarchiv und vollständige/Runtime-SBOMs, erstellt SHA256SUMS und signiert/verifiziert alle vier Dateien mit einem kurzlebigen Zertifikat aus GitHub OIDC und einem Sigstore-Bundle inklusive Transparenznachweis. Der Build-Job hat nur `contents: read`; nur der separate Job ohne Checkout/Projektcode erhält OIDC- und Release-Schreibrechte. Die Signaturidentität wird auf dieses Repository, genau diesen Workflow und genau diesen semantischen Tag beschränkt. Der Contract prüft Trigger, Actions-SHA-Pins, Berechtigungstrennung und Signier-/Verify-Aufruf; er besteht lokal. Der tatsächliche Signaturlauf kann erst nach Veröffentlichung eines Releases belegt werden; Vercel-Produktionsbuilds sind nicht Bestandteil dieses Quell-/SBOM-Pakets. Kontrolle 06.13 bleibt deshalb teilweise, Release und Produktionsfreigabe **NO-GO**.

Der gezielte lokale `npm run build`-Versuch startete Next.js 16.4.6 und lud `next.config.ts`, brach dann jedoch beim Abruf der Google-Fonts Manrope und Space Grotesk ab (`Failed to fetch ... fonts.googleapis.com`), bevor ein Build-Artefakt entstand. Die Sandbox hat keinen Netz-Zugriff auf Google Fonts; deshalb ist der lokale Production-Build nicht als bestanden gewertet. Der CI-Build mit normalem Runner-Netzwerk muss diese Prüfung noch bestätigen.
