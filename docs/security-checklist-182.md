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

6/182 erledigt

Markiere die bereits implementierten und nachweislich getesteten Maßnahmen.

1. Identität und Zugriffsschutz

6/16

[x] Multi-Faktor-Authentifizierung (MFA) für alle privilegierten Konten — Production-Abdeckung 1/1 mit verifiziertem TOTP-Faktor. Der Kontoinhaber bestätigte die Live-Probe im selben Anmeldevorgang: beide geschützten API-Aufrufe werden nach Passwortanmeldung vor MFA abgewiesen und funktionieren nach MFA. Lokale AAL1/AAL2-Integrationstests für Audit- und Billing-Lesepfade bestanden 10/10, einschließlich Supabase-SSR-Cookies; Regression-Contracts bestanden 13/13. Der MFA-Gate-Fix ist auf Production `READY` ausgerollt. Die manuellen HTTP-Statuscodes wurden nicht erfasst; Details und Evidenzgrenze siehe [Fortschritt](security-audit-progress.md).
[x] Passkeys/FIDO2 für privilegierte Konten — **abgeschlossen und lokal sowie live getestet**. Passkey ist der erste Faktor, TOTP der zweite. Auf Production wurde ein Passkey registriert und Passkey-Login bis zur TOTP-Abfrage durchgeführt; die Billing-Leseroute wurde vor TOTP abgewiesen und nach TOTP autorisiert. Der genaue HTTP-Status wurde im Browser nicht erfasst; lokale E2E-Tests bestanden 4/4 einschließlich AAL1-403 und AAL2-Zugriff. Passwort-plus-TOTP-Fallback wurde live geprüft. Hosted Supabase Passkeys bleiben Beta; Recovery bei Verlust beider Faktoren wurde nicht live erprobt. Details und Betriebsrisiko siehe [Fortschritt, Punkt 1.2](security-audit-progress.md).
[ ] Sichere Passwort-Hashes mit Argon2id — **offen: Production verwendet weiterhin bcrypt**. Bis zu einer konkreten Verkaufschance wird ohne neue Hostingkosten nur lokal mit Docker/Keycloak/Mailpit und synthetischen Konten weitergetestet; der temporäre Tunnel ist kein Production-IdP, und es erfolgt keine Migration des Live-Kontos. Vor echten Kundenkonten/-daten oder bezahltem Launch müssen dauerhafter EU-IdP-Betrieb, Recovery, Backup/Restore, Monitoring, Betreiberverantwortung und Rollback abgenommen werden. CloseFlow enthält hinter `NEXT_PUBLIC_ARGON2ID_AUTH_ENABLED` den vorbereiteten Keycloak-Login, Provider-Prüfung beim Callback, TOTP-Challenge und ausgeblendete Supabase-Passwortpfade. Der Flag bleibt aus; eine synthetische lokale Bestandskonten-Migration mit E-Mail-Freigabe, neuer Supabase-UUID, Profil-/Workspace-/Lead-Übertragung, Entfernung des Alt-Passwortkontos und TOTP-Neueinrichtung wurde am 2026-12-14 end-to-end bestanden. Ein temporärer Supabase-Production-Keycloak-Test mit synthetischem OIDC-/PKCE-Login, erfolgreichem Tokenaustausch und `/auth/v1/user` bestand; der Supabase-Passwort-Hash war NULL. Testkonto/Identität sowie Keycloak-Testnutzer und -Client sind gelöscht; der Provider steht wieder auf DISABLED, und 0 Production-Testidentitäten wurden read-only bestätigt. Das ist kein Bestandskonto-Cutover. Die Argon2id-Migration bestehender Konten, die Abschaltung des Supabase-E-Mail-/Passwortanbieters und der dauerhafte IdP-Betrieb stehen noch aus. Der Production-Aggregatcheck ergab Cost 10; lokale Supabase-Tests bestätigten Cost ≥10, unterschiedliche Salts und die 72-Byte-Grenze (73 Bytes werden abgewiesen). Eine zusätzliche kurzlebige Keycloak-26.7.5-Parameterprobe (`npm run test:local-keycloak-argon2id-parameters`) bestätigte gespeicherte Argon2id v1.3 mit memory 19456 KiB, zwei Iterationen und Parallelität 1 gemäß OWASP-Mindestwerten. Der getrennte OIDC-/Migrations-E2E-Test nutzt weiter den vorhandenen lokalen Keycloak-Container mit dessen 7168-KiB-Voreinstellung; Production muss die Providerwerte explizit setzen und die kombinierte Abnahme wiederholen. Der lokale Keycloak-26.7.5-Argon2id-Login wurde über Supabase-OIDC/PKCE bis durch CloseFlows echten Next.js-`/auth/callback` getestet: Session-Cookie, Weiterleitung und Wiederholungslogin mit TOTP/AAL2 bestanden. Der lokale Keycloak-Self-Service-Passwort-Reset wurde über Mailpit end-to-end geprüft: das neue Argon2id-Passwort meldet sich an, das alte wird abgewiesen; Reset-Realm und Testmail sind bereinigt. Die synthetische Ersatzidentität hatte keinen Supabase-Passwort-Hash; die alte Identität samt TOTP-Faktor wurde gelöscht. Die lokale Rollen-/Workspace-Matrix, direkte RLS-Matrix (20 mandantenfähige Tabellen) und der Leak-Check (alle 33 Fremdmandanten-Fixtures) bestanden ebenfalls am 2026-12-14. Das belegt den lokalen föderierten und synthetischen Migrationspfad, nicht die laufende Production-Konfiguration. Dauerhafter IdP-Betrieb, Recovery-/Passkey-Reenrollment, Production-Cutover und Rollback-Abnahme sind noch offen. Ein read-only Production-Katalogcheck fand sechs lokale Schema-Lücken (`ai_generations`, `companies`, `deals`, `meetings`, `notes`, `subscriptions`): jede hat `user_id` als FK auf `auth.users(id) ON DELETE CASCADE`, aktuell je 0 Zeilen. Der erweiterte lokale Migrationstest setzt zusätzlich alle sechs aktuell befüllten Production-User-ID-Spalten und `profiles.id` um, modelliert diese sechs FK-/Cascade-Fälle isoliert und verifiziert, dass alle transferierten Zeilen nach Löschen des alten Users bestehen bleiben. Keine parallele Passwort-Hashdatenbank einführen. Nachweise und konkrete Release-Gates siehe [Fortschritt, Punkt 1.3](security-audit-progress.md).
[x] Schutz vor Brute-Force- und Credential-Stuffing-Angriffen — Production hCaptcha ist serverseitig eingeschaltet und der Login-/Registrierungs-/Reset-Flow verlangt und übergibt Tokens. Live-Negativtest ohne Token: Supabase Production antwortete HTTP 400 `captcha_failed` („no captcha_token found“); ausschließlich synthetische `.invalid`-Identität, genau eine Anfrage, kein Burst. Production-Auth-Limits wurden read-only bestätigt. Isolierter GoTrue-v2.199.0-Lauf mit temporärem Postgres bestätigte das 150/5-Minuten-Tokenlimit: dieselbe synthetische IP erhielt nach dem Burst HTTP 429, zweite IP unabhängig HTTP 400. Synthetischer Login-Vergleich für vorhandene/unbekannte Adresse ergab gleiche HTTP-400-Antwort; Testkonto bereinigt. Regression-Contracts 8/8; Rate-Limit-Test reproduzierbar mit `node tests/local-auth-rate-limit.mjs`. Die optionale Prüfung geleakter Passwörter ist nur Pro+ und bleibt gemäß Kostenregel dokumentiert zurückgestellt. Details siehe [Fortschritt, Punkt 1.4](security-audit-progress.md). Das separate Rate-Limiting-Checklistenelement 1.5 bleibt davon unberührt.
[x] Rate-Limiting für Login und Passwort-Reset — Production-Limits wurden lesend geprüft. Isolierte lokale GoTrue-Tests bestätigen HTTP 429 und getrennte IP-Buckets für Token- und Recovery-Endpunkte; abgelaufene Recovery-Tokens werden abgewiesen. Die Mailzustellung und deren Kontingent bleiben vor Launch separat zu prüfen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Sichere Session-Verwaltung und Session-Rotation — Lokale Rotation mit zwei Auth-Sitzungen bestanden; SSR nutzt Supabase-Cookies. Production-JWT-Laufzeit und Rotationskonfiguration sowie Verhalten außerhalb des Wiederverwendungsfensters bleiben zu bestätigen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Automatischer Session-Timeout — Dashboard hat 30-Minuten-Idle-Abwurf im Browser getestet; das beendet nur die lokale Session. Supabase-seitige Inaktivitäts-/Zeitbox-Steuerung ist Pro+ und gemäß Kostenregel zurückgestellt. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Widerruf aller aktiven Sessions bei Passwortänderung — Reset und Einstellungen rufen globale Abmeldung auf. Lokale Auth-Probe mit zweiter Sitzung und Regression-Contracts bestanden. Kontrollierter Production-Nachweis steht aus; geschützte Workspace-Helfer prüfen aktive Sitzungen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] E-Mail-Verifizierung — Production meldet `mailer_autoconfirm=false`; ein bestätigtes Auth-Konto inventarisiert. Lokale Bestätigungsprobe und Ablehnung unbestätigter Anmeldung bestanden. Zustellung und Bestätigung mit kontrolliertem Production-Postfach stehen aus. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Sicherer Passwort-Reset mit kurzlebigen Einmal-Tokens — CAPTCHA, Supabase Recovery, PKCE-Callback und globale Abmeldung sind implementiert. Lokale Einmaligkeit, Passwortwechsel und Ablaufprüfung bestanden. Production-OTP-Frist und Zustellung bleiben zu bestätigen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[x] RBAC (Role-Based Access Control) — Owner/Admin/Manager/Rep/Member/Viewer-Rollen werden serverseitig geprüft. Production-DB verlangt für Owner/Admin eine aktive AAL2-Sitzung; lokale Rollen-, RLS- und API-Matrizen bestanden. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[x] Least-Privilege-Prinzip — RLS- und Leak-Matrix für 20 mandantenfähige Tabellen sowie Legacy-Tabellen-Matrix bestanden. Production-Grants und Policies nach Einschränkung geprüft; interne Tabellen sind für Clientrollen gesperrt. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Getrennte Rollen für Nutzer, Support und Administratoren — Workspace-Nutzer- und Admin-Rollen sind getrennt; es gibt aktuell keine dedizierte Support-Rolle oder Support-Konto-Abgrenzung. Supportzugriff bleibt bis zu einer expliziten Daten-/Befugnisdefinition deaktiviert. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Keine gemeinsam genutzten Admin-Konten — Production-Read-only-Abfrage ergab ein Auth-Konto und eine Owner-Mitgliedschaft; gemeinsame Nutzung persönlicher Zugangsdaten lässt sich technisch nicht ausschließen. Einzelkonten und Verbot geteilter Zugangsdaten sind in der Zugangsrichtlinie festgehalten. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Regelmäßige Überprüfung von Berechtigungen — erste aggregierte Production-Inventur am 2026-12-15: 1 Auth-Konto, 1 bestätigte E-Mail, 1 Owner-Profil/-Mitgliedschaft, 0 offene Einladungen. Die Vercel-Allowlist `CLOSEFLOW_ADMIN_EMAILS` ist vorhanden, ihr Inhalt wurde nicht offengelegt oder abgeglichen. Quartalsweiser Ablauf und nächster Termin 2027-03-15 dokumentiert; vollständige Admin-Rezertifizierung bleibt offen. Details siehe [Zugangszyklus](security-access-lifecycle.md).
[~] Sofortige Sperrung ausgeschiedener Benutzer — Lokaler API-Test bestätigt sofortigen Workspace-Entzug für ein bereits angemeldetes Mitglied samt Audit-Ereignis. Production-Helfer prüfen aktive Sitzungen. Plattformweite Kontosperre und globaler Widerruf bleiben vor Kundenaufnahme abzunehmen. Details siehe [Zugangszyklus](security-access-lifecycle.md).

2. Datenbanksicherheit

0/16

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

0/19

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

0/16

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

0/19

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

0/18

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

0/14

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

0/11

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

0/15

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

0/15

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

0/11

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

0/12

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

0 % abgehakt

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
