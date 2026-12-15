# Fortschritt: ChatGPT-Sicherheitsumsetzungshandbuch

Stand: 2026-11-12. Original: [`security-audit-handbook.md`](./security-audit-handbook.md), exakt übernommener Text mit 1.057 Zeilen. Die Statusangaben unten bewerten den Abgleich dieses Handbuchs, nicht die separate 182-Punkte-Checkliste. Ein Kapitel gilt nur dann als abgeschlossen, wenn alle darin genannten Kontrollen belegt sind; ein Code-Review allein ist keine Produktionsabnahme.

## Kapitelstatus

| Teil | Bereich | Status | Bisheriger Abgleich und offene Punkte |
|---|---|---|---|
| 1 | Sicherheitsarchitektur und Bedrohungsmodell | 🟡 Repository-Abgleich abgeschlossen; externe Abnahme offen | 13 Datenflüsse, 13 Vertrauensgrenzen, Datenklassen, Secrets-Namen, 72 API-Routen, Admin-Zugänge und THR-001–014 dokumentiert: [`security-architecture-inventory.md`](./security-architecture-inventory.md). Supabase-Projekt `closeflow` bestätigt `eu-central-1`; in der Auth-Konsole sind E-Mail-Bestätigung sowie Google- und Azure-Provider aktiviert. 0 Edge Functions und die übrigen Supabase-Einstellungen müssen noch separat verifiziert werden. Resend bestätigt verifizierte Domain in Ireland und keine Webhooks. Avatar-URL-Ausleitung im Repository blockiert; Deployment und Netzwerktest fehlen. Vercel-Projekt-Datenfreigabe für KI-Modelltraining deaktiviert, gespeichert und nach Reload geprüft; Teamoption unverändert. Stripe-Sandbox/Testansicht geöffnet; Produktionskonto nicht verifiziert. Google Cloud zeigt OAuth extern/„In Produktion“, 1/100 Nutzer und zwei Webclients, aber keine registrierten sensiblen/eingeschränkten Scopes; Integrations-Client und Callback sind bestätigt, produktive Zuordnung und Einwilligung offen. Azure-Ressource `closeflow-openai-de` ist im Tenant sichtbar, aktiv, vom Typ OpenAI, im Resource Group `closeflow-rg`, in `Germany West Central` und im Tarif `Standard`; die Konsole weist `gpt-4.1-mini` als Global Standard aus. Globale Inferenz und ihre Datenschutzfolgen sowie die produktive Endpoint-/Deployment-Zuordnung müssen weiterhin entschieden bzw. verifiziert werden. Vercel-Funktionsregion/Logs, frühere KI-Empfänger/Retention, Azure-/SMTP-Aufbewahrung und Stripe-Live-Konfiguration bleiben offen. |
| 2 | Identität und Authentifizierung | 🟡 Teilweise | Authentifizierungswege und API-Auth stichprobenartig geprüft; lokaler hCaptcha-Login und lokale Registrierung bis zur Onboarding-Session im isolierten Supabase-Stack getestet. Passwort-Reset und Magic-Link-Zustellung wurden lokal mit synthetischem `.invalid`-Konto und manuell gelöstem hCaptcha bestätigt; beide E-Mails wurden von Mailpit abgefangen. Der frische Magic-Link wurde am 2026-11-17 über den lokalen Auth-Callback geöffnet und führte zur aktiven Onboarding-Seite. Für den Passwort-Reset ist zusätzlich der lokale Recovery-Token registriert. Am 2026-11-17 wurde lokal mit hCaptcha-Test-Sitekey/Test-Secret geprüft: ungültiger Token wurde HTTP 400/`invalid-input-response` abgewiesen, gültiger Test-Token lieferte HTTP 200 und eine lokale Recovery-Mail. Die Test-Konfiguration wurde danach wieder deaktiviert. TOTP ist für das einzige derzeit ermittelte privilegierte Konto aktiviert (1/1). Passkey-als-Erstfaktor-plus-TOTP-Zweitfaktor ist lokal end-to-end 4/4 geprüft; Hosted-Beta-Aktivierung, Production-Live-Abnahme, E-Mail-Bestätigungs-End-to-End-Test und vollständige Anbieter-Abnahme bleiben offen. |
| 3 | Workspace-Isolation und Multi-Tenant-Sicherheit | 🟡 Weit fortgeschritten | RLS- und `SECURITY DEFINER`-Review, lokale RLS-Matrix und Produktionsmatrix durchgeführt. Viewer-RPC-Lücke und `lead_automations`-Workspace-Policy behoben; die zurückgerollte Produktionsmatrix hatte danach 0 FAIL. Am 2026-11-18 wurde Migration `20261118120000_enforce_viewer_read_only_contract.sql` lokal angewandt und die komplette RLS-Matrix sowie der Leak-Check bestanden. Am 2026-11-19 wurde der Produktions-Migrationsverlauf mit dem Live-Schema abgeglichen: 17 bereits vorhandene Migrationseffekte im Ledger nachgetragen und die zwei fehlenden Sicherheitsmigrationen mit Supabase CLI angewandt; alle lokalen Migrationen sind nun im Remote-Ledger verzeichnet. Der Read-only-Katalogcheck bestätigte die MFA-Consume- und E-Mail-Bestätigungs-Guards. Am 2026-11-21 wurden nach Wiederherstellung von Docker/Supabase die lokalen Migrationen `20261027030000_harden_workspace_management_rls.sql` und `20261027020000_restrict_privileged_workspace_invites.sql` abgeglichen. RLS-Matrix, Leak-Check, Rollen-/Workspace-Switching-, Invite-, Lösch- und Onboarding-Integrationen bestanden lokal. Eine neue Produktions-RLS-Negativmatrix wurde nicht ausgeführt; Produktions- und externe Abnahme bleiben offen. |
| 4 | Next.js 16 und Anwendungssicherheit | 🟡 Weit fortgeschritten | Security-Header, CSRF/SSRF, Request-Limits, Open-Redirect-Fix, Client/Server-Secrets und Nonce-CSP geprüft. Öffentliche Seiten unter CSP lokal getestet; eingeloggte Seiten auf Vercel fehlen. Cache-Sicherheit ist nicht vollständig überprüft. |
| 5 | API- und Webhook-Sicherheit | 🟡 Weit fortgeschritten | Authentifizierung für 72 API-Routen statisch geprüft; Stripe-Signatur und Webhook-Verhalten geprüft; signierte Feedback-Links laufen nach 30 Tagen ab; Fehler-/CSRF-/SSRF-Kontrollen sowie lokale Schema-/Missbrauchsverträge bestanden. Verteilte Live-Rate-Limit-Prüfung, DAST und externe Abnahme aller Routen bleiben offen. |
| 6 | KI-Sicherheit mit Azure OpenAI | 🟡 Code-Prüfung abgeschlossen, Abnahme offen | Gemeinsamer Prompt-Guard, Workspace-Lead-Prüfung, Datenminimierung, Request-/Token-Limits und Telemetrie verbessert; `test:ai-cost` 21/21, `test:ai-routes` 10/10, Typecheck, Lint, GitHub-CI und CodeQL erfolgreich. Live-Red-Team, Azure-Datenschutz-/Region-/Aufbewahrungsprüfung und vollständige Ausgabevalidierung offen. Details: [`ai-security-review.md`](./ai-security-review.md). |
| 7 | Stripe, Google OAuth und Resend | 🟡 Teilweise | Google-Token-Verschlüsselung, OAuth-State und Widerruf geprüft; fehlender Widerruf bei Kontolöschung behoben. Im Google-Cloud-Projekt `closeflow-503114` sind zwei Web-OAuth-Clients und die produktive Callback-URI sichtbar; Gmail API und Google Calendar API sind aktiviert. Resend-Templates geprüft. Lokale Stripe-, Google-Integrations-, Billing-, CSP-, CSRF- und Cron-Contracts bestanden (15/15). Google-Verifizierungsstatus, beantragte Scope-Klassifizierung, Stripe-Live-Konfiguration, Resend-Absender-Domain im Live-Betrieb und Provider-Retentions-/Log-Nachweise bleiben offen. |
| 8 | Infrastruktur und Lieferkette | 🟡 Teilweise | GitHub Actions CI, CodeQL, Dependabot, SBOM und Lizenzprüfung vorhanden; CI und CodeQL für den KI-Sicherheitscommit erfolgreich. Am 2026-11-21 wurden die in Workflows verwendeten Actions auf unveränderliche Commit-SHAs gepinnt und ein eigener Contract-Test ergänzt. Audit-Log-Oberfläche und bekannte Ereignis-/Payload-Bezeichnungen sind lokalisiert und mit Tests abgesichert. Der Security-Upgrade von Next 16.4.1 auf 16.4.6 wurde zunächst in separater Worktree validiert und anschließend in den Haupt-Checkout übernommen. `npm run verify:release` besteht; `npm run lint` endet mit 0 Fehlern und 127 Warnungen. `npm audit` meldet nach kompatiblen TypeScript-ESLint-/minimatch-Updates 0 Schwachstellen. Anbieter-Tarife, Firewall/DDoS, vollständige Secret-/Zugriffsverwaltung und Betriebsparameter nicht vollständig unabhängig bestätigt. |
| 9 | Datenschutz und organisatorische Sicherheit | ⏳ Offen / P0 | Die Datenschutzerklärung enthält noch Platzhalter für Firma, Anschrift und Datenschutzkontakt und bezeichnet die Fertigstellung selbst als vor Produktivfreigabe erforderlich. Es fehlen belastbare Betreiberangaben, AVVs/Unterauftragsverarbeiter, Verarbeitungsverzeichnis, TOM-/DSFA-Entscheidungen, Verantwortliche und das übergreifende Löschkonzept. Die Aufbewahrung von `audit_logs` wurde auf 12 Monate festgelegt und die technische, begrenzte Bereinigung vorbereitet; produktiver Rollout und Prüfung bleiben offen. Keine gesetzlichen Angaben wurden erfunden; produktive Nutzung bleibt gesperrt. |
| 10 | Backup, Monitoring und Notfallmanagement | 🟡 Teilweise | DR-/Incident-Dokumentation, Health-Checks, Alerting und ein aktueller transaktionaler lokaler `public`-Restore (33 Tabellen, 0 Abweichungen, Rechte identisch, RLS 33/33) vorhanden. Eine 12-monatige Audit-Log-Aufbewahrung mit begrenzter täglicher Bereinigung ist implementiert; die Produktionsmigration wurde am 2026-11-21 angewandt und read-only verifiziert (0 abgelaufene Zeilen, 0 gelöschte Zeilen im Funktionstest, Ausführung nur für `service_role`). Der Vercel-Cron wird mit dem Code-Deployment aktiviert; erster Lauf und Alarmzustellung sind offen. Provider-Backups/PITR, externe/verschlüsselte Kopien und zeitgemessener Produktions-Restore sind nicht vollständig abgenommen. |
| 11 | Finale Go-live-Abnahme | ⏳ Offen / NO-GO | Die Produktionsfreigabe bleibt NO-GO: rechtliche und organisatorische P0-Punkte, Live-/Provider-Tests, Produktions-Rollout der Viewer-Migration sowie Betriebs-/Sign-off-Nachweise fehlen. Wartungsmodus bleibt aktiv; Schlüsselrotation bleibt bis zur abgeschlossenen Freigabevorbereitung am Ende. |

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
| Release-Gate | `npm run verify:release` | Tenancy-Guard und Production Build bestanden |
| CI-Grundschutz | `.github/workflows/ci.yml`, `.github/workflows/codeql.yml` | Typecheck, Tenancy-Guard, Sicherheits-Tests, Audit, SBOM, Lizenzprüfung und CodeQL konfiguriert |
| MFA-Recovery-Code-Verbrauch | `npm run test:mfa-recovery` plus atomisches Supabase-RPC | 2/2 bestanden; Migration muss noch in jeder Zielumgebung angewendet und live getestet werden |
| Session-Widerruf nach Passwortänderung | `npm run test:auth-session-security` | 2/2 bestanden; globale Sessions werden nach erfolgreicher Passwortänderung beendet |
| Fehlerantworten bei Invite-Akzeptanz | `npm run test:security-error-contract` | 1/1 bestanden; unerwartete Exception-Texte werden nicht an Clients zurückgegeben |
| Inaktivitäts-Session-Timeout | `npm run test:session-timeout` | 1/1 bestanden; authentifizierte Dashboard-Sessions werden nach 30 Minuten Inaktivität lokal abgemeldet |
| E-Mail-Bestätigung bei Invite-Annahme | `npm run test:invite-email-confirmation` | 1/1 bestanden; der atomare Invite-RPC verlangt bestätigte E-Mail, bindet den Invite an die Account-Adresse und löscht ihn nach Annahme |
| Rate-Limit-Ausfallverhalten | `npm run test:rate-limit-fail-closed` | 1/1 bestanden; in Produktion werden Requests bei nicht verfügbarem gemeinsamem Rate-Limiter blockiert statt durch einen lokalen Fallback unlimitiert weiterzulaufen |
| Kritische Billing-/Account-Mutationen | `npm run test:critical-rate-limit-coverage` | 1/1 bestanden; Account-Löschung und Stripe-Planänderung besitzen serverseitige Rate-Limits, Billing-DB-Fehler werden generisch beantwortet |
| JSON-Schema-Grundprüfung kritischer Writes | `npm run test:request-schema-contract` | 1/1 bestanden; Profil- und Workspace-Management-Routen akzeptieren nur JSON-Objekte und weisen ungültige Payloads mit 400 zurück |
| Feldvalidierung kritischer Writes | `npm run test:field-validation-contract` | UUIDs, Invite-E-Mail-Adressen und Profilfeld-Längen werden serverseitig begrenzt |
| Onboarding-, Lead- und Import-Payloads | `npm run test:write-route-validation-contract` | JSON-Objekte, Onboarding-Feldlängen und CSV-Größe (max. 5 MiB) werden serverseitig validiert |
| Kalender-, Automations-, Billing- und Datei-Payloads | `npm run test:remaining-write-validation-contract` | Kalender- und Automationsfelder, Stripe-Plan, Datei-Workspace und Dateipfad werden serverseitig begrenzt |
| Abuse-Limits für Kalender und Automationen | `npm run test:write-abuse-limit-contract` | Kalenderänderungen und Automationsmutationen sind pro Benutzer serverseitig rate-limited |
| Privilegierte Workspace-Mutationen | `npm run test:privileged-workspace-abuse-contract` | Workspace-Löschung, Invite-Widerruf, Rollenänderung, Mitgliederentfernung und Event-Restore besitzen Rate-Limits und UUID-Guards |
| Audit-Log-Zugriff | `npm run test:audit-log-access-contract` | Owner/Admin-Zugriff bleibt workspace-begrenzt, Ergebnisse sind auf 200 Einträge begrenzt und Abfragen rate-limited |
| Cron-Authentifizierung | `npm run test:cron-auth-contract` | Alert-, Automation- und Notification-Crons fail-closed bei fehlendem Secret und verwenden length-geprüften `timingSafeEqual`-Vergleich |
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
| Exporte und Dateien | `npm run test:export-file-security-contract` | Lead-/Customer-Exporte und Datei-Reads/-Deletes sind rate-limited; Datei-Uploads bleiben auf 20 MiB begrenzt |
| Kalender-, Automations- und Mitglieder-Reads | `npm run test:calendar-workspace-security-contract` | Kalender- und Automations-Reads sind rate-limited; Workspace-Members validiert die UUID und begrenzt Requests |
| Allgemeine Reads und OAuth-Callback | `npm run test:general-api-read-security-contract` | Leads-, Activity- und Permissions-Reads sowie der Google-OAuth-Callback sind rate-limited |
| Verbleibende KI-/Lead-E-Mail-Eingaben | `npm run test:remaining-ai-input-security-contract` | AI-Insight, AI-Lead-Score, E-Mail-Generator und Lead-E-Mail validieren JSON-Objekte, Eingaben bzw. Ausgabegrenzen und Rate-Limits |
| Health-/Cron-Sonderrouten | `npm run test:health-cron-security-contract` | Öffentliche Health-Pings sind IP-rate-limited; Alerts, Automations und Notifications verlangen weiterhin constant-time geprüfte Cron-Secret-Autorisierung |
| AI-Chat-/Lead-Follow-up-Eingaben | `npm run test:ai-chat-followup-input-contract` | AI-Chat und Lead-Follow-up akzeptieren nur JSON-Objekte, validieren IDs und parsen Provider-Output typisiert |
| Supabase Storage-/Realtime-Repositoryvertrag | `npm run test:supabase-storage-realtime-contract` | Storage-Bucket privat und auf 20 MiB begrenzt; Ordnerzugriff nur für authentifizierte Workspace-Mitglieder; lokale API-/Realtime-/Storage-Limits statisch geprüft |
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
Die Testkonten und Workspaces wurden durch die Skripte bereinigt; eine eingeloggte
Browser-/UI-Prüfung und jede Produktionsprüfung bleiben offen.

## Fortschreibung 2026-12-12 — Checklistenpunkt 1: MFA für privilegierte Konten

**Status: MFA-Abdeckung bestätigt; vollständige Live-Abnahme teilweise offen.** Der aktuelle
schreibgeschützte Produktions-Aggregatstand zeigt 1 Workspace-Konto mit Rolle `owner` oder
`admin`; davon hat 1 einen verifizierten Faktor in `auth.mfa_factors` und 0 haben keinen. Die
CloseFlow-Sicherheitsseite zeigt TOTP als aktiviert; der Kontoinhaber meldet, die Sitzung mit
MFA bestätigt zu haben. Die Abfrage gab weder E-Mail-Adressen noch Nutzer-IDs zurück.

### Reproduzierbare Nachweise

- Live-Supabase-Projekt `itqzelpofshmzeajvmma`: `ACTIVE_HEALTHY`, Region `eu-central-1`,
  PostgreSQL 17.6.1.121.
- Produktions-Abfrage (nur aggregierte Zähler): `workspace_members`-Rollen `owner`/`admin`
  gegen verifizierte Zeilen aus `auth.mfa_factors`: `1` privilegiertes Workspace-Konto,
  `1` Konto mit verifiziertem Faktor, `0` ohne verifizierten Faktor.
- Vercel-Preview, `GET /api/admin/overview` ohne Session: HTTP `401 Unauthorized`; keine
  Nutzerdaten im Response. Das belegt nur den anonymen Zugriffsschutz, nicht AAL1/AAL2.
- Production, `GET /login`: HTTP `503` mit der Wartungsseite und dem Passwortformular; die
  Anwendung bleibt im Wartungsmodus. Kein Maintenance-Passwort oder OTP wurde ausgelesen,
  protokolliert oder in Chat/Tests übertragen.
- Bestehende Anwendungsgates statisch geprüft: Login prüft Supabase-AAL und verlangt bei
  vorhandenem Faktor die MFA-Challenge; Admin- und ausgewählte privilegierte Routen verwenden
  `requireAal2` bzw. `requireMfaForWorkspaceRole`. Das beweist noch keine erzwungene MFA für
  jedes privilegierte Konto oder jede privilegierte Aktion.
- Lokale Contracts mit Node-Test-Isolation deaktiviert: MFA-Recovery `2/2`, Session-Schutz
  `2/2`, Workspace-Rollen `2/2`, generische Security-Fehler `1/1`, API-Auth-Oberfläche `1/1`.
  Der API-Auth-Oberflächenvertrag klassifiziert `/api/maintenance/access` ausdrücklich als
  öffentlich erreichbaren, aber passwort- und rate-limit-geschützten Sonderendpunkt.

### Offen und nächste Abnahme

- Lokale Live-Integration nicht ausführbar: Docker-Engine aus dieser Sitzung nicht erreichbar;
  `127.0.0.1:54321` und `127.0.0.1:3000` lauschten nicht. Daher wurde kein lokaler AAL1/AAL2-
  API-Integrationstest gestartet.
- Die MFA-Seite des Supabase-Dashboards blieb bei diesem Durchlauf im Ladezustand. Die frühere
  Dashboard-Notiz zur TOTP-Konfiguration wurde dadurch nicht erneut bestätigt.
- TOTP wurde seit der vorigen Zählung durch den Kontoinhaber in CloseFlow eingerichtet und
  aktiviert. Kein Seed, OTP oder Wartungszugangscode wurde ausgelesen, protokolliert oder geteilt.
- Noch offen ist ein sicherer Live-API-Nachweis: ein AAL1-Aufruf muss an den geschützten
  Audit-/Billing-Pfaden abgewiesen werden; ein bestätigter AAL2-Aufruf muss erfolgreich sein.
  Die Browser-Automation bot für diesen Durchlauf keinen `fetch`-Zugriff aus dem Seitenkontext;
  deshalb wurden keine geschützten Live-Antworten geladen oder ausgewertet. Das ist eine
  Werkzeuggrenze, kein bestandener oder fehlgeschlagener Endpunkt-Test.
- Bis diese AAL1/AAL2-Live-Probe abgeschlossen ist, bleibt die technische Live-Abnahme von
  Punkt 1 offen. OTP und Zugangscode bleiben ausschließlich beim Nutzer.

### Nachprüfung privilegierter Lesepfade — 2026-12-12

Bei der anschließenden Prüfung der privilegierten API-Pfade wurden zwei fehlende AAL2-Gates
gefunden und in `codex/security-checklist-item-1` behoben:

- `GET /api/audit-logs`: erforderte zuvor Owner/Admin-Rolle, las aber Auditdaten bereits mit
  einer AAL1-Session. Jetzt wird vor der Abfrage AAL2 verlangt.
- `GET /api/billing`: erforderte zuvor die Owner-Rolle, gab aber Abonnementmetadaten bereits
  mit einer AAL1-Session zurück. Jetzt wird vor der Abfrage AAL2 verlangt.

Regressionstest `tests/privileged-mfa-routes.test.mjs`: 2/2 bestanden. Zusammen mit den
MFA-Recovery-, Session-, Workspace-Rollen-, Security-Fehler- und API-Oberflächenverträgen
bestanden 10/10 Tests. ESLint für beide API-Routen und den neuen Test bestanden. Das sind
lokale Contract-Tests; ein eingeloggter AAL1/AAL2-Integrationstest steht noch aus.

Der letzte Production-Datenbank-Aggregatcheck zeigt 1 privilegiertes Workspace-Konto, 1 mit
verifiziertem Faktor und 0 ohne Faktor (Nachprüfung 2026-12-12 siehe unten). Direkte
PowerShell-HTTPS-Aufrufe aus der lokalen
Sitzung scheiterten am Proxyziel `127.0.0.1:9`; der Vercel-Live-Fetch konnte die offizielle
Domain und die Production-Deployment-URL erreichen. Beide liefern auf `/api/billing` und
`/api/audit-logs` HTTP `503` mit dem Wartungsmodus-Response und den Sicherheitsheadern. Damit
wurden die Production-Routen unter der Wartungssperre erreicht, aber ihre AAL-Prüfungen nicht
ausgeführt. Auf dem bereitgestellten Preview-Build liefern dieselben Endpunkte ohne Sitzung
HTTP `401 Unauthorized` und keine Daten. Die lokale Supabase-Datenbank auf `127.0.0.1:54321`
war ebenfalls nicht erreichbar. Daher fehlt weiterhin der authentifizierte AAL1/AAL2-Test.
Punkt 1 ist bei der Kontenabdeckung inzwischen erfüllt (1/1 Faktoren); die serverseitige
AAL1-Ablehnung und der AAL2-Erfolg bleiben als Live-Abnahme offen.

### Wartungszugang: Same-Origin-Request durch CSRF-Proxy blockiert — 2026-12-12

Der Nutzer meldete beim Absenden des Wartungszugangs `Cross-site request blocked`. Die offene
CloseFlow-Seite wurde geprüft: Browser-Origin `https://www.closeflowapp.de`, Formularziel
`/api/maintenance/access` relativ zur aktuellen Origin. Der zunächst gemergte Fix, den Host aus
`request.nextUrl` statt aus Proxy-Headers zu lesen, beseitigte den Fehler im Browser nicht.
Der Endpunkt prüft jetzt die `Origin` gegen eine exakte Allowlist mit `https://closeflowapp.de`
und `https://www.closeflowapp.de`; fehlende und fremde Origins werden abgelehnt. Diese enge
Ausnahme gilt nur für den passwortgeschützten Wartungszugang. Andere API-Schreibzugriffe
prüfen `Sec-Fetch-Site` weiterhin unverändert.

CSRF-Contracts: `5/5`, Maintenance-Route und Formular: `14/14`, ESLint bestanden. Der
Nutzercode wurde nicht ausgelesen oder erneut gesendet. Der zweite Fix wurde in Production
ausgerollt, der Nutzer meldete danach jedoch weiter denselben generischen Fehler, sowohl aus
dem ChatGPT-In-App-Browser als auch aus Firefox. Vercel bestätigt, dass das aktuelle
Production-Deployment auf `www.closeflowapp.de` und `closeflowapp.de` liegt. Vercel-Runtime-Logs
enthalten für den Proxy-Block keine Einträge.

Als nächster Diagnoseschritt ergänzt `codex/fix-maintenance-csrf-diagnostic` einen begrenzten,
nicht-sensiblen Fehlercode (fehlende, ungültige oder nicht erlaubte Origin) nur für diesen
Wartungsendpunkt. Der Code wird weder protokolliert noch enthält er Origin-Werte. Zudem darf
ein Request ohne `Origin` nur passieren, wenn Browser-Metadaten `same-origin` oder `same-site`
melden und der Zielhost einer der zwei offiziellen Domains entspricht. Fremde Hosts und
`cross-site`-Requests ohne vertrauenswürdige Origin bleiben gesperrt. CSRF `6/6`, Maintenance
`14/14`, ESLint bestanden. Eine einzelne weitere Übermittlung zur Anzeige des Diagnosecodes
ist nach dem nächsten Production-Deployment nötig; bis dahin den Zugangscode nicht erneut
absenden.

Der Nutzer lieferte anschließend `maintenance-origin-invalid`. Das zeigt, dass am Proxy ein
vorhandener, aber nicht als URL parsebarer `Origin` ankommt; der konkrete Headerwert wird weder
im Browser-Fehler noch in Logs ausgegeben. Ein enger zusätzlicher Fall behandelt jetzt nur das
standardisierte Browser-Literal `Origin: null` als opaken Ursprung. Er ist ausschließlich bei
`Sec-Fetch-Site: same-origin` und einem exakten offiziellen Zielhost zulässig. Ein beliebiger
anderer ungültiger Origin bleibt blockiert; `same-site` genügt für `Origin: null` ausdrücklich
nicht. Neue CSRF-Tests decken diese Grenze ab. Direkt ausgeführte Tests: CSRF `8/8`, Maintenance
`14/14`, CSP `4/4`, Redirects `2/2`; ESLint bestanden. Der gebündelte Node-Testlauf scheitert in
der Windows-Sandbox am Starten von Unterprozessen (`spawn EPERM`). `npm run build` läuft bis zum
Font-Schritt und scheitert dort, weil die Sandbox `fonts.googleapis.com` nicht erreichen kann.
Der in diesem Abschnitt beschriebene Diagnosestand wurde inzwischen durch PR #28 ergänzt. Die
enge Behandlung des Browser-Literals `Origin: null` ist seit Commit
`48bd147ab48ed015a70fedcac907e79e370a3f74` in Production. Danach hat der Nutzer den
Wartungszugang live abgeschickt und erfolgreich das angemeldete Dashboard erreicht. Damit ist
der Production-Zugang bestätigt; der konkrete rohe `Origin`-Header wurde nicht erhoben, daher
ist `Origin: null` eine plausible, aber nicht bewiesene Ursache. Der Fix erlaubt diesen Wert nur
bei `Sec-Fetch-Site: same-origin` und offiziellem Zielhost.

Der frühere Produktions-Datenbank-Aggregatstand von 0 verifizierten MFA-Faktoren wurde am
2026-12-12 durch den Kontoinhaber aktualisiert: TOTP zeigt in CloseFlow `Aktiviert`; der
aktuelle read-only Aggregatstand ist 1/1 privilegierte Konten mit verifiziertem Faktor. Der
Kontoinhaber meldet die MFA-Bestätigung der Sitzung. Die AAL1-Ablehnung und der AAL2-Erfolg an
den geschützten API-Pfaden sind weiterhin live zu testen.

### Lokale Live-Abnahme der privilegierten Lesepfade — 2026-12-13

Der lokale Docker-Engine-Server war verfügbar (`29.8.2`), die Supabase-Instanz lief auf
Loopback und `/api/health` des lokalen Next.js-Servers lieferte HTTP `200`. Die lokale
Konfiguration wurde vor dem Lauf auf Loopback und `CLOSEFLOW_LOCAL_DB=1` geprüft; Production
wurde nicht angesprochen.

Der neue `npm run test:local-privileged-mfa`-Integrationstest erstellt ein zufälliges,
bestätigtes `.invalid`-Auth-Konto, erzeugt über Supabase TOTP erst eine AAL1- und danach eine
verifizierte AAL2-Session, legt einen eigens markierten Workspace an und testet nur Statuscodes.
Ergebnisse für **beide** Pfade (`GET /api/audit-logs?limit=1` und `GET /api/billing`): ohne
Session `401`, AAL1 `403`, AAL2 `200`; dieselben Ergebnisse mit Supabase-SSR-Cookies statt
Bearer-Header (**10/10**). Damit ist auch die cookiebasierte Browser-Sitzung lokal abgedeckt.
Testkonto und Workspace werden anhand der jeweils erzeugten IDs bereinigt; keine
Antwortinhalte oder Testgeheimnisse werden ausgegeben.

Der erste Lauf deckte einen echten Reihenfolgefehler auf: RLS verweigerte AAL1 vor dem bisherigen
`requireAal2`-Aufruf den Workspace-Read. Beim Audit-Endpunkt wurde der Workspace-Fehler als
„kein Workspace“ behandelt und mit leerem `200` beantwortet; Billing lieferte einen `500`.
Beide Routen prüfen AAL2 jetzt vor Workspace-/Datenabfragen; Audit-Workspacefehler schlagen
zusätzlich fail-closed mit `500` fehl. Nach dem Fix bestehen die lokalen Live-Fälle 6/6, die
MFA-/Session-/Rollen-Contracts 8/8, gezieltes ESLint und `tsc --noEmit`.

**Checklistenpunkt 1 ist erfüllt (1/182).** Production bestätigt 1/1 privilegierte Konten mit
verifiziertem Faktor; TOTP ist aktiviert und der Kontoinhaber meldet die bestätigte Sitzung.
Die lokalen AAL1/AAL2-Integrationsfälle bestehen 6/6, und der Gate-Fix ist im Production-
Deployment `dpl_CpsADSJHnFws3xnXbG5hXBLAXBb4` auf Commit
`eddc8f279a0369a2568a02be5d61a625b06a3c20` mit Status `READY` und offiziellen Domains
ausgerollt. Die manuelle Production-Live-Abnahme wurde am 2026-12-13 vom Kontoinhaber im selben
Anmeldevorgang durchgeführt: nach erfolgreicher Passwortanmeldung und vor MFA wurden beide
geschützten API-Aufrufe mit „Unauthorized“ abgewiesen; nach abgeschlossener MFA lieferten beide
die erwarteten Audit- und Billing-Antworten. Der Browser steht danach auf dem Dashboard. Die
exakten HTTP-Statuscodes wurden in dieser manuellen Probe nicht aufgezeichnet; deshalb werden
für Production keine konkreten Codes behauptet. Die kontrollierten lokalen Integrationstests
belegen die erwarteten Codes (`401` ohne Sitzung, `403` AAL1, `200` AAL2) für Bearer und
Supabase-SSR-Cookies auf beiden Routen (**10/10**). Keine Antwortkörper, IDs oder Tokens werden
als Sicherheitsnachweis gespeichert.

**Abnahme Punkt 1:** MFA-Abdeckung 1/1 privilegierte Konten, Live-Login blockiert privilegierte
API-Antworten bis zum MFA-Abschluss, beide geschützten API-Pfade funktionieren danach, lokale
Statuscode-Integration 10/10 und Regression-Contracts 13/13. Punkt 1 ist damit abgeschlossen;
der fehlende Production-Statuscode ist als Evidenzgrenze festgehalten und ändert den beobachteten
Allow/Deny-Nachweis nicht.

### hCaptcha: unnötiges Neulösen beim Wechsel des Anmeldemodus

Die bisherige UI löschte und resettete das hCaptcha bei jedem Wechsel zwischen Anmeldung,
Registrierung, Magic Link und Passwort-Reset. Die Änderung in PR #29 erhält ein noch ungenutztes
Token über diese Moduswechsel. Nach einer abgeschickten Auth-Anfrage wird das Widget weiterhin
zurückgesetzt, und bei Ablauf oder Fehler wird das Token verworfen. Das ist nötig, weil hCaptcha
Tokens nur einmal geprüft werden dürfen und standardmäßig nach 120 Sekunden ablaufen
([hCaptcha Developer Guide](https://docs.hcaptcha.com/)). Alle sichtbaren Widget-/CAPTCHA-Fehler,
Ablauf- und Konfigurationsmeldungen sowie die eingebettete Challenge werden anhand der App-Sprache
auf Deutsch oder Englisch angezeigt. Commit `49ecd8517e17964316fed9c0e037fbaa4437fe58` ist als
Production-Deployment `dpl_CrzexwqZHPfeoTKAzHkwDQ4oZP1c` mit Status `READY` ausgerollt. Die
erneuten lokalen hCaptcha-/MFA-Regressionstests bestanden zusammen `13/13`; TypeScript und
gezieltes ESLint waren bereits für PR #29 bestanden. Der Live-Aufruf von `/login` zeigt noch den
Wartungsmodus mit deaktivierter Anmeldung/Registrierung, daher war dort weder der CAPTCHA-Widget-
noch der Moduswechseltest möglich. Kein CAPTCHA wurde gelöst, kein Formular abgesendet. Der
browserseitige Production-Nachweis bleibt offen, bis der Wartungsmodus aufgehoben ist oder eine
freigegebene Preview mit erreichbarem Login verfügbar ist.

### Checklistenpunkt 1.2: Passkey zur Anmeldung, TOTP als zweiter Faktor

Hosted Supabase weist WebAuthn als MFA-Zweitfaktor mit HTTP 422 (`Enabling of MFA with WebAuthn not
currently supported`) zurück. Die umgesetzte Variante verwendet daher Supabase Passkeys als ersten
Anmeldefaktor und verlangt danach den vorhandenen TOTP-Faktor. Supabase dokumentiert Passkey Auth als
experimentell/Beta ([Passkey-Dokumentation](https://supabase.com/docs/guides/auth/passkeys)); diese
Stabilitätsgrenze ist ein Production-Release-Gate.

Die UI ist hinter `NEXT_PUBLIC_PASSKEY_AUTH_ENABLED` geschützt; das Flag ist in Production nicht
gesetzt. Der Browser-Supabase-Client optiert nur bei gesetztem Flag in `auth.experimental.passkey`
ein. Die lokale Supabase-Konfiguration aktiviert `[auth.passkey]` und setzt RP-ID `localhost` sowie
Origin `http://localhost:3000`; WebAuthn als MFA-Zweitfaktor bleibt deaktiviert. Ein Konto muss
zunächst TOTP verifizieren, bevor es Passkeys hinzufügen kann. Passkeys lassen sich nur aus einer
AAL2-Sitzung verwalten, und TOTP lässt sich nicht deaktivieren, solange Passkeys registriert sind.
Nach Passkey-Anmeldung muss ein verifizierter TOTP-Faktor vorhanden sein; ohne TOTP wird die lokale
Passkey-Sitzung verworfen. Privilegierte Routen verlangen weiterhin AAL2.

Der wiederholbare Test `npm run test:local-passkey-totp` nutzt einen isolierten Chrome-Virtual-
Authenticator und ein synthetisches `.invalid`-Konto, das einschließlich Workspace und Browserprofil
im `finally`-Block bereinigt wird. Er besteht **4/4**: TOTP-Fallback erreicht AAL2; Passkey wird lokal
registriert; Passkey-Anmeldung zeigt den TOTP-Challenge; Billing verweigert Passkey-only AAL1 mit
403 und erlaubt den Passkey-plus-TOTP-AAL2-Zugriff. Das hCaptcha-Testtoken wird nur über den
Komponenten-Callback im isolierten lokalen Browser gesetzt. Die lokale Auth-Konfiguration prüft
kein Captcha; Production wird durch den Test nicht berührt.

**Stand 2026-12-13:** Der lokale Auth-Container musste nach Konfigurationsänderung neu gestartet
werden, weil er zunächst `passkey_disabled` zurückgab. Danach bestanden alle vier E2E-Fälle. Gezielt
ESLint meldet 0 Fehler und 9 Warnungen; `tsc --noEmit` besteht. `next build` bleibt wegen der in
dieser Umgebung nicht erreichbaren Google-Fonts (`fonts.googleapis.com`) offen. Ein unvollständiger
Build ist damit nicht als Release-Nachweis gewertet.

Der gepushte Feature-Branch-Commit `1c913348` wurde danach von Vercel in **23 Sekunden erfolgreich
als Preview gebaut** (`READY`, Deployment `dpl_S5421RuRyYDi4QNMFbSGMfoDxDFB`). Der Preview-Build
berührt Production nicht; es wurde nichts promotet und kein Production-Feature-Flag gesetzt.

**Production-Abnahme 2026-12-13:** Supabase Passkey Authentication ist im Dashboard eingeschaltet
(RP-ID `closeflowapp.de`, Anzeigename `CloseFlow`, Origins `https://closeflowapp.de` und
`https://www.closeflowapp.de`). Das Production-Flag `NEXT_PUBLIC_PASSKEY_AUTH_ENABLED=true` wurde
für Vercel gesetzt. Commit `b271856537ceb81ce62d033f741cfafaf58c4028` ist als Production-Deployment
READY und bedient beide offiziellen Hosts.

Im Production-Konto blieb TOTP aktiviert. Die Sicherheitseinstellungen zeigten zunächst keinen
Passkey; nach der vom Betreiber am Gerät bestätigten Registrierung wurde ein Passkey gelistet. Danach
wurden beide Loginpfade durchlaufen: Passwort plus TOTP und Passkey bis zur TOTP-Challenge, danach
TOTP bis zum Dashboard. In der Pause vor TOTP wurde die geschützte Billing-Leseroute in einer
separaten Browser-Registerkarte abgewiesen; nach TOTP lieferte sie die erwartete autorisierte
Antwort. Der Antwortinhalt blieb unterdrückt; die HTTP-Statuscodes wurden im Browser nicht erfasst.
Die lokale Route liefert laut Implementierung bei verweigertem AAL2 403; lokale E2E-Tests belegen
AAL1-403 und AAL2-Erfolg (4/4). Kein CRM-Datensatz wurde als Teil des Tests geändert.

**Abgeschlossen:** Passkey-Registrierung und -Login, TOTP als zweiter Faktor, TOTP-Fallback,
AAL1-Ablehnung vor TOTP und AAL2-Zugriff danach. **Verbleibendes Betriebsrisiko:** Hosted Supabase
Passkeys sind Beta. Die Recovery bei Verlust beider Faktoren wurde nicht live getestet; in den
Kontoeinstellungen standen keine ungenutzten Recovery-Codes bereit. `next build` war in dieser
Umgebung zuvor wegen nicht erreichbarer Google-Fonts offen; der Production-Deploy-Build ist READY.
WebAuthn als MFA-Zweitfaktor bleibt wegen der früheren HTTP-422-Ablehnung deaktiviert.

### Checklistenpunkt 1.3: Sichere Passwort-Hashes

**Status: offen.** Die Liste fordert ausdrücklich Argon2id. Argon2id ist OWASP zufolge die bevorzugte
Wahl; wenn der
Managed-Auth-Anbieter es für neue Konten nicht anbietet, führt Supabase gehostete Passwörter mit
bcrypt und zufälligem Salt. OWASP ASVS 5.0 Appendix C führt bcrypt ab Cost 10 als approved auf;
OWASP Password Storage empfiehlt bcrypt mit Work Factor mindestens 10 als Fallback und begrenzt
seine Eingabe auf 72 Byte. CloseFlow nutzt Supabase Auth als einzige Passwort- und Hashverwaltung;
es gibt keine eigene oder parallel gespeicherte Passwortdatenbank.

Nachweise zum Abschluss:

- Ein rein aggregierter Production-Check fand ein Konto mit bcrypt Cost 10. Es wurden weder Hash,
  E-Mail noch Nutzerkennung ausgegeben und keine Production-Daten geändert.
- Der synthetische lokale Supabase-Test bestätigte bcrypt Cost mindestens 10, unterschiedliche
  Salts bei identischem Passwort, erfolgreiche Anmeldung bei genau 72 UTF-8-Bytes und Ablehnung
  bei 73 Bytes ohne Kontoanlage.
- Die App erzwingt die 72-Byte-Grenze in Registrierung, Passwort-Reset und Einstellungen. Der
  Contract-Test prüft auch Mehrbytezeichen, damit die Grenze in Bytes statt Zeichen gilt.
- Die vorhandenen Session-Widerruf-/Recovery-Regressionen liefen ebenfalls erfolgreich.

Argon2id selbst ist nicht aktiv; deshalb bleibt der Listenpunkt offen. Der geprüfte bcrypt-Fallback
ist ein sicherer, ASVS-zugelassener Zwischenstand, ersetzt aber die explizite Argon2id-Anforderung
nicht. Für den Abschluss braucht es eine unterstützte Managed-Option oder einen Architektur- und
Anbieterwechsel mit vollständiger Migrations-, MFA-, RLS- und Rollback-Abnahme. Es wurde keine
Production-Auth-Einstellung verändert und kein echtes Passwort übermittelt.
[OWASP ASVS 5.0, Appendix C](https://github.com/OWASP/ASVS/blob/master/5.0/en/0x92-Appendix-C_Cryptography.md),
[OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[Supabase Password Security](https://supabase.com/docs/guides/auth/password-security).

Die Auth-Konfiguration wurde zusätzlich geprüft: Production ist im Free-Tarif; „Prevent use of leaked
passwords“ ist aus und laut Dashboard erst ab Pro verfügbar. „Secure password change“ und „Require
current password when updating“ sind ebenfalls aus. Die Anwendung übergibt bei `updateUser` weder
Reauthentifizierungs-Nonce noch aktuelles Passwort; diese Schalter wurden daher nicht aktiviert, um
den bestehenden Passwortwechsel nicht zu brechen. Das sind separate Härtungsmaßnahmen und kein
Gegenbeleg für Algorithmus, Work Factor oder Salt dieses Kontrollpunkts.

Die Projekt-Policy verlangt mindestens 8 Zeichen. Die lokale Supabase-Konfiguration setzt
`minimum_password_length = 8`; ein Contract-Test stellt die Übereinstimmung mit den App-Flows sicher.
Der Production-Mindestwert war im Dashboard für diesen Nachweis nicht lesbar. Das betrifft die
Mindestlänge, nicht die geprüfte Hashpolicy.

**Testlauf, 2026-12-13:** `tests/local-auth-bcrypt-policy.mjs` prüfte den lokalen Managed-Auth-Hash,
Salt-Eindeutigkeit und 72-/73-Byte-Verhalten mit synthetischen Konten; alle Proben bestanden, Konten
wurden bereinigt. `tests/password-policy-contract.test.mjs`,
`tests/auth-session-security.test.mjs` und `tests/mfa-recovery.test.mjs` liefen zusammen mit
`node --test --test-isolation=none tests/password-policy-contract.test.mjs tests/auth-session-security.test.mjs tests/mfa-recovery.test.mjs`
erfolgreich (6/6). `tsc --noEmit --pretty false` bestand.
ESLint auf den geänderten Dateien hatte 0 Fehler und 9 bereits vorhandene Warnungen. Der Contract-Test
belegt die App-Grenze; die lokale Auth-Probe belegt das Verhalten der lokalen Supabase-Version. Die
Production-Aussage stützt sich separat auf den aggregierten Cost-Check, nicht auf einen Signup mit
echtem Konto.

#### Prüfung eines Argon2id-Anbieterwechsels

Die geforderte Argon2id-Umstellung ist weiterhin ein offenes Release-Gate. Der lokale bcrypt-Nachweis
deckt nur die sichere Zwischenlösung ab, nicht den Listenpunkt.

Als Kandidat wurde **Keycloak 26+ als OIDC-Anbieter vor Supabase Auth** identifiziert. Supabase
unterstützt Keycloak als OAuth-Anbieter. Keycloaks aktuelle Implementierung setzt im Nicht-FIPS-Modus
`argon2` mit `type = id` und Version 1.3 als Standard. Ein lokaler, nicht persistenter
Keycloak-26.7.5-Testcontainer meldete für einen synthetischen Nutzer `algorithm=argon2`, `type=id`,
`version=1.3` und fünf Hash-Iterationen. Es wurden weder Passwort noch Hashwert ausgegeben.

Quellen:
[Keycloak Passwort-Hash-Implementierung](https://github.com/keycloak/keycloak/blob/main/crypto/default/src/main/java/org/keycloak/crypto/hash/Argon2Parameters.java),
[Supabase „Sign in with Keycloak“](https://supabase.com/docs/guides/auth/social-sign-in/auth-keycloak).

**Lokaler OIDC-/PKCE-End-to-End-Test, 2026-12-13 bestanden:**
`tests/local-auth-argon2id-keycloak-oidc.mjs` konfigurierte einen kurzlebigen Keycloak-Realm mit
expliziter Argon2id-Policy, meldete einen synthetischen Nutzer über den Keycloak-OIDC-Provider an
Supabase GoTrue an und tauschte den PKCE-Code durch CloseFlows Next.js-Callback gegen eine
Supabase-Session. Der Test bestätigte Onboarding, richtete TOTP auf dem synthetischen Konto ein,
führte einen zweiten OIDC-Login aus und bestätigte die Weiterleitung zur CloseFlow-MFA-Seite sowie
den erfolgreichen TOTP-Abschluss mit AAL2. Die Datenbankabfrage bestätigte zugleich
`encrypted_password IS NULL OR = ''` und eine Keycloak-Identität. Der erforderliche `openid email
profile`-Scope ist gesetzt. Testnutzer und Realm wurden bereinigt; die ursprüngliche lokale
Auth-Instanz wurde wiederhergestellt und antwortete gesund. Es wurden keine Production-Daten oder
-Einstellungen verändert. Der Test bestätigt nicht Production-Hosting, Passwortänderung,
Recovery, bestehende Konten, Passkey-Übernahme oder Tenant-RLS unter dem Anbieterwechsel.

Der Broker-Weg kann damit lokal Supabase-JWTs und -UUIDs sowie Supabase-TOTP als zweiten Faktor
weiterverwenden. Supabase dokumentiert automatisches Verknüpfen
von Identitäten mit übereinstimmender E-Mail; dafür müssen E-Mail-Adressen eindeutig und verifiziert
sein. Das allein belegt noch nicht die Erhaltung von MFA-Faktoren, Passkeys und Workspace-Zugriffen.
Die Supabase-Admin-API dokumentiert das Setzen eines Passworts und das Löschen eines ganzen Kontos,
aber keine unterstützte Operation zum gezielten Entfernen nur des gespeicherten Passwort-Credentials.
Das Abschalten des E-Mail-Anbieters würde Passwort-Login verhindern, belegt aber nicht, dass bereits
gespeicherte bcrypt-Hashes aus `auth.users` entfernt oder in Argon2id umgewandelt wurden. Daher ist
Keycloak als OAuth-Broker allein aktuell kein nachgewiesener Weg zur strikten Erfüllung. Es darf keine
direkte Manipulation an `auth.users` geben. Der nächste Architekturentscheid muss entweder (a) eine
vom Managed-Anbieter garantierte Argon2id-Erzeugung oder (b) einen vollständigen Auth-Wechsel mit
getesteter Daten-/UUID-Migration vorsehen; das bloße Abschalten des Passwort-UI reicht nicht.

**Lokaler Credential-Entfernungstest, 2026-12-13:** Mit der laufenden lokalen Supabase-CLI wurde
ein zufälliges Testkonto angelegt und anschließend `auth.admin.updateUserById(id, { password: null })`
aufgerufen. Die API akzeptierte den Nullwert ohne Änderung; ein leerer String wurde abgelehnt, und die
bisherige zufällige Testpassphrase authentifizierte weiterhin. Das Konto wurde danach über die
Admin-API gelöscht. Es wurden weder Passwort noch Hash noch Auth-Schlüssel ausgegeben. Damit sind
`{ password: null }` und `{ password: "" }` als Entfernungsmethoden widerlegt. Der
reproduzierbare lokale Test ist `tests/local-auth-password-credential-removal.mjs`; er ist auf
`localhost`/`127.0.0.1` beschränkt.

**Wiederholung der synthetischen lokalen Auth-Proben, 2026-12-13:** Erneut bestanden: Passwort-
Credential-Entfernung (widerlegt), Kontoanlage ohne Passwort (bietet keinen hashfreien Benutzer),
temporäre E-Mail-Freigabe (nur synthetisches Konto), vollständige Schema-Inventur sowie UUID-Transfer.
Der Transfer-Harness prüft jetzt nach dem Löschen des Alt-Testkontos den Fortbestand jeder einzelnen
der 21 übertragenen App-Referenzspalten. Alle Testkonten und Fixtures werden bereinigt; keine
Production-Daten wurden verändert.

**Zusätzlicher lokaler Befund, 2026-12-13:** Auch `auth.admin.createUser({ email })` erzeugte lokal
einen 60 Zeichen langen bcrypt-format Credential-Wert, obwohl kein Passwort übergeben wurde. Der
synthetische Nutzer wurde gelöscht; der Hashwert wurde nicht gelesen oder ausgegeben. Damit taugt die
Admin-Erstellung ohne Passwort nicht als hashfreier Ersatzkonto-Weg. Nachweis: `tests/local-auth-admin-create-without-password.mjs`.

Im GoTrue-OAuth-Quellpfad wird der neue externe Nutzer ohne Passwort an `models.NewUser` übergeben;
der Modellcode erstellt einen Hash nur für nichtleere Passwörter. Der oben dokumentierte lokale
OIDC-/PKCE-Laufzeitnachweis bestätigt dieses Verhalten auch mit der installierten lokalen
Supabase-Auth-Version. Er bestätigt keine Production-Version oder Migration eines bestehenden
Kontos. Quellen: [Supabase GoTrue OAuth-/Signup-Code](https://github.com/supabase/auth/blob/master/internal/api/signup.go),
[GoTrue User-Modell](https://github.com/supabase/auth/blob/master/internal/models/user.go).

Die lokale, rein lesende Fremdschlüssel-Inventur fand **23** Constraints auf `auth.users`: interne
Sessions, TOTP-Faktoren und Passkeys sowie 15 Constraints in `public`-Tabellen. Eine zusätzliche
Schema-Suche fand **8 weitere UUID-Spalten mit nutzerbezogenen Namen ohne FK**. Mehrere öffentliche
Beziehungen (u. a. Profile, Team-/Workspace-Mitgliedschaften und Workspaces) löschen sich bei
Kontolöschung kaskadierend. Eine UUID-Ersetzung muss daher zuerst einen vollständigen, getesteten
Datentransfer für diese Referenzen haben; ein einfaches Löschen/Neuanlegen würde Daten und Faktoren
verlieren. Reproduzierbare rein lesende Inventur: `tests/local-auth-user-reference-inventory.mjs`.

| Öffentliche Fremdschlüssel-Referenz | Löschverhalten |
| --- | --- |
| `ai_conversations.user_id` | cascade |
| `audit_logs.actor_user_id` | set null |
| `calendar_events.user_id` | cascade |
| `leads.created_by` | set null |
| `mfa_recovery_codes.user_id` | cascade |
| `notifications.user_id` | cascade |
| `platform_admins.user_id` | cascade |
| `profiles.id` | cascade |
| `security_events.actor_user_id` | set null |
| `tasks.assigned_to`, `tasks.created_by` | set null |
| `team_members.user_id` | cascade |
| `user_integrations.user_id` | cascade |
| `workspace_members.user_id` | cascade |
| `workspaces.owner_id` | cascade |

Die lokalen Unique-Indizes zeigen weitere Migrationsregeln: `profiles.id` ist Primärschlüssel; ein
OAuth-Erstlogin kann bereits ein neues Profil erzeugt haben, daher muss das alte Profil gezielt mit
dem neuen zusammengeführt werden. `team_members(team_id,user_id)`,
`workspace_members(workspace_id,user_id)`, `user_integrations(user_id,provider)` und
`calendar_events(user_id,google_event_id)` haben zusammengesetzte Eindeutigkeit. Diese Zeilen müssen
bei einem Nutzerwechsel auf Duplikate geprüft werden. `mfa_recovery_codes(user_id,code_hash)` und
die internen TOTP-/Passkey-Faktoren werden nicht kopiert: sie sind vor dem Löschen des Alt-Kontos zu
widerrufen und danach neu einzurichten. Das Dateninventar gibt diese Unique-Indizes aus, ohne
Nutzerwerte zu lesen.

Zusätzlich zu prüfen und bei der Migration nach fachlicher Semantik korrekt zu behandeln sind diese
UUID-Spalten ohne FK auf `auth.users` (die Spaltensemantik muss vor jedem Update einzeln geprüft
werden):

| UUID-Spalte ohne FK | Hinweis |
| --- | --- |
| `activities.user_id` | Aktivitätsautor/Benutzerbezug |
| `leads.owner_id`, `leads.user_id` | Besitzer-/Benutzerbezug; Repo-Migration beabsichtigt den FK für `owner_id`, lokal fehlt er |
| `organization_audit_events.actor_user_id` | Audit-Akteur; RLS nutzt Organisationsmitgliedschaft |
| `organization_invites.invited_by` | Einladender; nicht bei FK-Löschung abgesichert |
| `organization_members.member_user_id` | Mitglieds-UUID; RLS vergleicht mit `auth.uid()` |
| `organizations.owner_user_id` | Organisationsbesitzer; RLS vergleicht mit `auth.uid()` |
| `tasks.user_id` | Aufgabenbenutzer; im Schema kein FK, zusätzlich zu `assigned_to`/`created_by` |

Ein kompletter Wechsel braucht deshalb vermutlich neue Supabase-User-UUIDs. Vor dem OAuth-Login
muss die alte E-Mail-Identität kontrolliert freigemacht werden, damit Supabase die bestehende
verifizierte E-Mail nicht automatisch wieder mit der bcrypt-behafteten User-ID verknüpft. Danach
müssen die App-Datensätze der alten UUID auf die OAuth-erzeugte UUID übertragen werden; vorhandene
TOTP-/Passkey-Faktoren sind neu einzurichten. Diese Reihenfolge wird zuerst mit ausschließlich
synthetischen lokalen Daten entwickelt und getestet; es ist keine Production-Änderung erfolgt.

**E-Mail-Freigabe-Primitiv lokal getestet, 2026-12-13:** Bei einem synthetischen Konto konnte die
Admin-API die Adresse auf eine zufällige temporäre Adresse ändern. Das alte Passwort funktionierte
weiterhin nur mit dieser temporären Adresse; die ursprüngliche Adresse authentifizierte nicht mehr.
Das Konto wurde gelöscht. Das bestätigt nur das temporäre Freigeben der E-Mail, nicht den OIDC-Login,
die User-UUID-Übertragung oder Hashfreiheit des OAuth-Kontos. Wiederholbarer Test:
`tests/local-auth-temporary-email-move.mjs`.

**Synthetischer lokaler Datenübergang getestet, 2026-12-13:** `tests/local-auth-user-reference-transfer.mjs`
legt zufällige Alt-/Ersatzkonten sowie Testzeilen in den CRM-, Workspace-, Organisations-, Audit-,
Integrations- und Aufgabenbereichen an. Der Harness migriert alle 21 referenzierenden App-Spalten,
führt die vorhandenen Profilwerte in das Ersatzprofil zusammen, löscht das Alt-Konto und bestätigt,
danach für jede einzelne der 21 App-Referenzen, dass mindestens eine Testzeile beim Ersatzkonto
erhalten blieb. Recovery-Codes werden bewusst nicht übertragen und
fallen beim Löschen des Alt-Kontos weg; das ist nötig, damit sie nach Neu-Einrichtung der Faktoren
nicht als gültig gelten. Beide Testkonten und alle synthetischen Datensätze werden anschließend
gelöscht. Das testet den Daten-UUID-Transfer, **nicht** OAuth, Argon2id oder die Migration bestehender
TOTP-/Passkey-Faktoren. Es wurde keine Production-Datenänderung vorgenommen.

**Schemaabweichung beim FK-Inventar:** `supabase migration list` zeigt die lokale Datenbank bis zur
aktuellen Repo-Migration `20261121170000` angewendet. Trotzdem besitzt `public.leads.owner_id` lokal
keinen FK auf `auth.users`, obwohl `20260716_closeflow_revenue_os_foundation.sql` ihn über
`ADD COLUMN IF NOT EXISTS ... REFERENCES auth.users(id)` deklarierte. Da die Spalte bereits existiert,
kann `IF NOT EXISTS` die fehlende Constraint nicht nachträglich ergänzen. Vor einer ID-Übertragung
müssen Migrationen und reales Schema deshalb abgeglichen werden; das Migrationsjournal allein reicht
nicht als Schema-Nachweis.

Quellen: [Supabase Auth Identities](https://supabase.com/docs/guides/auth/identities),
[Supabase Admin `updateUserById`](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid),
[Supabase Admin `deleteUser`](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser).

Ein direkter Wechsel auf Supabase Third-Party Auth wäre eine größere Umstellung: alle Provider-JWTs
müssen `role=authenticated` enthalten; `auth.uid()` wandelt `sub` in UUID um und schlägt für nicht-
UUID-Subjects fehl. CloseFlow verwendet Supabase-AAL/MFA und zahlreiche Supabase-Auth-Funktionen; deren
Claims, RLS-Verhalten, Account-Verwaltung und Erholung müssten neu implementiert und geprüft werden.
Quelle: [Supabase Third-Party Auth / Custom OIDC](https://supabase.com/docs/guides/auth/third-party/custom-oidc).

**Prototyp-Gates, aktueller Stand:** (1) erledigt: Keycloak-Credential-Metadaten
`algorithm=argon2`, `type=id`, `version=1.3`, fünf Iterationen; (2) erledigt: synthetischer
Keycloak-Login über Supabase OIDC bis zum PKCE-Token, leeres Supabase-Passwortfeld und vorhandene
Keycloak-Identität lokal nachgewiesen. Der frühere Discovery-/OAuth-Fehler wurde durch den
erforderlichen `openid`-Scope behoben. Der Discovery-Aufruf über den lokalen Alias
`http://keycloak.localtest.me:8081/realms/master/.well-known/openid-configuration` kam ein Ergebnis
`URL:Phishing`. Beim erneuten Abruf mit gestarteter Keycloak-26.7.5-Testinstanz antwortete der
Endpunkt mit `HTTP 403`; der Response-Header lautete `Server: Avast WebShield [malicious URL
blocked]`, die Antwort-IP war `127.0.0.1`. Damit ist eine Blockantwort durch Avast WebShield
bestätigt. Der Kontoinhaber sah dabei kein Popup; im lokalen `WebShield.txt`-Protokoll war keine
Alert-ID zu diesem Host vorhanden. Auf ausdrückliche Nutzerfreigabe wurde Web Guard einmal für
zehn Minuten manuell pausiert. Derselbe Discovery-Endpunkt antwortete in dieser Pause mit
`HTTP 200` und dem erwarteten Issuer `http://keycloak.localtest.me:8081/realms/master`. Damit ist
die Ursache der vorherigen 403-Antwort durch einen kontrollierten A/B-Test bestätigt. Es wurde kein
alternativer Hostname oder IP-Weg benutzt. Der kurzlebige Testcontainer wurde nach der Probe gestoppt
und entfernt; das Bootstrap-Kennwort wurde nicht ausgegeben. (3) offen:
  bestehendes Konto korrekt mit derselben CloseFlow-Identität verknüpfen oder mit getesteter
Datensatzmigration migrieren, (4) erledigt für den lokalen Loginpfad: TOTP stoppt den zweiten
OIDC-Login an der CloseFlow-MFA-Seite und stellt nach Codeprüfung AAL2 wieder her; Production- und
API-Regression bleiben offen, (5) bestehende Passkeys und Recovery funktionieren oder haben einen getesteten
Wiederherstellungsweg, (6) Supabase-Passwortidentität ist danach nachweislich entfernt/deaktiviert
und kann nicht als bcrypt-Fallback genutzt werden, (7) Mandanten-RLS und Logout/Session-Widerruf
bestehen Regressionstests. Bis jedes Gate bestanden und ein Betreiber die zusätzliche
Keycloak-Infrastruktur (Betrieb, Updates, Backup, Monitoring, Domain und E-Mail) festgelegt hat,
ist dieser Anbieterwechsel nicht releasefähig; Punkt 1.3 bleibt offen. Es erfolgte keine Production-
Änderung.

Der lokale OIDC-Test greift nicht auf den Browser oder Avast-Webschutz zu: Requests an den nur lokal
verwendeten Keycloak-Testhost wurden direkt an `127.0.0.1` geleitet und der erwartete Host-Header
gesetzt. Avast wurde dafür nicht erneut deaktiviert. Der zuvor beschriebene Discovery-/WebGuard-Test
ist historische Diagnose; er ist kein offener Schritt des inzwischen bestandenen lokalen
OIDC-/PKCE-Tests.

#### Noch offene Release-Gates für Argon2id

Die Untersuchung des aktuellen Codes zeigt, dass dieser Kontrollpunkt mehrere Nutzerpfade betrifft;
ein zusätzlicher OAuth-Button allein wäre kein sicherer Cutover:

| Bereich | Aktueller Pfad | Erforderliche Cutover-Abnahme |
| --- | --- | --- |
| Registrierung und Anmeldung | E-Mail/Passwort sowie Google und Microsoft/Azure in `src/app/(auth)/login/page.tsx` | Neue Registrierungen und bestehende Konten landen bei derselben Supabase-Identität; keine Passwortanmeldung fällt unbemerkt auf bcrypt zurück. |
| Passwort-Reset | Supabase Recovery-Mail, Callback und `updateUser({ password })` in `src/app/(auth)/login/page.tsx` und `src/app/auth/callback/route.ts` | Reset/Änderung laufen über den Argon2id-Anbieter; MFA- und globale Session-Widerrufregeln bleiben wirksam. |
| Einstellungen und API | Passwortänderungen in `src/app/(dashboard)/settings/page.tsx`; privilegierte Endpunkte prüfen AAL2 über `src/lib/supabase/route.ts` | Provider-Wechsel darf Supabase-Benutzer-ID, Workspace-Zuordnung, Berechtigungen und AAL2-Schutz nicht lockern. |
| Bestehende Konten | Supabase `auth.users` plus MFA-/Passkey-Faktoren | Entweder gleiche UUID per unterstützter Kontoverknüpfung nachweisen oder vollständigen UUID-Transfer aller App-Referenzen testen; keine zweite Benutzeridentität und kein Passwort-/Hash-Export. |
| Regression und Rücknahme | Lokale und Production-Smoke-Tests im `tests/`-Verzeichnis | Neue und bestehende Testnutzer bestehen Anmeldung, Recovery, TOTP/Passkey, Logout, Session-Widerruf und tenant-isolierte API-Tests; Rücknahme kann bcrypt nicht versehentlich wieder als Passwortweg öffnen. |

Der lokale OIDC-Prototyp ist technisch nachgewiesen; die Produktumstellung ist noch nicht umgesetzt.
Zum Abschluss braucht es einen dauerhaften Keycloak-Betrieb mit Domain/TLS, E-Mail-Zustellung,
Backup/Restore, Monitoring, Update-Verantwortung und Secrets-Verwaltung. Danach sind alle obigen
Cutover-Pfade in einer produktionsgleichen Umgebung abzunehmen. Für Production muss außerdem ein
konkreter Migrationsplan die bestehende bcrypt-Identität, dieselbe CloseFlow-UUID oder die getestete
Übertragung aller App-Referenzen sowie die Neueinrichtung von TOTP/Passkeys behandeln. Die bestehende
Production-Konfiguration wurde nicht geändert. Bis der Anbieterwechsel und sämtliche Regressionen
abgenommen sind, bleibt Supabase Auth mit dem geprüften bcrypt-Cost-10-Fallback aktiv und Punkt 1.3
offen.

**Cloudflare-DNS-Cutover, 2026-12-14:** Die Zone `closeflowapp.de` läuft im Free-Plan. Beim
vollständigen Abgleich der IONOS-DNS-Zone (14 Records) mit Cloudflares automatischem Import (11)
wurden drei fehlende Einträge gefunden und ergänzt: `s1-ionos._domainkey`,
`s2-ionos._domainkey` und `mfa-test`. IONOS bestätigte nach ausdrücklicher Nutzerfreigabe die
Änderung auf `fish.ns.cloudflare.com` und `jermaine.ns.cloudflare.com`. Beide öffentlichen
Resolver (`1.1.1.1`, `8.8.8.8`) liefern die neue Delegation und Antworten für alle 11 abgefragten
Web-/Mail-DNS-Namen, einschließlich IONOS-MX/SPF/DKIM/DMARC und `mfa-test`; ein DS-Record wurde
nicht zurückgegeben. Root-IP und beide MX-Records entsprechen der bisherigen IONOS-Konfiguration.
Der Live-Webaufruf im Browser zeigt weiterhin die vorgesehene CloseFlow-Wartungsseite und
Cloudflare bestätigt inzwischen „Your domain is now protected by Cloudflare“. Der TLS-Modus ist
„Automatic SSL/TLS“, aktuell „Full“; „Full (Strict)“ wurde noch nicht aktiviert. Reale
Ein-/Ausgangs-Mailtests stehen aus; TCP-Verbindungen zu beiden IONOS-MX-Servern auf Port 25 und
`smtp.ionos.de` auf Port 587 waren erfolgreich, jedoch wurde keine Nachricht gesendet. Ein direkter
Shell-HTTPS-Test scheiterte an lokaler Proxy-/TLS-Konfiguration
und ist kein Website-Fehlernachweis. Ein Named Tunnel ist noch nicht aktiv; kein Keycloak-Endpunkt
ist öffentlich erreichbar. Der separate HTTPS-Aufruf von `mfa-test.closeflowapp.de` scheiterte
mit `ERR_CONNECTION_REFUSED`: Der DNS-only-CNAME zeigt auf `www.closeflowapp.de`, aber der Hostname
ist nicht dem Vercel-Projekt zugeordnet. Cloudflare meldet dazu die Offenlegung einer IP durch einen
DNS-only-Eintrag. Der Hostname muss korrekt zugeordnet oder für den Testtunnel reserviert werden.
Details und Reihenfolge stehen in
[`argon2id-idp-hosting-decision.md`](argon2id-idp-hosting-decision.md).

**Nächste konkrete Release-Schritte:** (1) Hosting- und Kostenentscheidung aus
[`argon2id-idp-hosting-decision.md`](argon2id-idp-hosting-decision.md) ausführen; (2) bei einem
dauerhaften Test-IdP den provider-only Login, Fehler-/Abbruchpfade und die Session-Rücknahme erneut
abnehmen; (3) Registrierung, Recovery, Passwortänderung, MFA/Passkey, Logout, Session-Widerruf und
RLS regressionssicher testen; (4) Konten-/Referenzmigration und Rücknahme mit synthetischen Konten
validieren; (5) erst nach Betreiberfreigabe und Wartungsfenster Supabase-E-Mail-/Passwortlogin
deaktivieren und Production-Hashspeicherung prüfen. Der lokale Next.js-Callbackpfad ist inzwischen
end-to-end belegt. Ein lokaler Test kann die Produktions-Hashanforderung nicht bestätigen.

**Lokale Implementierungsvorbereitung, 2026-12-14:** CloseFlow enthält nun einen opt-in-Pfad über
`NEXT_PUBLIC_ARGON2ID_AUTH_ENABLED=true`: die Login-Oberfläche bietet dann Keycloak mit `openid
email profile`, verbirgt Supabase-Passwort-, Reset-, Magic-Link-, Google- und Microsoft-Pfade und
verlangt im Callback die Keycloak-Identität. Wenn für das Konto TOTP als nächster Faktor gilt,
führt der Callback zuerst zur bestehenden AAL2-Challenge. Einstellungen erlauben in diesem Modus
keine Supabase-Passwortänderung oder Magic-Link-Anmeldung. Der Schalter ist nicht gesetzt und bleibt
standardmäßig `false`. Diese UI-/Callback-Regeln sind keine Ersatzmaßnahme für das Deaktivieren des
Supabase-E-Mail-/Passwortanbieters: direkte Auth-API-Aufrufe wären sonst weiterhin möglich. Der
Schalter darf erst nach eingerichtetem IdP, Migration aller bestehenden Hashes und Abnahme der
Regressionen aktiviert werden.

Verifiziert am 2026-12-14: `tests/argon2id-auth-mode.test.mjs` und
`tests/password-policy-contract.test.mjs` bestanden zusammen mit Session-/Recovery-Regressionen
8/8; `tsc --noEmit --pretty false` bestand;
ESLint auf den geänderten TypeScript-/Testdateien meldete 0 Fehler und 11 Warnungen (Hook-, `any`-
und `<img>`-Warnungen). Mit dem Flag nur im lokalen Next.js-Prozess fehlten im Browser Passwortfelder,
Passwort-Reset, Magic Link, Google und Microsoft; Keycloak-CTA und vorhandener Passkey-Pfad blieben.
Anschließend bestand `tests/local-auth-argon2id-keycloak-oidc.mjs` den vollständigen synthetischen
Login über Keycloak, Supabase OIDC/PKCE und CloseFlows echten `/auth/callback`; der Callback setzte
das Session-Cookie und leitete ein neues Konto nach `/onboarding`. Nach TOTP-Einrichtung leitete ein
zweiter OIDC-Login zur MFA-Seite; die Codeprüfung stellte AAL2 wieder her. SQL bestätigte keinen
Supabase-Passwort-Hash und eine Keycloak-Identität; der synthetische Nutzer sowie der temporäre
Keycloak-Container wurden entfernt. Der originale lokale Supabase-Auth-Container wurde wiederhergestellt
und `/auth/v1/health` antwortete HTTP 200. `npm run build` kam zuvor nicht bis zur Anwendungsprüfung,
weil die Umgebung Manrope und Space Grotesk nicht von `fonts.googleapis.com` abrufen konnte. Es wurde
kein Production-Feature-Flag gesetzt und keine Production-Auth-Konfiguration geändert.

**Lokale Regressionen, 2026-12-14:** Nach Korrektur der Test-Fixtures bestanden die direkte
RLS-Cross-Tenant-Matrix (20 mandantenfähige Tabellen einschließlich Workspace- und Viewer-Negativfällen), der
Leak-Check mit synthetischen Fremdmandanten-Zeilen in allen 33 Tabellen sowie die lokale
Rollen-/Workspace-Switching- und Invite-Matrix vollständig. Die Fixture-Korrekturen bilden die
aktiven AAL2-Sitzungsanforderungen, korrekte Nutzer-/Lead-Referenzen und den erlaubten
`security_events.event_type` ab; es wurde keine Anwendungspolitik geändert. Sechs
Argon2id-/Passwort-/Session-/MFA- und Workspace-Contracttests bestanden (11/11), dazu
`npm run lint:tenancy`. Beide Datenbankmatrizen laufen transaktional mit Rollback; der API-Test
bereinigt seine synthetischen Konten und Workspaces. Diese lokalen Regressionen schließen die
RLS-/Rollenfreigabe für den lokalen Prototyp; Production-RLS, bestehende Kontenmigration,
Recovery-/Passkey-Übernahme und Production-Cutover bleiben offen.

Die sechs isolierten lokalen Auth-/Migrationsproben wurden danach seriell wiederholt und bestanden:
`local-auth-bcrypt-policy`, `local-auth-password-credential-removal`,
`local-auth-admin-create-without-password`, `local-auth-temporary-email-move`,
`local-auth-user-reference-inventory` (read-only) und `local-auth-user-reference-transfer`.
Die Befunde entsprechen den zuvor dokumentierten Limitationen; synthetische Auth-Konten und
übertragene Fixtures wurden jeweils bereinigt. Der initiale Aufruf ohne prozesslokal gesetzte
Testvariablen wurde vor jedem Datenzugriff abgewiesen; der anschließende Lauf nutzte ausschließlich
`127.0.0.1`.

**Synthetische Bestandskonto-Migration, 2026-12-14:** Der lokale OIDC-Test wurde zu einem
zusammenhängenden Cutover-Szenario erweitert und bestanden. Er legt ein altes Supabase-Passwortkonto
mit TOTP und Workspace-/Lead-Daten an, verschiebt dessen E-Mail über die unterstützte Supabase
Admin-API auf eine temporäre `.invalid`-Adresse und meldet anschließend dieselbe ursprüngliche
Adresse per Keycloak-Argon2id über OIDC/PKCE an. Supabase erzeugt dabei eine neue UUID ohne
Passwort-Hash. Der Test überträgt Profil, Workspace-Eigentum, Mitgliedschaft sowie Lead-Benutzer-,
Besitzer- und Erstellerfelder; danach löscht er das Alt-Konto ebenfalls über die Admin-API. SQL
bestätigt, dass das alte Auth-Konto und dessen TOTP-Faktor entfernt sind. Nach Neueinrichtung von
TOTP hat die Ersatzidentität per AAL2 lesenden Zugriff auf den übertragenen Workspace und CRM-Lead;
der zweite OIDC-Login verlangt wieder TOTP. Kein `auth.users`-Schreibzugriff, kein echtes Konto,
keine Kundendaten und keine Production-Konfiguration wurden verwendet. Zusammen mit dem separaten
21-Spalten-Transfer-Test ist damit die lokale synthetische Migrationssequenz erprobt. Das ist keine
Production-Migration: Betreiber, dauerhafter EU-IdP, Recovery-/Passkey-Reenrollment sowie
Production- und Rollback-Abnahme bleiben Voraussetzung für den Listenabschluss.

**Nachtest nach Cloudflare-Cutover, 2026-12-14:** Die Argon2id-Auth-Mode- und
Passwort-Policy-Contracts bestanden erneut direkt mit Node (jeweils 2/2). Die parallele
Ausführung über `node --test` scheiterte an `spawn EPERM` des Test-Runners in der aktuellen
Windows-Umgebung. Der erste Wiederholungslauf des vollständigen OIDC-Migrationstests brach vor
jeder Testdatenänderung am Docker-Aufruf ab, weil der Workspace-Sandboxprozess keinen Zugriff auf
die Docker-Pipe erhielt. Das Skript wurde gehärtet: Es fordert nur die für den Test benötigten
`docker inspect`-Felder an und liest das Keycloak-Bootstrappasswort nur im Container; der Wert wird
weder ausgegeben noch an den Host übergeben. Im anschließend freigegebenen lokalen Docker-Lauf
bestand der komplette synthetische OIDC-/PKCE-Bestandskonto-Cutover erneut. Die Testkonten,
Workspace-/Lead-Fixtures und der Test-Realm wurden im `finally`-Cleanup entfernt; die ursprüngliche
lokale Supabase-Auth-Instanz wurde wiederhergestellt. Es gab keine Production-Datenänderung.

**Cloudflare-Tunnel-Testaufbau, 2026-12-14:** Der benannte Tunnel `closeflow-idp-test`
(`d6a335ab-218e-458c-b8dd-d26e0d0dd728`) läuft mit genau einem offiziellen
`cloudflare/cloudflared:latest`-Connector (Image-Version 2026.12.0) und vier registrierten
Verbindungen. Der Connector hängt nur am lokalen `supabase_network_closeflow`, veröffentlicht
keinen Host-Port und liest sein Token per Read-only-Mount aus einer Datei. Die ältere Connector-
Instanz wurde getrennt. Das Token wurde nicht in Argumenten oder Logs ausgegeben; die temporäre
Secret-Datei liegt in einem BitLocker-geschützten Verzeichnis. Ein dauerhaftes IdP-Hosting oder
ein automatischer Neustart nach Host-/Docker-Neustart ist damit nicht belegt.

Für den Test existiert der synthetische Keycloak-Realm `closeflow-argon2id-live-test` mit expliziter
Argon2id-Policy. Der öffentliche Host `idp-test.closeflowapp.de` zeigt per Tunnel-DNS-Route auf
einen isolierten Nginx-Proxy im lokalen Supabase-Netz. Die Cloudflare-Route erlaubt nur die OIDC-
Discovery, Protokoll- und Login-Action-Pfade dieses Realms sowie statische `/resources/`-Assets;
der Proxy leitet ebenfalls nur diese festgelegten Pfade weiter und antwortet für alles Übrige mit
404. Im Cloudflare-Dashboard ist genau dieser Host, die Pfadregex und der interne Dienst
`http://closeflow-idp-test-proxy:8080` sichtbar. Die öffentliche HTTPS-Discovery liefert JSON mit
Issuer `https://idp-test.closeflowapp.de/realms/closeflow-argon2id-live-test`. Interne Negativtests
ergaben 404 für Master-Realm, Admin-UI und Account-UI. Die wiederholbare Live-Probe
`node --use-system-ca tests/public-argon2id-idp-smoke.mjs` bestätigt öffentlich über HTTPS
Discovery `200`, OIDC-Autorisierung mit einer absichtlich unbekannten Client-ID `400` sowie 404
für Master-Realm, `/admin/`, Account-UI und Client-Registrierung. Die erste Probe ohne
`--use-system-ca` scheiterte an der lokalen Zertifikatskette (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`);
mit System-CA blieb die normale TLS-Zertifikatsprüfung aktiv. Der direkte Browseraufruf von
`/admin/` zeigte ebenfalls `ERR_HTTP_RESPONSE_CODE_FAILURE`. Die Testprobe überträgt keine
Credentials, verwendet keinen Client und legt weder Testkonto noch Auth-Daten an.

Die Route ist ohne Cloudflare Access erreichbar, beschränkt sich aber auf einen synthetischen
Test-Realm und gewährt noch keinen Zugriff auf CRM-Daten oder Production-Auth-Konfiguration. Der
Zero-Trust-Free-Checkout verlangte trotz $0-Plan Abrechnungsdaten, rechtliche Zustimmung und eine
ausdrückliche Autorisierung für Gebühren jenseits der Free-Limits. Kein Zahlungsdatensatz und keine
dieser Zustimmungen wurden übermittelt; der Checkout wurde verlassen. Kein OIDC-Client oder
Testkonto für den Supabase-Production-Callback wurde angelegt und kein Provider-Secret an Supabase
übertragen. Der Tunnel bleibt ein temporärer Testtransport, kein dauerhafter oder freigegebener
Produktions-IdP; Punkt 1.3 bleibt offen.

**Öffentlicher OIDC-/PKCE- und Bestandskonto-Test, 2026-12-14:** Der vorhandene lokale
Migrationstest unterstützt jetzt den ausdrücklich gesetzten Modus `CLOSEFLOW_PUBLIC_TEST_IDP=1`.
Er nutzt den oben genannten öffentlichen Test-Issuer und erzeugt darin einen kurzlebigen
confidential OIDC-Client mit exaktem Loopback-Callback `http://127.0.0.1:54321/auth/v1/callback`,
aktivem Standard Authorization Code Flow und deaktivierten Direct Grants, Implicit Flow und
Service Accounts. Ein zufälliger synthetischer Nutzer wird erstellt; der Test liest und bestätigt
Argon2id (`type=id`, Version 1.3), führt den OIDC-/PKCE-Login durch den Cloudflare-Tunnel in die
lokale Supabase-Auth aus und bestätigt die neue hashfreie lokale Supabase-Identität. Danach prüft
er Passwort-Altidentität mit temporärer `.invalid`-Adresse, Übertragung von Workspace-/CRM-
Referenzen, Entfernung des Alt-Auth-Kontos und MFA-Faktors, TOTP-Neueinrichtung, RLS-Lesezugriff
auf Workspace und Lead sowie erneuten OIDC-Login bis zur AAL2-TOTP-Challenge. Ergebnis: PASS.
Client und Keycloak-Nutzer, Supabase-Testkonten und Fixtures wurden im `finally`-Cleanup entfernt;
der persistente synthetische Realm blieb bestehen. Ein anschließender read-only Zähler fand null
temporäre Client-IDs mit `closeflow-supabase-local-` und null synthetische Nutzer mit `argon2id-`;
die lokale Supabase-Auth-Health antwortete HTTP `200`. Client-Secret und synthetisches Passwort
wurden nicht ausgegeben;
das Secret wurde nur dem lokalen Test-Auth-Container übergeben. Weder Production-Auth noch
Production-Daten wurden verändert. Das beweist den öffentlichen Testpfad, aber weiterhin kein
dauerhaftes Hosting, keine Recovery-/Passkey-Übernahme oder Production-Cutover-/Rollback-Abnahme.
Der unveränderte Standardlauf des gleichen Harness mit kurzlebigem loopback-only Keycloak-Realm
bestand anschließend ebenfalls; auch dieser Lauf stellte die lokale Auth-Instanz wieder her und
bereinigte seine temporären Testdaten.

**Temporärer Supabase-Production-OIDC-Livecheck, 2026-12-14:** Nach ausdrücklicher Freigabe
wurde der Keycloak-Provider in Supabase Production ausschließlich für einen synthetischen
End-to-End-Test aktiviert. Der wiederholbare, opt-in geschützte Test
`tests/public-production-keycloak-oidc.mjs` folgte dem HTTPS-OIDC-Redirect zum synthetischen
Keycloak-Realm, meldete dort das Testkonto an, tauschte den Callback-Code per PKCE gegen eine
Supabase-Session und bestätigte die Session mit `/auth/v1/user`. Das Ergebnis war PASS; die
Supabase-Identität war `keycloak`, `encrypted_password` war NULL. Passwort, Client-Secret,
Authorization-Code und Tokens wurden nicht protokolliert. Der Testkonto-Datensatz und seine
Keycloak-Identität wurden anschließend aus Supabase Production gelöscht; eine gezielte
read-only SQL-Nachprüfung ergab 0 Treffer. Der Provider wurde im Supabase-Dashboard gespeichert
und nach erneutem Öffnen als **DISABLED** bestätigt. Der synthetische Keycloak-Nutzer und der
temporäre OIDC-Client wurden im lokalen Realm gelöscht; eine erneute Client-Abfrage ergab keine
Treffer. Der App-Feature-Flag blieb aus. Die Provider-Schalterstellung ist zurückgesetzt; die
Supabase-Providermaske kann Client-ID, Realm-URL und das gespeicherte Secret weiterhin als
deaktivierte Konfiguration enthalten. Es wurde kein bestehendes Konto migriert, kein produktiver
Login umgestellt und keine Kundendaten gelesen oder verändert. Der Livecheck belegt nur den
temporären Supabase-OIDC-/PKCE-Transport mit einer synthetischen Identität. Er belegt weder einen
dauerhaft betriebenen Argon2id-IdP noch Argon2id-Hashes bestehender Produktionskonten, deren
MFA-/Passkey-Reenrollment oder Cutover und Rollback. Punkt 1.3 bleibt daher offen.

**Read-only Production-Migrationsinventar, 2026-12-14:** Aggregierte Auth-Metadaten zeigen genau
ein Production-Konto, eine E-Mail-Identität, einen nichtleeren Passwort-Credential-Datensatz und
einen verifizierten TOTP-Faktor. Es wurden weder Adresse, Passwort-Hash, Faktor-Secret noch
Anwendungsinhalte ausgelesen. In `public` gibt es keine Foreign Keys auf `auth.users`; der
Schemaabgleich fand 26 UUID-Spalten mit möglichen Nutzerreferenzen plus `profiles.id`. Count-only-
Abfragen fanden Referenzen in sechs dieser Spalten (31 Zeilen) und genau ein `profiles`-Zeile
(insgesamt 32 zu übertragende Verweise). Produktionsbezüge betreffen `activities`, `audit_logs`,
`leads`, `tasks`, `workspace_members` und `workspaces`; Recovery-Codes bleiben an das alte
Konto gebunden und müssen beim Löschen invalidiert werden. Weitere Production-Tabellen mit
Nutzer-UUIDs (`ai_generations`, `companies`, `deals`, `meetings`, `notes`, `subscriptions` und
`mfa_recovery_codes`) fehlen in beiden lokalen Supabase-Schemata; in Production sind die ersten
sechs derzeit ohne Referenzzeilen. Der lokale Transfer-Test deckt diese sechs Tabellen daher
noch nicht als synthetische Fixtures ab. Vor einer Migration müssen sie entweder in den Test-
Fixture-/Transfervertrag aufgenommen oder nachgewiesen aus dem Produktpfad entfernt werden.
Der Produktionsaccount wurde nicht verändert.

**Lokaler Keycloak-Passwort-Reset, 2026-12-14:** Der neue opt-in Test
`tests/local-keycloak-password-reset.mjs` richtet einen kurzlebigen Realm mit Argon2id ein,
verlangt eine Reset-Mail über den öffentlichen „Forgot Password“-Pfad, fängt sie ausschließlich
in der lokalen Mailpit-Instanz ab und führt den Einmal-Link bis zum Passwortwechsel aus. Das
synthetische neue Passwort meldete anschließend über den OIDC Authorization-Code-Flow erfolgreich
an; das alte Passwort wurde abgewiesen. Die Credential-Metadaten nach dem Reset bestätigten
`algorithm=argon2`, `type=id`, Version `1.3`. Der Testclient lässt Direct Grants und Implicit Flow
aus; Reset-Realm und exakte synthetische Mail wurden bereinigt, es wurde keine externe Nachricht
versendet. `npm run test:local-keycloak-password-reset` ist als reproduzierbarer Einstieg registriert
(vorher `CLOSEFLOW_LOCAL_KEYCLOAK_PASSWORD_RESET=1` setzen). Das schließt die lokale synthetische
Recovery-Probe; die Test-Policy mit fünf Hash-Iterationen dient nur der Laufzeit und ist kein
Production-Parameter. E-Mail-Zustellung, Wiederherstellung und Supportablauf des dauerhaften
Production-IdP bleiben offen.
### Checklistenpunkt 1.3 — kostenfreier Arbeitsmodus bis zur Verkaufschance (2026-12-14)

Der Betreiber hat entschieden, bis zu einer konkreten Verkaufschance ohne neue Hostingkosten weiterzuarbeiten. In diesem Zeitraum sind lokale Docker-/Keycloak-/Mailpit-Tests mit synthetischen Konten sowie Code-, Schema-, Migrations- und Regressionstests zulässig. Der temporäre Cloudflare-Tunnel ist ausschließlich ein begrenzter Testpfad; der lokale Rechner ist kein dauerhaft verfügbarer Production-IdP. Es wird kein kostenpflichtiger Host angelegt, keine kostenpflichtige/überzugsfähige Free-Plan-Aktivierung bestätigt und kein reales Kundenkonto bzw. Production-Konto migriert.

Vor Annahme echter Kundenkonten/-daten oder bezahltem Launch bleibt als Release-Gate ein dauerhafter EU-IdP mit benannter Betriebsverantwortung, Domain/TLS, Recovery-Mail, Backup-/Restore-Probe, Monitoring, Update-/Incident-Prozess und getesteter Rücknahme. Danach müssen die lokal bereits getesteten Registrierungs-, Recovery-, MFA-/Passkey-, Rollen-/RLS- und Referenztransferpfade in einer produktionsgleichen Umgebung erneut abgenommen werden; erst nach kontrolliertem Cutover und Nachweis der Argon2id-Hashes darf 1.3 geschlossen werden. Der Stand **2/182** in diesem historischen Abschnitt beschreibt den Fortschritt zum damaligen Zeitpunkt; Punkt **1.3 bleibt offen**. Die Entscheidung und Grenzen sind zusätzlich in [`argon2id-idp-hosting-decision.md`](argon2id-idp-hosting-decision.md) festgehalten.

Kostenfreie Nachprüfung am 2026-12-14: `tests/argon2id-auth-mode.test.mjs` 2/2 und `tests/password-policy-contract.test.mjs` 2/2 bestanden. `npm run test:local-keycloak-password-reset` bestand end-to-end mit lokaler Mailpit-Zustellung, Argon2id v1.3, erfolgreichem neuen Passwort und abgewiesenem alten Passwort; keine externe Mail wurde versendet. `node tests/local-auth-argon2id-keycloak-oidc.mjs` bestand den synthetischen Kontenwechsel über lokalen Keycloak/OIDC, neue hashfreie Supabase-Identität, CRM-/Workspace-Referenzen, TOTP-Neueinrichtung, RLS-Zugriff und erneuten AAL2-Login. Production wurde von diesen Tests nicht angesprochen. Die lokalen Tests beweisen weiterhin nicht, dass die Production-Identität Argon2id nutzt oder dass ein dauerhafter IdP betrieben wird.

Read-only Production-Schemacheck am 2026-12-14: `ai_generations`, `companies`, `deals`, `meetings`, `notes` und `subscriptions` existieren in Production, fehlen aber in den lokalen Schemata. Alle sechs enthalten `user_id` mit FK auf `auth.users(id) ON DELETE CASCADE`; die sechs Tabellen haben jeweils 0 Zeilen. Der vorherige Bericht „keine öffentlichen FKs“ war dadurch unvollständig und ist korrigiert. `tests/local-auth-argon2id-keycloak-oidc.mjs` bildet jetzt die bestätigten FK-/Cascade-Eigenschaften in einem zufällig benannten, isolierten lokalen Schema mit synthetischen Konten nach und prüft nach Transfer und Löschung des alten Auth-Kontos, dass die sechs Referenzzeilen mit der neuen UUID bestehen bleiben. Das ist ein belastbarer Semantiktest, aber keine exakte Kopie aller Tabellenrichtlinien oder ein Production-Cutover.

Argon2id-Parameternachweis am 2026-12-14: Ein neuer reproduzierbarer Test startet einen kurzlebigen Keycloak-26.7.5-Container nur auf `127.0.0.1`, setzt `KC_SPI_PASSWORD_HASHING__ARGON2__TYPE=id`, Version `1.3`, `MEMORY=19456`, `ITERATIONS=2`, `PARALLELISM=1` und prüft die gespeicherten Credential-Metadaten. `npm run test:local-keycloak-argon2id-parameters` bestand; weder Passwort noch Hashwert wurden ausgegeben, Container und temporäre Bootstrap-Datei wurden entfernt. Der Keycloak-Dokumentationswert für Speicher ist 7168 KiB; deshalb ist die Provider-Konfiguration für den späteren EU-Host ein verpflichtendes Release-Gate. Die separate lokale OIDC-/Migrationsprobe belegt weiterhin den End-to-End-Pfad, verwendet aber den bestehenden Testcontainer mit Default-Parametern; eine kombinierte Hochparameter-Integration ist bei Einrichtung des permanenten Hosts erneut abzunehmen. OWASP-Mindestwerte und Keycloak-Provideroptionen: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Keycloak All Provider Config](https://www.keycloak.org/server/all-provider-config).

Erweiterter Kontenmigrationsnachweis am 2026-12-14: Der vollständige synthetische E2E-Lauf wurde nach der Erweiterung erneut bestanden. Er setzt alte UUID-Referenzen in allen aktuell befüllten Production-Spalten (activities.user_id, audit_logs.actor_user_id, leads.user_id, tasks.user_id, workspace_members.user_id und workspaces.owner_id) sowie in `profiles.id` um; zusätzlich prüft er `leads.owner_id`/`created_by`, alle drei Tasks-Bezüge und die sechs isolierten FK/CASCADE-Fixtures. Nach Löschen des alten Auth-Kontos blieben die Daten mit der Ersatz-UUID bestehen; MFA-Neueinrichtung, RLS-Lesezugriff und Wiederholungslogin auf AAL2 bestanden. Das sind ausschließlich lokale synthetische Fixture-Daten.

### Checklistenpunkt 1.4 — Schutz vor Brute-Force und Credential Stuffing (2026-12-15)

Die Production-Auth-Konfiguration wurde im Supabase-Dashboard ausschließlich lesend geprüft. Unter **Authentication → Attack Protection** ist CAPTCHA eingeschaltet; der ausgewählte Anbieter ist hCaptcha und ein Secret ist gespeichert (der Secret-Wert wurde nicht offengelegt). Die dazugehörigen Production-Rate-Limits sind ebenfalls sichtbar: 30 Sign-up-/Sign-in-Anfragen pro IP in 5 Minuten, 150 Token-Refresh-Anfragen pro IP in 5 Minuten sowie 30 Token-Verifizierungen pro IP in 5 Minuten. Die hCaptcha-Oberfläche in CloseFlow blockiert Passwort-Login, Registrierung und Passwort-Reset ohne Sitekey/Token und reicht den einmaligen Token an Supabase Auth weiter; die Regression-Contracts dafür liegen in `tests/hcaptcha-auth-contract.test.mjs`.

Lokaler synthetischer Negativtest gegen `127.0.0.1:54321`: Für eine vorhandene, eigens angelegte Testidentität mit falschem Passwort und eine zufällig nicht existierende Adresse kamen jeweils HTTP 400 und identische Antwortkörper zurück. Das Testkonto wurde im `finally`-Pfad über die lokale Admin-API gelöscht. Ein zusätzlicher Loopback-Burst mit 151 falschen Passwort-Token-Anfragen erhielt 151-mal HTTP 400 und keine HTTP-429-Antwort. Supabase dokumentiert ausdrücklich, dass der lokale CLI-Stack keine Rate-Limits ausführt; dieser Burst war daher erwartungsgemäß ohne Drosselung und ist kein gültiger Rate-Limit-Test ([Local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows)).

**Isolierter kostenfreier Auth-Laufzeittest:** `tests/local-auth-rate-limit.mjs` startet einen eigenen offiziellen Supabase-GoTrue-Container `v2.199.0` und einen frischen Postgres-17-Container mit zufälligen temporären Kennwörtern. Das Testnetz ist privat, der API-Port ausschließlich an `127.0.0.1` gebunden; es werden keine Production-Daten oder -Secrets verwendet. Mit `GOTRUE_RATE_LIMIT_TOKEN_REFRESH=150` und dem vertrauenswürdigen Testheader `X-Forwarded-For` erhielt dieselbe synthetische IP nach dem erlaubten Burst aus 30 falschen Passwortversuchen HTTP 429; mit einer zweiten synthetischen IP gab derselbe Endpunkt unabhängig HTTP 400 zurück. Damit sind Durchsetzung und IP-Bucket-Isolation getestet. Testcontainer und Docker-Netz wurden im Cleanup entfernt und das Fehlen zurückgelassener Testcontainer read-only bestätigt. Die im lokalen CLI-Stack nicht testbare Drosselung ist damit durch den isolierten GoTrue-Laufzeitnachweis ersetzt. Ein erneuter Lauf am 2026-12-15 konnte nicht starten: Docker verweigerte dem Prozess den Zugriff auf seine Named Pipe. Es wurden dabei keine Container angelegt; der zuvor erfolgreich dokumentierte Laufzeitnachweis bleibt bestehen.

Die Regression-Contracts `hcaptcha-auth-contract`, `rate-limit-fail-closed`, `critical-rate-limit-coverage` und `api-auth-surface-contract` bestanden zusammen **8/8** mit `node --test --test-isolation=none`; der Testharness bestand `node --check`. Der synthetische, einmalige Production-Loginversuch ohne CAPTCHA-Token wurde anschließend aus dem lokalen Browser ausgeführt. Supabase antwortete **HTTP 400**, `error_code: captcha_failed`, Meldung „captcha protection: request disallowed (no captcha_token found)“. Das belegt die serverseitige Ablehnung ohne Token auf dem tatsächlich angesprochenen Production-Auth-Endpunkt. Es wurden ausschließlich `.invalid`-Adresse und synthetisches Passwort verwendet; es gab keinen Token, keine gültigen Zugangsdaten und keinen Production-Burst. Die Antwortinhalte wurden vom Betreiber manuell zurückgemeldet. Die nur für diesen Nachweis eingerichtete lokale Probe wurde nach Erhalt des Ergebnisses aus `src/proxy.ts` entfernt.

„Prevent use of leaked passwords“ ist im Production-Dashboard **deaktiviert** und laut Dashboard nur im Supabase-Pro-Tarif oder höher verfügbar. Es wurde kein Tarifwechsel und keine kostenpflichtige Aktivierung vorgenommen, wie für kostenabhängige Tests/Erweiterungen vereinbart. Production-CAPTCHA und Rate-Limit-Konfiguration sind verifiziert; hCaptcha-Wiring, Account-Enumeration, GoTrue-429-Verhalten, Client-IP-Isolation und die serverseitige Ablehnung eines fehlenden CAPTCHA-Tokens sind durch synthetische Tests, Contracttests und den Production-Negativtest belegt. **Punkt 1.4 ist für den kostenfreien Produktumfang abgeschlossen.** Die optionale Prüfung geleakter Passwörter bleibt wegen der Supabase-Pro+-Tarifgrenze kostenabhängig zurückgestellt und ist keine aktivierte Kontrolle; vor einer Tarifänderung oder Aktivierung ist erneut über Kosten zu entscheiden. **Punkt 1.5 (separates Rate-Limiting-Checklistenelement) bleibt offen.** Supabase dokumentiert CAPTCHA für Login/Registrierung/Passwort-Reset und Auth-IP-Rate-Limits einschließlich 429-Verhalten: [CAPTCHA-Schutz](https://supabase.com/docs/guides/auth/auth-captcha), [Auth-Rate-Limits](https://supabase.com/docs/guides/auth/rate-limits), [Passwortschutz und Tarifgrenze](https://supabase.com/docs/guides/auth/password-security).
### Checklistenpunkte 1.5 bis 1.16 — Zugriffszyklus und Rollen (2026-12-15)

Die Auth-Laufzeitprobe mit synthetischen lokalen Konten bestätigte Refresh-Rotation, globale
Abmeldung einer zweiten Sitzung, einmalige Recovery-Verwendung, Passwortwechsel, Ablehnung
des alten Passworts und E-Mail-Bestätigung. Ein separater, kurzlebiger GoTrue-/Postgres-Lauf
bestätigte die Ablehnung abgelaufener Recovery-Tokens sowie HTTP 429 und getrennte IP-Buckets
am Recovery-Endpunkt. Es wurden keine externen E-Mails versendet. Production meldet öffentlich
`mailer_autoconfirm=false` und `disable_signup=false`. Production-Zustellung, OTP-Frist und
Rotationseinstellungen sind damit noch nicht vollständig abgenommen.

Die Production-Migrationen `20261215051424` und `20261215054154` schränken Rechte interner
Tabellen ein und verlangen für privilegierte Workspace-Zugriffe eine aktive AAL2-Sitzung.
Der Katalog wurde nach Anwendung geprüft. Die lokale Rollen-, RLS- und Leak-Matrix bestand
für 20 mandantenfähige Tabellen und 34 Fremdmandanten-Fixtures. Die lokale API-Matrix
bestätigte den sofortigen Entzug einer Workspace-Mitgliedschaft für ein bereits angemeldetes
Mitglied und das zugehörige Audit-Ereignis. Die privilegierte RLS-Matrix prüfte AAL1/AAL2,
ungültige und widerrufene Sitzungen sowie Onboarding. Testdaten wurden bereinigt bzw.
zurückgerollt. Siehe [Zugangszyklus](security-access-lifecycle.md) für Einzelstatus und Grenzen.

Punkt 1.5 ist für Auth-Drosselung abgeschlossen; 1.11 und 1.12 sind für die geprüften
Workspace-Pfade abgeschlossen. 1.6 bis 1.10 und 1.13 bis 1.16 bleiben mit den dort
beschriebenen Nachweisen oder Betreiberentscheidungen teilweise offen. Kostenpflichtige
Sitzungsgrenzen wurden nicht aktiviert. Die Migrationstabelle und die lokalen SQL-Dateien
enthalten nun dieselben 60 Versionsnummern und Namen; sieben bereits angewendete ältere
Migrationen wurden aus der gespeicherten Migrationshistorie als Quelldateien ergänzt.
