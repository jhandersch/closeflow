# Datenbankkonten für Anwendung und Administration (02.04)

Stand: 2026-12-09. Diese Evidenz bewertet die Trennung anhand des aktuellen CloseFlow-Datenpfads und des Supabase-Production-Rollenkatalogs. Es wurden keine Kennwörter, Schlüssel oder Verbindungszeichenfolgen ausgelesen oder dokumentiert.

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

## Ergebnis und Restarbeiten

Der API-/JWT-Zugriff ist von den PostgreSQL-Loginrollen getrennt. Es gibt jedoch keinen separaten, eng berechtigten CloseFlow-PostgreSQL-Runtime-Login; die vorhandene serverseitige Service-Role ist RLS-umgehend. Eine weitere DB-Loginrolle wäre für den heutigen API-Datenpfad kein passender Ersatz und wurde nicht angelegt. Kontrollpunkt 02.04 bleibt deshalb **Teilweise**.

Vor einer Erfüllung fehlen:

1. vollständiger Zuordnungsnachweis aller Service-Role-Aufrufer zu fachlich notwendigen Operationen und RLS-/RPC-Grenzen;
2. nachweisbare personengebundene Supabase-Org-/Projektadministratoren, MFA und Rollenreview;
3. ein dauerhaftes Audit- und Rezertifizierungsverfahren für Provider- und Notfallzugänge;
4. ein Negativ-/Positivtest für jede privilegierte API-Route im aktuellen lokalen beziehungsweise isolierten Staging-System.

Es wurden nur Katalogmetadaten und aggregierte Verbindungsanzahlen abgefragt. Keine Rollen, Grants, Passwörter, Produktionsdaten oder Provider-Einstellungen wurden geändert.

## Test

`npm run test:database-account-separation-contract` prüft das Repository gegen direkte PostgreSQL-Connection-Strings/Treiber und öffentliche Service-Role-Konfiguration. Der Test ist ein Architekturvertrag; er ersetzt weder IAM-/MFA-Prüfung beim Anbieter noch einen Live-Negativtest.
