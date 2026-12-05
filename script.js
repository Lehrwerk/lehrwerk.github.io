// =====================================================================
//  EINSTELLUNGEN – hier eure echten Daten eintragen (siehe ANLEITUNG.md)
// =====================================================================
const CONFIG = {
  // URL der Google-Apps-Script-Web-App. Leer = Formulare öffnen eine fertige E-Mail/WhatsApp an KONTAKT_EMAIL.
  SCRIPT_URL: "",
  WHATSAPP_NUMMER: "41788913141", // Beispiel-Knöpfe gehen an Lehrwerk, damit Besucher es echt ausprobieren können (ohne + und Leerzeichen)
  // Pilotprogramm: Anzahl Plätze und wie viele schon vergeben sind (erscheint auf Startseite und pilot.html)
  PILOT_PLAETZE: 3,
  PILOT_VERGEBEN: 0,
  GESPRAECH_MINUTEN: 20,
  // Nur für den Demo-Modus: gleiche Zeiten wie in automation/Code.gs
  ZEITEN: {
    1: ["16:00", "16:30", "17:00", "17:30"],
    2: ["16:00", "16:30", "17:00", "17:30"],
    3: ["13:30", "14:00", "14:30", "16:00", "16:30"],
    4: ["16:00", "16:30", "17:00", "17:30"],
    5: ["16:00", "16:30", "17:00"],
    6: ["09:00", "09:30", "10:00", "10:30"],
  },
};

// Solange SCRIPT_URL leer ist, gibt es keinen eigenen Server. Dann öffnen die Formulare
// eine fertig ausgefüllte E-Mail oder WhatsApp-Nachricht an diese Adresse (siehe versandKnoepfe).
const KONTAKT_EMAIL = "silvan.weitz@gmail.com";
const DEMO = !CONFIG.SCRIPT_URL;
if (DEMO) console.info("Lehrwerk: kein Server eingerichtet – Formulare senden per E-Mail/WhatsApp.");

// =====================================================================
//  Allgemeine Helfer
// =====================================================================
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

/** Schickt Daten an die Automatisierung. Ohne Server: Versand läuft über versandKnoepfe(). */
async function senden(daten) {
  if (DEMO) {
    await warte(200);
    return { ok: true, manuell: true };
  }
  const res = await fetch(CONFIG.SCRIPT_URL, { method: "POST", body: JSON.stringify(daten) });
  return res.json();
}

function formularDaten(form) {
  const obj = {};
  new FormData(form).forEach((wert, name) => {
    obj[name] = obj[name] ? obj[name] + ", " + wert : wert;
  });
  return obj;
}

function pruefeFormular(form) {
  let ok = true;
  $$("[required]", form).forEach((feld) => {
    const falsch = feld.type === "checkbox" ? !feld.checked
      : feld.value.trim() === "" || (feld.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(feld.value));
    feld.classList.toggle("invalid", falsch);
    if (falsch) ok = false;
  });
  return ok;
}

function zeigeStatus(el, text, art) {
  el.textContent = text;
  el.className = "form__status " + (art || "");
}

// ---- Versand ohne Server: fertig gestaltete Nachricht per E-Mail oder WhatsApp ----
// mailto-E-Mails können nur reinen Text enthalten. Darum: klare Abschnitte, Linien,
// ausgerichtete Angaben. WhatsApp bekommt dieselbe Nachricht mit *fetten* Überschriften.
const LINIE = "──────────────────────────────";

/** Ein Abschnitt mit Überschrift und ausgerichteten Angaben (leere Angaben fallen weg). */
function abschnitt(titel, paare, wa) {
  const zeilen = paare.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "");
  if (!zeilen.length) return "";
  const breite = Math.max(...zeilen.map(([l]) => l.length)) + 2;
  const kopf = wa ? `*${titel}*` : `${titel.toUpperCase()}\n${LINIE}`;
  return kopf + "\n" + zeilen.map(([l, v]) => (wa ? `${l}: ${v}` : (l + ":").padEnd(breite) + v)).join("\n");
}

/** Ein Abschnitt mit freiem Text (z. B. die Nachricht des Betriebs). */
const textAbschnitt = (titel, text, wa) =>
  text && text.trim() ? (wa ? `*${titel}*` : `${titel.toUpperCase()}\n${LINIE}`) + "\n" + text.trim() : "";

const balken = (p) => "▰".repeat(Math.round(p / 10)) + "▱".repeat(10 - Math.round(p / 10));

/** Baut Betreff, E-Mail-Text und WhatsApp-Text für ein Formular. */
function nachricht(art, d) {
  const teile = (wa) => {
    const B = (titel, paare) => abschnitt(titel, paare, wa);
    const gruss = ["Freundliche Grüsse", d.name || d.kontaktperson, d.betrieb, d.telefon || d.kontakt, d.email].filter(Boolean).join("\n");
    const fuss = wa ? "_Gesendet über lehrwerk.github.io_" : `${LINIE}\nGesendet über das Formular auf lehrwerk.github.io`;
    const angaben = B("Unsere Angaben", [
      ["Betrieb", d.betrieb], ["Ansprechperson", d.name], ["Offene Lehrstelle", d.beruf],
      ["E-Mail", d.email], ["Telefon", d.telefon], ["Erreichbar unter", d.kontakt],
    ]);

    if (art === "anfrage") return ["Guten Tag Silvan",
      "Wir haben uns eure Website angeschaut und möchten gerne mehr über Lehrwerk erfahren." +
        (d.beruf ? ` Es geht um unsere Lehrstelle als ${d.beruf}.` : ""),
      textAbschnitt("Unsere Nachricht", d.nachricht, wa),
      angaben, "Wir freuen uns auf eure Rückmeldung.", gruss, fuss];

    if (art === "pilot") return ["Guten Tag Silvan",
      "Wir interessieren uns für einen Platz im Pilotprogramm 2027 und würden Lehrwerk gerne drei Monate kostenlos testen.",
      angaben, B("Ausgangslage", [["Bewerbungen letztes Jahr", d.nachricht]]),
      "Bitte meldet euch für ein kurzes Kennenlerngespräch.", gruss, fuss];

    if (art === "termin") return ["Guten Tag Silvan",
      "Wir möchten gerne ein kostenloses Kennenlerngespräch mit euch vereinbaren.",
      B("Terminwunsch", [["Wann", d.termin], ["Wie", d.format], ["Dauer", "ca. 20 Minuten"]]),
      angaben, textAbschnitt("Das solltet ihr vorher wissen", d.nachricht, wa),
      "Bitte bestätigt uns den Termin kurz per E-Mail. Danke!", gruss, fuss];

    if (art === "check") {
      const bereiche = (d.bereiche || []).map((b) => {
        const [, name, p] = b.match(/^(.*): (\d+)/) || [, b, 0];
        return [name, wa ? `${p}/100` : `${balken(+p)}  ${p}/100`];
      });
      const hebel = (d.tipps || []).map((t, i) => `${i + 1}. ${t.split(":")[0]}\n   ${t.split(":").slice(1).join(":").trim()}`).join("\n\n");
      return [`Guten Tag${d.name ? " " + d.name : ""}`,
        `Hier ist das Ergebnis eures Lehrstellen-Checks${d.betrieb ? " für " + d.betrieb : ""}.`,
        B("Gesamtergebnis", [["Punkte", `${d.punkte} von 100`], ["Einschätzung", d.stufe]]),
        B("Die vier Bereiche", bereiche),
        textAbschnitt("Eure wichtigsten Hebel", hebel, wa),
        "Fragen dazu? Wir zeigen euch in 20 Minuten, wie ihr die Punkte umsetzt:\nhttps://lehrwerk.github.io/termin.html · +41 78 891 31 41",
        "Freundliche Grüsse\nSilvan Weitz, Lehrwerk", fuss];
    }

    if (art === "start") return ["Guten Tag Silvan",
      "Hier sind unsere Angaben für den Start mit Lehrwerk.",
      B("Betrieb", [["Betrieb", d.betrieb], ["Kontaktperson", d.kontaktperson], ["E-Mail", d.email],
        ["Telefon", d.telefon], ["WhatsApp", d.whatsapp]]),
      B("Lehrstelle", [["Berufe", d.berufe], ["Lehrbeginn", d.lehrbeginn], ["Schnuppertage", d.schnuppertage]]),
      B("Drehtag", [["Wunschtermin", d.drehtermin], ["Lernende", d.lernende], ["Besonderheiten", d.besonderheiten]]),
      d.einverstaendnis ? "Einverständnis: bestätigt" : "",
      "Wir freuen uns auf den Start!", gruss, fuss];

    return [JSON.stringify(d)];
  };
  const fertig = (wa) => teile(wa).filter(Boolean).join("\n\n");
  const betreff = {
    anfrage: `Anfrage von ${d.betrieb}`,
    pilot: `Pilotplatz-Anfrage: ${d.betrieb}`,
    termin: `Terminwunsch ${d.termin}: ${d.betrieb}`,
    check: `Ergebnis Lehrstellen-Check: ${d.punkte}/100${d.betrieb ? " – " + d.betrieb : ""}`,
    start: `Start-Fragebogen: ${d.betrieb}`,
  }[art] || "Nachricht über lehrwerk.github.io";
  return { betreff, text: fertig(false), wa: fertig(true) };
}

const htmlSicher = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Zeigt zwei Knöpfe, die eine fertige Nachricht an Lehrwerk öffnen. */
function versandKnoepfe(el, { betreff, text, wa: waText, hinweis, an = KONTAKT_EMAIL, cc = "" }) {
  const mail = `mailto:${an}?${cc ? "cc=" + encodeURIComponent(cc) + "&" : ""}subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;
  const wa = `https://wa.me/${CONFIG.WHATSAPP_NUMMER}?text=${encodeURIComponent(waText || text)}`;
  el.className = "form__status versand";
  el.innerHTML = `
    <strong>Fast geschafft: noch ein Klick.</strong>
    <span>${htmlSicher(hinweis)}</span>
    <span class="versand__knoepfe">
      <a class="btn btn--small" href="${mail}">✉ Per E-Mail senden</a>
      <a class="btn btn--small btn--whatsapp" href="${wa}" target="_blank" rel="noopener">Per WhatsApp senden</a>
    </span>
    <small>Oder ruft direkt an: <a href="tel:+41788913141">+41 78 891 31 41</a></small>`;
  el.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/** Standard-Ablauf für Formulare: prüfen → senden → Erfolg anzeigen */
function verbindeFormular(form, { typ, extra, fehlerText, erfolg }) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $(".form__status", form);
    if (!pruefeFormular(form)) return zeigeStatus(status, fehlerText, "error");
    const btn = $("button[type=submit]", form);
    const btnText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Wird gesendet …";
    try {
      const daten = Object.assign({ type: typ }, formularDaten(form), extra ? extra() : {});
      const antwort = await senden(daten);
      if (!antwort.ok) throw new Error(antwort.error);
      erfolg(antwort, daten, status);
    } catch (err) {
      zeigeStatus(status, (err && err.message) || "Senden hat nicht geklappt. Bitte versucht es nochmals.", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = btnText;
    }
  });
}

const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const datumLang = (d) => d.toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });
const uhrzeit = (d) => d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

/** Erstellt eine Kalender-Datei (.ics), die man in jeden Kalender importieren kann */
function icsLink(start, minuten, titel, beschreibung) {
  const fmt = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const ende = new Date(start.getTime() + minuten * 60000);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lehrwerk//DE", "BEGIN:VEVENT",
    "UID:" + Date.now() + "@lehrwerk", "DTSTAMP:" + fmt(new Date()), "DTSTART:" + fmt(start), "DTEND:" + fmt(ende),
    "SUMMARY:" + titel, "DESCRIPTION:" + beschreibung.replace(/\n/g, "\\n"),
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:" + titel, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
}

/** Freie Termine holen (Demo: aus CONFIG.ZEITEN berechnet) */
async function ladeTermine() {
  if (!DEMO) {
    const res = await fetch(CONFIG.SCRIPT_URL + "?action=slots");
    const d = await res.json();
    if (!d.ok) throw new Error(d.error);
    return d.slots.map((s) => new Date(s));
  }
  await warte(400);
  const slots = [];
  const jetzt = new Date();
  for (let i = 1; i <= 14; i++) {
    const tag = new Date(jetzt);
    tag.setDate(jetzt.getDate() + i);
    (CONFIG.ZEITEN[tag.getDay()] || []).forEach((zeit, j) => {
      const [h, m] = zeit.split(":");
      const s = new Date(tag);
      s.setHours(+h, +m, 0, 0);
      slots.push(s);
    });
  }
  return slots;
}

// =====================================================================
//  Überall: Footer-Jahr und Handy-Menü
// =====================================================================
$$(".js-year").forEach((el) => (el.textContent = new Date().getFullYear()));

// ---- Startseite: Inhalte beim Scrollen sanft einblenden ----
if ($(".hero, .pilot-page") && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const GRUPPEN = ".cards, .steps, .journey, .stats__grid, .pricing, .gegenleistung";
  const ziele = [];
  $$("main > section:not(.hero) .container:not(.sources)").forEach((container) => {
    if (container.parentElement.closest(".container")) return;
    const kinder = container.matches(GRUPPEN) ? [container] : [...container.children];
    kinder.forEach((el) => {
      if (el.matches(GRUPPEN)) {
        [...el.children].forEach((kind, i) => { kind.style.setProperty("--delay", i * 90 + "ms"); ziele.push(kind); });
      } else {
        ziele.push(el);
      }
    });
  });
  document.documentElement.classList.add("js-reveal");
  const beobachter = new IntersectionObserver((eintraege) => {
    eintraege.forEach((e) => {
      // Auch Inhalte zeigen, über die ein Sprunglink schon hinweggesprungen ist
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      e.target.classList.add("is-visible");
      beobachter.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  ziele.forEach((el) => { el.classList.add("reveal"); beobachter.observe(el); });
  // Nach Sprunglinks (#anfrage, #pilot …) alles oberhalb des Bildschirms sofort zeigen
  let geplant = false;
  const nachholen = () => {
    geplant = false;
    $$(".reveal:not(.is-visible)").forEach((el) => {
      if (el.getBoundingClientRect().top < 0) { el.classList.add("is-visible"); beobachter.unobserve(el); }
    });
  };
  window.addEventListener("scroll", () => { if (!geplant) { geplant = true; requestAnimationFrame(nachholen); } }, { passive: true });
}

// ---- Seitenmenü (☰) ----
// Hier zentral festlegen, was im Menü steht. Es erscheint auf allen Seiten mit ☰-Knopf.
const MENUE = [
  {
    titel: "Auf der Startseite",
    links: [
      ["🏠", "Start", "#top"],
      ["❓", "Das Problem", "#problem"],
      ["🛠️", "Unsere Lösung", "#loesung"],
      ["📣", "So erreichen wir Jugendliche", "#reichweite"],
      ["🔁", "Ablauf", "#ablauf"],
      ["💼", "Pakete und Preise", "#pilot"],
      ["✉️", "Kontakt", "#kontakt"],
    ],
  },
  {
    titel: "Ausprobieren",
    links: [
      ["✅", "Lehrstellen-Check (3 Min.)", "check.html"],
      ["👀", "Beispiele", "beispiele.html"],
    ],
  },
  {
    titel: "Infos",
    links: [
      ["🎁", "Pilot: 3 Monate gratis", "pilot.html"],
      ["💬", "Häufige Fragen", "faq.html"],
    ],
  },
];

const menueKnopf = $(".nav__toggle");
if (menueKnopf) {
  const seite = location.pathname.split("/").pop() || "index.html";
  const aufStartseite = seite === "index.html";
  // Abschnitte der Startseite: auf der Startseite nur "#abschnitt", sonst "index.html#abschnitt"
  const ziel = (href) => (href.startsWith("#") && !aufStartseite ? "index.html" + href : href);

  const gruppen = MENUE.map((g) => `
    <div class="drawer__group">
      <p class="drawer__label">${g.titel}</p>
      ${g.links.map(([icon, text, href]) =>
        `<a href="${ziel(href)}"${href === seite ? ' aria-current="page"' : ""}><span class="drawer__icon" aria-hidden="true">${icon}</span>${text}</a>`
      ).join("")}
    </div>`).join("");

  document.body.insertAdjacentHTML("beforeend", `
    <div class="drawer-backdrop" data-menue-zu></div>
    <aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="Menü">
      <div class="drawer__head">
        <a href="${ziel("#top")}" class="logo">Lehr<span>werk</span></a>
        <button type="button" class="drawer__close" data-menue-zu aria-label="Menü schliessen">✕</button>
      </div>
      <nav class="drawer__body">${gruppen}</nav>
      <div class="drawer__foot">
        <a href="termin.html" class="btn"${seite === "termin.html" ? ' aria-current="page"' : ""}>📅 Gespräch vereinbaren</a>
        <p class="drawer__legal"><a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a></p>
      </div>
    </aside>`);

  const drawer = $("#drawer");
  const oeffnen = () => {
    document.body.classList.add("drawer-open");
    menueKnopf.setAttribute("aria-expanded", "true");
    setTimeout(() => $(".drawer__close", drawer).focus(), 50);
  };
  const schliessen = () => {
    if (!document.body.classList.contains("drawer-open")) return;
    document.body.classList.remove("drawer-open");
    menueKnopf.setAttribute("aria-expanded", "false");
    menueKnopf.focus();
  };

  menueKnopf.addEventListener("click", oeffnen);
  $$("[data-menue-zu]").forEach((el) => el.addEventListener("click", schliessen));
  $$("a", drawer).forEach((a) => a.addEventListener("click", schliessen));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") schliessen();
    // Tab-Taste bleibt im offenen Menü
    if (e.key === "Tab" && document.body.classList.contains("drawer-open")) {
      const fokusierbar = $$("a, button", drawer);
      const erstes = fokusierbar[0];
      const letztes = fokusierbar[fokusierbar.length - 1];
      if (e.shiftKey && document.activeElement === erstes) {
        e.preventDefault();
        letztes.focus();
      } else if (!e.shiftKey && document.activeElement === letztes) {
        e.preventDefault();
        erstes.focus();
      }
    }
  });
}

// =====================================================================
//  Startseite: Kontaktformular
// =====================================================================
$$("#contact-form, #pilot-form").forEach((contactForm) => {
  verbindeFormular(contactForm, {
    typ: "anfrage",
    fehlerText: "Bitte Name, Betrieb und Kontakt ausfüllen.",
    erfolg: (a, d, status) => {
      if (a.manuell) {
        const pilot = contactForm.id === "pilot-form";
        return versandKnoepfe(status, {
          ...nachricht(pilot ? "pilot" : "anfrage", d),
          hinweis: "Wählt, wie eure Anfrage zu uns kommt. Die Nachricht ist schon ausgefüllt, ihr müsst sie nur noch absenden. Wir melden uns innert zwei Arbeitstagen.",
        });
      }
      zeigeStatus(status, "Danke! Ihr bekommt gleich eine Bestätigung. Wir melden uns innert zwei Arbeitstagen.", "ok");
      contactForm.reset();
    },
  });
});

// ---- Pilotprogramm: freie Plätze anzeigen ----
$$("[data-pilot-plaetze]").forEach((box) => {
  const total = CONFIG.PILOT_PLAETZE;
  const frei = Math.max(0, total - CONFIG.PILOT_VERGEBEN);
  $$("[data-pilot-frei]", box).forEach((el) => (el.textContent = frei));
  $$("[data-pilot-total]", box).forEach((el) => (el.textContent = total));
  $(".pilot-plaetze__dots", box).innerHTML = Array.from({ length: total }, (_, i) =>
    `<i class="${i < total - frei ? "is-vergeben" : ""}"></i>`).join("");
  if (frei === 0) {
    box.classList.add("is-voll");
    $("span:last-child", box).textContent = "Alle Plätze vergeben – fragt trotzdem an, wir führen eine Warteliste";
  }
});

// =====================================================================
//  termin.html: Gespräch buchen
// =====================================================================
const buchung = $("#buchung");
if (buchung) {
  let gewaehlt = null;
  const liste = $("#slot-list");
  const form = $("#booking-form");
  const auswahlText = $("#slot-auswahl");
  if (DEMO) {
    // Ohne Server: Zeiten sind Vorschläge, die wir persönlich bestätigen
    $("button[type=submit]", form).textContent = "Terminwunsch senden";
    const hinweis = document.createElement("p");
    hinweis.className = "small";
    hinweis.textContent = "Wählt einen Wunschtermin. Wir bestätigen ihn innert 24 Stunden persönlich.";
    liste.before(hinweis);
  }

  ladeTermine()
    .then((slots) => {
      liste.innerHTML = "";
      if (!slots.length) {
        liste.innerHTML = "<p>Gerade sind alle Termine vergeben. Schreibt uns über das Kontaktformular – wir finden einen Termin.</p>";
        return;
      }
      // nach Tagen gruppieren
      const tage = {};
      slots.forEach((s) => (tage[s.toDateString()] = (tage[s.toDateString()] || []).concat(s)));
      Object.values(tage).forEach((zeiten) => {
        const gruppe = document.createElement("div");
        gruppe.className = "day";
        gruppe.innerHTML = `<p class="day__name">${datumLang(zeiten[0])}</p>`;
        const reihe = document.createElement("div");
        reihe.className = "day__times";
        zeiten.forEach((s) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "time";
          b.textContent = uhrzeit(s);
          b.addEventListener("click", () => {
            $$(".time", liste).forEach((x) => x.classList.remove("selected"));
            b.classList.add("selected");
            gewaehlt = s;
            auswahlText.innerHTML = `Gewählt: <strong>${datumLang(s)}, ${uhrzeit(s)} Uhr</strong>`;
            form.hidden = false;
            form.scrollIntoView({ behavior: "smooth", block: "start" });
          });
          reihe.appendChild(b);
        });
        gruppe.appendChild(reihe);
        liste.appendChild(gruppe);
      });
    })
    .catch(() => {
      liste.innerHTML = "<p>Termine konnten nicht geladen werden. Bitte nutzt das Kontaktformular auf der Startseite.</p>";
    });

  verbindeFormular(form, {
    typ: "gespraech",
    fehlerText: "Bitte Name, Betrieb und eine gültige E-Mail ausfüllen.",
    extra: () => ({ slot: gewaehlt ? gewaehlt.toISOString() : "", format: ($("input[name=format]:checked") || {}).value }),
    erfolg: (antwort, d, status) => {
      const formatText = { video: "Video-Call (Google Meet)", telefon: "Telefon", vorort: "Vor Ort bei euch" }[d.format];
      if (antwort.manuell) {
        const wann = `${datumLang(gewaehlt)}, ${uhrzeit(gewaehlt)} Uhr`;
        return versandKnoepfe(status, {
          ...nachricht("termin", Object.assign({}, d, { termin: wann, format: formatText })),
          hinweis: `Schickt uns euren Wunschtermin (${wann}). Wir bestätigen ihn innert 24 Stunden per E-Mail, mit Kalender-Einladung.`,
        });
      }
      $("#bestaetigung-wann").textContent = `${datumLang(gewaehlt)}, ${uhrzeit(gewaehlt)} Uhr`;
      $("#bestaetigung-format").textContent = formatText;
      $("#bestaetigung-person").textContent = antwort.person || "Silvan";
      $("#bestaetigung-email").textContent = d.email;
      $("#ics-link").href = icsLink(gewaehlt, CONFIG.GESPRAECH_MINUTEN, "Kennenlernen mit Lehrwerk",
        `Gespräch über eure Lehrstelle (${formatText}).` + (antwort.meet ? `\nLink: ${antwort.meet}` : ""));
      buchung.hidden = true;
      $("#bestaetigung").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  });
}

// =====================================================================
//  check.html: Lehrstellen-Check (Quiz)
// =====================================================================
const quiz = $("#quiz");
if (quiz) {
  const BEREICHE = {
    sicht: { name: "Sichtbarkeit", frage: "Finden euch Jugendliche?" },
    auftritt: { name: "Auftritt", frage: "Macht eure Lehrstelle Lust?" },
    bewerbung: { name: "Bewerbung", frage: "Wie leicht ist der erste Schritt?" },
    ablauf: { name: "Ablauf", frage: "Wie schnell und persönlich reagiert ihr?" },
  };

  // Jede Antwort gibt 0 bis 3 Punkte (Reihenfolge der Antworten).
  // gewicht = wie stark der Punkt die Zahl der Bewerbungen beeinflusst (für die Reihenfolge der Hebel).
  const FRAGEN = [
    { b: "sicht", gewicht: 3,
      f: "Wie viele Bewerbungen kamen auf eure letzte ausgeschriebene Lehrstelle?",
      h: "Zählt alle Kontakte mit, auch Anrufe und Anfragen für eine Schnupperlehre.",
      a: ["Keine oder eine", "2 bis 4", "5 bis 9", "10 oder mehr"],
      stark: "Eure Lehrstelle bekommt bereits genügend Bewerbungen.",
      tipp: { titel: "Mehr Reichweite aufbauen", aufwand: "mittel",
        text: "Die Lehrstellenbörse allein reicht selten. Jugendliche entdecken Berufe über Social Media, Kolleginnen und Kollegen, Schulen und Eltern.",
        schritte: ["Lehrstelle zusätzlich dort zeigen, wo Jugendliche unterwegs sind", "Oberstufenschulen und Berufsberatung der Region direkt informieren", "Lernende bitten, die Ausschreibung in ihrem Umfeld zu teilen"] } },
    { b: "sicht", gewicht: 2,
      f: "Wo schreibt ihr eure Lehrstellen aus?",
      h: "Mehrfachnennungen? Wählt die Antwort, die am besten passt.",
      a: ["Nirgends aktiv, eher über Bekannte", "Nur auf einer Lehrstellenbörse", "Lehrstellenbörse und eigene Website", "Börse, Website, Social Media und Schulen"],
      stark: "Eure Lehrstelle ist auf mehreren Kanälen ausgeschrieben.",
      tipp: { titel: "Ausschreibung auf mehrere Kanäle verteilen", aufwand: "gering",
        text: "Jeder zusätzliche Kanal erreicht andere Jugendliche. Entscheidend ist, dass alle Kanäle auf dieselbe, gute Lehrstellenseite führen.",
        schritte: ["Inserat auf der Börse mit eurer Website verlinken", "Lehrstelle auf der Startseite eurer Website gut sichtbar machen", "QR-Code zur Lehrstelle auf Fahrzeuge, Baustellentafeln und Flyer"] } },
    { b: "sicht", gewicht: 2,
      f: "Wie oft seid ihr dort präsent, wo Jugendliche sind?",
      h: "Zum Beispiel Social Media, Berufsmessen, Schulbesuche oder Anlässe in der Gemeinde.",
      a: ["Gar nicht", "Ein- bis zweimal pro Jahr", "Etwa monatlich", "Mehrmals pro Monat"],
      stark: "Ihr seid regelmässig dort sichtbar, wo Jugendliche sind.",
      tipp: { titel: "Regelmässig sichtbar sein", aufwand: "mittel",
        text: "Wer nur zur Ausschreibung auftaucht, wird übersehen. Kurze, regelmässige Einblicke bleiben Jugendlichen und Eltern im Kopf.",
        schritte: ["Einmal pro Woche ein kurzes Video oder Foto von der Baustelle", "Feste Termine im Jahr: Berufsmesse, Schulbesuch, Tag der offenen Tür", "Beiträge immer mit einem Link zur Lehrstelle ergänzen"] } },

    { b: "auftritt", gewicht: 3,
      f: "Habt ihr eine eigene Seite für eure Lehrstelle?",
      h: "Gemeint ist eine Seite, die nur von eurer Lehre handelt, nicht das Inserat auf der Börse.",
      a: ["Nein, nur ein Inserat", "Ein kurzer Text auf unserer Website", "Eigene Seite mit Infos zur Lehre", "Eigene Seite mit echten Fotos oder Videos"],
      stark: "Eure Lehrstelle hat eine eigene, anschauliche Seite.",
      tipp: { titel: "Eigene Lehrstellenseite erstellen", aufwand: "mittel",
        text: "Eine eigene Seite mit echten Bildern macht aus einem Inserat einen Grund, sich zu melden. Sie ist das Ziel für alle anderen Kanäle.",
        schritte: ["Seite mit Beruf, Lehrbeginn, Ansprechperson und Bewerbungsweg", "Echte Fotos und ein kurzes Video aus eurem Alltag", "Auf dem Handy testen: Die meisten Jugendlichen kommen über das Smartphone"] } },
    { b: "auftritt", gewicht: 2,
      f: "Was erfahren Jugendliche über den Alltag in der Lehre bei euch?",
      h: "Denkt an alles, was sie vor der Bewerbung sehen oder lesen können.",
      a: ["Kaum etwas ausser dem Beruf", "Die allgemeinen Aufgaben des Berufs", "Konkreter Tagesablauf und Projekte", "Einblicke direkt von unseren Lernenden"],
      stark: "Jugendliche sehen, wie eine Lehre bei euch wirklich aussieht.",
      tipp: { titel: "Den echten Alltag zeigen", aufwand: "gering",
        text: "Jugendliche wollen wissen, wie ein Tag bei euch aussieht und mit wem sie arbeiten. Eure Lernenden können das am glaubwürdigsten erzählen.",
        schritte: ["Lernende erzählen in 30 Sekunden, was sie am Beruf mögen", "Typischen Tagesablauf mit Arbeitsbeginn und Projekten beschreiben", "Abgeschlossene Projekte zeigen, an denen Lernende mitgearbeitet haben"] } },
    { b: "auftritt", gewicht: 1,
      f: "Wie sprecht ihr Jugendliche in eurer Ausschreibung an?",
      a: ["Wie ein Stelleninserat für Erwachsene", "Sachlich, mit vielen Anforderungen", "Freundlich, aber eher allgemein", "Direkt und persönlich, mit dem, was sie erwartet"],
      stark: "Eure Ausschreibung spricht Jugendliche direkt und persönlich an.",
      tipp: { titel: "Aus Sicht der Jugendlichen schreiben", aufwand: "gering",
        text: "Viele Ausschreibungen beginnen mit Anforderungen. Jugendliche lesen aber zuerst, was sie bei euch bekommen.",
        schritte: ["Mit dem Angebot beginnen: Team, Projekte, Werkzeug, Weiterbildung", "Anforderungen auf das Wichtigste kürzen", "Einfache Sprache und kurze Sätze, so wie ihr auch redet"] } },

    { b: "bewerbung", gewicht: 3,
      f: "Wie können sich Jugendliche bei euch bewerben?",
      a: ["Nur mit komplettem Dossier per Post", "Mit komplettem Dossier per E-Mail", "Über ein Online-Formular", "Auch per WhatsApp oder Kurzformular in 2 Minuten"],
      stark: "Die Hürde für eine Bewerbung ist bei euch tief.",
      tipp: { titel: "Die Hürde für den ersten Kontakt senken", aufwand: "gering",
        text: "Ein komplettes Dossier ist für viele 14- und 15-Jährige eine grosse Hürde. Ein kurzer erster Kontakt bringt deutlich mehr Gespräche, das Dossier kann später folgen.",
        schritte: ["Kurzformular mit Name, Alter, Telefon und Wunschtermin anbieten", "WhatsApp als ersten Kontakt erlauben", "Dossier erst nach dem Schnuppern verlangen"] } },
    { b: "bewerbung", gewicht: 2,
      f: "Wie kann man bei euch eine Schnupperlehre anfragen?",
      a: ["Erst nach einer schriftlichen Bewerbung", "Nur per Telefon", "Per E-Mail oder Formular", "Termin direkt online wählen"],
      stark: "Schnupperlehren lassen sich bei euch einfach anfragen.",
      tipp: { titel: "Schnuppertage online buchbar machen", aufwand: "gering",
        text: "Viele Jugendliche trauen sich nicht, einen Betrieb anzurufen. Wenn sie selbst einen Termin wählen können, melden sich mehr.",
        schritte: ["Feste Schnuppertage pro Monat festlegen", "Freie Termine auf der Lehrstellenseite zum Anklicken anzeigen", "Automatische Bestätigung und Erinnerung am Vortag"] } },
    { b: "bewerbung", gewicht: 1,
      f: "Ist auf einen Blick klar, wer bei euch die Ansprechperson ist?",
      a: ["Nein, nur eine allgemeine Adresse", "Ein Name, aber kein direkter Kontakt", "Name mit Telefon und E-Mail", "Name, Foto und direkter Kontakt"],
      stark: "Jugendliche wissen genau, an wen sie sich wenden können.",
      tipp: { titel: "Der Lehrstelle ein Gesicht geben", aufwand: "gering",
        text: "Eine echte Person mit Foto senkt die Hemmschwelle. Jugendliche wissen dann, wer sich meldet und wen sie anrufen können.",
        schritte: ["Foto und Vorname der Berufsbildnerin oder des Berufsbildners zeigen", "Direkte Handynummer statt Zentrale angeben", "Ein Satz, warum ihr euch auf Bewerbungen freut"] } },

    { b: "ablauf", gewicht: 3,
      f: "Wie schnell meldet ihr euch nach einer Bewerbung?",
      a: ["Nach mehr als zwei Wochen", "Innerhalb von ein bis zwei Wochen", "Innerhalb einer Woche", "Innerhalb von 48 Stunden"],
      stark: "Ihr meldet euch schnell. Das ist ein grosser Vorteil.",
      tipp: { titel: "Innerhalb von 48 Stunden antworten", aufwand: "gering",
        text: "Jugendliche bewerben sich bei mehreren Betrieben gleichzeitig. Wer sich zuerst meldet, bekommt oft den Zuschlag.",
        schritte: ["Eine Person bestimmen, die Bewerbungen täglich anschaut", "Sofortige automatische Eingangsbestätigung einrichten", "Innerhalb von 48 Stunden kurz anrufen oder per WhatsApp antworten"] } },
    { b: "ablauf", gewicht: 2,
      f: "Wie läuft eine Schnupperlehre bei euch ab?",
      a: ["Spontan, je nach Arbeit", "Mitlaufen ohne festen Plan", "Fester Ablauf mit einer Betreuungsperson", "Fester Ablauf, eigene kleine Aufgabe und Feedbackgespräch"],
      stark: "Eure Schnupperlehre ist gut geplant und hinterlässt Eindruck.",
      tipp: { titel: "Den Schnuppertag als Erlebnis planen", aufwand: "mittel",
        text: "Der Schnuppertag entscheidet oft, wo jemand die Lehre macht. Ein klarer Ablauf und ein kleines eigenes Ergebnis bleiben in Erinnerung.",
        schritte: ["Einfachen Ablauf festlegen: Begrüssung, Baustelle, eigene Aufgabe, Abschluss", "Lernende als Gotte oder Götti für den Tag einsetzen", "Kurzes Feedbackgespräch am Schluss, auch für die Eltern"] } },
    { b: "ablauf", gewicht: 2,
      f: "Was passiert nach dem Schnuppertag?",
      a: ["Wir warten, bis eine Bewerbung kommt", "Wir melden uns, wenn wir Zeit haben", "Kurze Rückmeldung innerhalb einer Woche", "Persönliches Feedback und klare nächste Schritte innerhalb weniger Tage"],
      stark: "Nach dem Schnuppern wissen Jugendliche genau, wie es weitergeht.",
      tipp: { titel: "Nach dem Schnuppern aktiv nachfassen", aufwand: "gering",
        text: "Gute Kandidatinnen und Kandidaten schnuppern meist auch anderswo. Eine schnelle, persönliche Rückmeldung zeigt, dass ihr sie wirklich wollt.",
        schritte: ["Innerhalb von drei Tagen persönlich Rückmeldung geben", "Nächste Schritte und Termine klar nennen", "Bei Interesse direkt zum Lehrvertrag einladen"] } },
  ];
  const BEREICH_KEYS = Object.keys(BEREICHE);
  const antworten = [];
  let index = 0;
  let ergebnis = null;

  const intro = $("#check-intro");
  const ergebnisEl = $("#quiz-ergebnis");
  const stepsEl = $("#quiz-steps");
  const optionenEl = $("#quiz-optionen");
  const zurueck = $("#quiz-zurueck");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  stepsEl.innerHTML = BEREICH_KEYS.map((k) =>
    `<div class="quiz__step" data-bereich="${k}"><div class="quiz__step-bar"><span></span></div><span class="quiz__step-name">${BEREICHE[k].name}</span></div>`
  ).join("");

  function zeigeAbschnitt(el) {
    [intro, quiz, ergebnisEl].forEach((x) => (x.hidden = x !== el));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function aktualisiereSchritte() {
    BEREICH_KEYS.forEach((k) => {
      const nummern = FRAGEN.map((q, i) => (q.b === k ? i : -1)).filter((i) => i >= 0);
      const fertig = nummern.filter((i) => i < index).length;
      const step = $(`.quiz__step[data-bereich="${k}"]`, stepsEl);
      $("span", $(".quiz__step-bar", step)).style.width = (fertig / nummern.length) * 100 + "%";
      step.classList.toggle("is-active", FRAGEN[index] && FRAGEN[index].b === k);
      step.classList.toggle("is-done", fertig === nummern.length);
    });
  }

  function zeigeFrage() {
    const q = FRAGEN[index];
    $("#quiz-bereich").textContent = BEREICHE[q.b].name;
    $("#quiz-nummer").textContent = `Frage ${index + 1} von ${FRAGEN.length}`;
    $("#quiz-frage").textContent = q.f;
    const hinweis = $("#quiz-hinweis");
    hinweis.textContent = q.h || "";
    hinweis.hidden = !q.h;
    optionenEl.innerHTML = "";
    q.a.forEach((text, punkte) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "option" + (antworten[index] === punkte ? " is-selected" : "");
      b.setAttribute("aria-pressed", antworten[index] === punkte);
      b.innerHTML = `<span class="option__key">${punkte + 1}</span><span>${esc(text)}</span>`;
      b.addEventListener("click", () => waehle(punkte));
      optionenEl.appendChild(b);
    });
    zurueck.style.visibility = index === 0 ? "hidden" : "visible";
    aktualisiereSchritte();
    $(".quiz__card", quiz).classList.remove("is-entering");
    void quiz.offsetWidth;
    $(".quiz__card", quiz).classList.add("is-entering");
  }

  let gesperrt = false;
  function waehle(punkte) {
    if (gesperrt) return;
    gesperrt = true;
    antworten[index] = punkte;
    $$(".option", optionenEl).forEach((o, i) => {
      o.classList.toggle("is-selected", i === punkte);
      o.setAttribute("aria-pressed", i === punkte);
    });
    setTimeout(() => {
      gesperrt = false;
      index++;
      if (index < FRAGEN.length) {
        zeigeFrage();
        $("#quiz-frage").focus({ preventScroll: true });
      } else {
        zeigeErgebnis();
      }
    }, 260);
  }

  zurueck.addEventListener("click", () => {
    if (index > 0) { index--; zeigeFrage(); }
  });

  document.addEventListener("keydown", (e) => {
    if (quiz.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-4]$/.test(e.key)) waehle(Number(e.key) - 1);
    if (e.key === "Backspace" && index > 0) { e.preventDefault(); index--; zeigeFrage(); }
  });

  $("#check-start").addEventListener("click", () => {
    index = 0;
    antworten.length = 0;
    zeigeAbschnitt(quiz);
    zeigeFrage();
  });

  $("#check-neu").addEventListener("click", () => zeigeAbschnitt(intro));
  $("#check-drucken").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => { const d = $(".antworten"); if (d) d.open = true; });

  const stufeVon = (p) =>
    p < 40 ? { titel: "Hier gehen euch viele Bewerbungen verloren", klasse: "tief" }
      : p < 65 ? { titel: "Solide Basis mit klarem Potenzial", klasse: "mittel" }
      : p < 85 ? { titel: "Gut aufgestellt", klasse: "gut" }
      : { titel: "Vorbildlich aufgestellt", klasse: "gut" };
  const urteil = (p) => (p < 40 ? "Dringend" : p < 70 ? "Ausbaufähig" : "Stark");

  function zeigeErgebnis() {
    const prozent = Math.round((antworten.reduce((s, p) => s + p, 0) / (FRAGEN.length * 3)) * 100);
    const bereiche = BEREICH_KEYS.map((k) => {
      const idx = FRAGEN.map((q, i) => (q.b === k ? i : -1)).filter((i) => i >= 0);
      const p = Math.round((idx.reduce((s, i) => s + antworten[i], 0) / (idx.length * 3)) * 100);
      return { key: k, ...BEREICHE[k], prozent: p };
    });
    const sortiert = [...bereiche].sort((a, b) => a.prozent - b.prozent);
    const stufe = stufeVon(prozent);

    const hebel = FRAGEN.map((q, i) => ({ q, wert: (3 - antworten[i]) * q.gewicht, i }))
      .filter((h) => h.wert > 0)
      .sort((a, b) => b.wert - a.wert || a.i - b.i)
      .slice(0, 3);
    const staerken = FRAGEN.filter((q, i) => antworten[i] === 3).map((q) => q.stark);

    let text;
    if (sortiert[0].prozent === sortiert[3].prozent) {
      text = "Alle vier Bereiche liegen auf dem gleichen Niveau.";
    } else {
      text = `Am stärksten seid ihr im Bereich ${sortiert[3].name}, am meisten Potenzial liegt im Bereich ${sortiert[0].name}.`;
    }
    text += hebel.length
      ? " Mit den drei Hebeln unten holt ihr am meisten heraus."
      : " Ihr macht fast alles richtig.";

    ergebnis = {
      punkte: prozent,
      max: 100,
      stufe: stufe.titel,
      bereiche: bereiche.map((b) => `${b.name}: ${b.prozent}/100`),
      tipps: hebel.map((h) => `${h.q.tipp.titel}: ${h.q.tipp.text}`),
      antworten: FRAGEN.map((q, i) => q.f + " → " + q.a[antworten[i]]),
    };

    zeigeAbschnitt(ergebnisEl);

    const score = $("#score");
    score.className = "score score--" + stufe.klasse;
    score.setAttribute("aria-label", `${prozent} von 100 Punkten`);
    $("#score-stufe").textContent = stufe.titel;
    $("#score-text").textContent = text;
    zaehleHoch(prozent);

    $("#bereiche").innerHTML = bereiche.map((b) => `
      <div class="bereich bereich--${b.prozent < 40 ? "tief" : b.prozent < 70 ? "mittel" : "gut"}">
        <div class="bereich__kopf"><strong>${b.name}</strong><span>${b.prozent}</span></div>
        <div class="bereich__bar"><span style="--w:${b.prozent}%"></span></div>
        <p>${b.frage} <em>${urteil(b.prozent)}</em></p>
      </div>`).join("");

    $("#hebel").innerHTML = hebel.length
      ? hebel.map((h, n) => `
        <li class="hebel__item">
          <span class="hebel__nr">${n + 1}</span>
          <div>
            <div class="hebel__tags"><span>${BEREICHE[h.q.b].name}</span><span>Aufwand: ${h.q.tipp.aufwand}</span>${n === 0 ? "<span class=\"hebel__top\">Grösste Wirkung</span>" : ""}</div>
            <h3>${h.q.tipp.titel}</h3>
            <p>${h.q.tipp.text}</p>
            <p class="hebel__label">So geht ihr vor</p>
            <ul>${h.q.tipp.schritte.map((s) => `<li>${s}</li>`).join("")}</ul>
          </div>
        </li>`).join("")
      : `<li class="hebel__item hebel__item--leer"><div><h3>Keine dringenden Hebel</h3><p>Ihr seid in allen Bereichen stark. Im Gespräch zeigen wir euch gerne, wie ihr euren Vorsprung haltet.</p></div></li>`;

    $("#staerken-box").hidden = staerken.length === 0;
    $("#staerken").innerHTML = staerken.map((s) => `<li>${s}</li>`).join("");

    $("#antworten-liste").innerHTML = FRAGEN.map((q, i) =>
      `<li><span>${q.f}</span><strong>${esc(q.a[antworten[i]])}</strong><em class="punkte punkte--${antworten[i]}">${antworten[i]}/3</em></li>`
    ).join("");

    requestAnimationFrame(() => $$(".bereich__bar span").forEach((s) => s.classList.add("is-voll")));
  }

  function zaehleHoch(ziel) {
    const score = $("#score");
    const zahl = $("#score-zahl");
    const start = performance.now();
    const dauer = 900;
    function schritt(t) {
      const f = Math.min(1, (t - start) / dauer);
      const wert = Math.round(ziel * (1 - Math.pow(1 - f, 3)));
      zahl.textContent = wert;
      score.style.setProperty("--p", wert);
      if (f < 1) requestAnimationFrame(schritt);
    }
    requestAnimationFrame(schritt);
  }

  const checkForm = $("#check-form");
  verbindeFormular(checkForm, {
    typ: "check",
    fehlerText: "Bitte eine gültige E-Mail angeben.",
    extra: () => ergebnis,
    erfolg: (a, d, status) => {
      if (a.manuell) {
        // Ergebnis geht als E-Mail an euch selbst, Lehrwerk in Kopie
        return versandKnoepfe(status, {
          an: d.email,
          cc: KONTAKT_EMAIL,
          ...nachricht("check", d),
          hinweis: "Die E-Mail mit eurem Ergebnis ist fertig vorbereitet (an euch, Lehrwerk in Kopie). Einfach absenden.",
        });
      }
      zeigeStatus(status, "Ist unterwegs! Schaut in euer Postfach.", "ok");
      checkForm.reset();
    },
  });
}


// =====================================================================
//  start.html: Start-Fragebogen für Pilotkunden
// =====================================================================
const startForm = $("#start-form");
if (startForm) {
  // Felder aus dem Link vorausfüllen (kommt aus der automatischen E-Mail)
  const p = new URLSearchParams(location.search);
  ["kunde", "betrieb", "email"].forEach((k) => {
    if (p.get(k) && startForm.elements[k]) startForm.elements[k].value = p.get(k);
  });
  if (p.get("name")) startForm.elements.kontaktperson.value = p.get("name");
  if (p.get("betrieb")) $("#start-titel").textContent = `Willkommen, ${p.get("betrieb")}!`;

  verbindeFormular(startForm, {
    typ: "onboarding",
    fehlerText: "Bitte alle Pflichtfelder (*) ausfüllen.",
    erfolg: (a, d) => {
      if (a.manuell) {
        return versandKnoepfe($(".form__status", startForm), {
          ...nachricht("start", d),
          hinweis: "Eure Antworten sind fertig vorbereitet. Schickt sie uns per E-Mail, dann melden wir uns mit dem Drehtermin.",
        });
      }
      startForm.hidden = true;
      $("#start-fertig").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  });
}

// =====================================================================
//  beispiel-betrieb.html: Schnupperlehre und Kurzbewerbung
// =====================================================================
const slotsEl = $("#slots");
const applyForm = $("#apply-form");
let schnupperTag = null;
if (slotsEl) {
  const termine = [];
  const tag = new Date();
  tag.setDate(tag.getDate() + 7);
  while (termine.length < 6) {
    tag.setDate(tag.getDate() + 1);
    const ferien = (tag.getMonth() === 11 && tag.getDate() >= 22) || (tag.getMonth() === 0 && tag.getDate() <= 4);
    if (!ferien && (tag.getDay() === 1 || tag.getDay() === 4)) termine.push(new Date(tag.setHours(7, 0, 0, 0)));
  }
  const slotStatus = $("#slot-status");
  termine.forEach((datum) => {
    const btn = document.createElement("button");
    btn.className = "slot";
    btn.type = "button";
    const text = datum.toLocaleDateString("de-CH", { day: "numeric", month: "long" });
    btn.innerHTML = `<strong>${WOCHENTAGE[datum.getDay()]}</strong>${text}, 7:00–16:30`;
    btn.addEventListener("click", () => {
      $$(".slot", slotsEl).forEach((s) => s.classList.remove("selected"));
      btn.classList.add("selected");
      schnupperTag = datum;
      zeigeStatus(slotStatus, `${WOCHENTAGE[datum.getDay()]}, ${text} gewählt. Fülle unten kurz deine Angaben aus.`, "ok");
      $("#bewerben").scrollIntoView({ behavior: "smooth" });
    });
    slotsEl.appendChild(btn);
  });
}

if (applyForm) {
  verbindeFormular(applyForm, {
    typ: "bewerbung",
    fehlerText: "Bitte Name, Alter und Handynummer ausfüllen.",
    extra: () => ({
      kunde: applyForm.dataset.kunde,
      termin: schnupperTag ? `${WOCHENTAGE[schnupperTag.getDay()]}, ${schnupperTag.toLocaleDateString("de-CH")}` : "",
      terminDatum: schnupperTag ? schnupperTag.toISOString() : "",
    }),
    erfolg: (a, d, status) => {
      if (a.manuell) {
        return zeigeStatus(status, "Beispielseite: Auf einer echten Lehrstellenseite käme deine Bewerbung jetzt direkt beim Betrieb an. Hier wurde nichts gesendet.", "ok");
      }
      zeigeStatus(status, d.termin
        ? `Danke! Wir rufen dich an, um den Schnuppertag (${d.termin}) zu bestätigen.`
        : "Danke! Wir rufen dich in den nächsten Tagen an.", "ok");
      applyForm.reset();
    },
  });
}

// Links wie "beispiel-betrieb.html#schnuppern" sicher zum Abschnitt führen,
// auch wenn Inhalte (z.B. Schnuppertermine) erst nach dem Laden erzeugt werden.
if (location.hash.length > 1) {
  const sprungZiel = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (sprungZiel) {
    window.addEventListener("load", () => sprungZiel.scrollIntoView({ block: "start" }));
  }
}

// WhatsApp-Knöpfe (Beispielseite und Handy auf der Startseite) öffnen direkt einen Chat
$$("#whatsapp-btn, [data-whatsapp]").forEach((btn) => {
  const text = "Hallo Lehrwerk, ich habe auf eurer Beispielseite den WhatsApp-Knopf ausprobiert.";
  btn.href = `https://wa.me/${CONFIG.WHATSAPP_NUMMER}?text=${encodeURIComponent(text)}`;
  btn.target = "_blank";
  btn.rel = "noopener";
});

// =====================================================================
//  beispiel-betrieb.html: Video-Vorschau und "Passt das zu dir?"
// =====================================================================
if (document.body.classList.contains("demo")) {
  // Video-Platzhalter
  const poster = $(".video-poster");
  if (poster) {
    poster.addEventListener("click", () => {
      poster.classList.add("is-gespielt");
      $(".video-demo-text").hidden = false;
    });
  }

  // "Passt das zu dir?"
  const passt = $("#passt-optionen");
  if (passt) {
    const ergebnis = $("#passt-ergebnis");
    const knoepfe = $$("button", passt);
    knoepfe.forEach((k) => k.addEventListener("click", () => {
      k.setAttribute("aria-pressed", k.getAttribute("aria-pressed") !== "true");
      const n = knoepfe.filter((x) => x.getAttribute("aria-pressed") === "true").length;
      const von = `${n} von ${knoepfe.length}.`;
      ergebnis.classList.toggle("is-gut", n >= 4);
      ergebnis.innerHTML = n === 0 ? "Tippe auf die Punkte, die zu dir passen."
        : n < 3 ? `${von} Komm schnuppern und finde heraus, ob es dir gefällt.`
        : n < 5 ? `${von} Das passt gut! <a href="#schnuppern">Schnuppertag wählen</a>`
        : `${von} Du bist wie gemacht dafür! <a href="#schnuppern">Schnuppertag wählen</a>`;
    }));
  }
}
