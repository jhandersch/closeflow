# Injection-Schutz – Kontrolle 03.05

Stand: 2026-12-11
Ergebnis: **Teilweise**

## Geprüfter Umfang

- Datenbankdynamik: Migrationen und SQL-Inventur prüfen ausführbare `EXECUTE`-Statements sowie RPC-Aufrufe. Im Kontolöschpfad bleiben genau zwei dynamische Statements; Tabellenbezeichner sind allowlisted und mit `%I` gequotet, Zeilenwerte werden über `USING` gebunden. `tests/database-sql-injection-contract.test.mjs` schützt den inventarisierten Umfang.
- Supabase/PostgREST: Die Quellinventur fand als dynamischen `.or()`-Filter im Anwendungscode die Aktualitätsbedingung des Stripe-Webhook-Abos. Die Supabase-Referenz stellt klar, dass `.or()`-Filter ungefiltert PostgREST-Syntax verwenden und daher korrekt sanitisiert werden müssen.
- Behoben in `src/lib/stripeWebhookFilter.ts`: Zeitstempel werden als nichtnegative sichere Integer validiert und auf einen darstellbaren ISO-Datumswert geprüft; da Stripe-Zeitangaben Sekundenpräzision haben, werden Millisekunden weggelassen. Event-IDs müssen `evt_` plus 1–251 Zeichen aus `[A-Za-z0-9_-]` sein (Gesamtlänge höchstens 255); der Stripe-Testwert `evt_test_webhook` wird akzeptiert. Die Werte können daher keine PostgREST-Trennzeichen, Quote, Prozentkodierung, Steuerzeichen oder Unicode-Zeichen einbringen.
- Der Webhook berechnet die geprüften Werte genau einmal. Sowohl das Subscription-ID- als auch das Customer-ID-Update verwenden denselben validierten `.or()`-Ausdruck; der Checkout-RPC erhält dieselben validierten Werte. Sonstige RPC-Funktionsnamen im Code sind statische Literale gemäß SQL-Injection-Contract.

## Tests

- `npm run test:stripe-webhook-filter`: 4 Tests für erwartete Filterform, schädliche/ungültige Event-IDs, ungültige/überlange Zeitstempel sowie beide Query-Sinks.
- `npm run test:database-sql-injection-contract`: zusätzlicher Inventur-Contract für statische RPC-Namen und die zwei erlaubten SQL-Dynamikstellen.
- `npx.cmd tsc --noEmit`, gezieltes ESLint für Webhook/Helper/Test und `git diff --check`.
- Kein lokaler Docker-/Supabase-Webhook-E2E-Test und kein Production-Webhook in diesem Nachweis. Es wurden keine Datenbankdaten gelesen oder verändert.

## Noch erforderlich

1. Vollständige kontextbezogene Inventur sämtlicher SQL-, PostgREST-, HTML-, E-Mail-, CSV-/Export-, Shell-, Such-/Template- und sonstiger String-Interpolation-Sinks einschließlich Dependencies und Build-/CI-Skripten.
2. Isolierter lokaler Negativtest des signaturgeprüften Webhook-HTTP-Pfades samt tatsächlichem PostgREST-/DB-Verhalten, Replay- und Stale-Event-Fällen.
3. Unabhängige fachliche Prüfung der Identifier-Grenze gegen die unterstützten Stripe-Eventformate sowie Zweitprüfung des gesamten Injection-Reviews.
4. Aktuelle Release-CI-Ausführung und Merge-/Deployment-Nachweis.

## Referenzen

- [Supabase JavaScript `.or()`-Filter](https://supabase.com/docs/reference/javascript/using-filters-or) – Filter werden als PostgREST-Syntax eingesetzt und müssen korrekt sanitisiert werden.
- [`database-sql-injection-review.md`](./database-sql-injection-review.md) – bestehende Prüfung dynamischer SQL-Anweisungen.
- [`asvs-v1-encoding-evidence.md`](./asvs-v1-encoding-evidence.md) – zugehörige ASVS-/Ausgabekontext-Evidenz.
