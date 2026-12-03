/**
 * LEHRWERK – Automatisierung
 * ---------------------------------------------------------------
 * Dieses Google Apps Script ist das "Büro" hinter der Website.
 * Es läuft gratis auf eurem Google-Konto und erledigt:
 *
 *  1. Terminbuchung  – freie Zeiten aus dem Kalender anzeigen, Termin
 *                      mit Google-Meet-Link eintragen, Einladung senden
 *  2. E-Mails        – Bestätigung, Erinnerung 24 h vorher, Danke-Mail
 *  3. Pilot-Start    – sobald ihr "Pilot" einträgt: Onboarding-Link,
 *                      Kunden-Ordner in Google Drive, Willkommens-Mail
 *  4. Bewerbungen    – Bewerbungen von Kundenseiten sofort an den
 *                      Betrieb weiterleiten + Antwort an Jugendliche
 *  5. Monatsbericht  – jeden 1. des Monats Kennzahlen an jeden Kunden
 *  6. Akquise        – (optional) Anfrage-Mails + Nachfassen nach 5 Tagen
 *
 * Einrichtung: siehe ANLEITUNG.md – danach einmal setup() ausführen.
 */

// ===================== EINSTELLUNGEN =====================
const CONFIG = {
  FIRMA: "Lehrwerk",
  WEBSITE_URL: "https://lehrwerk.github.io", // ohne / am Ende
  KALENDER_ID: "primary", // "primary" = euer Haupt-Kalender
  TEAM: [
    { name: "Silvan", email: "silvan.weitz@gmail.com" },
    { name: "Jan", email: "silvan.weitz@gmail.com" }, // vorerst auch an Silvans Adresse
  ],
  GESPRAECH_MINUTEN: 20,
  PUFFER_MINUTEN: 10,
  TAGE_IM_VORAUS: 14,
  MIN_VORLAUF_STUNDEN: 20,
  // Zeiten, zu denen Gespräche möglich sind (nach der Schule / Samstag)
  ZEITEN: {
    1: ["16:00", "16:30", "17:00", "17:30"], // Montag
    2: ["16:00", "16:30", "17:00", "17:30"],
    3: ["13:30", "14:00", "14:30", "16:00", "16:30"], // Mittwoch-Nachmittag
    4: ["16:00", "16:30", "17:00", "17:30"],
    5: ["16:00", "16:30", "17:00"],
    6: ["09:00", "09:30", "10:00", "10:30"], // Samstag
  },
  DRIVE_ORDNER_NAME: "Lehrwerk Kunden",
  OUTREACH_AKTIV: false, // erst einschalten, wenn ihr bereit seid!
  OUTREACH_MAX_PRO_LAUF: 5,
  NACHFASSEN_NACH_TAGEN: 5,
};

// Spalten jeder Tabelle (Tabs im Google Sheet)
const TABELLEN = {
  Gespraeche: ["Zeitstempel", "ID", "Termin", "Format", "Name", "Betrieb", "Beruf", "Email", "Telefon",
    "Nachricht", "Zuständig", "Meet-Link", "Status", "Erinnerung gesendet", "Danke gesendet",
    "Grösstes Problem (Zitat)", "Heute bezahlt CHF/Jahr", "Ergebnis", "Onboarding gesendet"],
  Anfragen: ["Zeitstempel", "Name", "Betrieb", "Beruf", "Kontakt", "Nachricht", "Status"],
  Check: ["Zeitstempel", "Name", "Betrieb", "Email", "Punkte", "Stufe", "Antworten"],
  Kunden: ["ID", "Betrieb", "Kontaktperson", "Email", "Telefon", "WhatsApp", "Berufe", "Lehrbeginn",
    "Besonderheiten", "Lernende", "Schnuppertage", "Drehtermin-Wunsch", "Einverständnis",
    "Drive-Ordner", "Status", "Start"],
  Bewerbungen: ["Zeitstempel", "KundeID", "Name", "Alter", "Telefon", "Email", "Schule",
    "Schnuppertermin", "Schnupper-Datum", "An Betrieb gesendet", "Erinnerung gesendet"],
  Outreach: ["Betrieb", "Kontaktperson", "Email", "Beruf", "Ort", "Status", "Erstmail am", "Nachfass am"],
};

// ===================== EINRICHTUNG =====================
/** Einmal von Hand ausführen: legt Tabs und Zeitpläne an. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABELLEN).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(TABELLEN[name]);
      sh.getRange(1, 1, 1, TABELLEN[name].length).setFontWeight("bold").setBackground("#f28c28");
      sh.setFrozenRows(1);
    }
  });
  // Auswahl-Listen, damit ihr nur klicken statt tippen müsst
  dropdown("Gespraeche", "Status", ["gebucht", "stattgefunden", "abgesagt", "nicht erschienen"]);
  dropdown("Gespraeche", "Ergebnis", ["Pilot", "Später", "Kein Interesse"]);
  dropdown("Kunden", "Status", ["onboarding", "aktiv", "pausiert", "beendet"]);
  dropdown("Outreach", "Status", ["bereit", "kontaktiert", "nachgefasst", "geantwortet", "kein Interesse"]);

  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("stuendlich").timeBased().everyHours(1).create();
  ScriptApp.newTrigger("monatsbericht").timeBased().onMonthDay(1).atHour(8).create();
  Logger.log("Fertig! Jetzt: Bereitstellen > Neue Bereitstellung > Web-App.");
}

function dropdown(tab, spalte, werte) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  const col = TABELLEN[tab].indexOf(spalte) + 1;
  const regel = SpreadsheetApp.newDataValidation().requireValueInList(werte, true).build();
  sh.getRange(2, col, 1000, 1).setDataValidation(regel);
}

// ===================== WEB-SCHNITTSTELLE =====================
/** GET: freie Termine liefern */
function doGet(e) {
  try {
    if (e.parameter.action === "slots") return json({ ok: true, slots: freieTermine() });
    return json({ ok: true, info: CONFIG.FIRMA + " Automatisierung läuft." });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

/** POST: alle Formulare der Website landen hier */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.website) return json({ ok: true }); // Spam-Falle (verstecktes Feld)
    Object.keys(d).forEach((k) => { if (typeof d[k] === "string") d[k] = d[k].trim().slice(0, 2000); });
    const handler = { gespraech: neuesGespraech, anfrage: neueAnfrage, check: neuerCheck,
      onboarding: neuesOnboarding, bewerbung: neueBewerbung }[d.type];
    if (!handler) return json({ ok: false, error: "Unbekannter Typ" });
    return json(Object.assign({ ok: true }, handler(d)));
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: "Da ist etwas schiefgelaufen. Bitte versucht es nochmals." });
  }
}

// ===================== 1. TERMINBUCHUNG =====================
function freieTermine() {
  const tz = Session.getScriptTimeZone();
  const jetzt = new Date();
  const ende = new Date(jetzt.getTime() + CONFIG.TAGE_IM_VORAUS * 864e5);
  const belegt = CalendarApp.getCalendarById(kalenderId()).getEvents(jetzt, ende)
    .filter((ev) => !ev.isAllDayEvent())
    .map((ev) => [ev.getStartTime().getTime(), ev.getEndTime().getTime()]);
  const dauer = (CONFIG.GESPRAECH_MINUTEN + CONFIG.PUFFER_MINUTEN) * 6e4;
  const slots = [];
  for (let i = 0; i <= CONFIG.TAGE_IM_VORAUS; i++) {
    const tag = new Date(jetzt.getTime() + i * 864e5);
    const datum = Utilities.formatDate(tag, tz, "yyyy-MM-dd");
    const wochentag = Number(Utilities.formatDate(tag, tz, "u")) % 7; // 1=Mo … 6=Sa, 0=So
    (CONFIG.ZEITEN[wochentag] || []).forEach((zeit) => {
      const start = Utilities.parseDate(datum + " " + zeit, tz, "yyyy-MM-dd HH:mm");
      const s = start.getTime();
      if (s < jetzt.getTime() + CONFIG.MIN_VORLAUF_STUNDEN * 36e5) return;
      if (belegt.some(([a, b]) => s < b && s + dauer > a)) return;
      slots.push(start.toISOString());
    });
  }
  return slots;
}

function neuesGespraech(d) {
  pflicht(d, ["slot", "name", "betrieb", "email"]);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (freieTermine().indexOf(d.slot) === -1) {
      return { ok: false, error: "Dieser Termin ist leider gerade vergeben worden. Bitte wählt einen anderen." };
    }
    const id = "G" + Utilities.formatDate(new Date(), "UTC", "yyMMddHHmmss");
    const person = naechstePerson();
    const start = new Date(d.slot);
    const ende = new Date(start.getTime() + CONFIG.GESPRAECH_MINUTEN * 6e4);
    const formatText = { video: "Video (Google Meet)", telefon: "Telefon", vorort: "Vor Ort bei euch" }[d.format] || "Video";

    const ev = {
      summary: `Kennenlernen ${CONFIG.FIRMA} × ${d.betrieb}`,
      description: `Gespräch mit ${d.name} (${d.betrieb})\nLehrstelle: ${d.beruf || "-"}\nFormat: ${formatText}\n` +
        `Telefon: ${d.telefon || "-"}\nNachricht: ${d.nachricht || "-"}\n\nZuständig: ${person.name}\n` +
        `Leitfaden: Erlebnisse statt Meinungen – «Können Sie ein Beispiel geben?»`,
      start: { dateTime: start.toISOString() },
      end: { dateTime: ende.toISOString() },
      attendees: [{ email: d.email }, { email: person.email }],
      location: d.format === "vorort" ? d.betrieb : "",
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
    };
    if (d.format !== "telefon" && d.format !== "vorort") {
      ev.conferenceData = { createRequest: { requestId: id, conferenceSolutionKey: { type: "hangoutsMeet" } } };
    }
    const created = Calendar.Events.insert(ev, kalenderId(), { conferenceDataVersion: 1, sendUpdates: "all" });
    const meet = created.hangoutLink || "";

    zeileAnhaengen("Gespraeche", {
      Zeitstempel: new Date(), ID: id, Termin: start, Format: formatText, Name: d.name, Betrieb: d.betrieb,
      Beruf: d.beruf, Email: d.email, Telefon: d.telefon, Nachricht: d.nachricht, "Zuständig": person.name,
      "Meet-Link": meet, Status: "gebucht",
    });

    const wann = schoenesDatum(start);
    mail(d.email, `Euer Termin mit ${CONFIG.FIRMA}: ${wann}`, mailHtml(`Wir freuen uns auf euch, ${esc(vorname(d.name))}!`, [
      `Euer Kennenlerngespräch ist gebucht: <b>${wann}</b>, ${CONFIG.GESPRAECH_MINUTEN} Minuten, ${formatText}.`,
      meet ? `Link zum Gespräch: <a href="${meet}">${meet}</a>` :
        d.format === "telefon" ? `${person.name} ruft euch unter ${esc(d.telefon || "eurer Nummer")} an.` :
          `${person.name} kommt bei euch vorbei.`,
      `<b>Zur Vorbereitung</b> (2 Minuten): Denkt an eure letzte Lehrstelle. Wie viele Bewerbungen kamen, und wie viele davon passten?`,
      `Euer Gesprächspartner ist <b>${person.name}</b>. Kein Verkaufsgespräch, versprochen – wir wollen verstehen, wie es bei euch läuft.`,
      `Termin passt nicht mehr? Antwortet einfach auf diese Mail.`,
    ], { text: "Vorab: Lehrstellen-Check machen", href: CONFIG.WEBSITE_URL + "/check.html" }));

    mail(person.email, `📅 Neues Gespräch: ${d.betrieb} – ${wann}`, mailHtml("Neues Gespräch gebucht", [
      `<b>${esc(d.name)}</b> von <b>${esc(d.betrieb)}</b> hat ein Gespräch gebucht.`,
      `Wann: ${wann} · ${formatText}<br>Lehrstelle: ${esc(d.beruf || "-")}<br>Telefon: ${esc(d.telefon || "-")}<br>E-Mail: ${esc(d.email)}`,
      `Nachricht: ${esc(d.nachricht || "-")}`,
      `Nach dem Gespräch im Sheet eintragen: <b>Grösstes Problem</b>, <b>Heute bezahlt</b> und <b>Ergebnis</b>. Den Rest machen wir automatisch.`,
    ], meet ? { text: "Meet öffnen", href: meet } : null));

    return { id: id, termin: d.slot, meet: meet, person: person.name };
  } finally {
    lock.releaseLock();
  }
}

/** Gespräche abwechselnd an Silvan und Jan verteilen */
function naechstePerson() {
  const props = PropertiesService.getScriptProperties();
  const n = Number(props.getProperty("rr") || 0);
  props.setProperty("rr", String(n + 1));
  return CONFIG.TEAM[n % CONFIG.TEAM.length];
}

// ===================== 2. ANFRAGE & CHECK =====================
function neueAnfrage(d) {
  pflicht(d, ["name", "betrieb", "kontakt"]);
  const pilot = d.thema === "Pilotplatz";
  zeileAnhaengen("Anfragen", { Zeitstempel: new Date(), Name: d.name, Betrieb: d.betrieb, Beruf: d.beruf,
    Kontakt: d.kontakt, Nachricht: (pilot ? "[Pilotplatz] " : "") + (d.nachricht || ""), Status: "neu" });
  if (istEmail(d.kontakt)) {
    mail(d.kontakt, `Danke für eure Anfrage, ${vorname(d.name)}`, mailHtml("Anfrage erhalten ✔", [
      `Danke, dass ihr euch gemeldet habt! Am schnellsten geht es, wenn ihr direkt einen Termin wählt – dauert 30 Sekunden.`,
      `Sonst melden wir uns innert zwei Arbeitstagen bei euch.`,
    ], { text: "Termin wählen", href: CONFIG.WEBSITE_URL + "/termin.html" }));
  }
  teamMail(pilot ? `🎁 Anfrage Pilotplatz: ${d.betrieb}` : `✉️ Neue Anfrage: ${d.betrieb}`, [`${esc(d.name)} (${esc(d.betrieb)})`, `Lehrstelle: ${esc(d.beruf || "-")}`,
    `Kontakt: ${esc(d.kontakt)}`, `Nachricht: ${esc(d.nachricht || "-")}`]);
  return {};
}

function neuerCheck(d) {
  pflicht(d, ["email"]);
  zeileAnhaengen("Check", { Zeitstempel: new Date(), Name: d.name, Betrieb: d.betrieb, Email: d.email,
    Punkte: d.punkte + "/" + d.max, Stufe: d.stufe, Antworten: JSON.stringify(d.antworten || []) });
  const tipps = (d.tipps || []).slice(0, 6).map((t) => "• " + esc(t)).join("<br>");
  mail(d.email, `Euer Lehrstellen-Check: ${d.punkte} von ${d.max} Punkten`, mailHtml("Euer Lehrstellen-Check", [
    `Ergebnis: <b>${d.punkte} von ${d.max} Punkten</b> – ${esc(d.stufe)}.`,
    (d.bereiche || []).length ? `<b>Nach Bereichen:</b><br>${d.bereiche.map(esc).join("<br>")}` : "",
    tipps ? `<b>Eure wichtigsten Hebel:</b><br>${tipps}` : `Stark! Ihr macht schon vieles richtig.`,
    `Wollt ihr wissen, wie wir das für euch umsetzen? In 20 Minuten zeigen wir es euch.`,
  ], { text: "Gespräch vereinbaren", href: CONFIG.WEBSITE_URL + "/termin.html" }));
  // Tiefe Punktzahl = grosses Problem = spannender Kontakt
  if (Number(d.punkte) <= Number(d.max) / 2) {
    teamMail(`🔥 Heisser Kontakt aus dem Check: ${d.betrieb || d.email}`, [
      `${esc(d.name || "-")} (${esc(d.betrieb || "-")}) hat nur ${d.punkte}/${d.max} Punkte.`,
      `E-Mail: ${esc(d.email)} – gute Gelegenheit, persönlich nachzufragen.`]);
  }
  return {};
}

// ===================== 3. PILOT-START (ONBOARDING) =====================
function neuesOnboarding(d) {
  pflicht(d, ["betrieb", "kontaktperson", "email"]);
  const id = d.kunde || slug(d.betrieb);
  const ordnerUrl = kundenOrdner(d.betrieb, d.email);
  zeileUpsert("Kunden", "ID", id, {
    ID: id, Betrieb: d.betrieb, Kontaktperson: d.kontaktperson, Email: d.email, Telefon: d.telefon,
    WhatsApp: d.whatsapp, Berufe: d.berufe, Lehrbeginn: d.lehrbeginn, Besonderheiten: d.besonderheiten,
    Lernende: d.lernende, Schnuppertage: d.schnuppertage, "Drehtermin-Wunsch": d.drehtermin,
    "Einverständnis": d.einverstaendnis ? "ja" : "nein", "Drive-Ordner": ordnerUrl, Status: "onboarding",
    Start: new Date(),
  });
  mail(d.email, `Willkommen bei ${CONFIG.FIRMA}, ${d.betrieb}! 🎉`, mailHtml("Willkommen im Pilot!", [
    `Danke, ${esc(vorname(d.kontaktperson))}! Wir haben alles, was wir brauchen. So geht es weiter:`,
    `<b>Heute:</b> Ladet Logo und ein paar Fotos aus dem Betrieb in euren Ordner hoch.<br>` +
    `<b>Diese Woche:</b> Wir bestätigen den Drehtermin mit euren Lernenden.<br>` +
    `<b>In 2 Wochen:</b> Eure Lehrstellenseite ist online – ihr bekommt den Link.<br>` +
    `<b>Ab dann:</b> Jede Bewerbung landet sofort bei euch, und am 1. jedes Monats kommt euer Bericht.`,
    `Wichtig: Bei minderjährigen Lernenden brauchen wir für Videos das Einverständnis der Eltern. Wir bringen das Formular zum Dreh mit.`,
  ], ordnerUrl ? { text: "Euren Ordner öffnen", href: ordnerUrl } : null));
  teamMail(`🚀 Neuer Pilotkunde: ${d.betrieb}`, [
    `Onboarding ausgefüllt von ${esc(d.kontaktperson)} (${esc(d.email)}).`,
    `Berufe: ${esc(d.berufe || "-")} · Lernende: ${esc(d.lernende || "-")}`,
    `Drehtermin-Wunsch: ${esc(d.drehtermin || "-")}`,
    `<b>Eure Checkliste:</b><br>☐ Drehtermin bestätigen<br>☐ Lehrstellenseite bauen (Vorlage: beispiel-betrieb.html, Kunden-ID «${id}»)<br>` +
    `☐ Lehrstellenbörse-Inserat auf die neue Seite verlinken lassen<br>☐ Status im Sheet auf «aktiv» setzen`,
  ]);
  return { id: id };
}

function kundenOrdner(betrieb, email) {
  try {
    const it = DriveApp.getFoldersByName(CONFIG.DRIVE_ORDNER_NAME);
    const haupt = it.hasNext() ? it.next() : DriveApp.createFolder(CONFIG.DRIVE_ORDNER_NAME);
    const ordner = haupt.createFolder(betrieb);
    ["Fotos", "Videos", "Logo"].forEach((n) => ordner.createFolder(n));
    try { ordner.addEditor(email); } catch (e) { /* kein Google-Konto – dann teilen wir von Hand */ }
    return ordner.getUrl();
  } catch (e) {
    console.error(e);
    return "";
  }
}

// ===================== 4. BEWERBUNGEN VON KUNDENSEITEN =====================
function neueBewerbung(d) {
  pflicht(d, ["kunde", "name", "telefon"]);
  const kunde = tabelle("Kunden").zeilen.find((z) => z.ID === d.kunde);
  zeileAnhaengen("Bewerbungen", { Zeitstempel: new Date(), KundeID: d.kunde, Name: d.name, Alter: d.alter,
    Telefon: d.telefon, Email: d.email, Schule: d.schule, Schnuppertermin: d.termin,
    "Schnupper-Datum": d.terminDatum ? new Date(d.terminDatum) : "", "An Betrieb gesendet": kunde ? new Date() : "" });

  const details = [`<b>${esc(d.name)}</b>, ${esc(d.alter || "?")} Jahre`, `Telefon: <a href="tel:${esc(d.telefon)}">${esc(d.telefon)}</a>`,
    `E-Mail: ${esc(d.email || "-")} · Schule: ${esc(d.schule || "-")}`,
    d.termin ? `Wunsch-Schnuppertag: <b>${esc(d.termin)}</b>` : `Noch kein Schnuppertag gewählt`];
  if (kunde) {
    mail(kunde.Email, `🙋 Neue Bewerbung: ${d.name}`, mailHtml("Neue Bewerbung für eure Lehrstelle", details.concat([
      `<b>Tipp:</b> Ruft innert 48 Stunden an. Jugendliche bewerben sich oft bei mehreren Betrieben – wer zuerst anruft, gewinnt.`])));
  }
  teamMail(`${kunde ? "" : "[Demo] "}Bewerbung für ${kunde ? kunde.Betrieb : d.kunde}`, details);
  if (istEmail(d.email)) {
    mail(d.email, "Deine Bewerbung ist angekommen 👍", mailHtml(`Hey ${esc(vorname(d.name))}!`, [
      `Deine Bewerbung bei <b>${esc(kunde ? kunde.Betrieb : "dem Betrieb")}</b> ist angekommen. Du bekommst in den nächsten Tagen einen Anruf.`,
      d.termin ? `Dein Wunsch-Schnuppertag: <b>${esc(d.termin)}</b>. Wir erinnern dich am Tag vorher.` : "",
      `<b>Beim Schnuppern:</b> Bequeme Kleider, die schmutzig werden dürfen, feste Schuhe, Znüni – und Fragen stellen ist ausdrücklich erwünscht!`,
    ].filter(Boolean)));
  }
  return {};
}

// ===================== STÜNDLICHE AUFGABEN =====================
function stuendlich() {
  erinnerungen();
  dankesMails();
  onboardingEinladungen();
  schnupperErinnerungen();
  if (CONFIG.OUTREACH_AKTIV) outreach();
}

function erinnerungen() {
  const t = tabelle("Gespraeche");
  const jetzt = Date.now();
  t.zeilen.forEach((z) => {
    const termin = new Date(z.Termin).getTime();
    if (z.Status !== "gebucht" || z["Erinnerung gesendet"] || termin - jetzt > 26 * 36e5 || termin < jetzt) return;
    mail(z.Email, `Erinnerung: Morgen um ${Utilities.formatDate(new Date(z.Termin), Session.getScriptTimeZone(), "HH:mm")} Uhr`,
      mailHtml("Bis morgen!", [
        `Kurze Erinnerung an unser Gespräch: <b>${schoenesDatum(new Date(z.Termin))}</b> (${z.Format}).`,
        z["Meet-Link"] ? `Link: <a href="${z["Meet-Link"]}">${z["Meet-Link"]}</a>` : `${z["Zuständig"]} meldet sich pünktlich.`,
        `Passt es doch nicht? Antwortet kurz auf diese Mail.`]));
    t.setze(z, "Erinnerung gesendet", new Date());
  });
}

function dankesMails() {
  const t = tabelle("Gespraeche");
  t.zeilen.forEach((z) => {
    const vorbei = Date.now() - new Date(z.Termin).getTime();
    if (z["Danke gesendet"] || vorbei < 3 * 36e5 || ["abgesagt", "nicht erschienen"].indexOf(z.Status) > -1) return;
    mail(z.Email, `Danke für das Gespräch, ${vorname(z.Name)}`, mailHtml("Danke für eure Zeit!", [
      `Danke, dass ihr euch Zeit genommen habt. Eure Antworten helfen uns sehr.`,
      `Im Januar starten wir mit zwei Pilotbetrieben. Wenn ihr dabei sein wollt, antwortet einfach mit <b>«Ja, Pilot»</b> – wir melden uns.`,
      `Kennt ihr einen anderen Betrieb, der Mühe hat, Lernende zu finden? Wir freuen uns über jede Empfehlung.`,
    ], { text: "Lehrstellen-Check machen", href: CONFIG.WEBSITE_URL + "/check.html" }));
    t.setze(z, "Danke gesendet", new Date());
    if (z.Status === "gebucht") t.setze(z, "Status", "stattgefunden");
  });
}

function onboardingEinladungen() {
  const t = tabelle("Gespraeche");
  t.zeilen.forEach((z) => {
    if (z.Ergebnis !== "Pilot" || z["Onboarding gesendet"]) return;
    const link = `${CONFIG.WEBSITE_URL}/start.html?kunde=${encodeURIComponent(slug(z.Betrieb))}` +
      `&betrieb=${encodeURIComponent(z.Betrieb)}&name=${encodeURIComponent(z.Name)}&email=${encodeURIComponent(z.Email)}`;
    mail(z.Email, `Los geht's: Euer Pilot mit ${CONFIG.FIRMA}`, mailHtml("Super, ihr seid dabei! 🎉", [
      `Wir freuen uns riesig, mit ${esc(z.Betrieb)} zu starten.`,
      `Damit wir loslegen können, füllt bitte den kurzen Start-Fragebogen aus (5 Minuten). Danach geht alles automatisch.`,
    ], { text: "Start-Fragebogen ausfüllen", href: link }));
    t.setze(z, "Onboarding gesendet", new Date());
  });
}

function schnupperErinnerungen() {
  const t = tabelle("Bewerbungen");
  const kunden = tabelle("Kunden").zeilen;
  t.zeilen.forEach((z) => {
    if (!z["Schnupper-Datum"] || z["Erinnerung gesendet"]) return;
    const bis = new Date(z["Schnupper-Datum"]).getTime() - Date.now();
    if (bis > 30 * 36e5 || bis < 0) return;
    const kunde = kunden.find((k) => k.ID === z.KundeID);
    if (istEmail(z.Email)) {
      mail(z.Email, "Morgen ist dein Schnuppertag! 💪", mailHtml(`Hey ${esc(vorname(z.Name))}, morgen geht's los!`, [
        `Dein Schnuppertag${kunde ? " bei <b>" + esc(kunde.Betrieb) + "</b>" : ""}: <b>${esc(z.Schnuppertermin)}</b>.`,
        `Checkliste: ☐ Feste Schuhe ☐ Kleider, die schmutzig werden dürfen ☐ Znüni und Trinkflasche ☐ Pünktlich sein`,
        `Viel Spass – und trau dich, Fragen zu stellen!`]));
    }
    if (kunde) {
      mail(kunde.Email, `Morgen schnuppert ${z.Name}`, mailHtml("Morgen ist Schnuppertag", [
        `<b>${esc(z.Name)}</b> (${esc(z.Alter || "?")}) kommt morgen schnuppern. Telefon: ${esc(z.Telefon)}`,
        `Tipp: Lasst eure Lernenden einen Teil des Tages übernehmen – das überzeugt am meisten.`]));
    }
    t.setze(z, "Erinnerung gesendet", new Date());
  });
}

// ===================== 5. MONATSBERICHT =====================
function monatsbericht() {
  const jetzt = new Date();
  const vonDieser = new Date(jetzt.getFullYear(), jetzt.getMonth() - 1, 1);
  const vonLetzter = new Date(jetzt.getFullYear(), jetzt.getMonth() - 2, 1);
  const bis = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1);
  const bew = tabelle("Bewerbungen").zeilen;
  const monat = Utilities.formatDate(vonDieser, Session.getScriptTimeZone(), "MMMM yyyy");
  const uebersicht = [];

  tabelle("Kunden").zeilen.filter((k) => k.Status === "aktiv").forEach((k) => {
    const imZeitraum = (a, b) => bew.filter((z) => z.KundeID === k.ID && new Date(z.Zeitstempel) >= a && new Date(z.Zeitstempel) < b);
    const diese = imZeitraum(vonDieser, bis);
    const vorher = imZeitraum(vonLetzter, vonDieser).length;
    const schnupper = diese.filter((z) => z.Schnuppertermin).length;
    const total = bew.filter((z) => z.KundeID === k.ID).length;
    const trend = diese.length > vorher ? "📈 mehr als im Vormonat" : diese.length < vorher ? "📉 weniger als im Vormonat" : "➡️ gleich wie im Vormonat";
    mail(k.Email, `Euer ${CONFIG.FIRMA}-Bericht ${monat}`, mailHtml(`Bericht ${monat}`, [
      `<table cellpadding="8" style="border-collapse:collapse;font-size:16px">` +
      `<tr><td>Bewerbungen</td><td><b style="font-size:24px">${diese.length}</b> (${trend})</td></tr>` +
      `<tr><td>Schnupper-Anfragen</td><td><b style="font-size:24px">${schnupper}</b></td></tr>` +
      `<tr><td>Bewerbungen seit Start</td><td><b>${total}</b></td></tr></table>`,
      diese.length === 0 ? `Diesen Monat kam keine Bewerbung. Wir schauen uns an, woran es liegt, und melden uns mit einem Vorschlag.`
        : `Habt ihr allen schon zurückgerufen? Schnelle Antworten erhöhen die Chance auf eine Zusage deutlich.`,
      `Fragen oder Wünsche für den nächsten Dreh? Antwortet einfach auf diese Mail.`]));
    uebersicht.push(`${esc(k.Betrieb)}: ${diese.length} Bewerbungen, ${schnupper} Schnupper (Vormonat ${vorher})`);
  });
  if (uebersicht.length) teamMail(`📊 Monatsberichte ${monat} verschickt`, uebersicht);
}

// ===================== 6. AKQUISE (OPTIONAL) =====================
function outreach() {
  const tag = new Date().getDay();
  const stunde = new Date().getHours();
  if (tag === 0 || tag === 6 || stunde < 8 || stunde > 17) return; // nur werktags zu Bürozeiten
  const t = tabelle("Outreach");
  const tz = Session.getScriptTimeZone();
  let gesendet = 0;

  t.zeilen.forEach((z) => {
    if (!istEmail(z.Email)) return;
    // Erste Anfrage (Vorlage 2 aus eurem Plan)
    if (z.Status === "bereit" && gesendet < CONFIG.OUTREACH_MAX_PRO_LAUF) {
      mail(z.Email, `Kurze Frage zu Ihrer Lehrstelle${z.Beruf ? " als " + z.Beruf : ""}`, mailHtml(`Guten Tag ${esc(z.Kontaktperson || "")}`, [
        `Ich habe gesehen, dass Sie eine Lehrstelle${z.Beruf ? " als " + esc(z.Beruf) : ""} ausgeschrieben haben. Wir sind zwei 18-Jährige${z.Ort ? " aus der Region " + esc(z.Ort) : ""} und untersuchen, warum es für viele Betriebe schwierig geworden ist, Lernende zu finden – und was Jugendliche wie uns eigentlich anspricht.`,
        `Dürften wir Ihnen dazu 20 Minuten lang ein paar Fragen stellen, vor Ort oder am Telefon? Es ist kein Verkaufsgespräch. Als Dank teilen wir gerne unsere Erkenntnisse aus allen Gesprächen mit Ihnen.`,
        `Freundliche Grüsse<br>${CONFIG.TEAM.map((p) => p.name).join(" und ")}`,
      ], { text: "Passenden Termin wählen", href: CONFIG.WEBSITE_URL + "/termin.html" }, true));
      t.setze(z, "Status", "kontaktiert");
      t.setze(z, "Erstmail am", new Date());
      gesendet++;
      return;
    }
    if (z.Status !== "kontaktiert" && z.Status !== "nachgefasst") return;
    // Hat der Betrieb geantwortet?
    const seit = Utilities.formatDate(new Date(z["Erstmail am"]), tz, "yyyy/MM/dd");
    if (GmailApp.search(`from:${z.Email} after:${seit}`, 0, 1).length) {
      t.setze(z, "Status", "geantwortet");
      teamMail(`💬 ${z.Betrieb} hat geantwortet!`, [`Schaut in euer Postfach – ${esc(z.Kontaktperson || z.Email)} hat zurückgeschrieben.`]);
      return;
    }
    // Nachfassen nach X Tagen (Vorlage 3)
    const tage = (Date.now() - new Date(z["Erstmail am"]).getTime()) / 864e5;
    if (z.Status === "kontaktiert" && tage >= CONFIG.NACHFASSEN_NACH_TAGEN) {
      mail(z.Email, `Kurze Nachfrage – ${CONFIG.FIRMA}`, mailHtml(`Guten Tag ${esc(z.Kontaktperson || "")}`, [
        `Ich wollte kurz nachfragen, ob Sie meine Nachricht von letzter Woche gesehen haben. 20 Minuten würden uns sehr helfen. Falls es gerade nicht passt, ist das natürlich auch in Ordnung.`,
        `Freundliche Grüsse<br>${CONFIG.TEAM[0].name}`,
      ], { text: "Termin wählen", href: CONFIG.WEBSITE_URL + "/termin.html" }, true));
      t.setze(z, "Status", "nachgefasst");
      t.setze(z, "Nachfass am", new Date());
    }
  });
}

// ===================== HILFSFUNKTIONEN =====================
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function kalenderId() {
  return CONFIG.KALENDER_ID === "primary" ? CalendarApp.getDefaultCalendar().getId() : CONFIG.KALENDER_ID;
}

function pflicht(d, felder) {
  felder.forEach((f) => { if (!d[f]) throw new Error("Feld fehlt: " + f); });
}

function istEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ""));
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function vorname(name) {
  return String(name || "").split(" ")[0];
}

function slug(s) {
  return String(s).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}

function schoenesDatum(d) {
  const tz = Session.getScriptTimeZone();
  const tage = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const wt = tage[Number(Utilities.formatDate(d, tz, "u")) % 7];
  return `${wt}, ${Utilities.formatDate(d, tz, "d.M.yyyy")} um ${Utilities.formatDate(d, tz, "HH:mm")} Uhr`;
}

/** Schöne HTML-Mail im Lehrwerk-Stil. schlicht=true: persönlich wirkend, ohne Logo (für Akquise) */
function mailHtml(titel, absaetze, button, schlicht) {
  const btn = button ? `<p style="margin:28px 0"><a href="${button.href}" style="background:#f28c28;color:#1d1f22;` +
    `padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${button.text}</a></p>` : "";
  const kopf = schlicht ? "" : `<p style="font-size:22px;font-weight:bold;margin:0 0 24px">Lehr<span style="color:#f28c28">werk</span></p>`;
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1d1f22;line-height:1.6;padding:24px">` +
    kopf + `<h2 style="margin:0 0 16px">${titel}</h2>` + absaetze.filter(Boolean).map((a) => `<p>${a}</p>`).join("") + btn +
    (schlicht ? "" : `<hr style="border:none;border-top:1px solid #eee;margin:28px 0"><p style="color:#888;font-size:13px">` +
      `${CONFIG.FIRMA} · Lernende finden für Bau und Handwerk · <a href="${CONFIG.WEBSITE_URL}" style="color:#888">${CONFIG.WEBSITE_URL.replace(/^https?:\/\//, "")}</a></p>`) +
    `</div>`;
}

function mail(an, betreff, html) {
  if (!istEmail(an)) return;
  GmailApp.sendEmail(an, betreff, html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), {
    htmlBody: html, name: CONFIG.FIRMA, replyTo: CONFIG.TEAM[0].email,
  });
}

function teamMail(betreff, zeilen) {
  // Jede Adresse nur einmal anschreiben (falls zwei Personen dieselbe Adresse haben)
  [...new Set(CONFIG.TEAM.map((p) => p.email))].forEach((adresse) => mail(adresse, betreff, mailHtml(betreff, zeilen)));
}

/** Liest einen Tab als Liste von Objekten (Spaltenname → Wert) */
function tabelle(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  const werte = sh.getDataRange().getValues();
  const kopf = werte.shift() || [];
  const zeilen = werte.map((r, i) => {
    const o = { _zeile: i + 2 };
    kopf.forEach((k, j) => (o[k] = r[j]));
    return o;
  }).filter((o) => kopf.some((k) => o[k] !== ""));
  return {
    zeilen: zeilen,
    setze: (zeile, spalte, wert) => {
      sh.getRange(zeile._zeile, kopf.indexOf(spalte) + 1).setValue(wert);
      zeile[spalte] = wert;
    },
  };
}

function zeileAnhaengen(name, obj) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  sh.appendRow(TABELLEN[name].map((k) => (obj[k] == null ? "" : obj[k])));
}

function zeileUpsert(name, schluessel, wert, obj) {
  const t = tabelle(name);
  const vorhanden = t.zeilen.find((z) => z[schluessel] === wert);
  if (!vorhanden) return zeileAnhaengen(name, obj);
  Object.keys(obj).forEach((k) => { if (obj[k] != null && obj[k] !== "") t.setze(vorhanden, k, obj[k]); });
}
