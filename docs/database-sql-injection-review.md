# SQL-Injection-Prüfung der Datenbankzugriffe (02.07)

Stand: 2026-12-09.

## Code- und Migrationsabgleich

- Anwendungszugriffe verwenden Supabase Client Libraries und deren PostgREST Query Builder; die Inventur unter `src` fand keine nativen PostgreSQL-Treiber oder handgebauten SQL-Verbindungsstrings.
- Alle inventarisierten RPC-Aufrufe benennen die Funktion statisch. Eingaben werden als RPC-Argumentobjekt übermittelt, nicht in den Funktionsnamen/SQL-Text konkatenert.
- Der einzige gefundene `EXECUTE format(...)`-Pfad liegt in `20261017230000_delete_account_data_transactional.sql`. `v_table` wird nur aus der festen Liste `calendar_events`, `activities`, `tasks`, `leads` gesetzt und als Identifier mit `%I` maskiert. Alle Datenwerte laufen separat über `USING`-Parameter.
- Die `p_user_id`-Eingabe der Kontolöschfunktion ist im SQL als `uuid` typisiert. Die HTTP-Route verwendet die verifizierte Identität und ein bestätigendes AAL2-Gate; der Service-Role-only RPC-Grant bleibt separat unter 02.03 bewertet.

## Testnachweise

- `test:database-account-separation-contract` verhindert native DB-Treiber und direkte Connection-Strings im App-Source-Tree.
- `test:database-sql-injection-contract` prüft alle Source-RPC-Namen auf statische Literale und sichert Allowlist, `%I`-Identifier-Quoting und `USING`-Bindung im dynamischen SQL strukturell ab.
- `test:local-delete-account-rpc` enthält einen Loopback-only Negativfall mit einer injection-formatierten, ungültigen UUID. Die Datenzeile muss erhalten bleiben. Der Lauf wurde mit lokalen `.env.local`-Werten versucht, blieb jedoch beim ersten Auth-Aufruf ohne Antwort und wurde beendet. Da der Serverstatus/DB-Zähler nicht erreichbar war, sind Lauf und Bereinigung derzeit **nicht bestätigt**.

## Bewertung

Kontrolle 02.07 bleibt **Teilweise**. Die gefundenen Query-/RPC-Muster sind parametrisiert und das einzige dynamische SQL bindet Werte und quotet einen internen Identifier. Die Tests sind eine statische/gezielte Abdeckung, keine formale Beweisführung aller generierten PostgREST-Abfragen und keine unabhängige Fuzzing-/Pentest-Abnahme. Vor dem nächsten lokalen Retest sind der synthetische Auth-Testnutzerbestand und die Trigger-/Funktions-Nachwirkungen zu prüfen; der Test verwendet einen `finally`-Cleanup, aber die unerwartet beendete erste Anfrage wurde dadurch nicht nachweislich kompensiert.
