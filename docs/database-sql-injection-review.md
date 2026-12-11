# SQL-Injection-Prüfung der Datenbankzugriffe (02.07)

Stand: 2026-12-11.

## Code- und Migrationsabgleich

- Anwendungszugriffe verwenden Supabase Client Libraries und deren PostgREST Query Builder; die Inventur unter `src` fand keine nativen PostgreSQL-Treiber oder handgebauten SQL-Verbindungsstrings.
- Alle inventarisierten RPC-Aufrufe benennen die Funktion statisch. Eingaben werden als RPC-Argumentobjekt übermittelt, nicht in den Funktionsnamen/SQL-Text konkatenert.
- Eine erneute Inventur aller SQL-Dateien unter `supabase/migrations` und `supabase/local-test` fand nur zwei dynamische Statements: beide liegen in `20261017230000_delete_account_data_transactional.sql`. `v_table` wird nur aus der festen Liste `calendar_events`, `activities`, `tasks`, `leads` gesetzt und als Identifier mit `%I` maskiert. Alle Datenwerte laufen separat über `USING`-Parameter. Andere `EXECUTE`-Vorkommen im Migrationsbestand sind statische Trigger- oder GRANT-Anweisungen.
- Die `p_user_id`-Eingabe der Kontolöschfunktion ist im SQL als `uuid` typisiert. Die HTTP-Route verwendet die verifizierte Identität und ein bestätigendes AAL2-Gate; der Service-Role-only RPC-Grant bleibt separat unter 02.03 bewertet.

## Testnachweise

- `test:database-account-separation-contract` verhindert native DB-Treiber und direkte Connection-Strings im App-Source-Tree.
- `test:database-sql-injection-contract` prüft alle Source-RPC-Namen auf statische Literale, durchsucht jetzt jede SQL-Migration nach ausführbaren `EXECUTE`-Statements und lässt dynamisches SQL nur innerhalb der inventarisierten zwei Statements im Kontolöschpfad zu. Zusätzlich sichert er feste Allowlist, `%I`-Identifier-Quoting und `USING`-Bindung strukturell ab. Am 2026-12-11 bestand der direkte Aufruf `node --test-isolation=none --test tests/database-sql-injection-contract.test.mjs` mit 1/1; `node --check` und `git diff --check` waren erfolgreich. Der normale npm-Scriptaufruf scheiterte auf diesem Windows-Host reproduzierbar mit `spawn EPERM` in Node's Test-Runner-Kindprozess; dies trat vor der Testausführung auf.
- `test:local-delete-account-rpc` enthält einen Loopback-only Negativfall mit einer injection-formatierten, ungültigen UUID. Die Datenzeile muss erhalten bleiben. Der Lauf wurde mit lokalen `.env.local`-Werten versucht, blieb jedoch beim ersten Auth-Aufruf ohne Antwort und wurde beendet. Da der Serverstatus/DB-Zähler nicht erreichbar war, sind Lauf und Bereinigung derzeit **nicht bestätigt**.

## Bewertung

Kontrolle 02.07 bleibt **Teilweise**. Die gefundenen Query-/RPC-Muster sind parametrisiert und das einzige dynamische SQL bindet Werte und quotet einen internen Identifier. Die Tests sind eine statische/gezielte Abdeckung, keine formale Beweisführung aller generierten PostgREST-Abfragen und keine unabhängige Fuzzing-/Pentest-Abnahme. Am 2026-12-11 waren Docker Engine und lokale Ports 3000/54321/54322 nicht erreichbar; ein erneuter lokaler RPC-/HTTP-Negativtest konnte daher nicht gestartet werden. Vor dem nächsten lokalen Retest sind der synthetische Auth-Testnutzerbestand und die Trigger-/Funktions-Nachwirkungen aus dem früheren abgebrochenen Lauf zu prüfen; dessen Bereinigung wurde nicht nachweislich bestätigt.
