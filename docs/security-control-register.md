# CloseFlow Sicherheitskontrollregister – 182 Einzelkontrollen

Stand: 2026-12-02. Quelle: [`security-checklist-182.md`](./security-checklist-182.md). Dieses Register vergibt stabile IDs und trennt „ungeprüft“ von „erfüllt“. Eine Kontrolle wird erst nach passendem Implementierungs- und Test-/Betriebsnachweis abgeschlossen.

Statuswerte: **Ungeprüft** = noch kein Einzelabgleich; **Teilweise** = Umsetzung oder Beleg lückenhaft; **Offen** = Anforderung fehlt; **Erfüllt** = geeigneter Nachweis dokumentiert; **N/A** = begründet und freigegeben. P0-/Release-Status ist in [`security-release-plan.md`](./security-release-plan.md) festgelegt.

## 1. Identität und Zugriffsschutz

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 01.01 | Multi-Faktor-Authentifizierung (MFA) für alle privilegierten Konten | Teilweise | [`privileged-mfa-remediation.md`](./privileged-mfa-remediation.md) und [`security-rls-mfa-surface.md`](./security-rls-mfa-surface.md): Selbststatus-Endpunkt, separater TOTP-Enrollment-/Challenge-Flow, Recovery-Faktorersatz mit Sitzungswiderruf, AuthGuard-Gate und zehn lokal katalogverifizierte Migrationen sind umgesetzt. Lokale Integrationstests bestätigen MFA-Recovery, parallele Einmalcode-Nutzung, Replay-Ablehnung, AAL1-/AAL2-RLS, Plattformadmin-Gate und Recovery-Audit. Die Plattformadmin-Tabelle ist noch leer; synthetische Einträge wurden zurückgerollt. Drei allgemeine Workspace-RLS-Helfer und Storage verlangen für Owner/Admin AAL2; Viewer-Schreiben ist gesperrt. Recovery-/Bypass-Negativmatrix, sichere Admin-ID-Provisionierung, Service-Role-/API-Abgleich, reproduzierbare vollständige lokale Baseline, Produktionsabnahme und dokumentierte Nutzer-/Operator-Kommunikation fehlen ebenfalls. |
| 01.02 | Passkeys oder FIDO2 für Administratoren | Offen | Im Repository ist kein WebAuthn-/Passkey-Flow erkennbar; Entscheidung und Anbieterfähigkeit für Admin-Authentifizierung fehlen. |
| 01.03 | Sichere Passwort-Hashes mit Argon2id | Teilweise | Passwortspeicherung liegt bei Supabase Auth; Hashalgorithmus und produktive Auth-Konfiguration sind nicht repositoryseitig belegt. Anbieter-Nachweis und Risikoentscheidung erforderlich; keine eigene Passwortspeicherung implementieren. |
| 01.04 | Schutz vor Brute-Force- und Credential-Stuffing-Angriffen | Teilweise | hCaptcha ist für Authentifizierungsflüsse integriert und serverseitig geprüft; Supabase-Auth-Schutz/Schwellenwerte und Credential-Stuffing-Erkennung in Produktion sind nicht belegt. |
| 01.05 | Rate-Limiting für Login und Passwort-Reset | Teilweise | hCaptcha schützt Login/Signup/Magic-Link/Reset; die Flows verwenden Supabase Auth. Providerseitige Rate-Limits und Produktionswerte müssen bestätigt werden. |
| 01.06 | Sichere Session-Verwaltung und Session-Rotation | Teilweise | Supabase SSR-Session und Token-Refresh sind vorhanden; Cookie-/Refresh-/Revocation-Konfiguration und Laufzeitverhalten müssen in Zielumgebung belegt werden. |
| 01.07 | Automatischer Session-Timeout | Teilweise | [`AuthGuard.tsx`](../src/components/AuthGuard.tsx) beendet inaktive Dashboard-Sitzungen nach 30 Minuten clientseitig lokal; serverseitige Begrenzung der Session-/Refresh-Lebensdauer ist nicht belegt. |
| 01.08 | Widerruf aller aktiven Sessions bei Passwortänderung | Teilweise | Passwortänderungs-/Resetpfade melden global ab; [`auth-session-security.test.mjs`](../tests/auth-session-security.test.mjs) belegt den Codevertrag. Providerseitige sofortige Ungültigkeit bereits ausgestellter Access-Tokens ist separat zu verifizieren. |
| 01.09 | E-Mail-Verifizierung | Teilweise | Supabase-E-Mail-Bestätigung und Invite-Guard sind im Auditverlauf dokumentiert; aktueller Zielsystemstatus und Zustell-/Änderungsablauf erneut belegen. |
| 01.10 | Sicherer Passwort-Reset mit kurzlebigen Einmal-Tokens | Teilweise | Supabase-Recovery/Magic-Link lokal mit synthetischem Konto und Mailpit geprüft; produktive Token-Laufzeit, Einmalverwendung und Zustellung noch durch Providerkonfiguration abnehmen. |
| 01.11 | RBAC (Role-Based Access Control) | Teilweise | Workspace-Rollen und server-/RLS-seitige Guards sind implementiert; vollständige Matrix je Route, Methode und Rolle samt Negativfällen steht noch aus. |
| 01.12 | Least-Privilege-Prinzip | Teilweise | RLS, eingeschränkte Funktionsgrants und eng begrenzte Admin-Pfade vorhanden; Service-Role-Inventar und Anbieter-/Cloud-IAM-Minimalrechte sind noch nicht vollständig abgenommen. |
| 01.13 | Getrennte Rollen für Nutzer, Support und Administratoren | Teilweise | Workspace-Rollen und separate Platform-Admin-Allowlist existieren; Support-Rolle, operative Trennung und Produktionskontenreview sind nicht belegt. |
| 01.14 | Keine gemeinsam genutzten Admin-Konten | Offen | Für GitHub, Supabase, Vercel, Google, Microsoft/Azure, Resend und Stripe liegt hier kein vollständiger Abgleich individueller Produktionskonten gegen das Betreiberinventar vor. Vor Go-live Konten, Rollen, MFA und Notfallzugänge pro tatsächlich genutztem Anbieter prüfen; gemeinsam verwendete Identitäten entfernen und den Review datiert ablegen. |
| 01.15 | Regelmäßige Überprüfung von Berechtigungen | Offen | Ein belastbarer letzter Berechtigungsreview und ein verantwortlicher Reviewrhythmus sind nicht nachgewiesen. Vor Go-live Verantwortliche/Vertretung und Intervall festlegen; Mitglieder, Rollen, OAuth-Verknüpfungen, PATs, Deploy-/Servicekonten und Providerzugriffe mit Entzug unnötiger Rechte dokumentieren; danach regelmäßige Reviews nachweisen. |
| 01.16 | Sofortige Sperrung ausgeschiedener Benutzer | Teilweise | Mitgliederentfernung und Kontolöschung vorhanden; zeitgebundener HR-/Offboarding-Prozess, Sessionwiderruf und Prüfung externer Providerzugänge fehlen als Nachweis. |

## 2. Datenbanksicherheit

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 02.01 | Verschlüsselung ruhender Daten (Encryption at Rest) | Teilweise | Supabase-/Vercel-/Provider-Verschlüsselung und Leistungsumfang im Anbieterinventar, aktuelle Tarif-/Konsolenevidenz für produktive DB, Backups und Storage fehlt. |
| 02.02 | TLS für sämtliche Datenbankverbindungen | Teilweise | Produktive Supabase-Verbindungen verwenden HTTPS/TLS laut Architektur; erzwungene TLS-Parameter und jeder administrative/backup connection path noch prüfen. |
| 02.03 | Strikte Datenbank-Berechtigungen | Teilweise | RLS, Service-Role-Abgrenzung und `PUBLIC`/`anon`-Funktionswiderrufe sind dokumentiert; vollständiger aktueller Rollen-/Grant-Katalog samt unabhängiger Zielsystemprüfung ausstehend. |
| 02.04 | Separate Datenbankkonten für Anwendungen und Administration | Teilweise | Nutzerzugriffe verwenden JWT/RLS; ausgewählte Jobs verwenden Supabase Service Role. Getrennte menschliche Admin-/Anwendungskonten und DB-Rollen sind nicht vollständig belegt. |
| 02.05 | Keine öffentlich erreichbare Produktionsdatenbank | Teilweise | Zugriff ist laut Architektur über Supabase-API/JWT/RLS geschützt; Netzwerk-Allowlist bzw. Nichterreichbarkeit des Produktionsendpunkts ist nicht nachgewiesen. |
| 02.06 | Private Netzwerkverbindungen zur Datenbank | Offen | Inventar beschreibt Vercel↔Supabase API-Verbindungen über HTTPS; privates Netzwerk/Private Link ist nicht belegt und muss als Architekturentscheidung gegen Hosting/Tarif bewertet werden. |
| 02.07 | Schutz vor SQL-Injection durch parametrisierte Abfragen | Teilweise | Anwendungszugriffe verwenden Supabase Query Builder und gebundene RPC-Parameter; dynamisches SQL/RPCs und sämtliche Abfragen noch nicht einzeln auditiert. |
| 02.08 | Input-Validierung auf Server-Seite | Teilweise | `requestValidation`, Input-Limits und breite Request-Contracts vorhanden; jede Route/Schema einschließlich query/form-data noch nicht vollständig zugeordnet. |
| 02.09 | Mandantentrennung bei Multi-Tenant-Systemen | Teilweise | Lokale RLS-Matrix und Leak-Check sind für die inventarisierten Tabellen dokumentiert; aktuelle Produktions-Negativmatrix und unabhängige Abnahme fehlen. |
| 02.10 | Row-Level Security, wo sinnvoll | Teilweise | Workspace-Tabellen haben RLS-Policies und lokale Cross-Tenant-Matrix; produktiver Schema-/Policy-Health-Nachweis je Release erneut ausführen. |
| 02.11 | Verschlüsselung besonders sensibler Felder | Teilweise | Google-Refresh-Tokens werden AES-256-GCM-verschlüsselt; weitere personenbezogene/finanzielle Felder, Schlüsselrotation und Wiederherstellung müssen klassifiziert werden. |
| 02.12 | Sichere Verwaltung von Datenbankschlüsseln | Teilweise | Service-Role-Schlüssel und Integrationsschlüssel sind serverseitige Environment-Secrets; Rotation, Zugriffsreview, KMS-/Provider-Key-Details und Auditbelege offen. |
| 02.13 | Automatische Datenbank-Backups | Teilweise | Restore-Runbook verweist auf Provider-Backups; aktive Produktionsfrequenz, Verschlüsselung, Retention, PITR und Storage-Abdeckung sind laut Audit nicht verifiziert. |
| 02.14 | Regelmäßige Restore-Tests | Teilweise | Lokaler transaktionaler Restore: 33 Tabellen, keine Zeilenabweichung, Rechte/RLS geprüft; regelmäßiger Takt und aktueller Produktions-/Provider-Restore fehlen. |
| 02.15 | Protokollierung kritischer Datenbankzugriffe | Teilweise | Audit-Events für definierte Anwendungsaktionen und 12-Monats-Retention vorhanden; privilegierte SQL-/Provider-Admin-Zugriffe und manipulationsgeschützte zentrale Logs fehlen als Abnahme. |
| 02.16 | Definierte Aufbewahrungs- und Löschfristen | Teilweise | 12 Monate für `audit_logs` festgelegt und produktive Retention-Migration laut Audit angewandt; umfassende Datenklassen-, Kunden-, Backup- und Provider-Löschfristen noch nicht freigegeben. |

## 3. Anwendungssicherheit

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 03.01 | OWASP ASVS 5.0.0 als technische Prüfbasis | Teilweise | ASVS Level 2 ist als Ziel genannt; systematischer ASVS-5.0.0-Requirements-Crosswalk mit Abnahmenachweisen fehlt. |
| 03.02 | Schutz vor Cross-Site-Scripting (XSS) | Teilweise | React-Standardescaping, nonce-CSP und Output-/Fehlerverträge vorhanden; Sanitizing von HTML-/Markdown-/E-Mail-Ausgaben und Browser-Red-Team nicht vollständig belegt. |
| 03.03 | Schutz vor Cross-Site-Request-Forgery (CSRF) | Teilweise | Proxy blockiert Cross-Site-API-Schreibzugriffe; CSRF-Contracts sind in CI verdrahtet. Live-Tests mit produktiven Cookie-/Origin-/Proxyvarianten fehlen. |
| 03.04 | Schutz vor Server-Side Request Forgery (SSRF) | Teilweise | Externe Ziele sind überwiegend fest/konfiguriert und Avatar-URL-Abruf wurde entfernt; vollständiger URL-/Fetch-Sink-Abgleich und Live-Netzwerkbeleg offen. |
| 03.05 | Schutz vor Injection-Angriffen | Teilweise | Supabase Query Builder, Eingabeschemas und Limits vorhanden; vollständiges Sink-/RPC-/Template-Audit und unabhängige Prüfung offen. |
| 03.06 | Sichere Datei-Uploads und Dateityp-Prüfungen | Teilweise | Privater Workspace-Bucket, 20-MiB-Limit und Datei-Contracts dokumentiert; MIME/Signatur-/Malwareprüfung, Storage-Backup und Produktions-negativtests abnehmen. |
| 03.07 | Ausgabe-Encoding an allen relevanten Stellen | Teilweise | React rendert Text escaped und CSV-Ausgabe hat eigene Contracts; HTML-E-Mails, Exportdateien und alle dynamischen Renderpfade noch nicht vollständig auditiert. |
| 03.08 | Content Security Policy (CSP) | Teilweise | Nonce-basierte Seiten-CSP und Report-Only-Rolloutoption vorhanden; eingeloggte Seiten und tatsächliche Produktions-CDN-Header fehlen als Abnahme. |
| 03.09 | HTTP Strict Transport Security (HSTS) | Teilweise | `next.config.ts` setzt `max-age=63072000; includeSubDomains`; Domain-/Subdomain- und Ziel-CDN-Prüfung nach Release ausstehend. |
| 03.10 | Sichere CORS-Konfiguration | Teilweise | Keine permissive CORS-Allow-Origin-Konfiguration ist im Standardpfad dokumentiert; explizite Routen-/Deployment-Allowlist und Browser-Preflight-Tests müssen belegt werden. |
| 03.11 | Security-Header konsequent setzen | Teilweise | HSTS, nosniff, frame-deny, CSP, Referrer-/Permissions-Policy und powered-by-Abschaltung im Code; produktive Headerprobe fehlt. |
| 03.12 | Sichere Fehlerbehandlung ohne Stacktraces für Nutzer | Teilweise | Generische Fehlerverträge und API-Contracts vorhanden; vollständiger Route-/Provider-Fehlerpfad samt Logs/PII-Abgleich offen. |
| 03.13 | Keine sensiblen Informationen in URLs | Teilweise | Keine dauerhaften API-Secrets in URL belegt; zeitlich begrenzte Invite-/Feedback-Tokenlinks sind beabsichtigte Ausnahmen und erfordern Referrer-/Log-/Replay-Abnahme. |
| 03.14 | Schutz vor IDOR und unberechtigtem Objektzugriff | Teilweise | Workspace-ID wird gegen Mitgliedschaft geprüft; RLS-/Leak-Matrizen und Objekt-ID-Guards dokumentiert, neue Produktionsmatrix und Vollständigkeitsreview offen. |
| 03.15 | Server-seitige Autorisierung bei jeder kritischen Aktion | Teilweise | Admin-AAL2, Workspace-Rollen, Service-Role-Gates und API-Auth vorhanden; `/api/me/security-status` ist auf die eigene Identität beschränkt und Recovery-Code-Neugenerierung AAL2-geschützt. Vollständige Route-/Methode-/Objektmatrix sowie globale privilegierte MFA-Lücke bleiben offen. |
| 03.16 | Sichere Weiterleitungen | Teilweise | `safeRedirect` und zugehörige Contracts bestehen laut Fortschrittsdokumentation; alle OAuth-/Login-/Invite-Callbacks und Produktionshostvarianten noch abnehmen. |
| 03.17 | Schutz vor Clickjacking | Teilweise | `X-Frame-Options: DENY` und CSP `frame-ancestors 'none'` sind konfiguriert; Antwortheader im Produktions-CDN bestätigen. |
| 03.18 | Sichere Verwendung von Cookies (HttpOnly, Secure, SameSite) | Teilweise | Supabase SSR verwaltet Sessioncookies; effektive Attribute, Domain, Secure-/SameSite-Werte und Produktionsantworten noch inspizieren. |
| 03.19 | Keine Geheimnisse im Frontend oder Client-Bundle | Teilweise | Schlüsseltrennung und server-only Integrationsmodule sind im Architekturreview dokumentiert; aktueller gebündelter Output und Secret-Scan je Release erneut prüfen. |

## 4. API-Sicherheit

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 04.01 | Authentifizierung für sämtliche geschützten Endpunkte | Teilweise | 75 API-Routen und Methoden sind in [`api-route-inventory.md`](./api-route-inventory.md) statisch erfasst; der CI-Auth-Marker-Contract ist nur ein Oberflächen-Guard. Vollständige Autorisierungs-/Negativprüfung jeder Methode sowie Zielsystem-Smoketest offen. |
| 04.02 | Autorisierung pro Endpunkt und Objekt | Teilweise | [`api-route-inventory.md`](./api-route-inventory.md) erfasst 75 Handler und statische Guard-Indikatoren, prüft aber keine Berechtigungstiefe. Vollständige Route-/Methode-/Objekt-/Rollenmatrix sowie Live-Negativtests bleiben offen. |
| 04.03 | API-Rate-Limits | Teilweise | Gemeinsamer DB-Limiter, fail-closed Production-Verhalten und breite Abuse-Contracts vorhanden. Kalender-Event-DELETE nutzt nun das Write-Limit; Contract- und lokale Rollenmatrix bestanden. Jede Route, anonyme IP-/User-key-Qualität und verteilte Live-Wirkung bleiben zu prüfen. |
| 04.04 | Request-Größenbegrenzung | Teilweise | Proxy-Limit für gewöhnliche API-Writes und Sonderlimits für Upload/Import/Webhook vorhanden; fehlender Content-Length-/Streaming-Fall und Providerlimits müssen abgedeckt sein. |
| 04.05 | Schema- und Typvalidierung aller Requests | Teilweise | JSON-Object-Validator, Feldvalidierung und Import-/Write-Contracts vorhanden; nicht alle Query-, Multipart- und Webhook-Payloads sind einzeln nachgewiesen. |
| 04.06 | Strikte CORS-Allowlist | Teilweise | Same-origin-Standard und CSRF-Origin-Check bestehen; genaue Cross-Origin-/OAuth-/Browser-Allowlist und Preflight-Abnahme offen. |
| 04.07 | Versionierung der API | Offen | Routen verwenden derzeit `/api/...` ohne dokumentierten Versionspfad oder formelle Kompatibilitäts-/Deprecation-Policy. V1-Scope und notwendige Versionierungsstrategie entscheiden. |
| 04.08 | Ablauf und Rotation von API-Schlüsseln | Teilweise | Secrets serverseitig verwaltet; konkrete Rotations-/Ablauffristen und dokumentierte Proben fehlen. OAuth-/Webhook-Schlüssel getrennt inventarisieren. |
| 04.09 | Keine dauerhaften Secrets in URLs | Teilweise | Keine dauerhaften Provider-Secrets als URL-Parameter belegt; zeitbegrenzte signierte Invite-/Feedbacklinks und Providerlogs auf Leaks prüfen. |
| 04.10 | Replay-Schutz bei kritischen Aktionen | Teilweise | Workspace-Invite-/MFA-/Stripe-/OAuth-State-Guards vorhanden; jedes kritische Aktions- und Callbackprotokoll sowie Replay-Negativfälle prüfen. |
| 04.11 | Idempotenz für sensible Schreiboperationen | Teilweise | Stripe-Event-ID und Automation-Run-Idempotenz sowie atomare Import-/Capacity-RPCs dokumentiert; alle Zahlungs-, Invite-, Delete- und Mail-Writes abgleichen. |
| 04.12 | Signaturprüfung bei Webhooks | Teilweise | Stripe-Signaturprüfung ist implementiert; vollständiger Payload-/Fehler-/Secret-Rotation-Livebeleg bleibt offen. |
| 04.13 | Webhook-Replay-Schutz | Teilweise | Stripe-Event-Verfolgung über gespeichertes letztes Event ist implementiert; Providerwiederholungen, Reihenfolge und Idempotenz im Zielsystem verifizieren. |
| 04.14 | Webhook-Timeouts und sichere Retry-Logik | Teilweise | Fehlerstatus/Stripe-Retry-Pfade sind vorhanden; Provider-Timeouts, begrenzte Laufzeit, Duplicate-Delivery und Wiederanlauf im Livebeleg testen. |
| 04.15 | Deaktivierung nicht benötigter Endpunkte | Teilweise | Aktive API-Oberfläche ist inventarisiert; Wartungsmodus schaltet die Anwendung weitgehend ab, aber dokumentierte Produkt-/Provider-Ausnahmen und ungenutzte Routen systematisch bewerten. |
| 04.16 | Keine ausführlichen internen Fehlermeldungen in API-Responses | Teilweise | Fehler-Contracts und generische Responses bestehen; alle Route-/Providerpfade einschließlich Logs und Fehlermetadaten auf Stacktrace/Secret/PII prüfen. |

## 5. Infrastruktur und Hosting

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 05.01 | Produktions-, Staging- und Entwicklungsumgebung trennen | Teilweise | Lokale Supabase-Tests sind explizit von Remotezugriff getrennt; vollständige Vercel Preview/Production-/Supabase-Projekt- und Secret-Trennung aktuell belegen. |
| 05.02 | Netzwerksegmentierung | Offen | Inventar nennt Vercel-Funktionen und Supabase-HTTPS-Endpunkte; private Netzwerksegmentierung/Private Link ist nicht belegt. Hosting-/Tarifentscheidung und Risikoakzeptanz erforderlich. |
| 05.03 | Firewall-Regeln nach Least Privilege | Offen | Vercel `get_firewall_config(active)` am 2026-12-02: keine projektspezifische Firewall-Konfiguration; Default-Firewall gilt. Das belegt keine Least-Privilege-Regeln und ersetzt weder Tarif-/WAF-Abnahme noch Supabase Network Restrictions. |
| 05.04 | Nur notwendige Ports freigeben | Teilweise | App läuft als verwaltete Vercel-Runtime ohne eigenes Server-Portmanifest; Supabase-/Providerports und project allowlist im Livebetrieb bestätigen. |
| 05.05 | DDoS-Schutz | Offen | Vercel-Projektprüfung 2026-12-02 zeigt keine benutzerdefinierte Firewall-Konfiguration; DDoS-Wirkung, Tarifumfang, Anbietermechanismen und Alarmierung sind damit nicht nachgewiesen. |
| 05.06 | WAF (Web Application Firewall) | Offen | Vercel `get_firewall_config(active)` am 2026-12-02 bestätigt `configured: false`; projektspezifische WAF-Regeln liegen nicht vor. Tarifumfang, Default-Regeln, Alarmierung und Kosten separat belegen. |
| 05.07 | Sichere DNS-Konfiguration | Teilweise | Domain-/DNS-Provider IONOS ist im Architekturverlauf genannt; aktuelle Records, Registrar-Kontenschutz, CAA und Änderungsrechte fehlen als Nachweis. |
| 05.08 | DNSSEC, soweit unterstützt und sinnvoll | Offen | Die Projekt-Domains sind bei Vercel verifiziert, aber DNSSEC-Status und DNS-Anbieter-Einstellung sind nicht bestätigt. Autoritativen DNS-Anbieter und DS-/DNSKEY-/RRSIG-Status prüfen; bei Unterstützung DNSSEC aktivieren und extern validieren, andernfalls die begründete Risikoentscheidung ablegen. |
| 05.09 | TLS-Zertifikate automatisiert verwalten | Teilweise | Vercel meldet `closeflowapp.de`, `www.closeflowapp.de` und `closeflow-green.vercel.app` am 2026-12-02 als verifiziert; Production-Deployment führt die Custom-Domains als Aliase. Das belegt keine Zertifikatskette, HTTPS-Redirects oder Ablaufüberwachung; diese bleiben per Zielsystem-Smoke zu prüfen. |
| 05.10 | Server-Hardening | Teilweise | Vercel verwaltet den Serverless-Host; eigene OS-Härtung ist nicht verfügbar. Runtime-, Build-, Berechtigungs- und Anbieter-Hardeningbelege fehlen teilweise. |
| 05.11 | Unnötige Dienste und Ports deaktivieren | Teilweise | Kein eigenes Production-Container-/Service-Manifest gefunden; veröffentlichte Route-/Cron-Oberfläche ist zu inventarisieren und tatsächlich nicht benötigte Dienste im Providerkonto abzuschalten. |
| 05.12 | Regelmäßige Betriebssystem- und Paketupdates | Teilweise | Dependabot prüft npm und GitHub Actions wöchentlich; OS/Node-Serverless-Runtime-Updates liegen beim Vercel-Anbieter und sind nicht als SLA/Policy belegt. |
| 05.13 | Container-Hardening | Teilweise | Kein Produktions-Dockerfile oder App-Container gefunden; lokale Supabase-Testcontainer existieren. Geltungsbereich/Nichtanwendbarkeit für Produktionscontainer formal bestätigen. |
| 05.14 | Keine Container mit unnötigen Root-Rechten | Teilweise | Kein eigener App-Container vorhanden; lokale Supabase-Container und verwaltete Produktionsruntime haben getrennte Verantwortung, Rechte-/Runtime-Nachweis fehlt. |
| 05.15 | Secrets nicht in Images oder Umgebungsdateien committen | Teilweise | `.env*` ist ignoriert und Security-Policy dokumentiert Vercel-/lokale Secretablage sowie GitHub Push Protection. Aktueller Secret-Scan und Provider-Settingbeleg sind offen. |
| 05.16 | Cloud-IAM mit minimalen Berechtigungen | Teilweise | GitHub-Workflows haben überwiegend minimale deklarierte Berechtigungen; Vercel-, Supabase-, Azure-, Google- und Resend-Admin-/Serviceprincipal-Zugänge separat prüfen. |
| 05.17 | Cloud-Audit-Logs aktivieren | Offen | Laufzeit-/Cloud-Audit-Logging und Retention sind für Vercel/Azure/Google/IONOS nicht vollständig nachgewiesen; ein Betreiberexport je Anbieter ist erforderlich. |
| 05.18 | Geheimnisfreie und reproduzierbare Infrastruktur-Konfiguration | Teilweise | `vercel.json` und `supabase/config.toml` sind versioniert, Secrets per Environment vorgesehen; Infrastrukturzustand/Environment-Drift und Geheimnisfreiheit nicht automatisiert nachgewiesen. |
| 05.19 | Infrastructure as Code (IaC) mit Sicherheitsprüfungen | Offen | Kein Terraform/Pulumi/CloudFormation oder produktiver Container-Stack gefunden; Vercel/Supabase-Konfiguration ist nur teilweise als Code abgebildet. Scope/Bedarf und Konfigurationsdriftkontrolle festlegen. |

## 6. DevSecOps und Software-Lieferkette

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 06.01 | Geschützte Git-Repositories | Teilweise | [`security-policy.md`](./security-policy.md) dokumentiert privaten Zugriff/geschützte `main`; GitHub-Organisation, Sichtbarkeit und Ruleset-Zustand live erneut bestätigen. |
| 06.02 | MFA für Repository-Administratoren | Teilweise | Betreiber-Policy protokolliert GitHub-MFA-Bestätigung 2026-11-05; aktuelles Admin-/Owner-Inventar und Enforcement/Recovery-Codes fehlen. |
| 06.03 | Branch Protection Rules | Teilweise | Policy nennt Ruleset gegen Force-Push/Löschung sowie Pflichtchecks CodeQL/CI; aktuelle Ruleset-API-/Konsolenansicht und Bypass-Liste fehlen. Ältere Matrix nennt CI-required noch offen, daher Quellenwiderspruch klären. |
| 06.04 | Code Reviews vor Produktionsdeployments | Teilweise | `main`-Ruleset und CI/CodeQL sind dokumentiert; Mindestanzahl Reviews, CODEOWNERS, Selbstfreigabe und Merge-Deploy-Verknüpfung nicht belegt. |
| 06.05 | Keine direkten ungeprüften Änderungen an Production | Teilweise | GitHub-Workflow hat nur Read-Repo-Rechte und Security-Policy verlangt Freigabe; Vercel-Git-/Deployrechte, manuelle Deploywege und Branch-Autodeploys verifizieren. |
| 06.06 | SAST (Static Application Security Testing) | Teilweise | GitHub CodeQL Workflow für JavaScript/TypeScript ist vorhanden; aktueller erfolgreicher Default-Branch-Lauf und Alert-Triage/Remediation belegen. |
| 06.07 | DAST (Dynamic Application Security Testing) | Offen | Compliance-/Releaseunterlagen nennen ZAP Preview und externen Pentest als offene Arbeit; kein aktueller DAST-Report vorhanden. |
| 06.08 | SCA (Software Composition Analysis) | Teilweise | `npm audit` (Production) und Dependabot dienen Dependency-Analyse; vollständiger kontinuierlicher SCA-Abdeckungs- und Alertprozess ist nicht belegt. |
| 06.09 | Dependency Vulnerability Scanning | Teilweise | CI führt `npm audit --omit=dev --audit-level=high` aus und Dependabot läuft wöchentlich; Dev-Tooling, Advisory-SLA und aktuelle Läufe kontrollieren. |
| 06.10 | Secret Scanning | Teilweise | Security-Policy behauptet GitHub Secret Scanning und Push Protection aktiv; aktuelle GitHub-Settings/Alerts sowie unabhängiger Repository-Historien-Scan nachweisen. |
| 06.11 | Lizenzprüfung von Abhängigkeiten | Teilweise | `scripts/check-licenses.mjs` wird in CI aufgerufen; aktueller Lauf, Ausnahmen und Lizenzänderungsreview dokumentieren. |
| 06.12 | SBOM (Software Bill of Materials) | Teilweise | CI erzeugt CycloneDX-SBOM als Artifact mit 90 Tagen Aufbewahrung, aktuell nur Production Dependencies (`--omit=dev`); Release-SBOM-Vollständigkeit/Archivierung entscheiden. |
| 06.13 | Signierte Releases und Artefakte | Offen | Keine Signatur-/Attestation-Konfiguration in den betrachteten Workflows oder Release-Skripten gefunden. Signing/Provenance-Policy und Verify-Gate fehlen. |
| 06.14 | Reproduzierbare Build-Prozesse | Teilweise | Lockfile, `npm ci`, feste Node-24-CI-Version und Vercel Build vorhanden; reproduzierbare Artefakt-/Digest-Gleichheit und Build-Provenance nicht belegt. |
| 06.15 | Getrennte CI/CD-Berechtigungen | Teilweise | Workflows deklarieren minimale GitHub-Rechte (`contents: read`, CodeQL `security-events: write`); Vercel Deploy-Token, Environment-Secrets und Build/Deploy-Trennung prüfen. |
| 06.16 | Approval-Gates für Produktionsdeployments | Offen | Security-Policy fordert bewusste Betreiberfreigabe; GitHub/Vercel Environment-Approval- und Production-Promotion-Gates sind nicht dokumentiert. |
| 06.17 | Rollback-Möglichkeit | Teilweise | Vercel-Promotion/Rollback und Wartungsmodus sind laut Compliance-Mapping dokumentiert, aber nicht jüngst geübt; Rollbackprobe und Datenbank-Abwärtsstrategie erforderlich. |
| 06.18 | Regelmäßige Überprüfung von Drittanbieterpaketen | Teilweise | Dependabot prüft npm/GitHub Actions wöchentlich; Verantwortlicher, SLA und Behandlung von nicht automatisiert aktualisierbaren/transitiven Paketen festlegen. |

## 7. Monitoring und Erkennung

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 07.01 | Zentralisiertes Logging | Teilweise | `audit_logs`, Anwendungsfehler, Supabase Auth-/DB-Logs und Vercel Runtime-Logs existieren in getrennten Systemen; kein unabhängiger zentraler Log-Drain/Retention-Nachweis. |
| 07.02 | Manipulationsgeschützte Audit-Logs | Teilweise | App-Trail ist append-only für normale Nutzer und Service-Role geschrieben; Betreiber/Service-Role kann ändern, Retention löscht planmäßig. Externe unveränderliche Kopie/WORM und Alarm bei Lücken fehlen. |
| 07.03 | Login- und Logout-Ereignisse protokollieren | Teilweise | Laut Security-Policy nur Supabase Auth-Logs; keine zentrale produktinterne Session-/Logout-Ereigniskette oder getestete Retention. |
| 07.04 | Fehlgeschlagene Login-Versuche überwachen | Teilweise | Login-Versuche liegen in Supabase Auth-Logs; automatische Schwellenwertüberwachung/Alarm und Aufbewahrung sind nicht belegt. |
| 07.05 | Änderungen an Rollen und Berechtigungen protokollieren | Teilweise | `member.role_changed` ist im Audit-Trail vorgesehen; vollständige DB-/API-/Owner-/Platform-Admin-Pfade und Alarmierung noch abgleichen. |
| 07.06 | Admin-Aktionen protokollieren | Teilweise | Workspace-Management-Aktionen werden auditiert; Security-Policy nennt fehlende Platform-Admin-Aktionen ohne Workspace. Vollständigkeit ist nicht erreicht. |
| 07.07 | Verdächtige API-Nutzung erkennen | Teilweise | Rate-Limits und KI-/Usage-Quotas begrenzen Missbrauch; anomale Muster, Credential-Stuffing und kontoübergreifende Korrelation werden nicht systematisch erkannt. |
| 07.08 | Anomalieerkennung | Offen | Kein SIEM-/Anomaly-Detection-System dokumentiert; Einzelbetreiber nutzt manuelle Supabase-/Vercel-Logs. |
| 07.09 | Uptime-Monitoring | Teilweise | GitHub Actions ruft `/api/health` alle 15 Minuten mit Retries auf; aktuellen Workflow-Run, Benachrichtigungsempfänger und Ausfallalarmzustellung nachweisen. |
| 07.10 | Fehler- und Performance-Monitoring | Teilweise | App-Fehler landen begrenzt in `audit_logs`, Monitoringroute und täglicher Error-Spike-Alarm existieren; Performance-/Tracing-/Runtime-Log-Retention und Zustellung offen. |
| 07.11 | Alarmierung bei kritischen Sicherheitsereignissen | Teilweise | Error-Spike-E-Mail-Cron ist implementiert und terminiert; Live-Cron, Empfänger, Providerzustellung und Signale für Login-/Rollen-/Secret-Ereignisse noch bestätigen. |
| 07.12 | Zeitsynchronisierung über vertrauenswürdige Zeitquellen | Teilweise | Vercel/Supabase-Managed runtimes und DB-Zeitfunktionen verwendet; Anbieter-NTP/Synchronisierung ist keine repositoryseitige Kontrolle und muss über SLA/Providernachweis bestätigt werden. |
| 07.13 | Keine Passwörter, Tokens oder Secrets in Logs | Teilweise | Audit-Payload-Sanitizer filtert credential-artige Schlüssel; Error payloads und Vercel/Supabase Providerlogs brauchen vollständigen PII-/Secret-Sink-Review. |
| 07.14 | Definierte Aufbewahrungsfristen für Logs | Teilweise | `audit_logs` 12 Monate mit begrenzter täglicher Purge-Funktion; Vercel-, Supabase-Auth-/DB- und sonstige Providerlogs haben separate, nicht belegte Retention. |

## 8. Backup und Wiederherstellung

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 08.01 | Automatisierte tägliche oder häufigere Backups nach RPO | Offen | `backup-restore.md` sagt Supabase Free ohne Provider-Backups; lokale Bediener-Backups sind wöchentlich. Risiko-/RPO-Gate fordert vor Kundenbetrieb Pro/PITR oder gleichwertige automatisierte, belegte Sicherung. |
| 08.02 | Verschlüsselte Backups | Teilweise | Nutzerangabe dokumentiert zwei BitLocker-verschlüsselte Medien; Provider-Backup-Verschlüsselung nicht verfügbar/nicht nachgewiesen. Schlüsselverwahrung und aktuelle Verschlüsselungsprüfung erneut belegen. |
| 08.03 | Backups getrennt von der Produktionsumgebung | Teilweise | Lokale verschlüsselte Medien und separate zweite Kopie laut Runbook; unabhängige Kopienprüfung durch Betreiberangabe, keine automatisierte externe Sicherung. |
| 08.04 | Schutz vor Manipulation und Ransomware | Teilweise | Prüfsummen und getrennte Offline-Medien sind dokumentiert; Immutable/WORM-Sicherung und regelmäßige Restore-/Malware-Prüfung fehlen. |
| 08.05 | Zugriff auf Backups strikt beschränken | Teilweise | Backup-Verfahren nutzt interaktive DB-Zugangsdaten und verschlüsselte Medien; Medien-/Recovery-Key-Berechtigtenliste und Zugriffsreview fehlen. |
| 08.06 | Point-in-Time-Recovery, wenn unterstützt | Offen | Aktueller Supabase-Free-Plan ist ohne Provider-Backups/PITR; DR-Dokument nennt Pro/PITR als Vor-Kunden-Anforderung. |
| 08.07 | Regelmäßige Wiederherstellungstests | Teilweise | Lokale Restoretests vom 2026-11-15/17 und ein Production-`public`-Restore 2026-10-19 dokumentiert; aktueller vollständiger Restore inkl. Storage/Auth mit Messung und festem halbjährlichem Takt offen. |
| 08.08 | Dokumentierter Disaster-Recovery-Plan | Teilweise | [`disaster-recovery.md`](./disaster-recovery.md), [`backup-restore.md`](./backup-restore.md) und [`incident-plan.md`](./incident-plan.md) existieren; Ansprechpartner, Anbieterfailover und Vollständigkeit bleiben offen. |
| 08.09 | Definierte RPO- und RTO-Ziele | Teilweise | DR nennt RPO bis 7 Tage und RTO ca. 4 Stunden ausdrücklich als Schätzwerte; aktueller Restore dauerte lokal 55,57 Sekunden, Produktions-/vollständiger Geschäfts-RTO nicht gemessen oder freigegeben. |
| 08.10 | Dokumentierte Wiederanlaufreihenfolge | Teilweise | DR-Runbook ordnet Wartungsmodus, Restore/Projektbereitstellung, Environment-Umstellung, Redeploy und Smoke-Test; Anbieter-Ausfall/Kommunikation/Secrets und geübte Reihenfolge ergänzen. |
| 08.11 | Geografisch getrennte Sicherungen, wenn erforderlich | Teilweise | Zweite getrennte verschlüsselte Sicherung wird laut Nutzer an anderem Ort gelagert; tatsächliche Region/Geografie, Medienintegrität und jährlicher Nachweis fehlen. |

## 9. Datenschutz und DSGVO

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 09.01 | Verzeichnis der Verarbeitungstätigkeiten | Teilweise | [`security-architecture-inventory.md`](./security-architecture-inventory.md) enthält 13 Datenflüsse, Datenklassen und Zwecke, ist aber kein freigegebenes Verzeichnis nach Art. 30 DSGVO mit Verantwortlichen, Fristen, Empfängern und Schutzmaßnahmen je Verarbeitung. Als formales Verzeichnis vervollständigen und freigeben. |
| 09.02 | Rechtsgrundlage für jede Verarbeitung | Offen | Die Platzhalter-Datenschutzerklärung nennt pauschale Vertrags-/Interessen-/Einwilligungsgründe ohne Zuordnung je Zweck und Rolle (Verantwortlicher/Auftragsverarbeiter). Rechtsgrundlagen und Nachweis der Einwilligung je Verarbeitung fachlich/rechtlich festlegen. |
| 09.03 | Datensparsamkeit | Teilweise | [`ai-security-review.md`](./ai-security-review.md) dokumentiert Allowlist und Ausschluss interner Deal-Kosten für eine KI-Funktion sowie Limits; weitere KI-/Google-/Import-/Log-Datenflüsse und optionale CRM-Felder sind nicht durchgehend auf Erforderlichkeit geprüft. |
| 09.04 | Zweckbindung | Teilweise | Inventar ordnet bekannte Providerflüsse Zwecken zu; Freitext kann sensible Inhalte enthalten und Google-/Azure-/E-Mail-Verarbeitung, Analytics-/Fehlerlogs und Zweck-/Rollenabgrenzung sind nicht formell freigegeben. Zwecke und Weiterverwendung im Verzeichnis festhalten. |
| 09.05 | Privacy by Design und Privacy by Default | Teilweise | RLS, private Storage-Policies, KI-Datenminimierung und fehlende Chatprompt-Persistenz sind dokumentiert; produktive Default-Konfiguration, Datenschutzfolgen und Verantwortungsfreigabe fehlen. Vor Go-live datenschutzfreundliche Defaults je Feature prüfen. |
| 09.06 | Transparente Datenschutzerklärung | Offen | [`src/app/datenschutz/page.tsx`](../src/app/datenschutz/page.tsx) enthält ausdrücklich Musterangaben `CloseFlow GmbH`, Beispielanschrift und `privacy@closeflow.example`; Rechtsgrundlagen, Empfänger/Transfers, konkrete Fristen und Rechteprozesse sind unvollständig. P0: erst nach echten Betreiberangaben und rechtlicher Prüfung veröffentlichen. |
| 09.07 | Auftragsverarbeitungsverträge (AVV) | Offen | [`post-company-todo.md`](./post-company-todo.md) führt AVV für Supabase, Vercel, Resend, Stripe, Google und Microsoft/Azure als unerledigt. Vertrags-/Rollenprüfung, Abschluss und Ablage je tatsächlich genutztem Dienst sind Go-live-Blocker. |
| 09.08 | Prüfung von Unterauftragsverarbeitern | Teilweise | Provider und einzelne Datenflüsse sind in [`security-architecture-inventory.md`](./security-architecture-inventory.md) erfasst; vollständige aktuelle Subprocessor-Listen, Änderungsmitteilungen, Orte, betroffene Daten und vertragliche Widerspruchs-/Kündigungsfristen fehlen. |
| 09.09 | Prüfung internationaler Datentransfers | Offen | Azure `Global Standard` kann außerhalb der Ressourcengeografie verarbeiten; Google-Gmail-/Kalenderscopes, Anbieterlogs und Resend-Ireland sind dokumentiert, aber produktive Zuordnung, AVV/Transfermechanismus und Bewertung/Entscheidung fehlen. EU-Beschränkung nicht behaupten. |
| 09.10 | Löschkonzept | Teilweise | Konto-/Workspace-Löschpfade und 12-Monats-Retention für `audit_logs` sind dokumentiert; [`post-company-todo.md`](./post-company-todo.md) markiert Fristen für alle Datenklassen, Backups, Providerkopien und Storage weiterhin offen. End-to-End-Löschkonzept inkl. Nachweis definieren. |
| 09.11 | Prozess für Auskunfts- und Betroffenenanfragen | Offen | Datenschutzerklärung beschreibt Rechte nur generisch; kein dokumentierter Eingang, Identitätsprüfung, Fristen-/Verlängerungstracker, Antwortvorlage oder Lösch-/Exportkoordinator nachgewiesen. Prozess und Verantwortliche vor Kundenbetrieb einrichten. |
| 09.12 | Datenportabilität, soweit anwendbar | Teilweise | Account-/Workspace-Löschung und Datenexportfunktionen sind vorhanden; vollständiger Exportumfang, maschinenlesbares Format, Identitätsprüfung, Drittbetroffenendaten und Antwortablauf für Betroffenenanfragen sind nicht abgenommen. |
| 09.13 | Datenschutz-Folgenabschätzung, falls erforderlich | Offen | [`compliance-mapping.md`](./compliance-mapping.md) und [`post-company-todo.md`](./post-company-todo.md) weisen DSFA-Prüfung als offen aus. Schwellenwert-/Risiko-Screening dokumentieren; bei Erforderlichkeit DSFA vor Verarbeitung fertigstellen und ggf. Konsultation bewerten. |
| 09.14 | Melde- und Bewertungsprozess für Datenschutzverletzungen | Teilweise | [`incident-plan.md`](./incident-plan.md) beschreibt Erkennung/Eindämmung und 72-Stunden-Prüfung; Datenschutzkontakt, verantwortliche Entscheidung, dokumentierte Bewertungs-/Meldekriterien und Probelauf fehlen. |
| 09.15 | Trennung von Produktdaten und unnötigen Analysedaten | Teilweise | AI-Chat speichert Prompts/Antworten laut Review nicht zusätzlich; Nutzungs-/Audittelemetrie ist getrennt. Vollständige Telemetrie-/Error-Log-PII-Prüfung, Zweck-/Zugriffsbegrenzung und produktive Retention sind offen. |

## 10. Organisation und Governance

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 10.01 | Verantwortliche Person für Informationssicherheit benennen | Teilweise | [`security-policy.md`](./security-policy.md) beschreibt den Betreiber als Einzelperson und dokumentiert Zuständigkeiten; formale namentliche Rolle, Vertretung/Notfallvertretung und Datenschutzverantwortung nach Firmengründung offen. |
| 10.02 | Asset-Inventar pflegen | Teilweise | [`security-architecture-inventory.md`](./security-architecture-inventory.md) inventarisiert Komponenten, Datenflüsse, Secrets-Namen, Schnittstellen und Bedrohungen; Endgeräte, Konten/Eigentümer, Kritikalität, Lebenszyklus und regelmäßiger Abgleich sind nicht vollständig nachgewiesen. |
| 10.03 | Datenklassifizierung einführen | Teilweise | [`security-policy.md`](./security-policy.md) definiert vier Klassen und [`security-architecture-inventory.md`](./security-architecture-inventory.md) sieben Datenklassen; formelle Freigabe, Zuordnung sämtlicher Datenbestände und verbindliche Handhabungsregeln fehlen. |
| 10.04 | Regelmäßige Risikoanalyse | Teilweise | [`security-architecture-inventory.md`](./security-architecture-inventory.md) enthält THR-001–014 samt Restrisiken; geplante Reviewfrequenz ist dokumentiert, ein abgeschlossener regelmäßiger Review mit Verantwortlichem/Datum fehlt. |
| 10.05 | Security Policies dokumentieren | Teilweise | Security-Policy, Incident-, Backup-/DR-, Release- und Wartungsmodus-Dokumente sind vorhanden; Genehmigung, Geltungsbereich, Versionseigner, jährliche Überprüfung und Mitarbeitendenbekanntgabe sind offen. |
| 10.06 | Mitarbeiterschulungen | Offen | [`compliance-mapping.md`](./compliance-mapping.md) weist Awareness für den Einzelbetreiber als später/offen aus; kein dokumentierter Trainingsplan, Abschluss- oder Wiederholungsnachweis vorhanden. Für zusätzliches Personal vor Konto-/Datenzugriff verpflichtend festlegen. |
| 10.07 | Sicherheitsanforderungen für Dienstleister | Teilweise | Anbieter-/Datenflussinventar und Lieferantenrisiken existieren; [`post-company-todo.md`](./post-company-todo.md) führt AVVs, Transferprüfung und Firmenkonten noch als offen. Dienstleisterbewertung, Mindestanforderungen, Änderungsmonitoring und Freigabe fehlen. |
| 10.08 | Vertraulichkeitsvereinbarungen | Offen | Keine unterzeichneten Betreiber-/Mitarbeiter-/Auftragnehmer-Vertraulichkeitsvereinbarungen im Projekt belegt. Anwendbarkeit und Abschluss für alle Personen mit vertraulichem Datenzugriff dokumentieren. |
| 10.09 | Offboarding-Prozess | Teilweise | [`security-policy.md`](./security-policy.md) und [`incident-plan.md`](./incident-plan.md) definieren Entzug externer Konten und Secret-Rotation; formaler Trigger, Verantwortlicher, Frist, Prüfliste sowie aktueller Durchführungstest fehlen. |
| 10.10 | Regelmäßige Berechtigungs-Audits | Teilweise | Vierteljährliches Review von App- und Providerrollen ist in [`security-policy.md`](./security-policy.md) festgelegt; erster datierter/signierter Review, vollständige Identitätsliste, Ergebnisse und Maßnahmen fehlen. |
| 10.11 | Security-Ausnahmen dokumentieren und genehmigen | Teilweise | [`security-release-plan.md`](./security-release-plan.md), Risikoregister und Kontrollregister benennen offene Risiken und NO-GO-Gates; kein einheitlicher Ausnahmeprozess mit Eigentümer, Ablaufdatum, Kompensationsmaßnahme und unabhängiger Genehmigung dokumentiert. |
| 10.12 | Risikoregister pflegen | Teilweise | [`risk-register.md`](./risk-register.md) enthält benannte Risiken, Bewertung und Maßnahmen; datierter periodischer Review, Verantwortliche, Fälligkeiten und formale Annahme von Restrisiken sind unvollständig. |
| 10.13 | Interne Sicherheitsprüfungen | Teilweise | Umfangreiche Repository-, Code-, RLS-, Migrations- und Provider-Konsolenreviews sind in den Auditdokumenten belegt; unabhängiger Reviewer, feste Auditplanung, durchgängige Findings-/Remediation-/Retest-Kette fehlt. |
| 10.14 | Externe unabhängige Sicherheitsprüfung | Offen | [`post-company-todo.md`](./post-company-todo.md) und [`risk-register.md`](./risk-register.md) führen externen Pentest und Nachtests als offen. Scope, unabhängiger Anbieter, Bericht und kritische Behebungs-/Retestnachweise sind P0 vor Release. |
| 10.15 | ISMS nach ISO 27001 aufbauen, falls angestrebt | N/A | [`compliance-mapping.md`](./compliance-mapping.md) sagt ausdrücklich, ISO-27001-Zertifizierung sei nicht geplant und ein ISMS existiere nicht. Als aktueller Zertifizierungsumfang begründet N/A; bei Kunden-/Geschäftsentscheidung neu bewerten. Keine ISO-Konformität behaupten. |

## 11. Incident Response

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 11.01 | Dokumentierter Incident-Response-Plan | Teilweise | [`incident-plan.md`](./incident-plan.md) beschreibt Erkennung, Einstufung, Eindämmung, Wiederherstellung und Nachbereitung; aktuelle Kontakte, Vertretung, Übung und Datenschutzanhänge fehlen. |
| 11.02 | Klare Eskalationswege | Teilweise | P0/P1/P2-Reaktionszeiten und Betreiberhinweise sind festgelegt; Incident-Commander, Stellvertretung, Erreichbarkeit und Eskalation an Kunden/Provider sind noch als „pending“ bzw. nicht zugewiesen dokumentiert. |
| 11.03 | Verantwortlichkeiten und Vertretungen festlegen | Offen | Der Betreiber ist als Einzelperson beschrieben; Commander, Engineering-/Product-Freigabe stehen in [`release-acceptance-matrix.md`](./release-acceptance-matrix.md) auf pending. Zweite Vertrauens-/Notfallperson und Datenschutzverantwortung fehlen. |
| 11.04 | Prozess zur Einstufung von Sicherheitsvorfällen | Teilweise | [`incident-plan.md`](./incident-plan.md) enthält P0/P1/P2-Beispiele und Reaktion; Kriterien zu Vertraulichkeit/Integrität/Verfügbarkeit, Datenumfang, regulatorischer Bewertung und Entscheidungsprotokoll sind nicht ausgearbeitet. |
| 11.05 | Prozess zur Eindämmung betroffener Systeme | Teilweise | Wartungsmodus, Rollback, Secret-Rotation und Anbieter-Logs sind als Maßnahmen beschrieben; Ausfall- und Isolationsmöglichkeiten je Provider sowie Ausführungsnachweis/Übung fehlen. |
| 11.06 | Prozess zur Beweissicherung | Teilweise | Incident-Plan fordert Logexport vor Ablauf und Sicherung vor Reparaturen; Chain of custody, Zeitquelle, Zugriffsschutz, Hashes, Aufbewahrung und beweissichere Providerexporte sind nicht festgelegt. |
| 11.07 | Kommunikationsplan für Betroffene und Kunden | Offen | Incident-Plan erwähnt Meldung an Aufsicht/Betroffene bei anwendbarem Risiko, aber keine bestätigten Datenschutz-/Security-Kontakte, Kundenkanäle, Vorlagen oder abgestimmte Freigaberollen. |
| 11.08 | Prozess für Credential- und Secret-Rotation | Teilweise | [`incident-plan.md`](./incident-plan.md) listet Rotation für Supabase, Cron, Resend, Stripe, Azure und Google mit Folgeschritten; Schlüsselrotation wurde nicht als Incident-Übung oder tatsächlicher End-to-End-Ablauf belegt. |
| 11.09 | Wiederherstellungs- und Nachanalyseprozess | Teilweise | Rollback, Datenrestore und Lessons Learned sind in Incident-/DR-Unterlagen skizziert; getestete Wiederherstellungsziele, Vorfallsabschluss, Ursachen-/Maßnahmenverfolgung und unabhängige Freigabe fehlen. |
| 11.10 | Regelmäßige Incident-Response-Übungen | Offen | Keine Tabletop- oder technische Incident-Übung mit Datum, Teilnehmenden, Szenario, Erkenntnissen und Korrekturmaßnahmen im Projekt nachgewiesen. Vor Go-live mindestens einen Vorfall-/Secret-Leak-Tabletop durchführen. |
| 11.11 | Kontaktliste für relevante Dienstleister und Experten | Teilweise | Provider Supabase, Vercel, GitHub, Resend, Stripe, Google und Azure sind in Betriebsunterlagen benannt; konkrete Support-/Security-Meldewege, Vertrags-IDs, externe Forensik-/Rechtskontakte und Offline-Erreichbarkeit fehlen. |

## 12. Qualitätssicherung und Penetrationstests

| ID | Kontrollziel (Original) | Status | Nachweis / nächste Aktion |
|---|---|---|---|
| 12.01 | Security-Anforderungen vor jedem Release prüfen | Teilweise | [`release-acceptance-matrix.md`](./release-acceptance-matrix.md) definiert NO-GO/GO-Gates und Einzelabnahme; die aktuelle Matrix enthält alte Stände/pending Sign-offs und ist für den geplanten Release zu aktualisieren und vollständig auszufüllen. |
| 12.02 | Automatisierte Security-Tests in CI/CD | Teilweise | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) führt Auth-, Tenancy-, Abuse-, Upload-, Audit-, Backup- und Fehler-Contracts, Produktions-`npm audit`, Lizenzprüfung und SBOM aus. Alle 52 Unit-/Security-Skripte bestanden lokal im Node-24-Linux-Container; vollständiger Dependency-Audit nach Fix von `cross-spawn@7.0.6` auf `7.1.2` ergab 0 Schwachstellen, Lizenzprüfung und SBOM bestanden. CI-Lauf/Artefakte auf dem finalen Remote-Release-Commit sowie Branchschutz und Reviewbelege bleiben zu archivieren. |
| 12.03 | Tests für Zugriffskontrollen und Mandantentrennung | Teilweise | Historische lokale RLS-/Leak- und Cross-Tenant-Suiten sind dokumentiert; aktuelle Produktions-/Preview-Negativmatrix auf finalem Schema/Deployment fehlt noch. |
| 12.04 | Tests für Authentifizierung und Session-Verwaltung | Teilweise | Auth-, MFA-Recovery-, E-Mail-Bestätigungs-, Session-Widerrufs- und Timeout-Contracts sind in CI/Review dokumentiert. Lokale HTTP-Tests bestätigen TOTP/AAL2-Recovery-Code-Erstellung, Faktorreset, Audit ohne Geheimnisse und Replay-Ablehnung; SQL-Transaktionstests bestätigen AAL1-/AAL2-Grenzen. Vollständige Recovery-Fehler-/Parallelmatrix, Zielprovider-Settings, alle OAuth-/Magic-Link-Smokes und Produktionsabnahme bleiben offen. Umsetzungsdetails: [`privileged-mfa-remediation.md`](./privileged-mfa-remediation.md). |
| 12.05 | Tests für API-Autorisierung | Teilweise | API-Auth-Surface-Contract, Workspace-/Objekt-/Rate-Limit-Contracts und Routeninventar existieren; Vollständigkeit pro Route/Methode/Rolle einschließlich Live-Negativtests ist nicht abgenommen. |
| 12.06 | Tests für Datei-Uploads | Teilweise | Upload-Limits, private Storage-/Datei-Contracts und Storage-Integrationsprüfungen sind dokumentiert; Dateisignatur-/MIME-/Malware-Policy und aktueller Zielumgebungs-Negativ-/Cross-Tenant-Test fehlen. |
| 12.07 | Tests für Backup und Restore | Teilweise | [`backup-restore.md`](./backup-restore.md) dokumentiert historische Restore-Prüfungen; `test:backup-restore-safety-contract` prüft Skriptschutz. Kein aktueller automatisierter DB+Auth+Storage-Gesamtrestore mit gemessenem RPO/RTO und PITR-Nachweis. |
| 12.08 | Regelmäßige Schwachstellenscans | Teilweise | CI führt produktives `npm audit` aus, Dependabot ist wöchentlich aktiv und CodeQL läuft; vollständige regelmäßige DAST-/SCA-Abdeckung aller relevanten Artefakte sowie archivierte aktuelle Scanläufe sind nicht belegt. |
| 12.09 | Externe Penetrationstests vor größeren Releases und regelmäßig | Offen | [`post-company-todo.md`](./post-company-todo.md) und [`risk-register.md`](./risk-register.md) führen unabhängigen Pentest/Nachtest als offen. P0-Freigabekriterium mit definiertem Scope und Abschlussbericht. |
| 12.10 | Behebung kritischer und hoher Schwachstellen vor Go-live | Teilweise | [`security-policy.md`](./security-policy.md) setzt eine 7-Tage-Frist für kritische/hohe Produktionsabhängigkeiten; vollständige aktuelle Findings-Triage und belegte Null-offene-kritische/hohe Befunde für App, Infrastruktur und Pentest fehlen. |
| 12.11 | Nachtests nach Sicherheitskorrekturen | Teilweise | Einzelne Fixes wurden historisch mit fokussierten Contracts/Negativsuiten nachgeprüft; ein durchgängiger Finding→Fix→Retest→Freigabe-Nachweis für alle offenen SAST/DAST/Pentest-Befunde ist noch nicht vorhanden. |
| 12.12 | Dokumentierter Security-Abschlussbericht | Offen | Dieses Register und der Releaseplan dokumentieren Zwischenstand und NO-GO, aber kein finaler Bericht mit Release-Commit, Evidence-Links, Rest-Risikoakzeptanz, Pentest-Nachtest und namentlicher Freigabe kann vor Abschluss erstellt werden. |

