# ASVS 5.0.0 V2 – Validation and Business Logic

Stand: 2026-12-10. Prüfbasis: offizieller OWASP-ASVS-Release `v5.0.0_release`, Kapitel V2. Alle 11 Anforderungen mit Mindestlevel 1 oder 2 wurden einzeln auf Anwendbarkeit, Projektkontrollen, Quellcode und verfügbare Tests geprüft. Originaltexte werden nicht kopiert; IDs und Level stehen im [CSV-Crosswalk](./asvs-5-l2-requirements.csv).

## Ergebnis

Alle 11 Anforderungen sind anwendbar und bleiben **Partial**. Das Projekt hat zentrale Validierungs-/Abuse-Mechanismen. Es fehlt ein freigegebener vollständiger Katalog aller Eingabefelder und zusammenhängenden Business-Regeln sowie ein Negativtest pro Route und ein aktueller DB-Concurrency-Retest. Es wird keine vollständige Einhaltung behauptet.

## Bereits dokumentierte und implementierte Grenzen

Die [Servervalidierungs-Evidenz](./server-input-validation-evidence.md) dokumentiert: standardmäßige Schreibbodys bis 1 MiB, Lead-/Kundenimport und Stripe-Webhook bis 4 MiB, File-Requests bis 4,5 MiB und Workspace-Dateien bis 4 MiB. `src/proxy.ts` misst tatsächliche Streams und nicht nur `Content-Length`. Die Eingabevalidierung dokumentiert außerdem einen Suchbegriff bis 200 Zeichen, Kalenderzeiträume bis 366 Tage und OAuth-Callback-Längen vor dem Provider-Austausch.

Weitere codebasierte Begrenzungen: Free-/Pro-Pläne erlauben einem Nutzer einen eigenen Workspace; Business bis zu fünf. `/api/leads/search` ist auf 60 Requests pro 10 Minuten je Nutzer begrenzt; der gemeinsame Limiter arbeitet in Production fail-closed. AI-/Exportkontingente werden transaktional pro Workspace und Monat über `consume_workspace_usage` verbraucht. Dies sind aktuelle Implementierungswerte, keine formell vom Product Owner genehmigte Sicherheits-/Geschäftsrichtlinie. Eine vollständige Route-/Feld-/Planmatrix inklusive globaler Limits fehlt.

## Einzelbewertungen

| ASVS-ID | CloseFlow-Kontrollen | Ergebnis | Prüfung und Evidenz / offene Arbeit |
|---|---|---|---|
| V2.1.1 | 02.08, 03.05, 04.05 | Partial | `server-input-validation-evidence.md` beschreibt Payload-/Feldbeispiele und Testpfade. Vollständiges Verzeichnis erwarteter Formen, Muster und Wertebereiche je Route und Datenfeld fehlt. |
| V2.1.2 | 02.08, 03.05, 04.05 | Partial | Datum-von/bis und Typ-/UUID-Beziehungen werden serverseitig geprüft. Dokumentierter Katalog aller miteinander abhängigen Felder (z. B. Workspace, Rolle, Status, Fristen, Summen) und Tests dafür fehlen. |
| V2.1.3 | 02.08, 04.03, 04.05, 06.03 | Partial | Bodygrößen, Workspace-Kapazität, Suchlimits, AI-/Export-Quoten und Rate-Limits sind im Code/Evidenztext sichtbar. Freigegebene per-user-, per-workspace- und globalen Budgets, Kosten-/Concurrency-Obergrenzen und lückenlose Routezuordnung fehlen. |
| V2.2.1 | 02.08, 03.05, 04.05 | Partial | Serverroute-Schemas, Allowlists und Limits sind für viele Schreibpfade vorhanden. Verträge prüfen kritische Profil-/Workspace-/Lead-/Import-/AI- und Kalenderpfade. Die Anforderung gilt für jede Nutzereingabe; 76+ Handler, Query-Parameter, Multipart- und Providerpayloads haben noch keine vollständige Negativmatrix. |
| V2.2.2 | 02.08, 04.05 | Partial | Sicherheitsrelevante Prüfung sitzt in Proxy/Route/Shared Server Libraries; Client-Validierung wird nicht als alleinige Barriere angesetzt. Request-Schema- und Route-Contracts bestehen im 33er-Lauf. Authentifizierte HTTP-Tests für jede Route im aktuellen lokalen Stack fehlen. |
| V2.2.3 | 02.08, 03.05, 03.14, 04.05 | Partial | Datumsspannen, UUIDs, Workspace-Mitgliedschaft, erlaubte Rollen und Importbeziehungen haben Prüfungen. Systematischer Feldkombinationskatalog für sämtliche Schreib- und Importobjekte fehlt. |
| V2.3.1 | 04.01, 04.02, 04.05, 04.10 | Partial | Invite-Annahme verlangt bestätigte E-Mail und verbraucht den Invite atomar; OAuth-/Recovery-/Billing-Flows prüfen Zustände und Rollen. Vollständige Flowgraphen für Auth, Onboarding, Billing, Import, Automationen und alternative API-Pfade fehlen. |
| V2.3.2 | 02.08, 04.03, 04.05, 04.11, 06.03 | Partial | Workspace-Kapazität, Quoten, API-Raten- und Payloadgrenzen sind serverseitig implementiert. Die Zuordnung jeder dokumentierten Geschäftsgrenze zu sämtlichen Routen, Backends und planweiten Grenzen ist nicht abgeschlossen. |
| V2.3.3 | 02.07, 04.11, 12.03 | Partial | Workspace-/Invite-/Import-/Seat-/Account-/Stripe-Operationen nutzen transaktionale RPCs, Constraints oder idempotente Events. Historische lokale Tests bestätigen atomare Importe und Account-Löschung; die vollständige Operationsinventur, Fehler-Injection und frische DB-Wiederholung fehlen. |
| V2.3.4 | 04.03, 04.11, 12.03 | Partial | Gleichzeitige Lead-/Kunden-Duplikate, Import-Leases und Workspace-Kapazität haben Sperren/atomare RPCs. Die lokale Customer-Concurrency-Suite bestand historisch 4/4, aber heutiger Retest und Prüfung jeder mengenbegrenzten Ressource fehlen. |
| V2.4.1 | 04.03, 04.04, 04.05, 06.03 | Partial | Gemeinsamer fail-closed Rate-Limiter, Body-/Dateigrenzen, Nutzungsquoten und Routenlimits bestehen 33/33 Contracts. Coverage aller kostspieligen Endpunkte, angemeldeter und anonymer Schlüssel, Lastgrenzen und verteilte Live-Wirkung sind offen. |

## Tests

Am 2026-12-10 bestand der gebündelte lokale Contract-Lauf **33/33** in 16 Testdateien: Request-/Feld-/Leadvalidierung, Workspace-Kapazität, Nutzungsquoten, fail-closed Rate-Limits, kritische Mutationen, Workflow-Automationen, Idempotenz und Abuse-Limits.

Der Lauf testet Contracts/Unit-Logik, nicht eine frische lokale Supabase-HTTP-/DB-Installation. Die zuvor dokumentierten lokalen Import-/Concurrency-Integrationen sind historische Evidenz und wurden in diesem V2-Lauf nicht erneut ausgeführt. Der aktuelle Docker-/Supabase-Stack ist deshalb kein bestandener Teil dieses Nachweises.
