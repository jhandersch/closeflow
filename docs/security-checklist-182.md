# CloseFlow vollständig absichern – Security-Checkliste nach Industriestandard
Wenn CloseFlow professionell abgesichert werden soll, reicht es nicht, nur ein Login, eine Firewall und HTTPS einzurichten. Ziel muss eine durchgängige Sicherheitsarchitektur sein, die Daten, Benutzerkonten, Infrastruktur, Schnittstellen und Geschäftsprozesse schützt.

Ich würde CloseFlow an folgenden Standards ausrichten:

- ISO/IEC 27001:2022 – Informationssicherheitsmanagement.
- BSI IT-Grundschutz – systematische technische und organisatorische Absicherung.
- OWASP ASVS – Sicherheitsanforderungen für Webanwendungen.
- OWASP Top 10 – typische Risiken von Webanwendungen.
- NIST Cybersecurity Framework 2.0 – Erkennen, Schützen, Überwachen, Reagieren und Wiederherstellen.
- DSGVO – Datenschutz und Verarbeitung personenbezogener Daten.
Wichtig: Eine Checkliste allein bedeutet noch keine Zertifizierung oder garantierte Sicherheit. Die Maßnahmen müssen implementiert, getestet und dokumentiert werden.

## 1. Vollständige Sicherheits-Checkliste
Die folgende Liste ist als Security-Backlog für eine professionelle SaaS- oder Webanwendung gedacht. Sie umfasst technische, organisatorische und operative Sicherheitsmaßnahmen.

CloseFlow Security-Tracker

16/182 mit dokumentiertem Nachweis im jeweiligen Prüfumfang

`[x]` kennzeichnet Kontrollen mit bestandenem Test im dokumentierten Umfang. Historische und lokale Tests sind in den Nachweisen gekennzeichnet. `[~]` kennzeichnet teilweise umgesetzte oder dokumentierte Kontrollen mit offenen Prüfungen. `[ ]` kennzeichnet offene Kontrollen. Die Haken bescheinigen keine vollständige Live-Abnahme der gesamten Anwendung.

1. Identität und Zugriffsschutz

9/16

[x] Multi-Faktor-Authentifizierung (MFA) für alle privilegierten Konten — Production-Abdeckung 1/1 mit verifiziertem TOTP-Faktor. Der Kontoinhaber bestätigte die Live-Probe im selben Anmeldevorgang: beide geschützten API-Aufrufe werden nach Passwortanmeldung vor MFA abgewiesen und funktionieren nach MFA. Lokale AAL1/AAL2-Integrationstests für Audit- und Billing-Lesepfade bestanden 10/10, einschließlich Supabase-SSR-Cookies; Regression-Contracts bestanden 13/13. Der MFA-Gate-Fix ist auf Production `READY` ausgerollt. Die manuellen HTTP-Statuscodes wurden nicht erfasst; Details und Evidenzgrenze siehe [Fortschritt](security-audit-progress.md).
[x] Passkeys/FIDO2 für privilegierte Konten — **abgeschlossen und lokal sowie live getestet**. Passkey ist der erste Faktor, TOTP der zweite. Auf Production wurde ein Passkey registriert und Passkey-Login bis zur TOTP-Abfrage durchgeführt; die Billing-Leseroute wurde vor TOTP abgewiesen und nach TOTP autorisiert. Der genaue HTTP-Status wurde im Browser nicht erfasst; lokale E2E-Tests bestanden 4/4 einschließlich AAL1-403 und AAL2-Zugriff. Passwort-plus-TOTP-Fallback wurde live geprüft. Hosted Supabase Passkeys bleiben Beta; Recovery bei Verlust beider Faktoren wurde nicht live erprobt. Details und Betriebsrisiko siehe [Fortschritt, Punkt 1.2](security-audit-progress.md).
[ ] Sichere Passwort-Hashes mit Argon2id — **offen: Production verwendet weiterhin bcrypt**. Bis zu einer konkreten Verkaufschance wird ohne neue Hostingkosten nur lokal mit Docker/Keycloak/Mailpit und synthetischen Konten weitergetestet; der temporäre Tunnel ist kein Production-IdP, und es erfolgt keine Migration des Live-Kontos. Vor echten Kundenkonten/-daten oder bezahltem Launch müssen dauerhafter EU-IdP-Betrieb, Recovery, Backup/Restore, Monitoring, Betreiberverantwortung und Rollback abgenommen werden. CloseFlow enthält hinter `NEXT_PUBLIC_ARGON2ID_AUTH_ENABLED` den vorbereiteten Keycloak-Login, Provider-Prüfung beim Callback, TOTP-Challenge und ausgeblendete Supabase-Passwortpfade. Der Flag bleibt aus; eine synthetische lokale Bestandskonten-Migration mit E-Mail-Freigabe, neuer Supabase-UUID, Profil-/Workspace-/Lead-Übertragung, Entfernung des Alt-Passwortkontos und TOTP-Neueinrichtung wurde am 2026-12-14 end-to-end bestanden. Ein temporärer Supabase-Production-Keycloak-Test mit synthetischem OIDC-/PKCE-Login, erfolgreichem Tokenaustausch und `/auth/v1/user` bestand; der Supabase-Passwort-Hash war NULL. Testkonto/Identität sowie Keycloak-Testnutzer und -Client sind gelöscht; der Provider steht wieder auf DISABLED, und 0 Production-Testidentitäten wurden read-only bestätigt. Das ist kein Bestandskonto-Cutover. Die Argon2id-Migration bestehender Konten, die Abschaltung des Supabase-E-Mail-/Passwortanbieters und der dauerhafte IdP-Betrieb stehen noch aus. Der Production-Aggregatcheck ergab Cost 10; lokale Supabase-Tests bestätigten Cost ≥10, unterschiedliche Salts und die 72-Byte-Grenze (73 Bytes werden abgewiesen). Eine zusätzliche kurzlebige Keycloak-26.7.5-Parameterprobe (`npm run test:local-keycloak-argon2id-parameters`) bestätigte gespeicherte Argon2id v1.3 mit memory 19456 KiB, zwei Iterationen und Parallelität 1 gemäß OWASP-Mindestwerten. Der getrennte OIDC-/Migrations-E2E-Test nutzt weiter den vorhandenen lokalen Keycloak-Container mit dessen 7168-KiB-Voreinstellung; Production muss die Providerwerte explizit setzen und die kombinierte Abnahme wiederholen. Der lokale Keycloak-26.7.5-Argon2id-Login wurde über Supabase-OIDC/PKCE bis durch CloseFlows echten Next.js-`/auth/callback` getestet: Session-Cookie, Weiterleitung und Wiederholungslogin mit TOTP/AAL2 bestanden. Der lokale Keycloak-Self-Service-Passwort-Reset wurde über Mailpit end-to-end geprüft: das neue Argon2id-Passwort meldet sich an, das alte wird abgewiesen; Reset-Realm und Testmail sind bereinigt. Die synthetische Ersatzidentität hatte keinen Supabase-Passwort-Hash; die alte Identität samt TOTP-Faktor wurde gelöscht. Die lokale Rollen-/Workspace-Matrix, direkte RLS-Matrix (20 mandantenfähige Tabellen) und der Leak-Check (alle 33 Fremdmandanten-Fixtures) bestanden ebenfalls am 2026-12-14. Das belegt den lokalen föderierten und synthetischen Migrationspfad, nicht die laufende Production-Konfiguration. Dauerhafter IdP-Betrieb, Recovery-/Passkey-Reenrollment, Production-Cutover und Rollback-Abnahme sind noch offen. Ein read-only Production-Katalogcheck fand sechs lokale Schema-Lücken (`ai_generations`, `companies`, `deals`, `meetings`, `notes`, `subscriptions`): jede hat `user_id` als FK auf `auth.users(id) ON DELETE CASCADE`, aktuell je 0 Zeilen. Der erweiterte lokale Migrationstest setzt zusätzlich alle sechs aktuell befüllten Production-User-ID-Spalten und `profiles.id` um, modelliert diese sechs FK-/Cascade-Fälle isoliert und verifiziert, dass alle transferierten Zeilen nach Löschen des alten Users bestehen bleiben. Keine parallele Passwort-Hashdatenbank einführen. Nachweise und konkrete Release-Gates siehe [Fortschritt, Punkt 1.3](security-audit-progress.md).
[x] Schutz vor Brute-Force- und Credential-Stuffing-Angriffen — Production hCaptcha ist serverseitig eingeschaltet und der Login-/Registrierungs-/Reset-Flow verlangt und übergibt Tokens. Live-Negativtest ohne Token: Supabase Production antwortete HTTP 400 `captcha_failed` („no captcha_token found“); ausschließlich synthetische `.invalid`-Identität, genau eine Anfrage, kein Burst. Production-Auth-Limits wurden read-only bestätigt. Isolierter GoTrue-v2.199.0-Lauf mit temporärem Postgres bestätigte das 150/5-Minuten-Tokenlimit: dieselbe synthetische IP erhielt nach dem Burst HTTP 429, zweite IP unabhängig HTTP 400. Synthetischer Login-Vergleich für vorhandene/unbekannte Adresse ergab gleiche HTTP-400-Antwort; Testkonto bereinigt. Regression-Contracts 8/8; Rate-Limit-Test reproduzierbar mit `node tests/local-auth-rate-limit.mjs`. Die optionale Prüfung geleakter Passwörter ist nur Pro+ und bleibt gemäß Kostenregel dokumentiert zurückgestellt. Details siehe [Fortschritt, Punkt 1.4](security-audit-progress.md). Das separate Rate-Limiting-Checklistenelement 1.5 bleibt davon unberührt.
[x] Rate-Limiting für Login und Passwort-Reset — Production-Limits wurden lesend geprüft. Isolierte lokale GoTrue-Tests bestätigen HTTP 429 und getrennte IP-Buckets für Token- und Recovery-Endpunkte; abgelaufene Recovery-Tokens werden abgewiesen. Die Mailzustellung und deren Kontingent bleiben vor Launch separat zu prüfen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Sichere Session-Verwaltung und Session-Rotation — Lokale Rotation und globale Abmeldung bestanden, zusätzlich im isolierten GoTrue-/Mailpit-Lauf. Production-Dashboard bestätigt 3.600 Sekunden Laufzeit, aktivierte Erkennung kompromittierter Refresh-Tokens und 10 Sekunden Wiederverwendungsfenster. Verhalten außerhalb des Fensters bleibt praktisch unbestätigt. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Automatischer Session-Timeout — Browser-Abmeldung und serverseitige Inaktivitätsprüfung für geschützte Data-API- und Storage-Zugriffe sind ausgerollt. Lokale Funktionstests und die Ablaufprobe bestanden. Production-Migration, Rechte und Healthcheck wurden bestätigt. Am 16.12. wurde nach 31 Minuten eine unveränderte Aktivitätsmeldung außerhalb der Frist beobachtet. Browser-Weiterleitung und Ablehnung eines konkreten geschützten Produktionsaufrufs sind noch nicht bestätigt. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Widerruf aller aktiven Sessions bei Passwortänderung — Reset und Einstellungen prüfen die globale Abmeldung. Lokale Auth-Probe, Fehlerfalltests und isolierter Mailpit-Reset bestanden. Eine weitere lokale Probe bestätigte die Entfernung beider Sitzungen aus der Auth-Datenbank und eine erfolgreiche Neuanmeldung. Kontrollierter Production-Nachweis steht aus. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] E-Mail-Verifizierung — Production meldet `mailer_autoconfirm=false`; ein bestätigtes Auth-Konto inventarisiert. Lokale Bestätigungsprobe, Ablehnung unbestätigter Anmeldung und Zustellung an Mailpit bestanden. Zustellung und Bestätigung mit kontrolliertem Production-Postfach stehen aus. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Sicherer Passwort-Reset mit kurzlebigen Einmal-Tokens — CAPTCHA, Supabase Recovery, PKCE-Callback und globale Abmeldung sind implementiert. Lokale Einmaligkeit, Passwortwechsel, Ablaufprüfung und Mailpit-Zustellung bestanden. Production-Dashboard zeigt 600 Sekunden E-Mail-OTP-Frist. Zustellung und vollständiger Production-Flow bleiben zu bestätigen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[x] RBAC (Role-Based Access Control) — Owner/Admin/Manager/Rep/Member/Viewer-Rollen werden serverseitig geprüft. Production-DB verlangt für Owner/Admin eine aktive AAL2-Sitzung; lokale Rollen-, RLS- und API-Matrizen bestanden. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[x] Least-Privilege-Prinzip — Im dokumentierten Umfang abgeschlossen. 434 lesende Produktionsprüfungen der Rechte und Konfiguration bestanden ohne Abweichung. Lokale Berechtigungs-, Rollen-, Onboarding- und angemeldete Kontosperrtests sowie Tests der zweckgebundenen Serverclients bestanden. Der Produktions-Healthcheck meldet Datenbank und Konfiguration als in Ordnung. Die Service Role bleibt für Auth-Verwaltung global privilegiert. Ein vollständiger angemeldeter Produktionsdurchlauf bleibt Teil der allgemeinen Release-Abnahme. [Berechtigungsmatrix](security-access-matrix.md) und [Zugangszyklus](security-access-lifecycle.md).
[x] Getrennte Rollen für Nutzer, Support und Administratoren — Im aktuellen Rollenmodell gibt es keinen Support-Datenzugriff und keine Support-Rolle. Unbekannte Rollen erhalten keine Workspace-Rechte. Plattform-Administration ist getrennt und verlangt MFA. Lokale Rollen- und API-Tests bestanden. Support-Personal darf keine Kundenmitgliedschaften erhalten. [Berechtigungsmatrix](security-access-matrix.md).
[x] Keine gemeinsam genutzten Admin-Konten — Production-Inventur vom 2026-12-15 bestätigt ein Auth-Konto mit verifiziertem MFA und eine Owner-Mitgliedschaft. Der Betreiber bestätigt die ausschließlich persönliche Nutzung und den alleinigen eigenen Eintrag in der Admin-Liste. [Nachweise](security-access-lifecycle.md).
[x] Regelmäßige Überprüfung von Berechtigungen — Erste Production-Inventur vom 2026-12-15 und wiederholbare lesende Abfrage dokumentiert. Der Betreiber bestätigt die alleinige eigene Zuordnung in der Plattform-Admin-Liste. Vierteljährliche Wiederholung, nächster Termin 2027-03-15. [Nachweise](security-access-lifecycle.md).
[~] Sofortige Sperrung ausgeschiedener Benutzer — Kontosperre mit MFA, Audit und Wiederfreigabe umgesetzt und ausgerollt. Lokale HTTP-, RLS-, Data-API-, Storage- und Auth-Tests bestätigen die Sperre. Unabhängige Auth-Sperren bleiben erhalten. Integrationswiderruf und Sperrprüfungen für zeitgesteuerte Abläufe sind ergänzt. Kontrollierte Betriebsabnahme in Production, laufende Vorgänge und bestehende signierte Links bleiben offen. [Nachweise](security-access-lifecycle.md).

2. Datenbanksicherheit

3/16

[~] Verschlüsselung ruhender Daten (Encryption at Rest) — Anbieterzusage vorhanden. Die Verschlüsselung des verwalteten Datenträgers wurde nicht eigenständig getestet. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] TLS für sämtliche Datenbankverbindungen — Remote-Skripte prüfen CA und Hostname. Lokaler TLS-Test bestanden. SSL-Erzwingung auf dem Production-Server noch bestätigen. [Nachweise](security-database-controls.md)
[x] Strikte Datenbank-Berechtigungen — Production-Grants und RLS eingeschränkt, lokale Rollen- und Legacy-Matrix bestanden. [Nachweise](security-database-controls.md)
[~] Separate Datenbankkonten für Anwendungen und Administration — Anbieterrollen getrennt, eingeschränkte Konten für alle Direktzugriffe noch offen. [Nachweise](security-database-controls.md)
[ ] Keine öffentlich erreichbare Produktionsdatenbank — Netzwerkzugriff und benötigte Verbindungen noch zu klären. [Nachweise](security-database-controls.md)
[ ] Private Netzwerkverbindungen zur Datenbank — In der aktuellen Architektur nicht eingerichtet. [Nachweise](security-database-controls.md)
[~] Schutz vor SQL-Injection durch parametrisierte Abfragen — Supabase-Abfragen und RPC-Argumente im Einsatz. Vollständige Abnahme individueller SQL-Stellen offen. [Nachweise](security-database-controls.md)
[~] Input-Validierung auf Server-Seite — Ausgewählte Schreibpfade und Größenlimits geprüft, vollständige Abdeckung offen. [Nachweise](security-database-controls.md)
[x] Mandantentrennung bei Multi-Tenant-Systemen — Lokale Rollen- und RLS-Matrizen mit 20 Tabellen und 34 Fremdmandanten-Fixtures bestanden. [Nachweise](security-database-controls.md)
[x] Row-Level Security, wo sinnvoll — Production-Policies und Grants geprüft, lokale RLS- und Legacy-Matrizen bestanden. [Nachweise](security-database-controls.md)
[~] Verschlüsselung besonders sensibler Felder — Datenträgerverschlüsselung beim Anbieter, Feldklassifizierung und Zusatzmaßnahmen offen. [Nachweise](security-database-controls.md)
[~] Sichere Verwaltung von Datenbankschlüsseln — Rotation beschrieben, vollständiger Betriebsnachweis offen. [Nachweise](security-database-controls.md)
[ ] Automatische Datenbank-Backups — Manuelle Sicherungen und Prüfsummen vorhanden. Automatisierung im kostenlosen Betrieb noch offen. [Nachweise](security-database-controls.md)
[~] Regelmäßige Restore-Tests — Lokale Wiederherstellung am 2026-12-15 mit synthetischen Daten bestanden. Wiederkehrende Prüfung getrennter Sicherungen offen. [Nachweise](security-database-controls.md)
[~] Protokollierung kritischer Datenbankzugriffe — Kritische Änderungen protokolliert, vollständige Lesepfade offen. [Nachweise](security-database-controls.md)
[~] Definierte Aufbewahrungs- und Löschfristen — Audit-Logs zwölf Monate, weitere Datenklassen offen. [Nachweise](security-database-controls.md)

3. Anwendungssicherheit

1/19

[~] OWASP ASVS 5.0.0 als technische Prüfbasis — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Schutz vor Cross-Site-Scripting (XSS)
[~] Schutz vor Cross-Site-Request-Forgery (CSRF) — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Schutz vor Server-Side Request Forgery (SSRF)
[ ] Schutz vor Injection-Angriffen
[ ] Sichere Datei-Uploads und Dateityp-Prüfungen
[ ] Ausgabe-Encoding an allen relevanten Stellen
[~] Content Security Policy (CSP) — CSP-Nonce lokal am Produktionsbuild geprüft. Die vollständige laufende Production-Anwendung wurde noch nicht geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[x] HTTP Strict Transport Security (HSTS) — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Sichere CORS-Konfiguration
[~] Security-Header konsequent setzen — Header lokal und an der öffentlichen Wartungsseite geprüft. Die vollständige Production-Pfadabdeckung bleibt offen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Sichere Fehlerbehandlung ohne Stacktraces für Nutzer — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Keine sensiblen Informationen in URLs
[~] Schutz vor IDOR und unberechtigtem Objektzugriff — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Server-seitige Autorisierung bei jeder kritischen Aktion — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Sichere Weiterleitungen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Schutz vor Clickjacking — Clickjacking-Header lokal und an der Wartungsseite geprüft. Die vollständige Production-Abdeckung bleibt offen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Sichere Verwendung von Cookies (HttpOnly, Secure, SameSite)
[ ] Keine Geheimnisse im Frontend oder Client-Bundle

4. API-Sicherheit

0/16

[~] Authentifizierung für sämtliche geschützten Endpunkte — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Autorisierung pro Endpunkt und Objekt — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] API-Rate-Limits — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Request-Größenbegrenzung — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Schema- und Typvalidierung aller Requests — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Strikte CORS-Allowlist
[ ] Versionierung der API
[ ] Ablauf und Rotation von API-Schlüsseln
[ ] Keine dauerhaften Secrets in URLs
[ ] Replay-Schutz bei kritischen Aktionen
[ ] Idempotenz für sensible Schreiboperationen
[~] Signaturprüfung bei Webhooks — Die Stripe-SDK-Prüfung bestand lokal mit synthetischen Signaturen. Der vollständige HTTP-Webhook-Ablauf bleibt zu bestätigen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Webhook-Replay-Schutz — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Webhook-Timeouts und sichere Retry-Logik
[ ] Deaktivierung nicht benötigter Endpunkte
[ ] Keine ausführlichen internen Fehlermeldungen in API-Responses

5. Infrastruktur und Hosting

0/19

[~] Produktions-, Staging- und Entwicklungsumgebung trennen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Netzwerksegmentierung
[ ] Firewall-Regeln nach Least Privilege
[ ] Nur notwendige Ports freigeben
[ ] DDoS-Schutz
[ ] WAF (Web Application Firewall)
[ ] Sichere DNS-Konfiguration
[ ] DNSSEC, soweit unterstützt und sinnvoll
[~] TLS-Zertifikate automatisiert verwalten — Vercel bestätigt die Domain-Zuordnung und automatische Verwaltung. Eine tatsächliche Erneuerung wurde nicht beobachtet. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Server-Hardening
[ ] Unnötige Dienste und Ports deaktivieren
[ ] Regelmäßige Betriebssystem- und Paketupdates
[ ] Container-Hardening
[ ] Keine Container mit unnötigen Root-Rechten
[~] Secrets nicht in Images oder Umgebungsdateien committen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Cloud-IAM mit minimalen Berechtigungen
[ ] Cloud-Audit-Logs aktivieren
[ ] Geheimnisfreie und reproduzierbare Infrastruktur-Konfiguration
[ ] Infrastructure as Code (IaC) mit Sicherheitsprüfungen

6. DevSecOps und Software-Lieferkette

0/18

[~] Geschützte Git-Repositories — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] MFA für Repository-Administratoren
[~] Branch Protection Rules — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Code Reviews vor Produktionsdeployments — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Keine direkten ungeprüften Änderungen an Production — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] SAST (Static Application Security Testing) — Ein früherer CodeQL-Lauf war erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] DAST (Dynamic Application Security Testing)
[~] SCA (Software Composition Analysis) — Ein früherer CI-Lauf war erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Dependency Vulnerability Scanning — Ein früherer CI-Lauf war erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Secret Scanning
[~] Lizenzprüfung von Abhängigkeiten — Ein früherer CI-Lauf war erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] SBOM (Software Bill of Materials) — Ein früherer CI-Lauf war erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Signierte Releases und Artefakte
[ ] Reproduzierbare Build-Prozesse
[ ] Getrennte CI/CD-Berechtigungen
[~] Approval-Gates für Produktionsdeployments — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Rollback-Möglichkeit — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Regelmäßige Überprüfung von Drittanbieterpaketen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).

7. Monitoring und Erkennung

0/14

[~] Zentralisiertes Logging — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Manipulationsgeschützte Audit-Logs — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Login- und Logout-Ereignisse protokollieren — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Fehlgeschlagene Login-Versuche überwachen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Änderungen an Rollen und Berechtigungen protokollieren — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Admin-Aktionen protokollieren — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Verdächtige API-Nutzung erkennen
[ ] Anomalieerkennung
[~] Uptime-Monitoring — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Fehler- und Performance-Monitoring — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Alarmierung bei kritischen Sicherheitsereignissen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Zeitsynchronisierung über vertrauenswürdige Zeitquellen
[~] Keine Passwörter, Tokens oder Secrets in Logs — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Definierte Aufbewahrungsfristen für Logs — [Nachweis und Grenzen](security-controls-evidence-20261215.md).

8. Backup und Wiederherstellung

0/11

[ ] Automatisierte tägliche oder häufigere Backups nach RPO
[~] Verschlüsselte Backups — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Backups getrennt von der Produktionsumgebung — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Schutz vor Manipulation und Ransomware — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Zugriff auf Backups strikt beschränken — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Point-in-Time-Recovery, wenn unterstützt — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Regelmäßige Wiederherstellungstests — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Dokumentierter Disaster-Recovery-Plan — Der Plan ist dokumentiert. Ein vollständiger Wiederanlauf wurde noch nicht geübt. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Definierte RPO- und RTO-Ziele — RPO und RTO sind Planwerte. Eine vollständige Wiederherstellung innerhalb dieser Ziele ist unbestätigt. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Dokumentierte Wiederanlaufreihenfolge — Die Reihenfolge ist dokumentiert. Ein vollständiger Wiederanlauf wurde noch nicht geübt. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Geografisch getrennte Sicherungen, wenn erforderlich

9. Datenschutz und DSGVO

0/15

[ ] Verzeichnis der Verarbeitungstätigkeiten
[ ] Rechtsgrundlage für jede Verarbeitung
[ ] Datensparsamkeit
[ ] Zweckbindung
[ ] Privacy by Design und Privacy by Default
[ ] Transparente Datenschutzerklärung
[ ] Auftragsverarbeitungsverträge (AVV)
[ ] Prüfung von Unterauftragsverarbeitern
[ ] Prüfung internationaler Datentransfers
[~] Löschkonzept — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Prozess für Auskunfts- und Betroffenenanfragen
[ ] Datenportabilität, soweit anwendbar
[ ] Datenschutz-Folgenabschätzung, falls erforderlich
[~] Melde- und Bewertungsprozess für Datenschutzverletzungen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Trennung von Produktdaten und unnötigen Analysedaten

10. Organisation und Governance

0/15

[ ] Verantwortliche Person für Informationssicherheit benennen
[~] Asset-Inventar pflegen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Datenklassifizierung einführen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Regelmäßige Risikoanalyse — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Security Policies dokumentieren — Die Policy ist dokumentiert. Die regelmäßige betriebliche Anwendung ist noch nicht vollständig nachgewiesen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Mitarbeiterschulungen
[ ] Sicherheitsanforderungen für Dienstleister
[ ] Vertraulichkeitsvereinbarungen
[ ] Offboarding-Prozess
[ ] Regelmäßige Berechtigungs-Audits
[ ] Security-Ausnahmen dokumentieren und genehmigen
[ ] Risikoregister pflegen
[ ] Interne Sicherheitsprüfungen
[ ] Externe unabhängige Sicherheitsprüfung
[ ] ISMS nach ISO 27001 aufbauen, falls angestrebt

11. Incident Response

0/11

[~] Dokumentierter Incident-Response-Plan — Der Plan ist dokumentiert. Eine vollständige Incident-Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Klare Eskalationswege — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Verantwortlichkeiten und Vertretungen festlegen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Prozess zur Einstufung von Sicherheitsvorfällen — Die Einstufung ist dokumentiert. Eine vollständige Incident-Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Prozess zur Eindämmung betroffener Systeme — Die Eindämmung ist dokumentiert. Eine vollständige Incident-Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Prozess zur Beweissicherung — Die Beweissicherung ist dokumentiert. Eine praktische Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Kommunikationsplan für Betroffene und Kunden — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Prozess für Credential- und Secret-Rotation — Die Rotation ist dokumentiert. Eine vollständige praktische Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Wiederherstellungs- und Nachanalyseprozess — Wiederherstellung und Nachbereitung sind dokumentiert. Eine vollständige Übung steht aus. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Regelmäßige Incident-Response-Übungen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Kontaktliste für relevante Dienstleister und Experten — [Nachweis und Grenzen](security-controls-evidence-20261215.md).

12. Qualitätssicherung und Penetrationstests

3/12

[~] Security-Anforderungen vor jedem Release prüfen — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Automatisierte Security-Tests in CI/CD — Frühere CI-Läufe waren erfolgreich. Der aktuelle Commit wurde noch nicht in CI geprüft. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[x] Tests für Zugriffskontrollen und Mandantentrennung — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Tests für Authentifizierung und Session-Verwaltung — Lokale Auth- und Sitzungstests liegen vor. Mehrere Production-Sitzungsgrenzen bleiben offen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[x] Tests für API-Autorisierung — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Tests für Datei-Uploads — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[x] Tests für Backup und Restore — [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[ ] Regelmäßige Schwachstellenscans
[ ] Externe Penetrationstests vor größeren Releases und regelmäßig
[ ] Behebung kritischer und hoher Schwachstellen vor Go-live
[~] Nachtests nach Sicherheitskorrekturen — Gezielte Nachtests für TLS und Restore bestanden. Die vollständige Zuordnung aller Sicherheitskorrekturen zu Nachtests ist offen. [Nachweis und Grenzen](security-controls-evidence-20261215.md).
[~] Dokumentierter Security-Abschlussbericht — [Nachweis und Grenzen](security-controls-evidence-20261215.md).

6,6 % mit dokumentiertem Testnachweis

Zurücksetzen

## 2. Besonders kritische Maßnahmen – Priorität P0
Diese Punkte sollten vor einem produktiven Launch zwingend überprüft und getestet werden:

P0
Launch-Blocker

1. MFA für privilegierte Konten
2. Vollständige serverseitige Zugriffskontrolle
3. Sichere Mandantentrennung
4. Keine öffentlich zugänglichen Datenbanken
5. Verschlüsselung bei Übertragung und Speicherung
6. Schutz vor SQL-Injection, XSS, CSRF und SSRF
7. Sichere Secret-Verwaltung
8. Rate-Limiting und DDoS-Schutz
9. Automatisierte Backups mit erfolgreichem Restore-Test
10. Sicherheitsüberwachung und Alarmierung
11. Keine kritischen oder hohen ungepatchten Sicherheitslücken
12. Externer Penetrationstest

## 3. Welche Standards sollte CloseFlow konkret erfüllen?
Standard

Ziel

ISO 27001

Informationssicherheitsmanagement

OWASP ASVS Level 2

Umfassende technische Anwendungssicherheit

OWASP ASVS Level 3

Erhöhte Sicherheitsanforderungen für besonders kritische Anwendungen

BSI IT-Grundschutz

Systematische Sicherheitsorganisation

DSGVO

Datenschutzkonformität

NIST CSF 2.0

Ganzheitliches Cybersecurity-Management

OWASP ASVS 5.0.0 ist die aktuelle stabile Version und eine besonders geeignete Grundlage für die technische Sicherheitsprüfung. 

OWASP Application Security Verification Standard+1

Die BSI-Standards 200-1 bis 200-4 bieten ergänzend eine Grundlage für ISMS, Risikomanagement und Notfallmanagement. 

IT-Grundschutz-Standards+1

## 4. Was ich für CloseFlow zusätzlich prüfen würde
Neben der allgemeinen Checkliste sind diese Punkte von der konkreten Architektur abhängig:

- Multi-Tenancy: Kann ein Kunde jemals Daten eines anderen Kunden sehen?
- Administratoren: Können privilegierte Benutzer ihre eigenen Berechtigungen verändern?
- Integrationen: Sind externe Dienste und Webhooks ausreichend abgesichert?
- Datenexport: Können Nutzer unberechtigt große Datenmengen exportieren?
- Account-Übernahme: Sind Login, Passwort-Reset und Session-Verwaltung sicher?
- Deployment: Können ungeprüfte Änderungen in Produktion gelangen?
- Datenverlust: Kann CloseFlow nach einem vollständigen Ausfall wiederhergestellt werden?

## 5. Damit ich CloseFlow wirklich vollständig absichern kann
Eine wichtige Einschränkung: Ich weiß noch nicht, welche konkrete Software und Infrastruktur hinter CloseFlow steckt. Die obige Liste ist daher ein umfassender Soll-Katalog, noch kein bestätigtes Security-Audit.

Was genau ist CloseFlow?

1. Art des Projekts

Eigene SaaS-/Webanwendung

CRM- oder Sales-Plattform

Automatisierungsplattform

KI-basierte Plattform

Andere Software

2. Technologie-Stack

Next.js / React

Supabase

Firebase

Node.js / Express

Python / Django / FastAPI

Noch nicht festgelegt

Andere Technologie

3. Hosting

Vercel

AWS

Google Cloud

Azure

Hetzner

Noch nicht festgelegt

Andere Infrastruktur

4. Sicherheitsziel

Maximale technische Sicherheit

Enterprise-ready und ISO-27001-Vorbereitung

DSGVO und Enterprise-Sicherheit

Alles zusammen

CloseFlow-Sicherheitsarchitektur erstellen
Mein Ziel wäre eine nachvollziehbare Security-Architektur mit konkreten Implementierungsmaßnahmen, Testfällen, Konfigurationen und Abnahmekriterien – nicht nur eine Sammlung allgemeiner Sicherheitstipps.
