# Lehrwerk – Anleitung

## Was die Website kann

| Seite | Für wen | Was passiert |
|---|---|---|
| `index.html` | Lehrbetriebe | Startseite: Problem, Lösung, Ablauf, Pilot, FAQ, Kontakt |
| `termin.html` | Lehrbetriebe | Gespräch buchen: Format wählen, freien Termin wählen, fertig |
| `check.html` | Lehrbetriebe | Lehrstellen-Check: 12 Fragen in 4 Bereichen, Punktzahl 0–100, Massnahmenplan, Ergebnis per Mail |
| `start.html` | Neue Pilotkunden | Start-Fragebogen (Link kommt automatisch per Mail) |
| `pilot.html` | Lehrbetriebe | Pilotprogramm: 3 Plätze, Setup + 3 Monate gratis (Wert CHF 1'760), Anfrageformular. Link für Social Media, E-Mails und Anrufe |
| `faq.html` | Lehrbetriebe | Häufige Fragen (nur über das Seitenmenü ☰ erreichbar) |
| `beispiele.html` | Lehrbetriebe | Übersicht der Beispiel-Lehrstellenseiten (eine fertig, weitere «in Vorbereitung») |
| `beispiel-betrieb.html` | Jugendliche | Vorlage für Kunden-Lehrstellenseiten: Schnuppern, Kurzbewerbung, WhatsApp |
| `datenschutz.html`, `impressum.html` | alle | Vorlagen, Platzhalter ausfüllen |

## Was automatisch läuft

```
Betrieb bucht Termin auf termin.html
  → Termin im Google Kalender, mit Google-Meet-Link
  → Einladung + Bestätigungsmail an den Betrieb
  → Mail an Silvan ODER Jan (abwechselnd verteilt)
  → Zeile im Google Sheet «Gespraeche»
24 h vorher   → Erinnerungsmail
3 h danach    → Danke-Mail mit Frage nach Pilot + Bitte um Empfehlung
IHR: im Sheet «Ergebnis» = Pilot wählen (1 Klick)
  → Mail mit Link zum Start-Fragebogen
Betrieb füllt start.html aus
  → Kunde im Sheet «Kunden»
  → Google-Drive-Ordner (Fotos / Videos / Logo), mit dem Betrieb geteilt
  → Willkommensmail mit Zeitplan
  → Checkliste an euch
Jugendliche bewirbt sich auf der Kundenseite
  → Bewerbung sofort per Mail an den Betrieb («ruft innert 48 h an»)
  → Bestätigung an die Jugendliche
  → Tag vor dem Schnuppern: Erinnerung an beide
Jeden 1. des Monats → Bericht an jeden aktiven Kunden (Bewerbungen, Schnupper, Trend)
Lehrstellen-Check   → Ergebnis per Mail; bei tiefer Punktzahl «🔥 Heisser Kontakt» an euch
Kontaktformular     → Bestätigung an den Betrieb + Mail an euch
```

**Optional (standardmässig aus): Akquise.** Ihr tragt Betriebe im Tab «Outreach» ein und setzt
«Status» auf `bereit`. Das Script schickt eure Vorlage 2 (werktags, max. 5 pro Stunde), merkt,
wer antwortet, und fasst nach 5 Tagen ohne Antwort mit Vorlage 3 nach.
Einschalten: in `Code.gs` `OUTREACH_AKTIV: true`. Persönliche Nachrichten über Kontakte
(Vorlage 1) wirken aber besser – schickt die weiter von Hand.

## Was ihr selbst machen müsst (und nicht automatisieren solltet)

- **Die Gespräche führen.** Sie sind laut eurem Plan zum Lernen da – das kann keine Maschine.
- **Nach dem Gespräch 3 Felder im Sheet ausfüllen:** Grösstes Problem, Heute bezahlt, Ergebnis.
  Das sind gleichzeitig eure Interview-Notizen für die Go/No-Go-Auswertung.
- **Drehen und die Kundenseite bauen.** Für jeden Kunden `beispiel-betrieb.html` kopieren,
  Texte anpassen und `data-kunde="..."` auf die Kunden-ID aus dem Sheet setzen.
- **Auf Antworten reagieren**, die in eurem Gmail landen.

## Einrichtung (ca. 20 Minuten, einmalig)

Ihr braucht ein Google-Konto, am besten ein eigenes für Lehrwerk.

1. **Google Sheet anlegen:** sheets.new → Name «Lehrwerk Büro».
2. **Script einfügen:** Im Sheet *Erweiterungen → Apps Script*. Den Inhalt von
   `automation/Code.gs` in die Datei `Code.gs` kopieren.
3. **Manifest:** *Projekteinstellungen* (Zahnrad) → «appsscript.json im Editor anzeigen» anhaken.
   Inhalt von `automation/appsscript.json` hineinkopieren. (Das aktiviert den Kalender-Dienst für Meet-Links.)
4. **Einstellungen anpassen:** Oben in `Code.gs` bei `CONFIG`: Website-URL, eure Namen und E-Mails,
   Gesprächszeiten.
5. **setup ausführen:** Oben die Funktion `setup` wählen → *Ausführen* → Zugriff erlauben.
   (Google warnt «App nicht überprüft» → *Erweitert* → *Weiter*. Das ist normal bei eigenen Scripts.)
   Danach sind alle Tabs und Zeitpläne da.
6. **Als Web-App bereitstellen:** *Bereitstellen → Neue Bereitstellung → Web-App*.
   «Ausführen als: Ich», «Zugriff: Jeder». URL kopieren.
7. **Website verbinden:** In `script.js` ganz oben `SCRIPT_URL: "…"` eintragen.
   Ab jetzt ist der Demo-Modus aus.
8. **Testen:** Einen Termin mit eurer eigenen E-Mail buchen. Es sollten Kalendereintrag,
   Bestätigung und Team-Mail ankommen.

> Nach Änderungen an `Code.gs`: *Bereitstellen → Bereitstellungen verwalten → Bearbeiten →
> Neue Version*. Die URL bleibt gleich.

## Website online stellen (gratis)

Zum Beispiel mit **Netlify Drop** (app.netlify.com/drop): den Ordner `lehrstellen-website`
hineinziehen, fertig. Oder **GitHub Pages**. Eigene Domain (z.B. lehrwerk.ch) kostet ca. CHF 15 pro Jahr.
Ordner `automation` und `tools` müssen nicht mit hochgeladen werden.

## Pilotplätze aktualisieren

Sobald ihr einen Pilotplatz vergebt, in `script.js` oben bei `CONFIG` die Zahl `PILOT_VERGEBEN` um eins erhöhen. Startseite und `pilot.html` zeigen dann automatisch, wie viele Plätze noch frei sind. Sind alle vergeben, erscheint ein Hinweis auf die Warteliste.

## Lokal anschauen

```powershell
powershell -ExecutionPolicy Bypass -File lehrstellen-website/tools/serve.ps1 -Root lehrstellen-website
```

Dann http://localhost:8080 öffnen.

## Grenzen

- Gmail erlaubt mit einem normalen Google-Konto ca. 100 Mails pro Tag – für den Start mehr als genug.
- Das Script prüft alle 60 Minuten, Erinnerungen kommen also ±1 Stunde genau.
- Platzhalter vor dem Livegang ersetzen: Name «Lehrwerk», E-Mails, WhatsApp-Nummer, Impressum, Datenschutz.
