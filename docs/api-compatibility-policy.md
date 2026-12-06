# API-Kompatibilitäts- und Versionierungsrichtlinie

Stand: 2026-12-05. Gilt für Endpunkte in `src/app/api` und für spätere externe API-Angebote. Diese Richtlinie schafft noch keine Kunden-API und verspricht keine Stabilität über Releases hinweg.

## 1. Aktueller Scope

Der Codebestand enthält derzeit 76 Next.js Route-Handler; das aktuelle Methoden-/Guard-Inventar ist [`api-route-inventory.md`](./api-route-inventory.md). Die `/api/*`-Endpunkte sind derzeit interne First-Party-App-/Backend-Endpunkte, die mit derselben CloseFlow-Version wie das UI ausgeliefert werden. Im Repository gibt es keinen freigegebenen Developer-API-Vertrag, kein öffentliches SDK und keine OpenAPI-Spezifikation für Kundenintegrationen. Browser-Erreichbarkeit bedeutet nicht anonyme oder öffentlich zugesicherte Nutzung.

Ausnahmen mit separatem Protokollzweck sind:

- Provider-Webhooks wie `/api/stripe/webhook`: providerdefinierte Event-/API-Version, Signatur, Replay/Retry und Ereigniskompatibilität gelten zusätzlich. Die Provider-Version und Ereignisauswahl müssen in der jeweiligen Zielumgebung festgehalten und gegen reale Zustellung getestet werden.
- OAuth-Callbacks, Cron und tokenisierte Feedbacklinks: diese folgen ihrem OAuth-/Cron-/Signaturprotokoll und werden nicht als öffentliche Kunden-REST-API versioniert.
- Health-Endpunkte: minimale, ausdrücklich dokumentierte Statusantwort; keine privaten oder geheimen Felder.

## 2. Interne Endpunktänderungen

Interne API-Änderungen werden zusammen mit allen First-Party-Clients und dem Server in einem Release ausgerollt. Änderungen an Methoden, Authentisierung, Schema, Rollen-/Tenantverhalten, Limits und Fehlerantworten benötigen passende Contract-/Negativtests. Breaking Changes werden nicht außerhalb der gemeinsamen Deploy-Reihenfolge vorgezogen. Bereits persistierte oder asynchron zugestellte Providerpayloads brauchen trotzdem tolerantes Parsing und Idempotenz.

## 3. Wenn eine externe Kunden-API eingeführt wird

Vor Ankündigung oder Freischaltung ist eine benannte API-Owner-/Supportzuständigkeit zu bestätigen. Jeder stabile externe Vertrag beginnt als Pfadversion (`/api/v1/...`) mit versionierter OpenAPI-Spezifikation und maschinenlesbaren Request-/Response-Schemas. Authentisierung, Berechtigungs-Scopes, Mandantenbindung, Rate-/Größenlimits, Idempotenz, Fehlerverhalten, Datenklassifizierung und Retention werden je Endpoint festgelegt und negativ getestet.

Innerhalb einer Hauptversion sind additive optionale Responsefelder und neue Endpunkte zulässig; bestehende Semantik, erforderliche Requestfelder, Feldtypen, Berechtigungen und Fehlerbedeutungen bleiben kompatibel. Entfernen/Umdeuten von Feldern, neue erforderliche Eingaben, engere Berechtigungen, inkompatible Fehler-/Statuscodes oder geänderte Seiteneffekte benötigen eine neue Hauptversion.

Eine alte Version erhält vor Abschaltung eine veröffentlichte Deprecation-/Sunset-Mitteilung mit Migrationsanleitung und grundsätzlich mindestens 90 Tagen Vorlauf, sofern Vertrag oder Gesetz keine längere Frist verlangen. Eine kürzere Sicherheitsabschaltung muss durch den benannten Owner begründet, den betroffenen Integratoren sicher mitgeteilt und als Ausnahme dokumentiert werden. Versionsstatus, Supportende, betroffene Integratoren und Migrationstests werden im Release-Plan geführt.

## 4. Release-Gates für API-Verträge

- Vor API-Launch: Endpunktinventar und Datenfluss aktualisieren, externe Oberfläche bestätigen, API-Owner benennen, Spezifikation veröffentlichen und Security-/Datenschutzprüfung abschließen.
- CI: Schema-/Contract-Tests gegen dokumentierte V1-Spezifikation und Kompatibilitätsfixture; Auth-, Rollen-, Objekt-/Tenant-, Replay-, Rate-/Body-Limit- und Fehlerfälle testen.
- Deployment: API-Code und Spezifikation gemeinsam versionieren, Migrationen rückwärtskompatibel staffeln, Telemetrie ohne Nutzdaten erfassen sowie Rollback und Deprecation-Zeitplan prüfen.
- Veraltete API-Versionen nur nach dokumentiertem Sunset, geprüftem Integratorstatus und separater Freigabe entfernen.

**Entscheidung:** 04.07 ist bis zur Einführung eines externen stabilen Kundenvertrags teilweise erfüllt: aktuelle interne Endpunkte haben eine dokumentierte Lockstep-Policy; eine öffentliche Version `/api/v1` wird erst mit dem ersten tatsächlich freigegebenen externen API-Vertrag geschaffen. Dieses Scope-Urteil behauptet keine bestehende öffentliche API.
