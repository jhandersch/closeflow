# CloseFlow – zentrale Roadmap der offenen Sicherheitsarbeiten

Stand: 2026-12-11. Diese Roadmap bündelt die noch offenen Entscheidungen, Umsetzungen, Tests und externen Abnahmen bis zum Release. Sie ist ein Navigations- und Ausführungsindex, keine Zertifizierung oder Releasefreigabe.

## Verbindliche Statusquellen

- Das [Sicherheitskontrollregister](./security-control-register.md) ist die Statusquelle für alle 182 projektspezifischen Kontrollen. Es enthält pro ID den konkreten Befund, vorhandene Evidenz und die noch erforderliche Aktion.
- Die [ASVS-5.0.0-Level-2-CSV](./asvs-5-l2-requirements.csv) ist die Anforderungsquelle für die 253 kumulativen Level-1/Level-2-Anforderungen. Die jeweiligen Kapitelberichte und der [ASVS-Crosswalk](./asvs-5-l2-crosswalk.md) halten Evidenz und Restmängel fest.
- Der [Releaseplan](./security-release-plan.md) definiert Abhängigkeiten, Reihenfolge und NO-GO-Gates. Die [Release-Akzeptanzmatrix](./release-acceptance-matrix.md) ist für die abschließende Abnahme auszufüllen.
- [`security-audit-progress.md`](./security-audit-progress.md) ist der datierte Arbeitsverlauf, nicht die Statusquelle.

Wenn sich Angaben widersprechen, gelten Register/CSV für den Status und das jeweilige verlinkte Evidenzdokument für Details. Jede Statusänderung braucht einen aktuellen, reproduzierbaren Nachweis und wird in diesen Quellen nachvollziehbar aktualisiert.

## Gesamtstand

| Inventar | Gesamt | Erfüllt | Teilweise | Offen | N/A | Ungeprüft |
|---|---:|---:|---:|---:|---:|---:|
| Projektkontrollen | 182 | 1 | 154 | 26 | 1 | 0 |
| OWASP ASVS 5.0.0 Level 1/2 | 253 | – | 185 | 16 | 52 | 0 |

Die Projektkontrollen sind einzeln mit stabilen IDs inventarisiert. Bei den 154 **Teilweise**-Kontrollen sind die konkreten Restbelege und nächsten Schritte im jeweiligen Registereintrag festgehalten; sie gelten nicht als abgeschlossen. Die 253 ASVS-Anforderungen sind zu 100 % bewertet, aber die Bewertung ist keine 100-prozentige Erfüllung und kein Zertifikat.

**Releaseentscheidung: NO-GO.** Kein Produktions-Go, solange ein P0-Blocker, eine ungeklärte kritische/hohe Sicherheitslücke oder ein vorgeschriebener Nachweis offen ist. Der Wartungsmodus darf erst nach dokumentierter Abnahme, formalem GO und erfolgreicher Zielumgebungsprüfung aufgehoben werden.

## Umsetzungsreihenfolge bis Release

| Reihenfolge | Arbeitspaket | Abschlussbedingung |
|---|---|---|
| 1 – sichere Ausführungsbasis | Lokale reproduzierbare Tests und unabhängiges Staging herstellen; verfügbare, getestete Sicherung und Rollback-/Abbruchplan vor Änderungen nachweisen. | Alle vorgesehenen Migrationen sequenziell im isolierten Zielsystem getestet; App-/DB-Kompatibilität, MFA-Enrollment und Backup-/Restore-Pfad belegt. Produktionsänderungen erst im freigegebenen Change-Fenster. |
| 2 – Anwendung, Authentifizierung und Datenschutzpfade | Offene ASVS-API-/Datei-/Auth-/Session-/Datenschutzkontrollen sowie partielle RLS-, Rollen-, Token- und Endpunktprüfungen schließen. | Vollständige aktuelle Rollen-, Routen-, Objekt-, Feld-, RPC- und Storage-Negativmatrix; Fehlerfälle und Callback-/Tokenpfade getestet; kein kritischer/hoher offener Befund. |
| 3 – Netzwerk, Provider und Wiederherstellung | Netzwerk-/WAF-/DNS-/Audit-Logging-Entscheidungen; Backup, Storage-Sicherung, RPO/RTO und Restore; Providerkonfiguration und Alarmierung. | Kosten und Architektur freigegeben; relevante Konfigurationen belegt; vollständige verschlüsselte unabhängige Sicherung wiederhergestellt; Alarme zugestellt und Runbooks getestet. |
| 4 – Organisation und Recht | Betreiberangaben, Rechtsgrundlagen, Datenschutztexte, AVVs, Transfers, Verantwortliche, Vertraulichkeit und Incident-Übung. | Tatsächlicher Rechtsträger und Dienste-/Datenflussinventar festgelegt; zuständige Rechts-/Datenschutzprüfung und benannte Operatoren; Vereinbarungen und Übungsprotokoll abgelegt. |
| 5 – Lieferkette und unabhängige Prüfung | Review-/Deployschutz, Produktionschecks, DAST/Pentest, Befundbehebung und Nachtests. | Erforderliche CI-/Branch-/Promotion-Gates aktiv und geprüft; unabhängiger Bericht mit Scope und keine ungelösten kritischen/hohen Findings; Signatur-/Verifikationspfad für das Release belegt. |
| 6 – formale Abnahme und Rollout | Vollständige Akzeptanzmatrix, Zielumgebungs-Smokes, Releasebericht, Rollbackbereitschaft und 24–48-Stunden-Beobachtung. | Benannte Security-, Betriebs-/Datenschutz- und Releaseverantwortliche erteilen datiertes GO; Monitoring, Cron, Auth, DB, E-Mail, Restore-/Incident-Kontakte funktionieren. |

### Abhängigkeiten, die vor Ausführung geklärt werden müssen

- **Kostenentscheidung erforderlich:** Supabase Free stellt laut dokumentiertem Befund keine automatischen Datenbankbackups/PITR bereit. PITR ist kostenpflichtig (für sieben Tage wurden in den geprüften Providerangaben etwa USD 100/Monat dokumentiert) und nicht durch einen Spend Cap abgedeckt. Alternativ braucht es einen gleichwertigen automatisierten Off-site-Export mit vollständigem Restorebeleg. Keine Tarif-/Add-on-Buchung ohne Kostenfreigabe.
- **Externe Operatoraktion:** Stabile Verwaltungs-/CI-Egress-IPs für Datenbank-Allowlisting ermitteln, ohne den Zugang auszusperren; ggf. Supabase/Vercel-Tarif- und Private-Network-Optionen entscheiden.
- **Laufzeit/Umgebung:** Docker Engine und lokale Supabase-Testumgebung müssen für reproduzierbare lokale Migration-/Restore-Tests laufen. Produktionsmigrationen sind ein eigener, späterer Change mit Wartungs-/Abbruchplan und Postchecks.
- **Aktueller Fokus 02.03:** Supabase live hat 54 Migrationen; im Branch liegen 73 Dateien, von denen 19 noch nicht angewandt sind. Der Live-Abgleich zeigt 23 für `authenticated` ausführbare `SECURITY DEFINER`-RPCs, darunter sieben ungenutzte Legacy-RPCs, deren Entzug in noch nicht angewandten Migrationen liegt. Transaktionale Live-Tests bestätigten, dass deren Entzug und der `search_path`-Fix erwartungsgemäß wirken; alle Änderungen wurden zurückgerollt. Neun RLS-Tabellen ohne Policy und deaktivierter Leaked-Password-Schutz bleiben zu bearbeiten. Für sechs Tabellen ohne Policy sind unter beiden Rollen `anon`/`authenticated` live 0 sichtbare Zeilen nachgewiesen; HTTP-/PostgREST-Tests und die restlichen RPC-/Rollenprüfungen stehen aus. Keine dauerhafte Live-Migration vor isoliertem Migrationstest, RPC-/Aufruferanalyse und verifiziertem Rollback. Der datierte Arbeitsnachweis und die genaue 19er-Migrationsliste stehen in [`security-audit-progress.md`](./security-audit-progress.md#control-0203-live-rls-negative).
- **Schutzmedium:** Backupziel muss NTFS oder ReFS mit verifizierten ACLs und geeigneter Geräteverschlüsselung verwenden. Vorhandene Sticks/Laufwerke und deren Wiederherstellbarkeit, Trennung und Aufbewahrung müssen im Betreiberverfahren geprüft werden.
- **Unternehmen/Recht:** Echte Betreiber-/Firmendaten, Verantwortlichkeiten, Rechtsgrundlagen, Aufbewahrung/Löschung, Datenschutztext, AVVs und Transfermechanismen können erst mit tatsächlichen Geschäftsdaten und zuständiger Rechts-/Datenschutzprüfung freigegeben werden.
- **Dienste/Plan:** Tarifverfügbarkeit und Kosten für WAF, DNSSEC, Malware-Scanning, zentrale Audit-Logs und unabhängige Loganalyse vor Aktivierung prüfen; Log- und Alarmziele, Retention und Zugriffsrechte festlegen.
- **Unabhängige Prüfung:** Externen Pentest mit schriftlichem Scope/Termin beauftragen; kritische/hohe Befunde beheben und unabhängig nachtesten.
- **Menschliche Freigabe:** Verantwortliche, Vertretung/Notfallkontakt sowie ggf. zweite Reviewerperson und formelle Risikoakzeptanz benennen. Eine erfolgreiche CI ersetzt diese Entscheidungen nicht.

## 26 offene Projektkontrollen

Status und Evidenz unten sind im [Kontrollregister](./security-control-register.md) ausführlich dokumentiert. Die Akzeptanzbedingungen konkretisieren den erforderlichen Abschlussnachweis.

| ID | Kontrolle | Noch erforderliche Umsetzung / Abnahme |
|---|---|---|
| 01.02 | Passkeys oder FIDO2 für Administratoren | Risiko-/Produktentscheidung zu experimentellem Supabase-Passkey-Support treffen; RP-ID und erlaubte Origins festlegen; isolierten Enrollment-, Login-, Recovery- und Negativtest ausführen. Bis dahin den begründeten Status dokumentieren und keine erfolgreiche Providerkonfiguration behaupten. |
| 01.14 | Keine gemeinsam genutzten Admin-Konten | Aktueller Read-only-Abgleich: Supabase 1 Mitglied, Vercel 1 `OWNER`, GitHub keine Organisationsmitgliedschaften; GitHub-Repository-Kollaboratorenliste und MFA-Status nicht vollständig verifiziert. Identitäts-, Rollen-, MFA- und Notfallzugangsinventar für die tatsächlichen GitHub-, Supabase-, Vercel-, Google/Microsoft/Azure-, Resend-, Stripe- und Domainkonten vervollständigen; gemeinsame Konten ausschließen oder genehmigte Ausnahme mit Owner und Ablaufdatum dokumentieren. |
| 02.05 | Keine öffentlich erreichbare Produktionsdatenbank | Verwaltungs-, CI- und Backup-Egress inventarisieren; sichere Allowlist zunächst außerhalb der Produktion validieren; Zugriffs-Negativtest aus nicht erlaubtem Netz und Positivtest der nötigen Operatoren durchführen. Keine Sperre aktivieren, bevor ein getesteter Recovery-Zugang vorliegt. |
| 02.06 | Private Netzwerkverbindungen zur Datenbank | Zielarchitektur für den tatsächlich genutzten Data-API/Auth/Storage-Pfad entscheiden. Supabase PrivateLink allein löst diese Pfade nicht; Tarif-/Kosten- und Vercel-Konnektivität dokumentiert bewerten oder begründete Kompensationsarchitektur freigeben. |
| 02.13 | Automatische Datenbank-Backups | Vollständigen, automatisierten Sicherungspfad für Datenbank/Auth und Storage-Inhalte einrichten; Zeitplan, Verschlüsselung, unabhängiges Ziel, Integritätsprüfung, RPO und Verantwortlichkeit dokumentieren. Einen vollständigen Restore aus einer aktuellen Sicherung ausführen. |
| 03.13 | Keine sensiblen Informationen in URLs | Callback-Redirects und die path-spezifische Next.js-Regel setzen `Cache-Control: no-store` und `Referrer-Policy: no-referrer`. Lokaler HTTP-Smoke ohne Credential: 307 mit beiden Headern; Contract 11/11, TypeScript bestanden. Das entfernt keine Credentials aus der ersten Query-URL. Noch Supabase-OTP/OAuth-Alternativen prüfen und Browser-/Proxy-/CDN-/Provider-Logs auf Credential-Leaks testen; Invite-/Feedback-Tokenlinks einschließen. Bis zum Lognachweis und einer Lösung oder genehmigten Protokollabweichung bleibt der Punkt offen. |
| 05.02 | Netzwerksegmentierung | Datenfluss-/Netzwerkzonen und notwendige Egress-/Ingress-Verbindungen mit Vercel/Supabase-Anbietern abgleichen; realistische Segmentierung/Private-Network-Option umsetzen oder begründete, genehmigte Abweichung samt Kontrollen dokumentieren. |
| 05.03 | Firewall-Regeln nach Least Privilege | Verfügbare Vercel-/Supabase-Regeln, Tarif und Telemetrie bestätigen; Regeln eng formulieren, zunächst im Log-/Preview-Modus prüfen und False Positives bearbeiten. Danach kontrolliert aktivieren und erlaubte/verbotene Pfade testen. |
| 05.06 | WAF | Tarif-/Featurezugriff, Kosten, Regeln und Alarmierung entscheiden; Managed Rules/Custom Rules kontrolliert in Log-/Preview-Phase prüfen, danach aktivieren und Angriffs- und Fehlalarmtests durchführen. Automatische DDoS-Abwehr nicht als WAF-Nachweis werten. |
| 05.08 | DNSSEC, soweit unterstützt und sinnvoll | IONOS-Vertragsoption, Secondary-DNS-Status und Zuständigkeit prüfen; Change-/Rollbackplan erstellen; DS/DNSKEY/RRSIG-Kette nach Aktivierung von mehreren unabhängigen validierenden Resolvern nachweisen. |
| 05.17 | Cloud-Audit-Logs aktivieren | Für tatsächlich genutzte Cloud-/Providerkonten Auditquellen, Retention, Zugriff, Export und Alarmierung inventarisieren; einen echten privilegierten Testvorgang in den Logs verfolgen und manipulationsgeschützten Export sowie Zugriffsbeschränkung belegen. |
| 05.19 | Infrastructure as Code mit Sicherheitsprüfungen | Umfang der zu verwaltenden Vercel-/Supabase-/DNS-Konfiguration festlegen; geeigneten IaC-/Policy-Check-Ansatz wählen oder dokumentierte Driftkontrolle begründen; Konfiguration reproduzierbar anwenden und CI auf Fehlkonfigurationen testen. |
| 06.04 | Code Reviews vor Produktionsdeployments | PR-Pflicht um eine wirksame Review-/Freigaberegel ergänzen oder die zulässige Solo-Review-Ausnahme ausdrücklich genehmigen; Code-Owner/letzte-Push-Regeln und Vercel-Promotion-Verknüpfung passend konfigurieren. Negativtest: ungeprüfter PR darf nicht nach Production. |
| 06.16 | Approval-Gates für Produktionsdeployments | CI/CodeQL-Checks aktuell halten; strikte Branchaktualität, begrenzten Admin-Bypass und erforderliche Vercel-Production-Freigabe festlegen. Versuch mit fehlendem Check, altem Branch und unautorisiertem Promoter muss scheitern. |
| 08.01 | Automatisierte tägliche oder häufigere Backups nach RPO | Anbieter-PITR/Backup oder automatisierten Off-site-Export auswählen und Kosten/Owner/RPO freigeben; tatsächlichen Zeitplan, fehlgeschlagene Läufe/Alarmierung, Verschlüsselung und vollständigen Restore testen. |
| 08.06 | Point-in-Time-Recovery, wenn unterstützt | Kostenpflichtiges Add-on nur nach ausdrücklicher Budgetfreigabe aktivieren und PITR-Zeitfenster im Projekt nachweisen; Wiederherstellung auf definierten Zeitpunkt in isoliertem Ziel messen. Alternativ eine gleichwertige Recovery-Kapazität samt genehmigter Risikoabweichung belegen. |
| 09.02 | Rechtsgrundlage für jede Verarbeitung | Je Zweck, Datenkategorie, Nutzerrolle und Verantwortlicher/Auftragsverarbeiter eine Rechtsgrundlage samt Einwilligungs-/Widerrufsbeleg festlegen; zuständige Rechts-/Datenschutzprüfung ablegen und App-/Textverweise angleichen. |
| 09.06 | Transparente Datenschutzerklärung | Sämtliche Musterangaben durch echte Betreiber-/Kontakt-/Dienstleister-/Transfer-/Frist-/Rechteangaben ersetzen; veröffentlichte Fassung rechtlich prüfen und Rechte-/Auskunfts-/Löschprozess nachweisbar testen. |
| 09.07 | Auftragsverarbeitungsverträge (AVV) | Für alle tatsächlich eingesetzten Anbieter Rollen, aktuelle AVV/DPA, Unterauftragsverarbeiter und Speicherorte prüfen; Verträge abschließen und versioniert ablegen. Nicht benötigte Dienste ausdrücklich aus dem Datenfluss-Scope ausschließen. |
| 09.09 | Prüfung internationaler Datentransfers | Tatsächliche Regionen und Zugriffe aller Anbieter (einschließlich Azure Global Standard, Google, Resend und Logs) nachweisen; Transfermechanismus, Zusatzmaßnahmen und Folgenabschätzung fachlich/rechtlich bewerten und freigeben. Keine EU-Residenz behaupten ohne Beleg. |
| 10.08 | Vertraulichkeitsvereinbarungen | Für Betreiber, Beschäftigte und Auftragnehmer mit vertraulichem Zugriff Anwendbarkeit, Unterzeichnung, Ablage und Offboarding-Verknüpfung nachweisen. |
| 10.14 | Externe unabhängige Sicherheitsprüfung | Unabhängigen Anbieter, schriftlichen Scope (Web, API, Auth, Mandantentrennung, Upload, Integrationen), Testfenster und Bericht beauftragen; kritische/hohe Befunde beheben und unabhängig nachtesten. Gemeinsame Prüfung mit 12.09 koordinieren. |
| 11.03 | Verantwortlichkeiten und Vertretungen festlegen | Namentliche Security-, Betriebs-, Datenschutz- und Releaseverantwortung sowie zweite Vertrauens-/Notfallvertretung mit Erreichbarkeit, Befugnissen und Abwesenheitsregel dokumentieren. |
| 11.10 | Regelmäßige Incident-Response-Übungen | Synthetisches Secret-Leak-Tabletop mit benannten Teilnehmern und Zeitmessung ausführen; Erkennung, Eskalation, Widerruf, Wiederherstellung und Kommunikation protokollieren; Findings beheben und kritische Schritte nachtesten. Wiederholungsrhythmus festlegen. |
| 12.09 | Externe Penetrationstests vor größeren Releases und regelmäßig | Dieselbe unabhängige Testkampagne wie 10.14 kann beide Kontrollen belegen, wenn Scope und Bericht es abdecken. Wiederholungs-/Releaseintervall, Re-Test-Kriterien und Nachtestbericht definieren und freigeben. |
| 12.12 | Dokumentierter Security-Abschlussbericht | Erst nach Abschluss der Gates einen datierten Bericht mit Release-Commit/Artefakt, vollständigen Evidenzlinks, Testresultaten, Pentest/Nachtest, Rest-Risiken und genehmigter Risikoakzeptanz erstellen; alle verantwortlichen Personen zeichnen ab. |

## 16 offene ASVS-Level-1/2-Anforderungen

Die Anforderungstexte, Scope-Entscheidungen und Evidenz stehen in der [CSV](./asvs-5-l2-requirements.csv) und in den verlinkten Kapitelevidenzen.

| ASVS-IDs | Kapitel | Abschlussarbeit |
|---|---|---|
| V4.1.2 | API and Web Service | Nicht-browsergestützte API-Aufrufe über HTTP am Edge/Ingress ablehnen statt zu HTTPS umzuleiten; Negativtest für Redirectfreiheit und vollständige Probe der entsprechenden Endpunkte. |
| V5.4.3 | File Handling | Malware-Erkennung und Quarantänepfad samt EICAR-/Fehlertests einrichten oder eine formelle, begründete und genehmigte Abweichung beschließen. Storage-RLS und serverseitiger Datei-Handler gemeinsam deployen; direkte Storage-Bypass-, Rollen- und Tenant-Negativtests live ausführen. |
| V6.1.2, V6.2.4, V6.2.11, V6.2.12, V6.3.3 | Authentication | Passwortregeln gegen schwache, kontextbezogene und bekannte kompromittierte Passwörter absichern; Providerkonfiguration per API/UI belastbar auslesen; Negativtests sowie MFA-, Recovery-, OAuth- und Rate-Limit-Abnahme mit isolierten Konten durchführen. |
| V7.3.1, V7.3.2, V7.4.1, V7.4.5, V7.5.2 | Session Management | Serverseitigen Inaktivitäts- und absoluten Sitzungstimeout durchsetzen; alte Access-Token-Nutzung nach Logout/Widerruf testen; Admin-Revocation und Nutzeransicht/-widerruf aktiver Sitzungen bereitstellen und nachweisen. |
| V12.2.1 | Secure Communication | Gleichen unverschlüsselten API-Eintrittspunkt wie V4.1.2 behandeln; abschließenden HTTP-Negativtest im Produktionspfad und dokumentierten Transportbeleg erbringen. |
| V14.2.1 | Data Protection | Supabase-Callback-Credentials und alle kurzlebigen Token aus URL, Referrer und Logs entfernen; betroffene Redirects/Callbackvarianten browser- und providerseitig testen. |
| V16.3.2 | Security Logging and Error Handling | Fehlerhafte Autorisierungsversuche vollständig und datensparsam als Security Events erfassen; dauerhaften Pfad, Korrelation, Zugriff, Alarmierung und Retention per Live-Failure-Injection prüfen. |
| V16.4.3 | Security Logging and Error Handling | Unabhängigen Log-Drain/Analyse-Sink auswählen und konfigurieren; Zustellung, Zugriffsbeschränkung, Retention, Alarm und Ausfallverhalten testen. |

## Fortschritts- und Änderungsregel

1. Vor Arbeit an einer Kontrolle Evidenz und Restaktion im Register bzw. ASVS-Kapitel lesen; Abhängigkeiten und nötige externe Operatoren in der Akzeptanzmatrix eintragen.
2. Änderung zuerst reproduzierbar lokal und, wenn produktionsrelevant, in isoliertem Staging testen. Secrets und Kundendaten niemals in Berichte kopieren; Live-Datenprüfungen auf Minimum begrenzen.
3. Nach jedem Arbeitspaket Testkommando, Datum, Ergebnis, Artefakt/Commit und verbleibende Restaktion dokumentieren. Ein grüner Unit-Test ersetzt weder Providerbeleg noch negativen Live-Test.
4. Status erst nach vollständiger Kontrolle und ihrem geforderten Betriebs-/Reviewnachweis auf **Erfüllt** ändern. Ungeklärte Kosten, Unternehmens-/Rechtsfragen, fehlende Kontozugänge und nicht verfügbare externe Anbieter als explizite Abhängigkeit mit Owner führen.
5. Für Release alle P0/P1- und ASVS-Restbefunde, unabhängigen Pentest, Restore-/Incident-Nachweise und formelle GO-Unterschriften in der [Akzeptanzmatrix](./release-acceptance-matrix.md) abnehmen.
