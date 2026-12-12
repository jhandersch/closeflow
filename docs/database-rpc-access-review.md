# Live-Review der Datenbank-RPC-Berechtigungen

Stand: 2026-12-11. Dieses Dokument bewertet die 16 `SECURITY DEFINER`-Funktionen, die nach den gezielten Production-Entzügen noch für `authenticated` ausführbar sind. Es ist ein technischer Katalogreview, keine vollständige HTTP-/PostgREST-, MFA- oder Releaseabnahme.

## Live-Katalog

- Supabase Production enthält 58 Migrationen; im Branch liegen 73 SQL-Dateien, davon 15 noch nicht registriert. Jede Live-Version ist im Branch vorhanden.
- Der Security Advisor meldet 16 `authenticated`-ausführbare `SECURITY DEFINER`-Funktionen. Katalogabfrage: alle 16 gehören `postgres`, alle 16 haben einen explizit gesetzten `search_path`, keine ist für `anon` ausführbar.
- Sieben veraltete RPCs wurden samt der alten Organisationstabellen für API-Rollen gesperrt. Die Advisor-Zahl sank von 23 auf 16. `update_updated_at_column()` hat nun `search_path=pg_catalog, pg_temp`; der entsprechende Linterfund ist geschlossen.
- Die Funktionsdefinitionen stammen aus dem Live-`pg_proc`-Katalog; App-Aufrufstellen aus der Branchsuche unter `src`. Alle 16 Funktionen laufen als Owner `postgres`, der RLS umgehen kann. Deshalb sind die expliziten Guards in jedem Funktionskörper und die EXECUTE-Grants die maßgebliche Sicherheitsgrenze; RLS ist innerhalb dieser Definer-Funktionen kein verlässlicher zusätzlicher Schutz.

## Funktionsinventar

| Funktion | Nutzung / Aufrufstelle | Live-Guard im Funktionskörper | Bewertung / noch offener Nachweis |
|---|---|---|---|
| `accept_workspace_invite_with_limit(text)` | Workspace-Einladung annehmen; `src/app/api/workspaces/invite/accept/route.ts` | `auth.uid()`, bestätigte E-Mail, begrenzter Token, E-Mail-Abgleich, Einladungs-/Workspace-Sperre, Plan-/Seat-Prüfung; idempotente Behandlung bestehender Mitgliedschaft | Gezielte AAL1-Onboarding-Ausnahme; direkte RPC-Negativtests für falsche E-Mail, abgelaufenen/ungültigen Token und Cross-Workspace fehlen live. |
| `acquire_workspace_import_lock(uuid,integer)` | Import-Lease; `src/lib/import-lock.ts` | `auth.uid()` und `can_write_workspace`; TTL auf 5–600 Sekunden begrenzt; nur abgelaufene Lease wird ersetzt | Live-Migration `20261209224756` hat den Write-Role-Guard verschärft. AAL2/aktive privilegierte Sitzung ist im derzeitigen `can_write_workspace` noch nicht durchgesetzt. |
| `can_access_workspace_file_folder(text)` | Storage-SELECT-Policy-Helfer | UUID-Formatvalidierung; Mitgliedschaft wird auf `auth.uid()` begrenzt | Kein Cross-User-Lookup im Body. Rolle und AAL2 werden aktuell nicht geprüft; Storage-AAL2-Migrationen sind ausstehend. |
| `can_write_workspace(uuid)` | RLS- und Schreib-RPC-Helfer | Workspace-Mitgliedschaft für `auth.uid()`; lehnt `viewer` ab | Der aktuelle Live-Body verlangt keine aktive Session und kein AAL2. Das betrifft alle Schreibpfade, die diesen Helper delegieren; siehe offene AAL2-Migrationen. |
| `consume_mfa_recovery_code(text)` | Recovery-Endpunkte `src/app/api/security/recovery-codes/verify/route.ts` und `src/app/api/security/mfa/recover/route.ts` | Authentifizierter eigener Nutzer, Hash-Länge 64, atomisches Markieren nur eines noch unbenutzten eigenen Codes | Erwarteter AAL1-Wiederherstellungspfad. Replay-/Parallelverbrauch ist in lokalen historischen Tests abgedeckt; Live-HTTP-/Providerflow bleibt offen. |
| `consume_workspace_usage(uuid,text,text,text)` | Nutzungszähler; `src/lib/usageQuota.ts` | Für AI-Bucket `can_write_workspace`; Delegation an `consume_workspace_usage_member` | Der innere Helper prüft Auth, erlaubte Buckets, UTC-Monat, Request-Key, eigene Workspace-Mitgliedschaft, Quota und Idempotenz. Er hat keinen `authenticated`-/`anon`-EXECUTE-Grant; direkte Aufrufbarkeit und Live-Concurrency bleiben zu testen. |
| `create_lead_with_duplicate_check(uuid,uuid,jsonb,boolean)` | Lead-Anlage; `src/app/api/leads/route.ts` | `auth.uid() = p_user_id`, Mitgliedschaft und Write-Role; Workspace-Row-/Advisory-Lock, JSON-Objekt-/Namensvalidierung, Duplikatprüfung und transaktionales Activity-Insert | Tenant- und Actorbindung ist im Live-Body vorhanden. AAL2/aktive Sitzung fehlen bis zur Helper-Härtung; positive/negative Live-Rollen- und Duplikat-Races sind offen. |
| `create_workspace_invite_with_limit(uuid,text,text,text,timestamptz)` | Einladung erstellen; `src/app/api/workspaces/invite/route.ts` | Authentifizierung, gültige E-Mail/Rolle/Token, Workspace-Sperre, Owner/Admin/Manager-Prüfung, Rollenvergabe begrenzt, Seat-Limit | Der Production-Body verlangt aktuell **kein AAL2**. Die passende Migration `require_aal2_for_workspace_admin_mutations` ist noch nicht angewandt; Release-Blocker für privilegierte Workspace-Mutationen. |
| `create_workspace_with_limit(text,text,text,text)` | Workspace-Erstellung; `src/app/api/workspaces/create/route.ts` und `src/app/api/onboarding/route.ts` | Authentifizierung, nichtleerer Name, Advisory-Lock pro Owner, begrenzte Workspace-Anzahl, Ownermitgliedschaft atomar | Die verwaiste ältere `create_onboarding_workspace`-Alternative ist gesperrt. Onboarding-/MFA-Übergang sowie echte HTTP-Flowtests sind offen. |
| `is_workspace_manager(uuid)` | RLS-Helper für Manager-Policies | Nur eigene `auth.uid()`-Mitgliedschaft mit Rolle `owner`, `admin` oder `sales_manager` | Rückgabewert prüft kein fremdes Mitglied, ist aber als RPC für angemeldete Nutzer ausführbar. AAL2/aktive privilegierte Session fehlen live. |
| `is_workspace_member(uuid)` | RLS-Helper für Member-Policies | Nur eigene `auth.uid()`-Mitgliedschaft | Keine Fremdmitgliedschaftsdaten im Funktionskörper. Direkter Boolean-RPC ist weiterhin offen; HTTP-Negativ-/Informationslecktest fehlt. |
| `release_workspace_import_lock(uuid,uuid)` | Import-Lease freigeben; `src/lib/import-lock.ts` | `auth.uid()` und `can_write_workspace`; löscht nur passende Workspace-/Token-Kombination | Write-Role vorhanden; AAL2-/aktive Session-Gate hängt von ausstehenden Helper-Migrationen ab. Token-Fremd-/Wiederverwendungsfälle lokal historisch, aktueller Live-HTTP-Test fehlt. |
| `restore_lead_dependents(uuid,uuid)` | Lead-Wiederherstellung; `src/app/api/leads/route.ts` | `can_write_workspace`; Ziel-Lead muss im angegebenen Workspace existieren und aktiv sein; stellt verknüpfte Tasks und Termine gemeinsam wieder her | Tenant-/Objektbindung vorhanden. AAL2/aktive Session fehlen aktuell; Cross-Tenant-/Viewer-Negativtests auf aktuellem Live-Schema fehlen. |
| `soft_delete_lead_dependents(uuid,uuid,timestamptz)` | Lead-Löschung; `src/app/api/leads/route.ts` | `can_write_workspace`; Ziel-Lead muss im Workspace mit dem übergebenen Löschzeitpunkt übereinstimmen; soft-deletet Tasks/Termine desselben Leads | Tenant-/Objektbindung und Kaskade vorhanden. AAL2/aktive Session fehlen aktuell; Live-HTTP-/Rollenmatrix fehlt. |
| `soft_delete_task(uuid,uuid)` | Task-Löschung; direkter Clientaufruf in `src/hooks/useTasks.ts` | Authentifizierung; für Workspace-Tasks Writerprüfung, für persönliche Tasks `user_id = auth.uid()` | Deckt Tenant-/Owner-Alternative ab. Direkter Browser-RPC bleibt absichtlich verfügbar; Live-Viewer-, Fremd-Workspace- und AAL1/AAL2-Tests auf dem aktuellen Schema fehlen. |
| `workspace_role_of(uuid)` | RLS-/Statushelper | Gibt nur die eigene Rolle für die übergebene Workspace-ID zurück, andernfalls `NULL` | Kein fremder Membership-Lookup. Als RPC für `authenticated` verfügbar und kann die eigene Rolle offenbaren; Akzeptanz/Reduktion der direkten API-Fläche ist noch zu begründen und zu testen. |

## Ausgeführte Tests

- Live-Katalogprüfung: `authenticated`-EXECUTE = 16/16, Owner `postgres` = 16/16, gesetzter `search_path` = 16/16, `anon`-EXECUTE = 0/16.
- Live-Read-only-Negativtest mit synthetischer, nicht existierender Subject-ID gegen eine vorhandene Workspace-ID: `is_workspace_member=false`, `is_workspace_manager=false`, `can_write_workspace=false`, `workspace_role_of=NULL`, `can_access_workspace_file_folder=false` (5/5 erwartet). Transaktion wurde zurückgerollt; keine Daten zurückgegeben.
- Live-AAL1-Grenztest der `create_workspace_invite_with_limit`-RPC mit der vorhandenen Owner-ID und absichtlich leerer E-Mail: Die Funktion lieferte `22023 Invalid email` statt einer AAL2-Ablehnung. Das bestätigt, dass der Production-Funktionskörper AAL1 bis zur Eingabevalidierung durchlässt; eine Einladung wurde nicht angelegt. Der Test setzte DB-JWT-Claims innerhalb einer zurückgerollten SQL-Transaktion und ist kein Test eines signierten Tokens/PostgREST-Aufrufs. Die fehlende AAL2-Grenze bleibt ein konkreter Produktionsbefund; die passende Migration wurde bewusst nicht angewandt, bevor Owner-MFA und Recovery im Wartungs-/Testablauf verifiziert sind.
- Direkte Live-RPC-Negativmatrix mit nicht existierender Subject-ID gegen den vorhandenen Workspace: Invite-Create `42501 Workspace manager access required`; AI-Quota `42501` durch Writer-Guard; Export-Quota `42501 Workspace access denied`; `soft_delete_task` gab `false` zurück. Das bestätigt für diese vier Pfade die Nichtmitgliedsgrenze. Testclaims wurden unter `authenticated` gesetzt; keine signierten Tokens/PostgREST-Aufrufe. Die gesamte Transaktion wurde zurückgerollt.
- Live-Negativtest für die drei No-Policy-Tabellen ohne effektive SELECT-Grants: `rate_limit_buckets`, `user_integrations` und `workspace_import_locks` wurden unter `anon` und `authenticated` je direkt abgefragt; alle sechs Versuche endeten mit PostgreSQL `42501 permission denied`. Keine Zeile wurde gelesen. Zusammen mit den sechs anderen No-Policy-Tabellen (0 sichtbare Zeilen unter beiden Rollen) sind damit alle neun Tabellen im direkten Postgres-Rollenkontext für beide API-Rollen negativ geprüft (18/18). HTTP-/PostgREST-Semantik bleibt separat offen.
- `node --test-isolation=none --test tests/supabase-function-grant-contract.test.mjs`: 11/11 bestanden nach Synchronisierung der Migrationdateien mit den Supabase-Live-Versionen. Das ist ein statischer Quellvertragstest.
- Code-/Mocktests bestanden: `npm run test:workspace-auth` 2/2, `npm run test:usage-quota` 6/6 und `node --test-isolation=none --test tests/mfa-recovery.test.mjs` 2/2. Sie prüfen Rollenauflösung, Quota-Fail-Closed/Idempotenz und atomare Recovery-Code-Verwendung, nicht die Live-Postgres-Implementierung.
- Historische lokale Workspace-/Tenant-/Import-/MFA-Suiten sind in anderen Auditnotizen beschrieben, wurden in dieser Runde aber nicht frisch ausgeführt. Lokale Docker-/DB-/Auth-/App-Ports sind nicht erreichbar. Es gab keinen vollständigen PostgREST-HTTP-Test.

## Verbleibende, unmittelbar relevante Migrationen

Noch nicht angewandt sind diese 15 Versionen:

1. `20261130110000_require_aal2_for_workspace_admin_mutations`
2. `20261130120000_reassert_workspace_write_helper_grants`
3. `20261130130000_require_aal2_for_privileged_storage`
4. `20261130140000_enforce_storage_write_roles`
5. `20261130150000_require_aal2_for_privileged_workspace_data`
6. `20261130160000_add_service_only_security_events`
7. `20261130170000_atomic_stripe_checkout_apply`
8. `20261130180000_gate_platform_admin_rls_with_aal2`
9. `20261130190000_order_equal_timestamp_stripe_events`
10. `20261202100000_require_active_session_for_privileged_access`
11. `20261204234125_audit_auth_session_events`
12. `20261205000905_audit_platform_admin_reads`
13. `20261205001734_audit_rate_limit_thresholds`
14. `20261206100000_require_aal2_for_sales_managers`
15. `20261210130000_route_workspace_file_writes_through_server`

Die AAL2-/aktive-Session-Migrationen verändern direkte DB-Sichtbarkeit und privilegierte Schreibrechte. Sie dürfen nicht gesammelt live angewandt werden, bevor die jeweilige App-/DB-Reihenfolge, der MFA-Enrollmentpfad, isolierte Regressionstests und der Rückfallpfad bestätigt sind. Production-Owner-MFA ist noch nicht als eingeschrieben/verifiziert nachgewiesen; daher bleiben diese Gates offen.

## Entscheidung für den Abschluss

Die 16 verbleibenden Funktionen sind nicht aufgrund des Advisors pauschal als unsicher einzustufen: Katalogowner, `search_path`, `anon`-Sperre und wesentliche Funktionsguards sind belegt. Der offene Rest ist funktional: die direkten RPC-Ausnahmeflächen (insbesondere Workspace-Rolle/Member-Boolean und Task-Delete), aktuelle AAL2-/Session-Gates, Tenant-/Rollen-Negativmatrix auf dem Zielstand, HTTP-/PostgREST-Verhalten und Regression nach den 15 ausstehenden Migrationen. Kontrolle 02.03 bleibt bis zu diesen Nachweisen **Teilweise**.
