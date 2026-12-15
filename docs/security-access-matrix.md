# CloseFlow Berechtigungen

Stand 15.12.2026. Diese Matrix beschreibt die vorgesehenen Obergrenzen. Einzelne Aktionen können zusätzliche Voraussetzungen haben. Die Funktions- und Datenbanktests unten prüfen die angegebenen Kontrollen.

## Workspace-Rollen

| Rolle | Lesen | Schreiben | Workspace administrieren | Eigentümerrechte |
|---|---|---|---|---|
| Owner | Ja | Ja | Ja, mit MFA | Ja, mit MFA |
| Admin | Ja | Ja | Ja, mit MFA | Nein |
| Sales Manager | Ja | Ja | Nein | Nein |
| Sales Rep | Ja | Ja | Nein | Nein |
| Member | Ja | Ja | Nein | Nein |
| Viewer | Ja | Nein | Nein | Nein |
| Unbekannt oder Support | Nein | Nein | Nein | Nein |

Die Tabelle beschreibt allgemeine Rechte. Einladungen, Rollenänderungen und Löschungen haben zusätzliche Regeln für die Zielrolle und den jeweiligen Vorgang. Die Datenbank prüft die aktuelle Mitgliedschaft und bei Ownern und Admins die aktive MFA-Sitzung. Ein Plattform-Admin erhält durch seine Plattformrolle keine Workspace-Mitgliedschaft.

## Plattform und Dienste

| Zugriff | Vorgesehene Begrenzung | Nachweis |
|---|---|---|
| Plattform-Administration | Bestätigtes Konto in `CLOSEFLOW_ADMIN_EMAILS`, aktive Sitzung und MFA | Rollenfunktion und lokaler Admin-API-Test |
| Support | Kein Support-Konto, keine Support-Rolle und kein Support-Zugriff auf Kundendaten vorgesehen. Support darf keine Workspace-Mitgliedschaften erhalten. | Rollenmatrix weist `support` zurück, lokale Rollen- und API-Tests |
| CRM und Workspaces | Aktuelle Mitgliedschaft, rollenabhängige Aktionen, Mandantentrennung | Lokale RLS-, Legacy- und API-Matrizen |
| Dateien | Privater Bucket `closeflow-files`, Workspace-Rechte und aktive Sitzung | Lokaler Upload, Download und Sperrtest |
| Sitzungsprüfung und Workspace-Helfer | Ausführung für angemeldete Konten, keine Ausführung für `anon` | `test:local-access-grants` |
| Kontosperre und Rate-Limit | Datenbankfunktionen nur für den Server mit Service Role | `test:local-access-grants` und lokaler Sperrtest |
| Sperrstatus und Plattform-Audit | Keine direkten Tabellenrechte für Clients oder Service Role. Statusabfragen und Änderungen erfolgen über geschützte Funktionen. | `test:local-access-grants` und lokaler HTTP-Test |
| Integrationsdaten | Keine direkten Tabellenrechte für Clients oder Service Role. Der Server verwendet getrennte Funktionen für Metadaten, Speichern, Lesen und Löschen. | `test:local-access-grants` und lokaler HTTP-Test |
| Data API | Angemeldete Aufrufe benötigen eine aktive Sitzung. Die Vorabprüfung gilt auch für RPCs mit erhöhten Rechten. | Lokaler HTTP-Sperrtest |
| Integrationen | Gesperrte Konten können keine neuen Verbindungen speichern oder Google-Zugangsdaten verwenden. Die Freigabe wartet auf die bestätigte Trennung. | Lokaler HTTP-Test und simulierte Anbieterantworten |
| Erstsetup | Die angemeldete Person erstellt ausschließlich den eigenen ersten Workspace mit Profil und optionalem Start-Lead in einer Transaktion. Der Serverpfad verwendet dafür keine Service Role mehr. | `test:local-scoped-onboarding` und lokaler HTTP-Test |
| Auth-Sperre | Nur der Plattform-Admin mit MFA darf die Anwendungssperre auslösen. Auth-Sperrzustände werden mit Vergleich des vorherigen Zustands und Audit gespeichert. | Lokaler HTTP-Test und `test:access-governance` |

Die Service Role bleibt für den Server hochprivilegiert. Die begrenzten Funktionen sind nur für diese Rolle ausführbar und erlauben weiterhin den Zugriff auf die jeweils übergebene Nutzer-ID. Ihr Einsatz muss je Anwendungsfunktion begründet und bei Änderungen erneut geprüft werden. Die Matrix enthält die geprüften Zugriffsgruppen. Die vollständige Einzelabnahme aller Serveraktionen und zukünftiger Datenbankobjekte steht aus.

Die [Inventur privilegierter Aufrufstellen](security-service-role-inventory.json) benennt die Zwecke der derzeit direkt erkannten Stellen. `test:access-governance` gleicht die erkannten Referenzen mit dieser Liste ab. Der Test prüft die Liste und ihre Vollständigkeit für die verwendeten Code-Muster. Die Service Role bleibt dabei uneingeschränkt. Die Autorisierung indirekter Aufrufe ist einzeln zu bestätigen. Bei Änderungen sind Zweck, Eingabeprüfung und tatsächliche Datenzugriffe einzeln zu prüfen.

## Wiederholung

```powershell
$env:CLOSEFLOW_LOCAL_DB = "1"
npm run test:workspace-auth
npm run test:platform-roles
npm run test:local-access-grants
npm run test:local-account-access
npm run test:access-governance
npm run test:integrations
npm run test:local-scoped-onboarding
npm run test:legacy-table-rls
npm run test:privileged-workspace-rls
npm run test:rls-matrix
npm run test:rls-leak
```

Für `test:local-scoped-onboarding` muss zusätzlich `CLOSEFLOW_LOCAL_ONBOARDING_TEST=1` gesetzt sein. Der Test akzeptiert ausschließlich lokale Supabase-URLs und bereinigt seine synthetischen Konten.

Für den HTTP-Test nach einem lokalen `npm run build` zusätzlich `CLOSEFLOW_LOCAL_ACCESS_API_TEST=1` setzen und `npm run test:local-account-access-api` ausführen. Er benötigt eine lokale Supabase-Instanz mit angewandter Migration und einen freien Port 3002. Der Test erstellt und entfernt synthetische Konten und eine Datei.
