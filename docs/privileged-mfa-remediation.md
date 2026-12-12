# Privilegierte MFA – Befund und Umsetzungsentwurf

Stand: 2026-12-06. Geltungsbereich: App-Login, privilegierte Workspace-/Plattformrollen, Route Handler, direkte Supabase-PostgREST-/Storage-Zugriffe, TOTP und Recovery. Abschnitt „Befund“ beschreibt den Ausgangszustand vor der Umsetzung; der technische Umsetzungsstand folgt danach. Lokale Änderungen und Katalognachweise sind keine Produktionsfreigabe.

## Befund aus dem Repository

1. `src/app/(auth)/login/page.tsx` fordert nach Passwortlogin AAL2 nur dann an, wenn Supabase `nextLevel === "aal2"` zurückgibt. Für Konten ohne verifizierten Faktor wird der Login fortgesetzt. Es findet keine Prüfung statt, ob das Konto in einem Workspace `owner`/`admin` oder Platform Admin ist.
2. `src/components/AuthGuard.tsx` prüft Session und Onboarding, aber keine privilegierte Rolle und kein AAL. Dashboard-/Client-Routing ist daher keine MFA-Sicherheitsgrenze.
3. API-Handler prüfen AAL2 selektiv. Die gemeinsame Prüfung liegt in `src/lib/supabase/route.ts`; Workspace-MFA wird bei einzelnen Mutationen geprüft. Es gibt keinen zentralen serverseitigen Gate für alle privilegierten Sitzungen oder jeden Zugriff auf Workspace-Daten.
4. PostgreSQL-Helfer `is_workspace_member`, `is_workspace_manager` und `can_write_workspace` prüfen Identität/Mitgliedschaft/Rolle, aber nicht `auth.jwt()->>'aal'`. Ein angemeldetes Owner-/Admin-Konto mit AAL1 kann daher innerhalb der bestehenden Mitgliedschaft weiterhin direkte PostgREST- und RLS-geschützte Datenzugriffe ausführen. Direkte Clientzugriffe sind Produktbestandteil und API-Guards allein schließen diesen Pfad nicht.
5. Der Login akzeptiert einen Recovery-Code über `/api/security/recovery-codes/verify` und navigiert anschließend direkt in die App. Die atomare RPC verbraucht den Code, erzeugt aber keinen Supabase-AAL2-Token. Deshalb können AAL2-geschützte Routen anschließend weiter 403 antworten, während andere App-/RLS-Zugriffe mit AAL1 möglich bleiben. Der Recovery-Pfad ist technisch nicht mit der Assurance-Stufe der übrigen MFA-Prüfungen konsistent.
6. `user_metadata.two_factor_enabled` und `has_recovery_codes` werden clientseitig gesetzt. Sie sind Status-/UI-Hinweise, kein Beweis für einen verifizierten Supabase-Faktor oder erhöhtes Sitzungsniveau.

## Zielverhalten

- Privilegierte Rollen werden aus vertrauenswürdigen Daten ermittelt: Platform Admin aus serverseitiger Allowlist; Workspace-Rollen aus `workspace_members`.
- Ein privilegiertes Konto darf geschützte App-Daten erst nutzen, wenn ein echter, verifizierter Faktor vorhanden und die aktuelle Sitzung AAL2 ist.
- Für Workspace-Owner, Admins, Sales Manager und Platform Admins gelten dieselben MFA-Regeln in UI, Route Handlern, PostgreSQL-RLS, RPCs und Storage-Policies. `sales_manager` zählt wegen Einladungs-/Mitgliederverwaltung und Workspace-Datenzugriff als privilegierte Rolle. Client-Redirects verbessern nur den Ablauf; die Durchsetzung bleibt server-/datenbankseitig.
- Unprivilegierte Mitglieder behalten ihre bisherige MFA-Policy, bis eine separate Produktentscheidung mehr Rollen verpflichtend einbezieht.
- Recovery-Codes dürfen den Datenzugriff nicht stillschweigend mit AAL1 freigeben. Der Recovery-Ablauf muss den verlorenen Faktor sicher ersetzen und AAL2 wiederherstellen, bevor normale privilegierte Nutzung möglich ist.

## Vorgeschlagene Umsetzung in Abhängigkeitsschritten

### A. Bestands- und Rollenmodell festlegen

1. Platform-Admin-Allowlist, alle Workspace-Rollen und Rollenwechselpfade inventarisieren; Zielmenge der verpflichtenden Rollen explizit festlegen.
2. Prüfen, wie der aktuelle Supabase-Auth-JWT `aal`, `session_id` und Benutzeridentität liefert und wie lange erhöhte Sessions gelten. Nur vom Supabase Auth verifizierte Claims verwenden.
3. Ein eng begrenztes, `SECURITY DEFINER`-geschütztes Status-RPC entwerfen, das nur für `auth.uid()` mitteilt, ob eine MFA-Einschreibung erforderlich ist. Keine fremden Workspace-Mitgliedschaften oder Rollen offenlegen. Funktion fest an `search_path` binden und `PUBLIC`/`anon`-Ausführung widerrufen.

### B. Enrollment und Login ohne Aussperrung

1. Privilegierte bestehende Nutzer nach erfolgreichem Primärlogin in einen eingeschränkten MFA-Einschreibungsbereich führen. Bis zur Verifizierung sind CRM-Daten, Exporte, Integrationen, KI, Admin und Workspace-Mutationen serverseitig gesperrt.
2. Zulässige AAL1-Ausnahmen eng halten: Session-/Rollenstatus lesen, TOTP-Faktor enrollen/challengen/verifizieren, Recovery-Codes nach verifizierter Einschreibung erstellen sowie abmelden. Onboarding- und Passwort-Wiederherstellungsablauf separat prüfen.
3. Erst nach Supabase `challengeAndVerify` und nachgelesenem `currentLevel === "aal2"` die normale App freigeben. Pending-/unverified-Faktoren sowie ein reines Metadata-Flag erfüllen die Pflicht nicht.
4. Sicherstellen, dass faktorloser OAuth-, Magic-Link-, bestehender und neuer Nutzer nicht über Auth-Callback, Workspace-Auswahl, Server Component, API oder direkten Supabase-Client an dem Gate vorbeikommt.

### C. Recovery neu ordnen

1. Recovery-Code weiter einmalig und rate-limited serverseitig verbrauchen; Hash und Verbrauch bleiben atomar.
2. Ein gültiger Code dient ausschließlich zur kontrollierten Faktorwiederherstellung. Danach muss ein neuer TOTP-Faktor enrolled und verifiziert werden, bevor Datenzugriff freigegeben wird.
3. Festlegen, wie alte/verlorene Faktoren nach Recovery sicher entfernt werden. Falls Supabase dafür privilegierte Auth-Admin-Operationen erfordert, darf der Server-Role-Key nur in einem eng begrenzten serverseitigen Pfad benutzt werden: Identität aus verifiziertem JWT, einmaliger Recovery-Nachweis, Rate-Limit, Audit, sofortiger Widerruf des Recovery-Nachweises und keine vom Client übergebbare User-ID.
4. Kein app-eigener AAL2-Ersatz-Claim und keine dauerhaft wiederverwendbare Recovery-Ausnahme. Falls eine kurze Recovery-Session technisch unvermeidlich ist, muss sie auf Faktorersatz beschränkt und an Supabase-Session-ID, Nutzer, Ablaufzeit und einmalige Nutzung gebunden sein.
5. Password-Reset, Recovery-Code und MFA-Faktorverlust als getrennte Zustandsübergänge modellieren. Ein Recovery-Code darf allein weder Passwort-Reset ohne zusätzliche Verifikation noch allgemeine CRM-Nutzung erlauben.

### D. Direkte Datenzugriffe und API-Gates

1. Datenbankseitigen Helper für privilegierte MFA-Session entwerfen. Er darf Rolle nur für `auth.uid()` bestimmen, `aal` aus dem aktuellen verifizierten JWT beziehen und bei Query-/Fehlerfällen geschlossen entscheiden.
2. Alle Tabellen-, RPC- und Storage-Policies darauf prüfen, ob sie `is_workspace_member`, `is_workspace_manager`, `can_write_workspace` oder eigene Mitgliedschaftsprüfungen nutzen. Ein zentraler Helper allein reicht nicht, wenn Policies ihn umgehen.
3. Für Owner/Admin Zugriffe auf Workspace-Daten und privilegierte Mutationen AAL2 verlangen; angemessene AAL1-Ausnahmen für MFA-Setup, Recovery und Session-Ende explizit separat lassen. Platform-Admin- und Service-Role-Pfade separat absichern.
4. Gemeinsame API-Authorization-Helper für AAL2 verwenden und jede Route/Methode prüfen. Bei Mismatch 401/403 ohne sensible Details; keine Weiterleitung als API-Sicherheitskontrolle.
5. Prüfen, welche Abfragen nach AAL-Erhöhung JWT-Claims erneuern müssen und ob bereits ausgestellte AAL1-Tokens weiter durch Policies abgewiesen werden.

### E. Datenmigration, Rollout und Nachweis

1. Migration zunächst lokal anwenden; Policies und Grants aus Katalogen gegen alle workspace-scoped Tabellen/RPCs/Storage-Policies vergleichen. Bestehende Nutzerzustände nicht aus Metadata ableiten.
2. Negativmatrix: Owner/Admin AAL1 verweigert, Owner/Admin AAL2 erlaubt, Member/Viewer bisherige Grenzen, fremder Workspace verweigert, direkte REST-/Storage-/RPC-Aufrufe ebenso verweigert, Service-Role-Jobs weiter funktionsfähig, MFA-Setup/Recovery-Ausnahme eng begrenzt.
3. Recovery-Matrix: gültiger Code einmal akzeptiert, Wiederverwendung/anderer Nutzer/andere Session/abgelaufener Recovery-Nachweis verweigert; verlorener Faktor wird widerrufen/ersetzt; weder Passwort-Reset noch Datenzugriff vor erfolgreicher Neueinschreibung.
4. Deployment-Reihenfolge: Backout-fähige Datenbankmigration und serverseitige Guards vor verpflichtendem UI-Gate vorbereiten; vorhandene privilegierte Nutzer mit kontrolliertem Wartungs-/Pilotfenster einschreiben; erst nach verifizierter AAL2-Abnahme produktive Freigabe. Kein stiller Soft-Fail.
5. Go-live-Belege: Migration-ID, Schema-/Policy-Katalog, CI-Läufe, API-/RLS-/Storage-Negativmatrix, Browser-Smokes mit synthetischen Nutzern, Recovery-Protokoll, Rollen-/Faktorstatus ohne Geheimnisse sowie benannte Freigabe in der Release-Matrix.

## Freigabe- und Umsetzungsgrenzen

- Zehn gezielte Datenbankmigrationen wurden direkt lokal angewandt und katalogverifiziert: `20261130100000` bis `20261130150000` härten Legacy-Grants, Admin-Mutationen, Workspace-Helfer und Storage; `20261130160000` ergänzt service-role-only Recovery-Auditereignisse; `20261130170000` ergänzt das atomare Stripe-Checkout-Upsert; `20261130180000` bindet provisionierte Plattformadmins an AAL2 in RLS; `20261130190000` ergänzt für Stripe-Events mit gleichem Zeitstempel einen stabilen Event-ID-Tie-Breaker. Lokale transaktionale und HTTP-Integrationstests für AAL1/AAL2, konkurrierende Recovery-Code-Einlösung, Recovery/Audit/Replay und Stripe-Reihenfolge bestanden. Synthetische Daten wurden zurückgerollt bzw. bereinigt; Produktionssystem blieb unverändert. Die DB-Baseline besitzt weiterhin keine `supabase_migrations.schema_migrations`-Historie und enthält keine provisionierten Produktions-Admin-IDs.
- Der aktuelle MFA-Flow enthält nun `/api/me/security-status`, eine separate `/mfa-setup`-Seite für TOTP-Enrollment/Challenge, einen Recovery-Code-Faktorersatz mit explizitem Supabase-Admin-`signOut(accessToken, 'global')` und einen AuthGuard-Redirect für privilegierte AAL1-Konten. Recovery-Codes neu generieren erfordert AAL2. Der lokale HTTP-Test bestätigt, dass ein altes AAL2-Token nach Recovery keine neuen Recovery-Codes generieren kann; paralleler Verbrauch, Audit ohne Geheimnisse und Replay-Ablehnung bestehen ebenfalls. Offen bleiben weitere Recovery-/Bypass-Negativtests, Admin-/Service-Role-Routeabgleich, die Workspace-lose Eigendatenfläche, produktiver Katalog/Provider und Releaseabnahme.
- Die Migration `20261130160000_add_service_only_security_events.sql` und der Recovery-Pfad schreiben MFA-Recovery-Start, erfolgreichen Reset und Resetfehler in eine workspace-unabhängige Tabelle, die nur dem Service Role zugänglich ist. Migration und erfolgreiche Start-/Abschlussereignisse wurden lokal katalog- und HTTP-getestet; Fehlerfall und Produktion bleiben offen.
- Migration `20261130180000_gate_platform_admin_rls_with_aal2.sql` wurde lokal angewandt und katalogverifiziert. Sie ergänzt eine service-role-only Plattformadmin-ID-Tabelle und verlangt für eingetragene Platform-Admins AAL2 in allen drei allgemeinen Workspace-RLS-Helfern. Die Tabelle ist leer; sichere Provisionierung passend zur Anwendungs-Allowlist sowie direkte Laufzeit-Negativtests fehlen.
- `/api/me/security-status` wurde als eng begrenzter, rate-limitierter, nicht cachebarer Selbststatus-Endpunkt ergänzt und an `AuthGuard`/Enrollment angeschlossen. `/mfa-setup` bietet TOTP-Einschreibung und Challenge; Datenzugriff bleibt bis zu verifiziertem Faktor plus AAL2 gesperrt. Recovery verbraucht einen Einmalcode, löscht Faktoren serverseitig und erzwingt Neuanmeldung und neue Einschreibung. Scheitert der Admin-Faktorreset nach Codeverbrauch, ist der Code trotzdem verbraucht; die UI weist auf einen weiteren Code oder Support hin. Recovery-Code-Neugenerierung erfordert AAL2. Laufzeit-/Negativtests, Admin-/Service-Role-Review und Produktionsabnahme bleiben offen.
- Kontrolle 01.01 schließt `sales_manager` als privilegierte Rolle ein: Security-Status und Standard-API-Guard verlangen MFA; Migration `20261206100000_require_aal2_for_sales_managers.sql` verlangt eine verifizierte, aktive AAL2-Sitzung in Workspace-RLS-Helfern. Contracts bestehen 8/8, TypeScript und gezieltes ESLint bestanden. Die SQL-Negativmatrix (AAL1 nur eigene Mitgliedschaft, keine CRM-Daten/Schreibrechte; aktive AAL2 erlaubt Lese-/Schreibzugriff) besteht 21/21 auf der isolierten lokalen DB. Die lokale MFA-HTTP-Suite besteht 5/5 für Workspace-MFA-Status, Recovery-Code-Generierung, Faktorreset/Sitzungswiderruf, parallelen Einmalverbrauch und Replay-Ablehnung. Der Platform-Admin-HTTP-Nachweis besteht ebenfalls: bestätigte allowlist-Adresse wird zu MFA gezwungen, AAL1 wird abgewiesen, verifiziertes AAL2 darf die Adminroute nutzen. Der isolierte Stack wurde nach PostgreSQL-Recovery neu verbunden; der finale Test war erfolgreich. Synthetischer Nutzer und Faktor wurden entfernt und der normale Devserver wieder gestartet. Die Migration ist nicht in Production angewandt.
- Eine globale verpflichtende Sperre wird nicht isoliert ergänzt, bevor die Enrollment-/Recovery-Ausnahmen und alle direkten Datenpfade in einer Negativmatrix zusammen geprüft sind.
- Für Produktiv-Rollout erforderlich: funktionsfähige zweite Vertrauensperson/Notfallzugang, getesteter Recovery-Ablauf und vorab geprüfte Rückfallmöglichkeit. Recovery darf keine MFA-Bypass-Adminfunktion erzeugen.
- Zugehörige Kontrolle: [`security-control-register.md`](./security-control-register.md) 01.01, 03.15, 04.01–04.02, 12.03–12.05. Release bleibt bis zur vollständigen Durchsetzung und Produktionsabnahme NO-GO.
