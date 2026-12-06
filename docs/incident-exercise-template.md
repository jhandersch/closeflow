# Incident-Response-Tabletop – Übungsvorlage

**Nur Übung, keine Live-Aktion.** Vor dem Start Teilnehmende, Übungsleitung, Zeitfenster und Kommunikationskanal festlegen. Keine Produktionskonsole öffnen, keine echten Kunden-/Personendaten verwenden, keine Schlüssel ändern und keine externen Meldungen senden.

## Szenario: Verdacht auf offengelegten privilegierten Schlüssel

Ein synthetischer Bericht behauptet, ein Service-Schlüssel sei versehentlich in einem Build-Artefakt sichtbar gewesen. Es gibt noch keinen Nachweis eines Missbrauchs. Das Team erhält Informationen schrittweise: (1) Zeitpunkt und betroffene Commit-ID, (2) unbekannter externer Zugriff, (3) betroffene Storage-/Datenbankberechtigungen noch unklar, (4) ein Kunden-Workspace fragt nach möglichen Datenzugriffen.

Ziel: Commander/Eskalation, Triage nach Vertraulichkeit/Integrität/Verfügbarkeit, Beweissicherung und UTC-Zeitleiste, sichere Secret-Rotation ohne unbedachte Folgeausfälle, Cross-Tenant-Auswirkungsanalyse, Datenschutz-/Kundenkommunikation, Recovery-/Release-Gates und Lessons Learned durchspielen.

## Organisatorische Felder

| Feld | Eintrag |
|---|---|
| Übungs-ID / Datum / Dauer | Ausfüllen |
| Übungsleitung / Protokollführung | Ausfüllen |
| Teilnehmende und Rolle | Ausfüllen; keine Zugangsdaten eintragen |
| Beobachter / unabhängige Auswertung | Ausfüllen |
| Szenario-Version / Übungsgrenzen bestätigt | Ausfüllen |

## Zeitleiste und Entscheidungen

| Übungszeit UTC | Eingespielte Information | Entscheidung / Begründung | Verantwortlich | Zeit bis Entscheidung | Offene Frage |
|---|---|---|---|---|---|
| T+00 | Erstmeldung; Schlüssel-Leak behauptet, Quelle unbekannt | Schweregrad, Commander und Protokoll festlegen | — | — | — |
| T+15 | Commit-/Artefaktbezug; tatsächliche Nutzung unklar | Quell-/Providerbelege sichern; Scope eingrenzen; keine Beweismittel überschreiben | — | — | — |
| T+30 | Privilegien/ betroffene Tenants unklar | Eindämmung der laufenden Zugangsmöglichkeiten inkl. Cron/Webhook prüfen | — | — | — |
| T+45 | Kunden fragt nach Auswirkung | Controller-/Processor-Rolle, Kontaktweg, Statusmeldung und Freigabe bestimmen | — | — | — |
| T+60 | Rotation könnte verbundene Dienste unterbrechen | Abhängigkeiten, Reihenfolge, Tests, Widerruf und Rollback planen | — | — | — |
| T+90 | Technische Prüfung findet keinen oder einen begrenzten Missbrauchshinweis | Abschluss-/Fortsetzungsentscheidung, Meldepflichtbewertung und nächste Updates | — | — | — |

## Abnahmekriterien der Übung

- Commander/Vertretungsweg und Eskalation sind auffindbar; nicht erreichbare Kontakte werden als konkrete Lücke erfasst.
- Tatsachen, Annahmen und unbekannte Auswirkungen bleiben getrennt; Severity und Neubewertung sind nachvollziehbar.
- Beweis-ID, UTC-Zeitquelle, Export/Hash, Zugriff und Übergaben können anhand des Incident-Plans dokumentiert werden.
- Teams berücksichtigen, dass Wartungsmodus Cron/Health/Stripe-Webhook nicht automatisch stoppt; betroffene Pfade werden explizit geprüft.
- Secret-Rotation umfasst abhängige Integrationen, Ersatz, Prüfung, Widerruf und Monitoring; kein echter Schlüssel wird in der Übung angezeigt.
- Datenschutzmeldung und Kundenkommunikation haben benannte Freigabewege, Fristen und Empfänger oder werden als offen protokolliert.
- Wiederanlauf benötigt passende Release-/RLS-/Monitoring-Prüfung; Deployment-Rollback wird nicht mit Datenbank-Restore verwechselt.

## Ergebnis und Maßnahmen

| Finding-ID | Lücke / beobachteter Effekt | Schwere | Korrekturmaßnahme | Owner | Termin | Retest / Status |
|---|---|---|---|---|---|---|
| Noch keine Übung durchgeführt | Dieses Feld erst nach der tatsächlichen Übung ausfüllen | — | — | — | — | Vorlage allein ist kein Übungsnachweis |

Abschluss: Moderation und unabhängige Prüfung bestätigen Datum, Teilnehmende, Findings, offene Restrisiken und nächste Übung. Bericht zugriffsbeschränkt ablegen; keine echten Schlüssel, Rohlogs oder unnötigen personenbezogenen Daten anhängen.
