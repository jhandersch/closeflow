# OWASP ASVS 5.0.0 – Level-2-Abgleich

Stand: 2026-12-11
CloseFlow-Ziel: ASVS Level 2

## Verbindliche Prüfbasis

Quelle ist ausschließlich der offizielle OWASP-Release-Tag [`v5.0.0_release`](https://github.com/OWASP/ASVS/tree/v5.0.0_release/5.0), nicht der veränderliche `master`-Branch. Für eine eindeutige Referenz wird jede Anforderung als `v5.0.0-<ID>` geführt. Die OWASP-Projektseite beschreibt Level 2 kumulativ: Es umfasst alle Anforderungen mit Mindestlevel 1 oder 2. Level-3-only-Anforderungen sind in diesem Projektziel nicht enthalten. Die ASVS-Inhalte stehen unter CC BY-SA 4.0; das lokale Inventar enthält nur IDs/Metadaten und keine kopierten Anforderungstexte.

Quelle zur Kumulativität: [OWASP ASVS v5.0, Abschnitt „Verification Levels“](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/en/0x03-What-is-the-ASVS.md). Quelle der maschinenlesbaren Prüfpunkte: [`OWASP_Application_Security_Verification_Standard_5.0.0_en.json`](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).

## Vollständigkeitsinventar

Die Datei [`asvs-5-l2-requirements.csv`](./asvs-5-l2-requirements.csv) enthält jede Anforderung mit Mindestlevel 1 oder 2, Kapitel, Versionsnummer, Projektkontroll-/Scope-/Bewertungs-/Evidenzfeldern. Sie ist ein Vollständigkeitsindex; „Unreviewed“ bedeutet ausdrücklich, dass noch keine Erfüllung festgestellt wurde. Der CSV-Abgleich vom 2026-12-11 bestätigt alle 253 eindeutigen IDs: 52 begründet N/A, 185 Partial, 16 Open und keine mehr ungeprüft. 100 % bezeichnet nur die Bewertungsabdeckung, nicht Erfüllung oder Compliance.

| Kapitel | ASVS-Thema | L1 | zusätzliche L2 | kumulativ L2 |
|---|---|---:|---:|---:|
| V1 | Encoding and Sanitization | 8 | 19 | 27 |
| V2 | Validation and Business Logic | 4 | 7 | 11 |
| V3 | Web Frontend Security | 8 | 11 | 19 |
| V4 | API and Web Service | 2 | 8 | 10 |
| V5 | File Handling | 4 | 5 | 9 |
| V6 | Authentication | 13 | 22 | 35 |
| V7 | Session Management | 6 | 12 | 18 |
| V8 | Authorization | 4 | 3 | 7 |
| V9 | Self-contained Tokens | 4 | 3 | 7 |
| V10 | OAuth and OIDC | 5 | 24 | 29 |
| V11 | Cryptography | 3 | 11 | 14 |
| V12 | Secure Communication | 3 | 6 | 9 |
| V13 | Configuration | 1 | 12 | 13 |
| V14 | Data Protection | 2 | 7 | 9 |
| V15 | Secure Coding and Architecture | 3 | 10 | 13 |
| V16 | Security Logging and Error Handling | 0 | 16 | 16 |
| V17 | WebRTC | 0 | 7 | 7 |
| **Gesamt** |  | **70** | **183** | **253** |

### V17 – WebRTC: N/A

Am 2026-12-10 wurde der Produktcode, die Supabase-/Vercel-/Next-Konfiguration sowie `package.json` und `package-lock.json` nach WebRTC-APIs, TURN/STUN-/SDP-Konfiguration und WebRTC-/Medien-/Signalisierungsbibliotheken durchsucht. Es gibt im CloseFlow-Produkt keine Echtzeit-Audio-/Video-, TURN- oder WebRTC-Signalisierungsfunktion. Ein Treffer `rtcpeerconnection.js` in der historischen Datei `struktur.txt` ist lediglich ein Dateiname in einer Browser-Kompatibilitätsdatenbank unter dem aufgelisteten Abhängigkeitsbaum; er ist keine Laufzeitintegration. Die maschinenlesbare OWASP-Liste ordnet V17.1.1, V17.2.1–V17.2.4 und V17.3.1–V17.3.2 Level 2 zu; die weiteren V17-Punkte sind Level 3 und außerhalb des Ziels.

Damit sind die sieben V17-Level-2-Anforderungen für den aktuellen CloseFlow-Produktumfang als **N/A** bewertet. Die CSV hält Scope-Grund und Prüfnachweis je ID fest. Bei Einführung von Audio/Video, TURN oder WebRTC-Signalisierung muss diese Entscheidung aufgehoben und V17 neu geprüft werden. Der Rest des Level-2-Inventars umfasst 246 anzuwendende Anforderungen.

### V1 – Encoding and Sanitization: 27 Anforderungen geprüft

Der Einzelabgleich einschließlich der Scope-Begründungen, Querverweise und Testresultate steht in [`asvs-v1-encoding-evidence.md`](./asvs-v1-encoding-evidence.md). 14 Anforderungen sind für den aktuellen Produktumfang begründet N/A. 13 bleiben **Partial**: insbesondere fehlen vollständige Sink-Abgleiche für Ausgabe-/URL-Encoding, SSRF, sämtliche Eingabe-/Numerikpfade sowie ein Audit des XLSX-Deserializers und der Ressourcenfreigabe. Ein gefundener doppelter Decode des Kundensegments wurde entfernt und mit einer Regression gesichert; das schließt den allgemeinen Canonicalization-Abgleich noch nicht ab.

### V2 – Validation and Business Logic: 11 Anforderungen geprüft

Alle 11 Anforderungen sind anwendbar und **Partial**. Vorhandene Body-/Feldvalidierung, Quoten, Rate-Limits, Kapazitätsregeln, RPC-Transaktionen und Idempotenz sind unter [`asvs-v2-validation-businesslogic-evidence.md`](./asvs-v2-validation-businesslogic-evidence.md) mit Projektkontrollen und Tests verknüpft. Es fehlen eine freigegebene, vollständige Feld-/Kombinations-/Geschäftsregelkatalogisierung, Negativtests je Route und ein aktueller lokaler Datenbank-Concurrency-Retest.

### V3 – Web Frontend Security: 19 Anforderungen geprüft

18 Anforderungen bleiben **Partial**; V3.5.5 ist mangels `postMessage`-Produktkanal begründet N/A. CSP, HTTP-Header, CSRF, sichere Redirects und Supabase-Sessioncookies wurden mit Code und verfügbaren Contracts abgeglichen. Die Seiten-CSP wurde bei `base-uri` auf `'none'` gehärtet. Browser-/HTTP- und Production-CDN-/Cookie-Header-Abnahmen sowie eine Entscheidung zur HttpOnly-Abweichung der clientseitigen Supabase-SSR-Architektur fehlen. Einzelbefunde und Quellen: [`asvs-v3-web-frontend-evidence.md`](./asvs-v3-web-frontend-evidence.md).

### V4 – API and Web Service: 10 Anforderungen geprüft

V4.1.2 ist **Open**: der Production-Edge antwortet auf `http://www.closeflowapp.de/api/health` mit einem 308 zu HTTPS, also auch bei einem API-/Monitoring-Endpunkt. Ein erster Edge muss solche Service-Requests ablehnen, ohne sie transparent umzuleiten; eine solche Lösung ist nicht konfiguriert. V4.1.1, V4.1.3 und V4.2.1 bleiben **Partial**. V4.3.1–V4.3.2 und V4.4.1–V4.4.4 sind mangels GraphQL-/WebSocket-Produktfläche und nach Production-Schemaabgleich begründet N/A. Der Befund, die 14/14 Contracts und Live-Probes stehen in [`asvs-v4-api-webservice-evidence.md`](./asvs-v4-api-webservice-evidence.md). Er blockiert ein ASVS-Level-2-GO bis zur Behebung oder formellen Abweichungsentscheidung.

### V5 – File Handling: 9 Anforderungen geprüft

Zwei Anforderungen sind begründet N/A (keine Archive/Kompressionsverarbeitung und kein öffentlicher Uploadspeicher), sechs bleiben **Partial**, V5.4.3 ist mangels Antivirus-/Malware-Scan **Open**. Production bestätigt den privaten Bucket mit 4-MiB-Dateigrenze; Signaturprüfung, Größen- und Requestgrenzen, Dateipfadregeln sowie Attachment-/Cache-Schutz sind im Code und in Contracts abgedeckt. Direkte Storage-Schreibzugriffe bleiben bis zum kompatiblen Server-Routen-Deploy und der restrictive RLS-Migration möglich. Die neue Storage-Boundary-Suite ist ein Contracttest, noch kein echter RLS-Negativtest. Details, exakte Ergebnisse und Rollout-/Live-Test-Reihenfolge: [`asvs-v5-file-handling-evidence.md`](./asvs-v5-file-handling-evidence.md).

### V6 – Authentication: 35 Anforderungen geprüft

V6 hat 3 begründet N/A, 27 **Partial** und 5 **Open**. Production-E-Mail-OTP wurde von 3.600 auf 600 Sekunden verkürzt; die Passwort-Mindestlänge wurde auf 8 gesetzt, ist im Dashboard jedoch maskiert und noch nicht per Auth-API rückgelesen. Recovery-Codes verwenden nun 128 CSPRNG-Bits. Offen bleiben insbesondere Top-3000-/kontextspezifische und geleakte Passwörter sowie verpflichtende MFA für alle Nutzer. Die Einzelbewertungen und Prüfgrenzen stehen in [asvs-v6-authentication-evidence.md](./asvs-v6-authentication-evidence.md).

### V7 – Session Management: 18 Anforderungen geprüft

Alle 18 Punkte sind anwendbar; 12 bleiben **Partial**, sechs sind **Open**. Besonders kritisch: Der 30-Minuten-Timeout existiert nur clientseitig, der providerseitige Inaktivitätstimeout und die absolute Sitzungszeitbox sind deaktiviert. Alte Access Tokens wurden nach Logout/Deaktivierung nicht live auf sofortige Ablehnung geprüft. Sitzungsübersicht/-widerruf für Nutzer sowie Administrator-Revocation sind nicht nachgewiesen. Einzelmatrix: [ASVS V7 Session Management](./asvs-v7-session-management-evidence.md).

### V8 – Authorization: 7 Anforderungen geprüft

Alle sieben V8-Anforderungen bleiben **Partial**. Production-Nachweise bestätigen ausgewählte RLS-/Tenant-Grenzen für Tabellen und RPCs; Vollabdeckung über Tabellen, APIs, Felder, Storage und Service-Role-Pfade fehlt. Die frische lokale RLS-Matrix konnte wegen des nicht funktionsfähigen Docker-Supabase-Stacks nicht gestartet werden. Einzelmatrix: [ASVS V8 Authorization](./asvs-v8-authorization-evidence.md).

### V9 – Self-contained Tokens: 7 Anforderungen geprüft

Alle sieben V9-Anforderungen bleiben **Partial**. CloseFlow verlässt sich für Identität und JWT-Validierung auf Supabase Auth; der lokale AAL-Claim allein kann ohne aktive, serverseitig geprüfte AAL2-Session keine erhöhte Assurance geben. Production zeigt einen aktuellen ECC-P-256-Signaturschlüssel und einen früheren HS256-Schlüssel, der noch für nicht abgelaufene Tokens akzeptiert wird. `aud`-/Tokenzweck-Trennungen sowie manipulierte/abgelaufene Token wurden nicht live negativ getestet. Details: [ASVS V9 Self-contained Tokens](./asvs-v9-self-contained-tokens-evidence.md).

### V10 – OAuth und OIDC: 29 Anforderungen geprüft

V10 enthält 12 **Partial**-Anforderungen und 17 **N/A**. CloseFlow nutzt Supabase Auth als Vermittler für Google-/Azure-OIDC-Anmeldung und betreibt zusätzlich Google Gmail-/Calendar-OAuth als Client. Beim zweiten Flow wurde die 64-Bit-Transaktionszufälligkeit auf 128 Bit erhöht; eine E-Mail aus einem ungeprüften ID-Token wurde durch eine verifizierte UserInfo-Antwort ersetzt. Die Google-Integrationscontracts bestehen 8/8. Provider-Metadaten, Browser-PKCE-/Callback-Negativtests, Scope-/Audience-/Issuer-Abnahme und ein isolierter Testkonto-Flow bleiben offen. V10.4, V10.6 und V10.7 sind mit begründeter Produktgrenze N/A: CloseFlow hostet keinen Authorization Server/OpenID Provider und verwaltet keine Drittanbieter-Grants. Details: [ASVS V10 OAuth und OIDC](./asvs-v10-oauth-oidc-evidence.md).

### V11 – Kryptografie: 14 Anforderungen geprüft

V11 enthält 13 **Partial** und ein **N/A**. Das neue [kryptografische Inventar](./cryptographic-inventory.md) erfasst Algorithmus-, Schlüssel- und Providerklassen. AES-256-GCM/HMAC-SHA-256/SHA-256 werden direkt verwendet; Production zeigt ECC-P-256 plus frühere HS256-Verifikation. Zwei Entropieabweichungen wurden geschlossen: Workspace-Einladungen erzeugen 256 CSPRNG-Bits; CSP-Nonces 128 CSPRNG-Bits. Regressionen, TypeScript und ESLint prüfen die Änderungen. Rotation, Wiederherstellung, Schlüsselzugriffsreview, vollständige Provider-Kryptografie und bcrypt-/Argon2id-Entscheidung bleiben offen. V11.4.4 ist N/A, da keine kryptografischen Schlüssel aus Benutzerpasswörtern abgeleitet werden. Details: [ASVS V11 Kryptografie](./asvs-v11-cryptography-evidence.md).

### V12 – Secure Communication: 9 Anforderungen geprüft

V12 umfasst 1 begründet N/A, 7 **Partial** und eine **Open**-Anforderung. Vier direkte PostgreSQL-Testskripte verlangen jetzt Zertifikatsprüfung; ein Contracttest verhindert die Rückkehr zu `rejectUnauthorized: false` und besteht 2/2. Supabase dokumentiert HTTPS-APIs mit TLS 1.2/1.3, doch das Production-SSL-Enforcement bleibt aus. V12.2.1 ist **Open**, weil der bereits beobachtete HTTP-Aufruf des Production-API-Endpunkts mit 308 zu HTTPS umgeleitet wird statt am ersten Edge abgelehnt zu werden. Ein erneuter Live-Probe war wegen des nicht erreichbaren lokalen Proxy-Endpunkts `127.0.0.1:9` nicht möglich. Cipher-Suites, öffentliche Hostname-/Zertifikatsabdeckung, Provider-interne und Operator-/Backup-Pfade bleiben unbelegt. Details und Nacharbeiten: [ASVS V12 Secure Communication](./asvs-v12-secure-communication-evidence.md) und [Datenbank-TLS-Nachweis](./database-transport-security-evidence.md).

### V13 – Configuration: 13 Anforderungen geprüft

Alle 13 V13-Level-1/Level-2-Anforderungen bleiben **Partial**. Repository-/CI-Prüfung bestätigt unter anderem ignorierte lokale Env-Dateien, ausschließlich inert verwendete CI-Build-Platzhalter, `poweredByHeader: false`, Production-HSTS und commitgebundene Buildprovenienz. Ein neuer Konfigurations-Contract besteht 2/2. Es fehlen insbesondere eine freigegebene Kommunikations-/Egressmatrix, vollständige Least-Privilege- und Secretzugriffsreviews sowie Live-Tests von `.git`-Metadaten, TRACE, Directory-Listings, Fehler-/Debug-Ausgaben und Monitoringendpunkten. Der lokale Next-Server lief nicht; die Production-Probes konnten wegen Proxy-/Schannel-Fehlern nicht durchgeführt werden. Einzelheiten und Nacharbeit stehen in [ASVS V13 Configuration](./asvs-v13-configuration-evidence.md).

### V14 – Data Protection: 9 Anforderungen geprüft

V14 enthält 8 **Partial** und eine **Open**-Anforderung. Datenschutz-/Datenflussentwurf, providerseitige Verschlüsselung, AES-256-GCM für Integrationstokens, getestete Audit-Retention, Logredaktion und API-`no-store`-Contracts wurden den neun IDs zugeordnet. V14.2.1 ist **Open**: der Auth-Callback liest kurzlebige Credentials (`code` und `token_hash`) aus Queryparametern. Daher wurde auch 182-Kontrolle 03.13 von Teilweise auf Offen gesetzt. Callback-Redirects und path-spezifische Next.js-Regel senden nun `Cache-Control: no-store` und `Referrer-Policy: no-referrer`; der Regression-Contract bestand 11/11, TypeScript bestand, lokaler HTTP-Smoke des fehlenden-Credentials-Fehlerpfads lieferte 307 mit beiden Headern. Der erste Request enthält die Credentials weiterhin; Production-/Edge-Logprüfungen fehlen. Die lokale Browser-Speicherung ist auf Präferenzen, Workspace-UUID, Notification-IDs und Cookie-Hinweis beschränkt; Logout-/Browser-Clearing sowie alle Cache-/Provider-Logpfade sind nicht vollständig geprüft. Gezielte Datenschutz-, Redaktions-, Retention-, API-Cache- und Sessiontests bestanden 28/28. Vollständige Datenklassifizierung, Transfer-/Löschfreigaben, Callback-Logabnahme und Browser-/Production-Cachingtests bleiben offen. Details: [ASVS V14 Data Protection](./asvs-v14-data-protection-evidence.md).

### V15 – Secure Coding and Architecture: 13 Anforderungen geprüft

Alle 13 V15-Level-1/Level-2-Anforderungen bleiben **Partial**. Dokumentierte Updatefristen, Dependabot/Snyk/npm-Audit, SBOM, reproduzierbarer Build, Request-/Abuse-Limits, striktes TypeScript sowie zahlreiche Write-/Redirect-Contracts liefern Teilbelege. Der gezielte Lauf bestand 40/40, `tsc --noEmit` war erfolgreich. Noch fehlen u. a. komplette Feld-/Antwortmatrizen über sämtliche Routen, alle Outbound-Redirect-Sinks, aktuelle Dependency-Finding-Altersprüfung, Produktionsartefakt-Review, HPP-/Prototype-Pollution-Tests und eine aktuelle Vertrauenskette für Proxy-IP. Details: [ASVS V15 Secure Coding and Architecture](./asvs-v15-secure-coding-architecture-evidence.md).

### V16 – Security Logging and Error Handling: 16 Anforderungen geprüft

V16 enthält 14 **Partial** und 2 **Open**. Die Open-Befunde betreffen die fehlende vollständige Protokollierung fehlgeschlagener Autorisierungen (V16.3.2) und den nicht eingerichteten, unabhängigen Log-Analyse-Sink (V16.4.3). Ein konkreter Quellcodebefund wurde behoben: `redactLogText` kodiert jetzt Zeilenumbrüche und weitere Steuerzeichen sichtbar als `\uXXXX`, damit Log-Injection über mehrzeilige Eingaben keine Logeinträge fälscht. Die gezielten V16-Verträge bestanden 34/34; TypeScript, gezieltes ESLint und `git diff --check` waren erfolgreich. Production wurde nicht geändert. Fehlend bleiben unter anderem das vollständige Sink-/Zeitquelleninventar, Provider-/Retention-/Zugriffsnachweise, Rollout und Live-Verifikation der Security Events, Alarmzustellung und umfassende Failure-Injection. Details: [ASVS V16 Logging and Error Handling](./asvs-v16-logging-error-handling-evidence.md). Quelle: [OWASP ASVS 5.0.0 V16](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json).

## Bewertungsregeln

- `Unreviewed` bleibt der Anfangsstatus für jede ASVS-ID. Eine benachbarte Projektkontrolle gilt nicht automatisch als Nachweis.
- Jede Anforderung benötigt eine explizite Zuordnung zu einer oder mehreren CloseFlow-Kontrollen, konkrete Code-/Konfigurations-/Provider-Evidenz, einen ausführbaren Test oder begründete Verifikation sowie ein Ergebnis.
- Bei `N/A` muss das betreffende Produktmerkmal im Systemumfang fehlen; Architektur-/Dependency-Beleg und Begründung werden in der CSV notiert. Anforderungen, die Produktfunktionen treffen, dürfen nicht durch pauschale Kapitel-N/A ausgeblendet werden.
- `Met` darf erst gesetzt werden, wenn Implementierung und angemessener Test-/Betriebsnachweis für den konkreten Release-Stand vorliegen. Lücken bleiben als `Partial`, `Open` oder `N/A` mit Grund sichtbar.
- Der Crosswalk ist kein OWASP-Zertifikat und beansprucht keine unabhängige ASVS-Zertifizierung.

## Abnahmeweg

1. Anforderungen kapitelweise prüfen und passenden Projektkontrollen zuordnen.
2. Für jede ID Scope und Belegstatus bestimmen; Mehrfachzuordnungen und unbelegte Claims markieren.
3. Code-/Konfigurationsprüfung durch Missbrauchs-/Negativtests, Integrationstests oder Plattformnachweise ergänzen.
4. Offene Abweichungen in das 182-Kontrollenregister und Release-Gates zurückführen.
5. Zähler/IDs gegen die angeheftete offizielle Quelle validieren und den ausgefüllten Crosswalk vor Go-live unabhängig prüfen lassen.
