# Datenbankkonten für Anwendung und Administration (02.04)

Stand: 2026-12-11. Diese Evidenz bewertet die Trennung anhand des aktuellen CloseFlow-Datenpfads und des Supabase-Production-Rollenkatalogs. Es wurden keine Kennwörter, Schlüssel oder Verbindungszeichenfolgen ausgelesen oder dokumentiert.

## Sollbild für CloseFlow

- Browser und normale serverseitige Nutzerzugriffe verwenden Supabase Data API/Auth mit JWT und den dazugehörigen `anon`-/`authenticated`-Rollen sowie RLS.
- Einzelne serverseitige Systempfade verwenden den Supabase-Service-Role-Key. Das ist eine privilegierte API-Identität, kein eigenständiger PostgreSQL-LOGIN. Sie umgeht RLS und muss deshalb serverseitig bleiben sowie funktionsbezogen geprüft werden.
- Es ist kein direkter PostgreSQL-Treiber oder Runtime-Connection-String im `src`-Anwendungscode vorgesehen. Schemaänderungen und betriebliche Datenbankverwaltung laufen über getrennte, kontrollierte Verwaltungswege.
- Menschliche Supabase-Organisations-/Projektadministration muss personengebunden, MFA-geschützt, minimal berechtigt und regelmäßig rezertifiziert sein. Der DB-Katalog allein weist diese Anbieteridentitäten nicht nach.

## Production-Abgleich (read-only, 2026-12-09)

Das Supabase-Projekt `closeflow` war `ACTIVE_HEALTHY`, Region `eu-central-1`, PostgreSQL 17.6.

| Rolle | LOGIN | Superuser | BYPASSRLS | Einordnung |
|---|---:|---:|---:|---|
| `anon` | nein | nein | nein | API-Rolle für anonyme JWT-Anfragen |
| `authenticated` | nein | nein | nein | API-Rolle für angemeldete JWT-Anfragen |
| `service_role` | nein | nein | ja | privilegierte API-Rolle; nicht als dedizierter DB-Login verwendbar |
| `authenticator` | ja | nein | nein | Supabase-API-Login; kann auf die API-Rollen wechseln |
| `postgres` | ja | nein | ja | Projektadministrationsrolle mit erhöhten Rechten |
| `supabase_admin` | ja | ja | ja | providerverwaltete interne Administration |
| `cli_login_postgres` | ja | nein | nein | Loginrolle mit Mitgliedschaft in `postgres`; keine dedizierte App-Rolle |

Die Live-Mitgliedschaften zeigten unter anderem `authenticator` als Mitglied von `anon`, `authenticated` und `service_role`; `cli_login_postgres` ist Mitglied von `postgres`. Der aggregierte Snapshot aktiver Clientverbindungen zeigte 3 `authenticator`-, 1 `postgres`- und 2 `supabase_admin`-Verbindungen. Das ist eine Momentaufnahme, kein vollständiger Nachweis für alle Quellanwendungen oder Personen.

Im Repository verwenden normale Datenzugriffe die Supabase-Clients mit Publishable-Key/JWT. Ausgewählte Serverrouten nutzen `SUPABASE_SERVICE_ROLE_KEY`. Der Contract-Test prüft, dass der Anwendungscode keine direkten PostgreSQL-Verbindungsstrings oder nativen PostgreSQL-Treiber einführt und dass kein öffentliches Service-Role-Environment-Naming verwendet wird.

## Aktualisierte Live-Nachprüfung (read-only, 2026-12-11)

Die Rollenattribute und Mitgliedschaften wurden erneut direkt im PostgreSQL-Katalog geprüft:

| Rolle | LOGIN | Superuser | BYPASSRLS | Mitgliedschaft / Wechselbarkeit |
|---|---:|---:|---:|---|
| `anon` | nein | nein | nein | Zielrolle von `authenticator` |
| `authenticated` | nein | nein | nein | Zielrolle von `authenticator` |
| `service_role` | nein | nein | ja | `authenticator` darf per `SET ROLE` wechseln; kein geerbtes `USAGE` |
| `authenticator` | ja | nein | nein | PostgREST-Login; `SET ROLE` auf `anon`, `authenticated`, `service_role` erlaubt |
| `cli_login_postgres` | ja | nein | nein | `SET ROLE postgres` erlaubt; eigenes `BYPASSRLS`-Flag nein |
| `postgres` | ja | nein | ja | Projekt-/Verwaltungsrolle mit Rollenerstellung und DB-Erstellung |
| `supabase_admin` | ja | ja | ja | providerverwaltete interne Superuserrolle |

Die Prüfung unterscheidet jetzt `MEMBER`, `USAGE` und `SET`: `authenticator` sowie `cli_login_postgres` erben die Privilegien nicht allgemein, können aber in die jeweiligen Rollen wechseln. Damit ist `service_role` kein direkter DB-Login, bleibt jedoch für API-Aufrufe über den PostgREST-Authenticator erreichbar. `cli_login_postgres` ist ein loginfähiger Verwaltungszugang, der in `postgres` wechseln kann; seine konkrete menschliche Zuordnung und MFA sind aus dem Datenbankkatalog nicht ersichtlich.

## Supabase-Organisationszugriff im Dashboard (read-only, 2026-12-11)

Die Supabase-Teamansicht weist genau ein Organisationsmitglied mit der Rolle `Owner` aus. Der MFA-Filter `MFA enabled` enthält dieses eine Mitglied; damit ist für das sichtbare Organisationskonto MFA aktiviert. Es wurden weder Name noch E-Mail-Adresse in diesem Nachweis festgehalten. Die Organisations-Sicherheitsseite meldet ausdrücklich, dass organisationsweite MFA-Erzwingung im Free-Plan nicht verfügbar ist und ein Upgrade auf Pro oder höher erfordert. Es wurde kein Planwechsel vorgenommen.

Dieser Befund belegt nur den aktuellen Teamlisten-/MFA-Status in dieser Organisation. Er belegt weder, dass ein zusätzliches Projektmitglied außerhalb dieser Organisationsliste unmöglich ist, noch die Zuordnung/Verwendung von `cli_login_postgres`, Secret-Leser, Secret-Rotation, Audit-Logs oder periodische Rezertifizierung. Die MFA-Anforderung ist damit für das sichtbare Owner-Konto erfüllt; die Durchsetzung als Organisationsrichtlinie bleibt wegen des Tarifs offen.

Aktive Verbindungen (Momentaufnahme): zwei `authenticator`-Verbindungen zu `postgrest`, eine `postgres`-Verbindung zu `mgmt-api` und fünf providerverwaltete `supabase_admin`-Verbindungen. Keine aktive Verbindung lief als `cli_login_postgres`. `pg_stat_activity` ist nur eine Momentaufnahme und kein Identitäts- oder Vollständigkeitsnachweis.

Die effektive Service-Role-Berechtigung umfasst alle sieben Tabellenprivilegien (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `REFERENCES`, `TRIGGER`, `TRUNCATE`) auf 39 Tabellen in `public` sowie `EXECUTE` auf 33 von 33 öffentlichen Funktionen. Das ist eine projektweite Hochprivilegienrolle und kein Least-Privilege-Runtime-Konto. Sie muss serverseitig bleiben; Nutzerdatenzugriff soll, soweit fachlich möglich, über den JWT-/RLS-Pfad laufen.

Die statische Quellinventur fand Service-Role-Nutzung in diesen Funktionsgruppen:

- privilegierte Admin-/Accountpfade (`admin/overview`, `admin/users`, `profile/delete`) mit Plattformadmin-/AAL2-/Bestätigungsschutz;
- Storage-Upload/-Löschung nach Authentifizierung, Workspace-Mitgliedschaft, Writer- und MFA-Prüfung;
- Stripe-Webhook nach Signaturprüfung und vertrauenswürdige Workspace-/Subscription-Verarbeitung;
- Onboarding, Auth-Callback, Session-/MFA-Recovery-/Audit-Ereignisse und serverseitige Integrationsspeicherung;
- Cron-Automationen, Benachrichtigungen, Alerts und Audit-Retention mit `CRON_SECRET`-Prüfung;
- gemeinsame Rate-Limit-, Health-, AI-Kosten- und E-Mail-Hilfsoperationen;
- Feedback: öffentliche Rückmeldung und Feedback-Seite erfordern ein workspacegebundenes HMAC-Token, Rate-Limits und begrenzte Feedbackfelder; das authentifizierte Postfach liest mit dem JWT-Client des Nutzers. Der Schlüssel dient dort auch als HMAC-Secret; diese Verwendung ist selbst kein Data-API-Aufruf.

Das ist eine Quellcode-Gruppierung, keine vollständige Einzelprüfung jeder Datenoperation. Insbesondere gehören die genauen Tabellen-/RPC-Allowlisten, Provider-Secret-Leser und das Deployment-/Operator-IAM weiter zur Restarbeit. Der zentrale Factory `src/lib/supabase/admin.ts` ist nun mit Next.js `import "server-only"` gegen versehentliche Client-Graph-Imports markiert; dazu besteht ein Regressionstest. Vercel-Preview für Commit `851445c8` ist `READY`; Snyk meldet zwei bestandene Security-Tests. Der lokale Build konnte Google Fonts wegen des Proxy-Ausfalls nicht abrufen. Next.js empfiehlt server-only DAL-Grenzen und dass nur Servercode Secrets liest ([Data Security](https://nextjs.org/docs/app/guides/data-security)).

## Ergebnis und Restarbeiten

Der API-/JWT-Zugriff ist von den PostgreSQL-Loginrollen getrennt. Es gibt jedoch keinen separaten, eng berechtigten CloseFlow-PostgreSQL-Runtime-Login; die vorhandene serverseitige Service-Role ist RLS-umgehend. Eine weitere DB-Loginrolle wäre für den heutigen API-Datenpfad kein passender Ersatz und wurde nicht angelegt. Kontrollpunkt 02.04 bleibt deshalb **Teilweise**.

Vor einer Erfüllung fehlen:

1. vollständiger Einzelabgleich aller Service-Role-Aufrufer, Tabellen-/RPC-Allowlisten und sicherer Ersatz durch JWT-/RLS-Pfade, wo möglich;
2. dauerhafte Evidenz der Admin-Identitäten, Zuordnung des `cli_login_postgres`-Zugangs und Rollenreview; für das sichtbare einzige Owner-Konto ist MFA aktuell nachgewiesen, aber die Free-Organisation kann MFA nicht zentral erzwingen;
3. ein dauerhaftes Audit- und Rezertifizierungsverfahren für Provider- und Notfallzugänge;
4. ein Negativ-/Positivtest für jede privilegierte API-Route im aktuellen lokalen beziehungsweise isolierten Staging-System.

Es wurden nur Katalogmetadaten und aggregierte Verbindungsanzahlen abgefragt. Keine Rollen, Grants, Passwörter, Produktionsdaten oder Provider-Einstellungen wurden geändert.

## Test

`npm run test:database-account-separation-contract` prüft das Repository gegen direkte PostgreSQL-Connection-Strings/Treiber und öffentliche Service-Role-Konfiguration. Der Test ist ein Architekturvertrag; er ersetzt weder IAM-/MFA-Prüfung beim Anbieter noch einen Live-Negativtest.
