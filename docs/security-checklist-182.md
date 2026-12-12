# CloseFlow vollständig absichern – Security-Checkliste nach Industriestandard
Wenn CloseFlow professionell abgesichert werden soll, reicht es nicht, nur ein Login, eine Firewall und HTTPS einzurichten. Ziel muss eine durchgängige Sicherheitsarchitektur sein, die Daten, Benutzerkonten, Infrastruktur, Schnittstellen und Geschäftsprozesse schützt.

Ich würde CloseFlow an folgenden Standards ausrichten:

- ISO/IEC 27001:2022 – Informationssicherheitsmanagement.
- BSI IT-Grundschutz – systematische technische und organisatorische Absicherung.
- OWASP ASVS – Sicherheitsanforderungen für Webanwendungen.
- OWASP Top 10 – typische Risiken von Webanwendungen.
- NIST Cybersecurity Framework 2.0 – Erkennen, Schützen, Überwachen, Reagieren und Wiederherstellen.
- DSGVO – Datenschutz und Verarbeitung personenbezogener Daten.
Wichtig: Eine Checkliste allein bedeutet noch keine Zertifizierung oder garantierte Sicherheit. Die Maßnahmen müssen implementiert, getestet und dokumentiert werden. Diese 182 Kontrollen sind CloseFlows projektbezogener Arbeitskatalog, aber kein offizieller Standard und kein Nachweis einer Zertifizierung. Das Register unten hält Umsetzung, Belege, offene Betreiberentscheidungen und begründete Nichtanwendbarkeit fest. Eine formale Ein-zu-eins-Zuordnung zu ASVS-, ISO-27001- oder BSI-Anforderungen ist noch offen.

## Projektprofil und Scope (CloseFlow, Stand 2026-12-08)

CloseFlow ist ein mandantenfähiges B2B-SaaS-CRM für Vertriebsteams. Der Repository- und Releaseplan weisen folgende Architektur und Schutzflächen aus:

| Bereich | Projektspezifischer Scope |
|---|---|
| Anwendung | Next.js 16 / React; Login, Onboarding, Workspaces und Rollen, Leads/Kunden, Pipeline, Aktivitäten, Aufgaben, Kalender, Automationen, Exporte, Dateien, Administration und KI-Funktionen |
| Daten und Mandanten | Supabase Auth und PostgreSQL mit Workspace-RLS; CRM-Kontakt- und Geschäftsdaten, Notizen/Aktivitäten, Kalenderdaten, Nutzungs-/Abrechnungsmetadaten und private Workspace-Dateien |
| Hosting und Lieferung | Vercel Production/Preview, GitHub-Repository und Actions; CI, CodeQL, Snyk, Build- und Deployment-Prüfungen |
| Integrationen | Google OAuth/Gmail/Kalender, Stripe-Abrechnung/Webhooks, Resend-E-Mail, Azure OpenAI sowie Supabase Storage |
| Privilegierte Identitäten | Workspace-Owner/Admin, sales_manager und Platform Admin; TOTP/Recovery, serverseitige Route-Prüfungen und Datenbank/RLS-Grenzen gehören gemeinsam zum Scope |

Laut Betreiberangabe enthält die aktuelle Datenbank noch keine Kundendaten. Das schließt die Sicherung von Produktionsidentitäten, Geheimnissen und Konfigurationen nicht aus. Vercel und Supabase sind verwaltete Plattformen; Server-Hardening, Ports, Netzwerksegmentierung, Container- und IAM-Kontrollen werden deshalb an der tatsächlich verfügbaren Provider-Konfiguration und geteilten Verantwortlichkeit bewertet. Lokales Docker ist Test-/Entwicklungsinfrastruktur, kein Produktionscontainer. Nicht unterstützte oder nicht genutzte Kontrollen dürfen nur mit konkreter Begründung als **N/A** eingestuft werden.

Die Kategorien unten behalten die 182 stabilen Kontrollpunkte. Das [security-control-register.md](./security-control-register.md) enthält den projektspezifischen Status und die Evidenz; der [security-release-plan.md](./security-release-plan.md) enthält Abhängigkeiten und Release-Gates. Es werden keine Controls nur aufgrund vorhandenen Codes als erfüllt gezählt.

## Projektbezogene Einordnung der Kontrollgruppen

| Gruppe | CloseFlow-spezifische Prüffläche |
|---|---|
| 1 Identität | Owner/Admin-/Sales-Manager-MFA, Platform-Admin-Allowlist, Recovery, Sitzungs-AAL und Provider-Konten |
| 2 Datenbank | Supabase-Postgres-Migrationen, RLS-/RPC-Grants, Mandantentrennung, Auth- und Storage-Sicherung |
| 3 Anwendung | Next.js-Login/API, CSP/CSRF, Upload und Download privater CRM-Dateien, Secrets und Fehlerausgaben |
| 4 API | Workspace-/Objekt-Autorisierung, 76+ Route Handler, Stripe-Webhooks, Google OAuth/Callbacks, Größenlimits und Replay-/Idempotenzschutz |
| 5 Hosting | Vercel-/Supabase-Konfiguration, geschützte Previews, Produktions-/Testtrennung und Provider-Nachweise statt eigener VM-Härtung |
| 6 Lieferkette | GitHub-Branchregeln, CI/CodeQL, Snyk, SBOM, reproduzierbarer Build, Preview-/Production-Freigaben und Rollback |
| 7 Monitoring | Supabase Auth-/DB-/Edge-Logs, Vercel-Runtime-Logs, Redaction, Alarme, Aufbewahrung und begrenzte Provider-Retention |
| 8 Wiederherstellung | PostgreSQL, Auth-Metadaten und private Storage-Objekte; isolierter Gesamtrestore, RPO/RTO und getrennte Medien |
| 9 Datenschutz | CRM-/Kontakt-/Kalender-/KI-Daten, Datenflüsse und Auftragsverarbeiter; Rechtsgrundlagen, Verantwortliche und Kundendokumente müssen Betreiberseitig festgelegt werden |
| 10–11 Governance/Incidents | Heute Solo-/Vorgründungsbetrieb; Verantwortliche, Vertretung, Verträge, Reaktionskontakte und Übungen werden vor Kundenbetrieb echte Freigabepunkte |
| 12 Qualität | Lokale/CI-Verträge, RLS-/Rollen-/Auth-Negativtests, Upload-/Restore-Tests, DAST, Schwachstellenbehandlung und unabhängiger Pentest |



## 1. Vollständige Sicherheits-Checkliste
Die folgende Liste ist als Security-Backlog für eine professionelle SaaS- oder Webanwendung gedacht. Sie umfasst technische, organisatorische und operative Sicherheitsmaßnahmen.

**Aktueller Kontrollstand (2026-12-10):** 1 erfüllt, 154 teilweise, 26 offen und 1 N/A von 182. Kontrolle 03.13 wurde nach Fund kurzlebiger Auth-Credentials (`code` und `token_hash`) in Supabase-Callback-Queryparametern von teilweise auf offen gesetzt. Maßgeblich ist das [Security-Kontrollregister](./security-control-register.md); diese Werte werden dort gepflegt. „Teilweise“ zählt nicht als erfüllt.

1. Identität und Zugriffsschutz

16 Kontrollpunkte

Multi-Faktor-Authentifizierung (MFA) für alle privilegierten Konten
Passkeys oder FIDO2 für Administratoren
Sichere Passwort-Hashes mit Argon2id
Schutz vor Brute-Force- und Credential-Stuffing-Angriffen
Rate-Limiting für Login und Passwort-Reset
Sichere Session-Verwaltung und Session-Rotation
Automatischer Session-Timeout
Widerruf aller aktiven Sessions bei Passwortänderung
E-Mail-Verifizierung
Sicherer Passwort-Reset mit kurzlebigen Einmal-Tokens
RBAC (Role-Based Access Control)
Least-Privilege-Prinzip
Getrennte Rollen für Nutzer, Support und Administratoren
Keine gemeinsam genutzten Admin-Konten
Regelmäßige Überprüfung von Berechtigungen
Sofortige Sperrung ausgeschiedener Benutzer

2. Datenbanksicherheit

16 Kontrollpunkte

Verschlüsselung ruhender Daten (Encryption at Rest)
TLS für sämtliche Datenbankverbindungen
Strikte Datenbank-Berechtigungen
Separate Datenbankkonten für Anwendungen und Administration
Keine öffentlich erreichbare Produktionsdatenbank
Private Netzwerkverbindungen zur Datenbank
Schutz vor SQL-Injection durch parametrisierte Abfragen
Input-Validierung auf Server-Seite
Mandantentrennung bei Multi-Tenant-Systemen
Row-Level Security, wo sinnvoll
Verschlüsselung besonders sensibler Felder
Sichere Verwaltung von Datenbankschlüsseln
Automatische Datenbank-Backups
Regelmäßige Restore-Tests
Protokollierung kritischer Datenbankzugriffe
Definierte Aufbewahrungs- und Löschfristen

3. Anwendungssicherheit

19 Kontrollpunkte

OWASP ASVS 5.0.0 als technische Prüfbasis
Schutz vor Cross-Site-Scripting (XSS)
Schutz vor Cross-Site-Request-Forgery (CSRF)
Schutz vor Server-Side Request Forgery (SSRF)
Schutz vor Injection-Angriffen
Sichere Datei-Uploads und Dateityp-Prüfungen
Ausgabe-Encoding an allen relevanten Stellen
Content Security Policy (CSP)
HTTP Strict Transport Security (HSTS)
Sichere CORS-Konfiguration
Security-Header konsequent setzen
Sichere Fehlerbehandlung ohne Stacktraces für Nutzer
Keine sensiblen Informationen in URLs
Schutz vor IDOR und unberechtigtem Objektzugriff
Server-seitige Autorisierung bei jeder kritischen Aktion
Sichere Weiterleitungen
Schutz vor Clickjacking
Sichere Verwendung von Cookies (HttpOnly, Secure, SameSite)
Keine Geheimnisse im Frontend oder Client-Bundle

4. API-Sicherheit

16 Kontrollpunkte

Authentifizierung für sämtliche geschützten Endpunkte
Autorisierung pro Endpunkt und Objekt
API-Rate-Limits
Request-Größenbegrenzung
Schema- und Typvalidierung aller Requests
Strikte CORS-Allowlist
Versionierung der API
Ablauf und Rotation von API-Schlüsseln
Keine dauerhaften Secrets in URLs
Replay-Schutz bei kritischen Aktionen
Idempotenz für sensible Schreiboperationen
Signaturprüfung bei Webhooks
Webhook-Replay-Schutz
Webhook-Timeouts und sichere Retry-Logik
Deaktivierung nicht benötigter Endpunkte
Keine ausführlichen internen Fehlermeldungen in API-Responses

5. Infrastruktur und Hosting

19 Kontrollpunkte

Produktions-, Staging- und Entwicklungsumgebung trennen
Netzwerksegmentierung
Firewall-Regeln nach Least Privilege
Nur notwendige Ports freigeben
DDoS-Schutz
WAF (Web Application Firewall)
Sichere DNS-Konfiguration
DNSSEC, soweit unterstützt und sinnvoll
TLS-Zertifikate automatisiert verwalten
Server-Hardening
Unnötige Dienste und Ports deaktivieren
Regelmäßige Betriebssystem- und Paketupdates
Container-Hardening
Keine Container mit unnötigen Root-Rechten
Secrets nicht in Images oder Umgebungsdateien committen
Cloud-IAM mit minimalen Berechtigungen
Cloud-Audit-Logs aktivieren
Geheimnisfreie und reproduzierbare Infrastruktur-Konfiguration
Infrastructure as Code (IaC) mit Sicherheitsprüfungen

6. DevSecOps und Software-Lieferkette

18 Kontrollpunkte

Geschützte Git-Repositories
MFA für Repository-Administratoren
Branch Protection Rules
Code Reviews vor Produktionsdeployments
Keine direkten ungeprüften Änderungen an Production
SAST (Static Application Security Testing)
DAST (Dynamic Application Security Testing)
SCA (Software Composition Analysis)
Dependency Vulnerability Scanning
Secret Scanning
Lizenzprüfung von Abhängigkeiten
SBOM (Software Bill of Materials)
Signierte Releases und Artefakte
Reproduzierbare Build-Prozesse
Getrennte CI/CD-Berechtigungen
Approval-Gates für Produktionsdeployments
Rollback-Möglichkeit
Regelmäßige Überprüfung von Drittanbieterpaketen

7. Monitoring und Erkennung

14 Kontrollpunkte

Zentralisiertes Logging
Manipulationsgeschützte Audit-Logs
Login- und Logout-Ereignisse protokollieren
Fehlgeschlagene Login-Versuche überwachen
Änderungen an Rollen und Berechtigungen protokollieren
Admin-Aktionen protokollieren
Verdächtige API-Nutzung erkennen
Anomalieerkennung
Uptime-Monitoring
Fehler- und Performance-Monitoring
Alarmierung bei kritischen Sicherheitsereignissen
Zeitsynchronisierung über vertrauenswürdige Zeitquellen
Keine Passwörter, Tokens oder Secrets in Logs
Definierte Aufbewahrungsfristen für Logs

8. Backup und Wiederherstellung

11 Kontrollpunkte

Automatisierte tägliche oder häufigere Backups nach RPO
Verschlüsselte Backups
Backups getrennt von der Produktionsumgebung
Schutz vor Manipulation und Ransomware
Zugriff auf Backups strikt beschränken
Point-in-Time-Recovery, wenn unterstützt
Regelmäßige Wiederherstellungstests
Dokumentierter Disaster-Recovery-Plan
Definierte RPO- und RTO-Ziele
Dokumentierte Wiederanlaufreihenfolge
Geografisch getrennte Sicherungen, wenn erforderlich

9. Datenschutz und DSGVO

15 Kontrollpunkte

Verzeichnis der Verarbeitungstätigkeiten
Rechtsgrundlage für jede Verarbeitung
Datensparsamkeit
Zweckbindung
Privacy by Design und Privacy by Default
Transparente Datenschutzerklärung
Auftragsverarbeitungsverträge (AVV)
Prüfung von Unterauftragsverarbeitern
Prüfung internationaler Datentransfers
Löschkonzept
Prozess für Auskunfts- und Betroffenenanfragen
Datenportabilität, soweit anwendbar
Datenschutz-Folgenabschätzung, falls erforderlich
Melde- und Bewertungsprozess für Datenschutzverletzungen
Trennung von Produktdaten und unnötigen Analysedaten

10. Organisation und Governance

15 Kontrollpunkte

Verantwortliche Person für Informationssicherheit benennen
Asset-Inventar pflegen
Datenklassifizierung einführen
Regelmäßige Risikoanalyse
Security Policies dokumentieren
Mitarbeiterschulungen
Sicherheitsanforderungen für Dienstleister
Vertraulichkeitsvereinbarungen
Offboarding-Prozess
Regelmäßige Berechtigungs-Audits
Security-Ausnahmen dokumentieren und genehmigen
Risikoregister pflegen
Interne Sicherheitsprüfungen
Externe unabhängige Sicherheitsprüfung
ISMS nach ISO 27001 aufbauen, falls angestrebt

11. Incident Response

11 Kontrollpunkte

Dokumentierter Incident-Response-Plan
Klare Eskalationswege
Verantwortlichkeiten und Vertretungen festlegen
Prozess zur Einstufung von Sicherheitsvorfällen
Prozess zur Eindämmung betroffener Systeme
Prozess zur Beweissicherung
Kommunikationsplan für Betroffene und Kunden
Prozess für Credential- und Secret-Rotation
Wiederherstellungs- und Nachanalyseprozess
Regelmäßige Incident-Response-Übungen
Kontaktliste für relevante Dienstleister und Experten

12. Qualitätssicherung und Penetrationstests

12 Kontrollpunkte

Security-Anforderungen vor jedem Release prüfen
Automatisierte Security-Tests in CI/CD
Tests für Zugriffskontrollen und Mandantentrennung
Tests für Authentifizierung und Session-Verwaltung
Tests für API-Autorisierung
Tests für Datei-Uploads
Tests für Backup und Restore
Regelmäßige Schwachstellenscans
Externe Penetrationstests vor größeren Releases und regelmäßig
Behebung kritischer und hoher Schwachstellen vor Go-live
Nachtests nach Sicherheitskorrekturen
Dokumentierter Security-Abschlussbericht

Erfüllungsstände werden ausschließlich im Security-Kontrollregister gepflegt.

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

OWASP ASVS 5.0.0 ist laut offizieller OWASP-Seite die aktuelle stabile Version und eignet sich als technische Prüfbasis für Webanwendungen: [OWASP ASVS Downloads](https://asvs.owasp.org/downloads/).

BSI 200-1 bis 200-3 behandeln ISMS, IT-Grundschutz-Methodik und Risikoanalyse; BSI 200-4 ergänzt Business Continuity Management. Die jeweiligen Anforderungen müssen auf CloseFlows Geltungsbereich abgebildet werden: [BSI-Standard 200-4](https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/Grundschutz/BSI_Standards/standard_200_4.pdf?__blob=publicationFile&v=8).

## 4. Was ich für CloseFlow zusätzlich prüfen würde
Neben der allgemeinen Checkliste sind diese Punkte von der konkreten Architektur abhängig:

- Multi-Tenancy: Kann ein Kunde jemals Daten eines anderen Kunden sehen?
- Administratoren: Können privilegierte Benutzer ihre eigenen Berechtigungen verändern?
- Integrationen: Sind externe Dienste und Webhooks ausreichend abgesichert?
- Datenexport: Können Nutzer unberechtigt große Datenmengen exportieren?
- Account-Übernahme: Sind Login, Passwort-Reset und Session-Verwaltung sicher?
- Deployment: Können ungeprüfte Änderungen in Produktion gelangen?
- Datenverlust: Kann CloseFlow nach einem vollständigen Ausfall wiederhergestellt werden?

## 5. Noch offene projektbezogene Betreiberentscheidungen

Der Technologie- und Produkt-Scope ist bekannt. Für die endgültige Abnahme fehlen keine weiteren Stack-Angaben, sondern konkrete Betriebs- und Unternehmensentscheidungen:

- **Zielkunden und Datenklassen:** Länder, Kundentypen, besonders schutzbedürftige Daten und zulässige CRM-/KI-Inhalte verbindlich festlegen. Zahlungsdaten sollen über Stripe verarbeitet werden; CloseFlow sollte keine Kartenprüfdaten speichern.
- **Verantwortlichkeit und Rechtsgrundlagen:** Verantwortliche Stelle, Datenschutzkontakt, Zweck/Rechtsgrundlage je Verarbeitung, Datenschutzhinweise, AVV-/Subprocessor-Inventar und internationale Transfers vor Kundenbetrieb belegen.
- **Betriebsziele:** RPO/RTO, Backup- und PITR-Budget, Support-/Incident-Kontakte, Retention, Löschfristen und Wiederherstellungsverantwortung mit realistischen Werten festlegen und üben.
- **Produktionszugang:** Eine sichere, hCaptcha-zugelassene HTTPS-Umgebung für MFA-Enrollment und Staging-Live-Tests bereitstellen. Die Preview darf nicht ungeprüft Zugriff auf Produktionsdaten oder Production-Secrets erhalten.
- **Unternehmensreife:** Entscheiden, ob formale ISO-27001-Zertifizierung tatsächlich angestrebt wird. Die technische Orientierung an ISO/BSI/NIST ersetzt weder ein ISMS noch eine Zertifizierung. Unabhängiger Pentest, Verträge, Verantwortliche und Restrisiko-Freigaben benötigen vor einem kommerziellen Release einen benannten Owner.

Die Checkliste ist somit auf CloseFlows Architektur und Produktflächen angewandt, aber noch kein vollständiger Standard-Crosswalk oder Release-Nachweis. Nicht genutzte Provider-/Infrastrukturkontrollen bleiben bis zu dokumentierter Bewertung offen oder begründet N/A; sie werden nicht pauschal als erledigt behandelt.
