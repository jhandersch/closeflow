# OWASP ASVS 5.0.0 V7 – Session Management

Stand: 2026-12-10. Prüfbasis ist Kapitel V7 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle 18 Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte stehen im [offiziellen ASVS-Release](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json); dieses Dokument erfasst IDs und Prüfergebnisse.

## Befund

Production Auth-Werte laut Kontrollregister: Access-Token-Laufzeit 3.600 s, Refresh-Token-Rotation an, Wiederverwendungsfenster 10 s, Erkennung kompromittierter Refresh-Tokens an, Beschränkung auf eine Sitzung aus. Absolute Session-Zeitbox und serverseitiger Inaktivitätstimeout sind `0`/`never` und im aktuellen Plan nicht konfigurierbar.

CloseFlow hat einen 30-Minuten-Timeout in `src/components/AuthGuard.tsx`. Er wird im Browser anhand von Pointer-, Tastatur- und Touch-Aktivität neu gestartet und führt zu lokalem Sign-out. Der Mechanismus ist kein serverseitiges Sitzungsablauf-Gate: Bereits ausgestellte JWTs können in API-/direkten Supabase-Aufrufen außerhalb dieses Browsers verwendet werden, solange Provider-/Datenpfade sie akzeptieren.

Passwortänderung und Passwort-Recovery führen im UI nach Erfolg globales Sign-out aus; MFA-Recovery widerruft Sessions nach dem Faktorreset. Auth-Route-Helfer validieren Benutzer über Supabase `auth.getUser`, und Middleware ruft ebenfalls `getUser`. Contracts prüfen ausgewählte Call-Sequenzen, aber nicht providerseitig die sofortige Ablehnung alter Access Tokens. Eine CloseFlow-Sitzungsliste mit Revocation pro Sitzung sowie eine Administratorfunktion zum Beenden ausgewählter oder aller Nutzer-Sitzungen ist nicht belegt. Google und Azure sind als IdPs aktiv.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V7.1.1 | 01.06; 01.07 | Partial | Die App dokumentiert 30 Minuten clientseitige Inaktivität und 3.600 s Access-Token-Laufzeit; die absolute Supabase-Sitzungszeitbox ist 0/never und eine NIST-begründete Abweichung ist nicht freigegeben. |
| V7.1.2 | 01.06 | Partial | Die Production-Begrenzung auf eine Sitzung ist aus; eine dokumentierte Parallel-Sitzungsgrenze und das Verhalten bei Erreichen fehlen. |
| V7.1.3 | 01.06; 01.13 | Partial | Google- und Azure-Login laufen über Supabase Auth; abgestimmte IdP-/RP-Sitzungslaufzeiten, Beendigung und erneute Authentisierung sind nicht vollständig dokumentiert. |
| V7.2.1 | 01.06; 12.05 | Partial | Routenprüfungen verwenden Supabase auth.getUser und Middleware validiert mit getUser; die vollständige Abdeckung aller Request-/Datenpfade und Live-Negativtests fehlen. |
| V7.2.2 | 01.06 | Partial | Supabase stellt dynamische Access-/Refresh-Tokens aus; Lebenszyklus und Providerbeleg sind nicht für alle Authentifizierungsmethoden vollständig dokumentiert. |
| V7.2.3 | 01.06; 01.12 | Partial | Supabase-Sitzungen verwenden dynamische Provider-Tokens; Entropie-/Eindeutigkeitsnachweis für Refresh-Referenz und alle Tokenklassen fehlt. |
| V7.2.4 | 01.06; 01.08 | Partial | Auth-Flows erzeugen Sitzungen und Supabase aktiviert Refresh-Rotation; Rotation bei jeder erneuten Authentisierung und Ablehnung alter Tokens sind nicht providerseitig getestet. |
| V7.3.1 | 01.07 | Open | Der 30-Minuten-Inaktivitätstimeout wird nur durch den browserseitigen AuthGuard und lokalen Sign-out erzwungen. Es ist nicht belegt, dass bestehende Access Tokens bzw. direkte API-/PostgREST-Aufrufe nach Inaktivität abgewiesen werden; server-/providerseitige Durchsetzung ist im aktuellen Tarif nicht verfügbar. |
| V7.3.2 | 01.06 | Open | Access Tokens laufen nach 3.600 Sekunden ab, aber Refresh kann die Sitzung verlängern und die absolute Provider-Zeitbox steht auf 0/never. CloseFlow erzwingt kein absolutes Sitzungsalter. |
| V7.4.1 | 01.06; 01.08 | Open | Sign-out widerruft Provider-Sitzungs-/Refresh-Pfade; die Ablehnung eines JWT-Access-Tokens nach Logout/Ablauf ist nicht nachgewiesen. Direkte Datenanfragen können bis zum Tokenablauf gültig bleiben. |
| V7.4.2 | 01.08; 04.03 | Partial | Kontolöschung und globaler Sign-out sind vorhanden; kein Live-Test belegt die sofortige Ablehnung aller bestehenden Access Tokens bei Deaktivierung/Löschung. |
| V7.4.3 | 01.08; 01.01 | Partial | Passwort-Reset/-Änderung und MFA-Recovery fordern globalen Sign-out an; Contracts prüfen die Aufrufe, aber nicht die Live-Beendigung aller übrigen Sitzungen nach jeder Faktoränderung/-entfernung. |
| V7.4.4 | 01.06 | Partial | Die Dashboardnavigation enthält Sign-out und geschützte Ansichten nutzen ein gemeinsames Layout; eine Browser-/Accessibility-Inventur bestätigt die leicht sichtbare Funktion noch nicht für jede Seite. |
| V7.4.5 | 01.13; 01.06 | Open | Es ist keine CloseFlow-Administratorfunktion belegt, die Sitzungen eines einzelnen Nutzers oder aller Nutzer auflistet und widerruft. |
| V7.5.1 | 01.08; 01.01 | Partial | Passwortwechsel sendet current_password; privilegierte MFA-Änderungen verlangen AAL2. E-Mail-/Kontowiederherstellungsdaten und jeder sensible Änderungsweg sind noch nicht vollständig geprüft. |
| V7.5.2 | 01.06; 01.08 | Open | Nutzer sehen keine Liste aktiver Sitzungen und haben keine explizite Funktion zum Anzeigen/Widerrufen anderer Sitzungen; globaler Sign-out wird nur von ausgewählten Sicherheitsabläufen aufgerufen. |
| V7.6.1 | 01.06; 01.13 | Partial | Google-/Azure-IdP-Sitzungen und Supabase-RP-Sitzungen sind getrennt; abgestimmter Ablauf und erneute Authentisierung sind weder konfiguriert noch live getestet. |
| V7.6.2 | 01.06; 01.09 | Partial | Passwort-, Magic-Link-, OAuth- und Signup-Sitzungen beginnen durch explizite UI-Aktionen; Callback-/Deep-Link-Pfade haben keinen vollständigen Browser-Replay-/Consent-Test. |

## Tests und Production-Restpunkte

Bestehende Session-/Auth-Contracts decken den 30-Minuten-Browser-Timeout, globale Sign-outs nach Passwort-Recovery/-Änderung, aktive Supabase-AAL2-Prüfung sowie Recovery-Sitzungswiderruf ab; die am 2026-12-10 wiederholte Teilmenge bestand 17/17 zusammen mit den Auth-Contracts. TypeScript, gezieltes ESLint und `git diff --check` bestanden. Es handelt sich nicht um vollständige Browser-/Provider-E2E-Tests.

Es wurden keine Nutzer angemeldet, keine Sessions widerrufen und keine Tokens erzeugt oder gelesen. Die offenen Providerverhalten brauchen eine isolierte Supabase-Auth-/Browser-Umgebung mit synthetischen Konten. Insbesondere sofortiger JWT-Widerruf ist nicht durch einen statischen Code-Contract belegbar.

## Release-Restpunkte

1. Server-/Datenbankseitige Durchsetzung eines Inaktivitätstimeouts einführen oder ein belastbares providerseitiges Gate bereitstellen; anschließend nach 30 Minuten Idle API-, PostgREST-, Storage- und UI-Zugriffe negativ testen.
2. Begrenzte absolute Sitzungslaufzeit festlegen und durchsetzen; Refresh-Token-Rotation und Zugriffstoken-Laufzeit zusammen dokumentieren und testen.
3. Alte Access Tokens nach Logout, Account-Deaktivierung/-Löschung, Passwortänderung, MFA-Reset und Recovery real im Provider testen; ggf. kürzere JWT-Laufzeit oder Sitzungswiderrufsgate implementieren.
4. Nutzern Sicht und Revocation eigener aktiver Sitzungen anbieten; Administratoren müssen eine einzelne oder alle Benutzersitzungen beenden können, mit Audit und Least-Privilege-Route.
5. Federierte Session-Lifetimes, OAuth-Logout, erneute Authentisierung, Sessions bei expliziter User-Aktion und IdP-Callbackpfade dokumentieren und browserseitig testen.
