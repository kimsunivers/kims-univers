// Datoer gemmes som tekst i dansk tid: "YYYY-MM-DDTHH:mm".
// Vi parser dem selv, så der aldrig opstår tidszonefejl.
// Samme logik findes i src/assets/js/site.js til browseren.

const UGEDAGE = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const MAANEDER = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

const pad = (n) => String(n).padStart(2, "0");

/** Læser "YYYY-MM-DDTHH:mm" (eller kun dato). Tåler også et Date-objekt. */
export function parseDato(vaerdi) {
  if (!vaerdi) return null;
  if (vaerdi instanceof Date) {
    // YAML kan i værste fald have læst en dato som UTC. Vi læser den som "væguret".
    return {
      aar: vaerdi.getUTCFullYear(), maaned: vaerdi.getUTCMonth() + 1, dag: vaerdi.getUTCDate(),
      time: vaerdi.getUTCHours(), minut: vaerdi.getUTCMinutes(), harTid: true,
    };
  }
  const m = String(vaerdi).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  return {
    aar: +m[1], maaned: +m[2], dag: +m[3],
    time: m[4] ? +m[4] : 0, minut: m[5] ? +m[5] : 0, harTid: Boolean(m[4]),
  };
}

/** "2027-03-12" for en parset dato */
export function datoNoegle(d) {
  return d ? `${d.aar}-${pad(d.maaned)}-${pad(d.dag)}` : "";
}

/** Dagens dato i dansk tid som "YYYY-MM-DD" */
export function idagDK(nu = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit" }).format(nu);
}

function ugedag(d) {
  return UGEDAGE[new Date(Date.UTC(d.aar, d.maaned - 1, d.dag)).getUTCDay()];
}

/** "torsdag d. 12. marts 2027" */
export function datoTekst(vaerdi) {
  const d = parseDato(vaerdi);
  if (!d) return "";
  return `${ugedag(d)} d. ${d.dag}. ${MAANEDER[d.maaned - 1]} ${d.aar}`;
}

/** "kl. 19.00" */
export function klokkeTekst(vaerdi) {
  const d = parseDato(vaerdi);
  if (!d || !d.harTid) return "";
  return `kl. ${pad(d.time)}.${pad(d.minut)}`;
}

/** Samlet tekst for et arrangement: "torsdag d. 12. marts 2027, kl. 19.00 til 21.30" */
export function periodeTekst(start, slut) {
  const s = parseDato(start);
  if (!s) return "";
  const e = parseDato(slut);
  let tekst = datoTekst(start);
  if (s.harTid) tekst += `, kl. ${pad(s.time)}.${pad(s.minut)}`;
  if (e) {
    if (datoNoegle(e) !== datoNoegle(s)) {
      tekst += ` til ${datoTekst(slut)}`;
      if (e.harTid) tekst += `, kl. ${pad(e.time)}.${pad(e.minut)}`;
    } else if (e.harTid) {
      tekst += ` til ${pad(e.time)}.${pad(e.minut)}`;
    }
  }
  return tekst;
}

/** Kort dato til kalenderblad: { dag: "12", maaned: "mar" } */
export function kalenderblad(vaerdi) {
  const d = parseDato(vaerdi);
  if (!d) return { dag: "", maaned: "" };
  return { dag: String(d.dag), maaned: MAANEDER[d.maaned - 1].slice(0, 3) };
}

// Sommertid i EU: fra sidste søndag i marts kl. 02 til sidste søndag i oktober kl. 03.
function sidsteSoendag(aar, maaned) {
  const sidste = new Date(Date.UTC(aar, maaned, 0)); // sidste dag i måneden
  return sidste.getUTCDate() - sidste.getUTCDay();
}

function offsetDK(d) {
  const start = sidsteSoendag(d.aar, 3);
  const slut = sidsteSoendag(d.aar, 10);
  const v = d.maaned * 10000 + d.dag * 100 + d.time;
  const sommer = v >= 3 * 10000 + start * 100 + 2 && v < 10 * 10000 + slut * 100 + 3;
  return sommer ? "+02:00" : "+01:00";
}

/** ISO 8601 med dansk tidszone til strukturerede data, fx "2027-03-12T19:00:00+01:00" */
export function isoDK(vaerdi) {
  const d = parseDato(vaerdi);
  if (!d) return "";
  if (!d.harTid) return datoNoegle(d);
  return `${datoNoegle(d)}T${pad(d.time)}:${pad(d.minut)}:00${offsetDK(d)}`;
}

/** Er arrangementet afholdt? Det forsvinder dagen efter slutdatoen (eller startdatoen). */
export function erAfholdt(start, slut, idag = idagDK()) {
  const sidsteDag = parseDato(slut) || parseDato(start);
  if (!sidsteDag) return false;
  return datoNoegle(sidsteDag) < idag;
}

/** Den dato, browseren skal sammenligne med */
export function sidsteDagNoegle(start, slut) {
  return datoNoegle(parseDato(slut) || parseDato(start));
}
