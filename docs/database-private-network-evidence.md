# Private Netzpfade zur Production-Datenbank (02.06)

Stand: 2026-12-09.

## Beobachtete Architektur

- Supabase Production läuft auf Free in `eu-central-1`; Vercel Production läuft auf Hobby.
- CloseFlow nutzt Supabase Client Libraries und damit die Data API/Auth-Endpunkte über HTTPS. Der Anwendungscode enthält keinen direkten PostgreSQL-Treiber oder Runtime-Datenbank-Connection-String; siehe [`database-account-separation-evidence.md`](./database-account-separation-evidence.md).
- Ein öffentlich auflösbarer Supabase-DB-Hostname und Shared Pooler bleiben für direkte Betriebswege verfügbar. Die Netzwerkrestriktionen sind laut Live-Dashboard ausgeschaltet; siehe [`database-network-exposure-evidence.md`](./database-network-exposure-evidence.md).
- Für direkte App-zu-Postgres-Verbindungen ist kein PrivateLink, VPC-Peering oder dedizierter privater Egress nachgewiesen.

## Anbietergrenzen (aktuelle Dokumentation)

- [Supabase PrivateLink](https://supabase.com/docs/guides/platform/privatelink) ist nur auf Team-/Enterprise-Tarifen verfügbar und benötigt eine AWS-VPC in derselben Region wie die Supabase-Datenbank. Es transportiert direkte PostgreSQL-5432- und Dedicated-Pooler-6543-Verbindungen, jedoch weder Data API noch Auth, Storage oder Realtime.
- [Vercel Secure Compute](https://vercel.com/kb/guide/hosting-backend-apis) stellt dedizierte private Netzpfade bzw. Peering/VPN für Enterprise-Projekte bereit. Statische Function-Egress-IP-Adressen sind laut [Vercel Egress-Dokumentation](https://vercel.com/i/egress-filtering) Pro-/Enterprise-Funktionen; sie sind IP-Allowlisting, kein PrivateLink.

## Bewertung

Kontrolle 02.06 ist **Offen**. Die aktuelle Anwendung nutzt einen öffentlichen HTTPS-API-Pfad und die Providerkonten enthalten kein nachgewiesenes privates Netzwerk. Supabase PrivateLink allein würde den bestehenden `supabase-js`-Datenpfad nicht privatisieren. Für Erfüllung wären eine bewusste Architekturänderung auf direkte Postgres-Verbindungen innerhalb kompatibler privater Netze oder eine andere private Backend/Data-API-Architektur sowie Tarif-, Kosten-, Verfügbarkeits- und Wiederanlauftests nötig.

Keine Provider-, Produktions-, Netzwerk- oder Tarifänderung wurde vorgenommen.

## Abnahmebedingungen

1. Datenflussdiagramm grenzt HTTPS-Data-API, direkte Postgres-Verwaltung und Backup-/Migrationspfade klar ab.
2. Zielarchitektur und bezahlte Provideranforderungen wurden vom Betreiber freigegeben.
3. Private DNS/Routing, TLS, Failover und erlaubter Zugriff werden in isoliertem Staging getestet.
4. Produktionsumstellung beinhaltet beobachtete positive und negative Verbindungstests sowie einen Rückrollplan.
