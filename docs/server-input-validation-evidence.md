# Serverseitige Eingabevalidierung (02.08)

Stand: 2026-12-11.

## HTTP-Body-Grenzen

`src/proxy.ts` begrenzt alle `/api`-Schreibmethoden über `apiRequestBodyLimit` und lehnt deklarierte sowie tatsächliche zu große Bodies vor dem Route Handler mit 413 ab:

| Schreibpfad | Grenze |
|---|---:|
| Standard für API-Schreibmethoden | 1 MiB |
| Lead-/Kundenimport und Stripe-Webhook | 4 MiB |
| File API | 4,5 MiB |

Der Stream-Test deckt deklarierte Länge, fehlerhafte Länge, fehlende `Content-Length` und Chunked Bodies ab. Bei der Prüfung wird ein Klon des `Request`-Bodies gelesen. Der Originalstream bleibt für den nachgelagerten Route Handler verfügbar. Der Regressionstest parst nach erfolgreicher Größenprüfung nochmals den Original-JSON-Body.

## Konkrete Feld-/Formatprüfungen

- `PUT /api/leads`: fail-closed Feldschema; nicht erlaubte Felder und Typen werden abgelehnt.
- AI- und Follow-up-Routen: begrenzte Objekt-/Text-/Kontextgrößen und UUID-Prüfung. `/api/follow-up-ai/forecast-ai` begrenzt Forecast-Payloads zusätzlich auf 100 Leads und 16.000 JSON-Zeichen.
- Feedback: Feld-Allowlist, Objekt-/Typprüfung, Längengrenzen, UUID/Token und Bewertungsbereich vor Service-Role-Schreibzugriff.
- Suche: Query-Grenze von 200 Zeichen.
- Kalender: ISO-Datum-Prüfung und Zeitraum maximal 366 Tage.
- File-Upload: 4,5-MiB-Request-/4-MiB-Dateigrenze, typisierte Multipart-Felder, UUID und Workspace-Pfadprüfung.
- File-Delete: JSON-Objekt, Workspace-UUID, Pfadlänge und Verzeichnistraversal-Abwehr.
- Stripe-Webhook: begrenzter Raw Body, danach Signaturprüfung vor Verarbeitung.
- Google OAuth Callback: `code` maximal 2.048 und `state` maximal 512 Zeichen, bevor der Code an Google ausgetauscht wird.

## Tests

- `npm run test:input-limits`: Stream-/Längen- und Request-Erhalt-Contracts.
- `npm run test:google-oauth-input-validation-contract`: Längenlimits müssen vor dem Provider-Tokenaustausch angewandt werden.
- Bestehende CI-Contracts decken Profil-/Workspace-Schreibschemas, AI-Ausgaben, Exporte, Feedback, Uploads, Kalender und weitere Mutationsrouten ab.
- Ergänzende Nachprüfung 2026-12-11: `tests/input-limits.test.mjs` 7/7 und zwölf gezielte Eingabe-/Schema-/Abuse-Contracts gemeinsam 28/28 bestanden. Die Suite prüft unter anderem OAuth-Callback-Längen vor Tokenaustausch, Lead-Mass-Assignment, Forecast-/AI-Eingabebegrenzungen sowie Monitoring-Error-Feld-/Query-Grenzen (limit 1–200, Standard 50; Message 600, Stack 6.000 Zeichen). Der erste Lauf ohne Alias-Loader ließ nur `lead-input-validation.test.mjs` beim Modulimport scheitern; mit dem vorgesehenen `tests/ts-alias-loader.mjs` bestand die Gesamtsuite 28/28. `node --check` und `git diff --check` bestanden.

## Bewertung und Restlücken

02.08 bleibt **Teilweise**. Die zentrale Bodygrenze gilt vor allen API-Schreibhandlern, aber 76+ Routen sind noch nicht einzeln mit vollständigen Feld-, URL-Query-, Multipart- und Webhook-Negativfällen inventarisiert. Die Vertrags- und Unit-Tests beweisen nicht jede reale HTTP-/Providerintegration. Am 2026-12-11 waren Docker Engine und lokale Ports 3000/54321/54322 nicht erreichbar; daher wurde keine authentifizierte Route-End-to-End abgenommen.
