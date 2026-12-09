# Netzwerkzugriff auf die Production-Datenbank (02.05)

Stand: 2026-12-09. Dieser Nachweis trennt Netzwerk-Erreichbarkeit von Authentifizierung: ein benötigtes Kennwort/JWT ist Zugriffskontrolle, aber keine Herkunftsnetzbegrenzung.

## Live-Befund

- Supabase `closeflow` war `ACTIVE_HEALTHY`, Region `eu-central-1`, PostgreSQL 17.6.
- Supabase Dashboard → Database Settings → Network restrictions zeigte: **“Your database can be accessed by all IP addresses”**. Es waren keine Netzwerkrestriktionen aktiv. Die Oberfläche bot „Add restriction“ und „Restrict all access“ an.
- Der direkte Datenbankhostname `db.itqzelpofshmzeajvmma.supabase.co` löste öffentlich zu einer IPv6-Adresse auf. Der Shared Pooler `aws-1-eu-central-1.pooler.supabase.com` löste öffentlich zu drei IPv4-Adressen auf.
- Vom Entwicklerrechner waren die Pooler-Ports 5432 (Session) und 6543 (Transaction) per TCP erreichbar. Das ist ein Erreichbarkeitstest aus einem Quellnetz, kein Nachweis erfolgreicher Authentifizierung oder Zugriff auf Daten.
- Die Supabase-Dokumentation bestätigt, dass Netzwerkrestriktionen für direkte und gepoolte Datenbankverbindungswege gelten und bei nicht angewandter Restriktion alle IPs zulässig sind: [Supabase Network Restrictions](https://supabase.com/docs/guides/platform/network-restrictions).

## Bewertung

Kontrolle 02.05 ist **Offen**. Die Production-Datenbank ist auf Netzwerkebene nicht auf eine Quell-IP-Liste begrenzt. Die bestehende Datenbankauthentifizierung bleibt erforderlich, erfüllt aber nicht die Anforderung „keine öffentlich erreichbare Produktionsdatenbank“.

Es wurde keine Restriktion angewandt. Eine pauschale Sperre könnte direkte Migrationen, Dumps/Backups und administrative Pooler-Zugriffe abschneiden. Vor einer sicheren Allowlist müssen sämtliche benötigten Quellnetze (Operatoren, Wartungs-/Backup-Abläufe und etwaige CI-/Deployment-Clients) inventarisiert und auf Stabilität geprüft sein. Die Anwendung nutzt laut Repository Supabase-HTTP-APIs statt eines direkten PostgreSQL-Treibers; deren Betrieb ersetzt keinen Nachweis für die erlaubten direkten DB-Verwaltungspfade.

## Nächste Schritte

1. Datenbankzugriffe und tatsächliche Quellnetze aus Betrieb, Backup und Wartung inventarisieren.
2. Einen getesteten Wiederherstellungs-/Administrationspfad über Supabase Dashboard/SQL Editor festlegen, bevor CIDRs eingeschränkt werden.
3. Engste stabile CIDRs zunächst in einem isolierten Staging-Projekt anwenden und positive wie negative TCP-/DB-Verbindungstests durchführen.
4. Production-Allowlist in einem Wartungsfenster anwenden, direkt danach erlaubte und nicht erlaubte Quellnetze testen und Rückrollpfad bereithalten.

Bis ein vollständiger Egress-/Recovery-Plan vorliegt, keine Production-Netzwerkrestriktion schalten.
