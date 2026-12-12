# OWASP ASVS 5.0.0 V8 – Authorization

Stand: 2026-12-10. Prüfbasis ist Kapitel V8 des fest angehefteten OWASP-ASVS-Releases `v5.0.0_release`. Alle sieben Anforderungen mit Mindestlevel 1 oder 2 sind einzeln bewertet. Originaltexte stehen im [offiziellen ASVS-Release](https://github.com/OWASP/ASVS/blob/v5.0.0_release/5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.json); dieses Dokument erfasst IDs und Prüfergebnisse.

## Befund

CloseFlow kombiniert Workspace-Rollen in der Anwendung, serverseitige API-Guards, Supabase PostgreSQL RLS und eng begrenzte SECURITY DEFINER-RPCs. Production-Katalogabgleich zeigt RLS auf 20/20 öffentlichen Tabellen mit `workspace_id`; ausgewählte Negativtests bewiesen, dass ein Nichtmitglied keine CRM-Zeilen sieht, ein Workspace-A-Nutzer keine Leads in B lesen/ändern/löschen kann und ein Insert in B abgewiesen wird. Der Import-Lock-RPC weist Viewer ab und erlaubt Owner-Zugriff.

Der Nachweis ist noch nicht vollständig: 19 RLS-Tabellen haben Policies, eine Tabelle ist deny-by-default; nicht alle workspace-scoped Tabellen, RPCs, Storageobjekte, APIs, Methoden, Felder sowie Service-Role-Aufrufe wurden aktuell mit Positiv-/Negativfällen geprüft. Die letzte vollständige lokale Matrix (106/106 RLS-Assertions und 71/71 Leak-Checks) stammt von 2026-12-06; der aktuelle lokale DB-Retest scheiterte vor Assertions wegen eines nicht verfügbaren/ungesunden Docker-Supabase-Stacks. Die umfassende Production-Transaktion enthielt synthetische `example.invalid`-Fixtures, wurde zurückgerollt und ein separater Cleanup-Readback bestätigte 0 Testobjekte.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung, Evidenz und offene Arbeit |
|---|---|---|---|
| V8.1.1 | 01.11; 03.01 | Partial | Rollen-/Funktionsregeln sind in Kontrollregister, Rollenmatrix und API-/RLS-Evidenz dokumentiert; eine freigegebene vollständige Zuordnung aller Funktionen und Datenobjekte fehlt. |
| V8.1.2 | 01.11; 02.09; 02.10 | Partial | Workspace-Rollen und Tabellen-Policies begrenzen CRUD-Zugriffe; eine vollständige Feld-/Eigenschaftsmatrix aller API-Antworten und Schreibfelder ist nicht abgenommen. |
| V8.2.1 | 01.11; 12.05 | Partial | API-Auth-/Guard-Contracts inventarisieren 76 Route-Dateien und prüfen zentrale Handlerregeln; fachliche Rollen-/Methodenfreigabe je Route und Produktionsmatrix fehlen. |
| V8.2.2 | 02.09; 02.10 | Partial | Production-Negativtest belegt eigene/fremde Lead-CRUD-Isolation und Viewer/Owner-Grenzen der Import-Lock-RPC; die aktuelle komplette Tabellen-, RPC- und Routenmatrix ist unvollständig. |
| V8.2.3 | 01.11; 02.08; 02.10 | Partial | Schreibbody-/Feldvalidierung und rollenabhängige RLS-Policies existieren; die Least-Privilege-Prüfung aller lesbaren und beschreibbaren Felder, insbesondere Service-Role-Pfade, bleibt offen. |
| V8.3.1 | 01.11; 02.10; 12.05 | Partial | Vertrauenswürdige API-Handler, Datenbank-RLS und SECURITY DEFINER-RPC-Grenzen sind implementiert und teilweise negativ getestet; die vollständige Objekt-/Routenabdeckung und Service-Role-Ausnahmen sind nicht belegt. |
| V8.4.1 | 02.09; 02.10 | Partial | Production- und lokale Tests belegen ausgewählte Cross-Tenant-Read/Write-Verweigerungen. Nicht alle 20 workspace-scoped Tabellen, RPCs, Storageobjekte und Anwendungsrouten wurden in einem aktuellen vollständigen Lauf geprüft. |

## Tests und Production-Restpunkte

Production-Testnachweise und Laufzeitgrenzen stehen in [Tenant Isolation und RLS](./database-tenant-isolation-evidence.md). Lokale gezielte Contracts umfassen Rollen, API-Auth-Surface, Function-Grants und Storage-/RLS-Regeln. Der historische vollständige lokale Lauf bestand 106/106 RLS-Matrix- und 71/71 Leak-Checks; der aktuelle Retest erreichte keine Assertion, da der lokale Supabase/Postgres-Stack nicht gesund war. Ausgewählte Production-Tests liefen in expliziten Rollback-Transaktionen und bestätigten danach 0 synthetische Testdatensätze.

## Release-Restpunkte

1. Lokalen isolierten Supabase-Stack wiederherstellen und aktuelle RLS-Matrix sowie Leak-Checks vollständig ausführen.
2. Alle 20 tenant-scoped Tabellen, übrigen Tabellen mit Eigentumsbezug, RPCs, Storageobjekte und 76 API-Routen in CRUD-/Rollen-/Cross-Tenant-Positiv- und Negativfälle aufnehmen.
3. Service-Role- und SECURITY DEFINER-Pfade auf expliziten Tenant-Scope, Privilegminimierung, Funktions-EXECUTE-Rechte und Caller-Identity prüfen.
4. Field-level Read/Write-Matrix festlegen und Responses/Mutationen auf unzulässige Felder testen.
5. Migrationen, Policies und Live-/Branch-Schema abgleichen; unabhängige Prüfung und erneuten sicheren Production-Negativtest dokumentieren.
