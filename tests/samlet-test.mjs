// Samlet test af hjemmesiden: `npm test`
// Bygger siden og gennemgår ALLE sider på mobil (375 px) og computer (1366 px).
// Tjekker: JavaScript-fejl, brudte links og billeder, vandret scroll, alt-tekster,
// titler og beskrivelser, klikflader, pladsholdertekst og tidsstyring af events.
// Skærmbilleder gemmes i tests/skaermbilleder/.
//
// Kræver Playwright med Chromium (npx playwright install chromium).

import { createServer } from "node:http";
import { readFile, mkdir, rm, stat, cp, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }

const ROD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKAERM = path.join(ROD, "tests/skaermbilleder");
const PORT = 8092;

const typer = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain", ".jpg": "image/jpeg", ".png": "image/png" };

function server(mappe, port) {
  return createServer(async (req, res) => {
    let sti = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let fil = path.join(mappe, sti);
    try {
      if ((await stat(fil)).isDirectory()) fil = path.join(fil, "index.html");
      await stat(fil);
      res.writeHead(200, { "content-type": typer[path.extname(fil)] || "application/octet-stream" }).end(await readFile(fil));
    } catch {
      res.writeHead(404, { "content-type": typer[".html"] }).end(await readFile(path.join(mappe, "404.html")));
    }
  }).listen(port);
}

function byg(cwd, ud) {
  execFileSync(process.execPath, [path.join(ROD, "node_modules/@11ty/eleventy/cmd.cjs"), `--output=${ud}`, "--quiet"], { cwd, stdio: "pipe" });
}

const problemer = [];
const advarsler = [];
const fejl = (s) => problemer.push(s);

// ---------- 1. Byg og gennemgå alle sider ----------
console.log("Bygger siden ...");
byg(ROD, path.join(ROD, "_site"));
const srv = server(path.join(ROD, "_site"), PORT);
const BASE = `http://localhost:${PORT}`;

await rm(SKAERM, { recursive: true, force: true });
await mkdir(SKAERM, { recursive: true });
const browser = await chromium.launch();

// Find alle sider ved at følge links fra forsiden
const sider = new Set(["/", "/findes-ikke/"]);
{
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const koe = ["/"];
  while (koe.length) {
    const url = koe.shift();
    await p.goto(BASE + url);
    const links = await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
    for (const h of links) {
      if (!h.startsWith("/") || h.startsWith("//")) continue;
      const ren = h.split("#")[0].split("?")[0];
      if (!sider.has(ren)) { sider.add(ren); if (!/\.\w+$/.test(ren)) koe.push(ren); }
    }
  }
  const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
  for (const m of sitemap.matchAll(/<loc>[^<]*?(\/[^<]*)<\/loc>/g)) {
    const sti = new URL(m[1], "http://x").pathname;
    if (!sider.has(sti)) { sider.add(sti); advarsler.push(`${sti} står i sitemap, men der linkes ikke til den`); }
  }
  await ctx.close();
}
const htmlSider = [...sider].filter((s) => !/\.\w+$/.test(s) || s.endsWith(".html"));
console.log(`Tester ${htmlSider.length} sider på mobil og computer ...`);

const titler = new Map();
const beskrivelser = new Map();
const pladsholdere = new Set();

for (const [navn, viewport] of [["mobil", { width: 375, height: 812 }], ["computer", { width: 1366, height: 900 }]]) {
  // Uden animationer, så skærmbillederne viser den færdige side
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: "da-DK", timezoneId: "Europe/Copenhagen", reducedMotion: "reduce" });
  for (const url of htmlSider) {
    const p = await ctx.newPage();
    const jsFejl = [];
    p.on("pageerror", (e) => jsFejl.push(e.message));
    p.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) jsFejl.push(m.text()); });
    const svar = await p.goto(BASE + url, { waitUntil: "networkidle" });
    const status = svar.status();
    if (status !== 200 && url !== "/findes-ikke/") fejl(`${url}: svarer ${status}`);

    // Scroll hele vejen ned, så alle billeder indlæses
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 40)); }
      window.scrollTo({ top: 0, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 500));
    });
    await p.waitForLoadState("networkidle");
    // Sørg for, at også billeder længst nede er hentet, før de tjekkes
    await p.evaluate(async () => {
      await Promise.all([...document.images].map((i) => {
        if (i.loading === "lazy") i.loading = "eager";
        return i.complete && i.naturalWidth ? 0 : new Promise((ok) => { i.addEventListener("load", ok, { once: true }); i.addEventListener("error", ok, { once: true }); setTimeout(ok, 6000); });
      }));
    });

    const r = await p.evaluate(() => {
      const synlig = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 0 && b.height > 0; };
      const ud = {};
      ud.vandret = document.documentElement.scrollWidth > window.innerWidth + 1;
      ud.bredeElementer = ud.vandret ? [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && synlig(e)).slice(0, 5).map((e) => e.tagName + "." + e.className) : [];
      ud.titel = document.title;
      ud.beskrivelse = document.querySelector('meta[name="description"]')?.content || "";
      ud.noindex = !!document.querySelector('meta[name="robots"][content*="noindex"]');
      ud.h1 = document.querySelectorAll("h1").length;
      ud.brudteBilleder = [...document.images].filter((i) => synlig(i) && (!i.complete || i.naturalWidth === 0)).map((i) => i.currentSrc || i.src);
      ud.udenAlt = [...document.images].filter((i) => !i.hasAttribute("alt")).map((i) => i.src);
      ud.tommeLinks = [...document.querySelectorAll("a, button")].filter((a) => synlig(a) && !a.textContent.trim() && !a.getAttribute("aria-label")).map((a) => a.outerHTML.slice(0, 80));
      // Klikflader: knapper og menulinks skal være mindst 44 px høje. Links inde i brødtekst tæller ikke.
      ud.smaaKlik = [...document.querySelectorAll("a, button, summary")].filter((el) => {
        if (!synlig(el)) return false;
        if (el.closest("p, li.event, dd, .brødtekst, .harmonika__tekst, figcaption") && !el.classList.contains("knap") && !el.classList.contains("pille")) return false;
        const b = el.getBoundingClientRect();
        return b.height < 43.5 || b.width < 43.5;
      }).map((el) => `${el.tagName.toLowerCase()} "${el.textContent.trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
      ud.labels = [...document.querySelectorAll("input, select, textarea")].filter((i) => i.type !== "hidden" && !i.labels?.length && !i.getAttribute("aria-label")).length;
      const tekst = document.body.innerText;
      ud.pladsholdere = [...tekst.matchAll(/\[?PLADSHOLDER[^\]\n]*\]?/gi)].map((m) => m[0].slice(0, 90));
      ud.lorem = /lorem ipsum/i.test(tekst);
      ud.ldJson = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { return JSON.parse(s.textContent)["@type"]; } catch { return "UGYLDIG"; } });
      ud.links = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
      return ud;
    });

    const n = `${url}: [${navn}]`;
    if (jsFejl.length) fejl(`${n} JavaScript-fejl: ${jsFejl.join(" | ")}`);
    if (r.vandret) fejl(`${n} vandret scroll (${r.bredeElementer.join(", ")})`);
    if (r.brudteBilleder.length) fejl(`${n} billeder der ikke vises: ${r.brudteBilleder.join(", ")}`);
    if (r.udenAlt.length) fejl(`${n} billeder uden alt-tekst: ${r.udenAlt.join(", ")}`);
    if (r.tommeLinks.length) fejl(`${n} links/knapper uden tekst: ${r.tommeLinks.join(", ")}`);
    if (r.smaaKlik.length) fejl(`${n} klikflader under 44 px: ${r.smaaKlik.join("; ")}`);
    if (r.labels) fejl(`${n} ${r.labels} formularfelter uden label`);
    if (r.h1 !== 1) fejl(`${n} har ${r.h1} h1-overskrifter (skal være 1)`);
    if (!r.titel) fejl(`${n} mangler titel`);
    if (!r.beskrivelse) fejl(`${n} mangler beskrivelse`);
    if (r.lorem) fejl(`${n} indeholder lorem ipsum`);
    if (r.ldJson.includes("UGYLDIG")) fejl(`${n} ugyldige strukturerede data`);
    if (url === "/" && !r.ldJson.includes("LocalBusiness")) fejl(`${n} mangler LocalBusiness`);
    if (url.startsWith("/arrangementer/") && url !== "/arrangementer/" && !r.ldJson.includes("Event")) fejl(`${n} mangler Event-data`);
    r.pladsholdere.forEach((t) => pladsholdere.add(`${url}: ${t}`));
    if (navn === "computer" && !r.noindex) {
      if (titler.has(r.titel)) fejl(`Samme titel på ${url} og ${titler.get(r.titel)}`);
      if (beskrivelser.has(r.beskrivelse)) fejl(`Samme beskrivelse på ${url} og ${beskrivelser.get(r.beskrivelse)}`);
      titler.set(r.titel, url);
      beskrivelser.set(r.beskrivelse, url);
    }
    // Interne links skal føre til noget
    for (const h of r.links) {
      if (!h.startsWith("/") || h.startsWith("//")) continue;
      const svar = await fetch(BASE + h.split("#")[0]);
      if (svar.status !== 200) fejl(`${n} brudt link: ${h} (${svar.status})`);
    }
    const filnavn = (url.replace(/^\/|\/$/g, "").replace(/\//g, "_") || "forside") + `-${navn}.png`;
    await p.screenshot({ path: path.join(SKAERM, filnavn), fullPage: true });
    await p.close();
  }
  await ctx.close();
}

// Robots og sitemap
const robots = await (await fetch(`${BASE}/robots.txt`)).text();
if (!/Sitemap: https?:\/\//.test(robots)) fejl("robots.txt mangler link til sitemap");
const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
for (const s of ["/404.html", "/inspiration/"]) if (sitemap.includes(s) && s === "/404.html") fejl(`${s} må ikke stå i sitemap`);
srv.close();

// ---------- 1b. Animationer: alt bliver synligt, når man scroller hele siden igennem ----------
{
  const s3 = server(path.join(ROD, "_site"), PORT + 2);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  for (const url of htmlSider) {
    const p = await ctx.newPage();
    const jsFejl = [];
    p.on("pageerror", (e) => jsFejl.push(e.message));
    await p.goto(`http://localhost:${PORT + 2}${url}`, { waitUntil: "networkidle" });
    await p.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 250) { window.scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); }
    });
    await p.waitForTimeout(1500);
    const skjulte = await p.evaluate(() => [...document.querySelectorAll(".afslor:not(.vist)")].map((e) => e.className).slice(0, 5));
    if (skjulte.length) fejl(`${url}: elementer forbliver usynlige efter scroll: ${skjulte.join(", ")}`);
    const hero = await p.evaluate(() => { const h = document.querySelector(".hero__overskrift"); return h ? getComputedStyle(h).opacity : "1"; });
    if (hero !== "1") fejl(`${url}: overskriften i toppen bliver ikke synlig (opacity ${hero})`);
    if (jsFejl.length) fejl(`${url}: JavaScript-fejl med animationer: ${jsFejl.join(" | ")}`);
    await p.close();
  }
  await ctx.close();
  s3.close();
}

// ---------- 2. Events: forsvinder dagen efter, både ved build og i browseren ----------
console.log("Tester events og datoer ...");
{
  const tmp = await mkdtemp(path.join(os.tmpdir(), "kim-eventtest-"));
  for (const f of ["src", "package.json", "eleventy.config.js"]) await cp(path.join(ROD, f), path.join(tmp, f), { recursive: true });
  await symlink(path.join(ROD, "node_modules"), path.join(tmp, "node_modules"));
  const idag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date());
  const lav = (navn, start, slut) => writeFile(path.join(tmp, `src/arrangementer/${navn}.md`),
    `---\ntitel: "Test ${navn}"\ntype: "Foredrag"\nstart: "${start}"\nslut: "${slut}"\nsted: "Helsingør"\nkort_tekst: "Test"\nvis: true\n---\nTest\n`);
  await lav("i-dag", `${idag}T10:00`, `${idag}T12:00`);
  await lav("i-fremtiden", "2035-03-29T19:00", "2035-03-29T21:00");
  await lav("i-gaar", "2020-01-01T19:00", "2020-01-01T21:00");
  byg(tmp, path.join(tmp, "_site"));
  const liste = await readFile(path.join(tmp, "_site/arrangementer/index.html"), "utf8");
  if (!liste.includes("Test i-dag")) fejl("Event i dag vises ikke på listen");
  if (!liste.includes("Test i-fremtiden")) fejl("Event i fremtiden vises ikke på listen");
  if (liste.includes("Test i-gaar")) fejl("Afholdt event vises stadig på listen ved build");
  const fremtid = await readFile(path.join(tmp, "_site/arrangementer/i-fremtiden/index.html"), "utf8");
  if (!fremtid.includes("2035-03-29T19:00:00+02:00")) fejl("Event-data har forkert tidszone (sommertid forventes 29. marts 2035)");
  if (!fremtid.includes("torsdag d. 29. marts 2035, kl. 19.00 til 21.00")) fejl("Dato vises forkert på eventsiden");
  const gammel = await readFile(path.join(tmp, "_site/arrangementer/i-gaar/index.html"), "utf8");
  if (!gammel.includes('name="robots" content="noindex"')) fejl("Afholdt event mangler noindex");
  const sm = await readFile(path.join(tmp, "_site/sitemap.xml"), "utf8");
  if (sm.includes("i-gaar")) fejl("Afholdt event står i sitemap");

  // I browseren: lad det blive i morgen, uden ny build
  const s2 = server(path.join(tmp, "_site"), PORT + 1);
  const ctx = await browser.newContext({ timezoneId: "Europe/Copenhagen" });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(Date.now() + 36 * 3600 * 1000) });
  await p.goto(`http://localhost:${PORT + 1}/arrangementer/`);
  const synligIdag = await p.locator("text=Test i-dag").isVisible();
  const synligFremtid = await p.locator("text=Test i-fremtiden").isVisible();
  if (synligIdag) fejl("Dagens event skjules ikke i browseren dagen efter");
  if (!synligFremtid) fejl("Fremtidigt event forsvandt i browseren");
  await p.goto(`http://localhost:${PORT + 1}/`);
  if (await p.locator("text=Test i-dag").isVisible()) fejl("Dagens event skjules ikke på forsiden dagen efter");
  await p.goto(`http://localhost:${PORT + 1}/arrangementer/i-dag/`);
  if (!(await p.locator("[data-afholdt-besked]").isVisible())) fejl("Eventsiden viser ikke 'afholdt' dagen efter");
  if (await p.locator("[data-tilmelding]").isVisible()) fejl("Tilmelding vises stadig dagen efter");
  // Kun afholdte events tilbage: tom-tekst skal vises
  await p.clock.setFixedTime(new Date("2036-01-01T12:00:00Z"));
  await p.goto(`http://localhost:${PORT + 1}/arrangementer/`);
  if (!(await p.locator("[data-tom]").isVisible())) fejl("Tom-teksten vises ikke, når alle events er afholdt");
  await ctx.close();
  s2.close();
  await rm(tmp, { recursive: true, force: true });
}
await browser.close();

// ---------- Resultat ----------
console.log(`\nSkærmbilleder: tests/skaermbilleder/ (${htmlSider.length * 2} stk.)`);
if (pladsholdere.size) console.log(`\nPladsholdere der skal skiftes ud før lancering (${pladsholdere.size}):\n  ` + [...pladsholdere].join("\n  "));
if (advarsler.length) console.log("\nAdvarsler:\n  " + advarsler.join("\n  "));
if (problemer.length) {
  console.log(`\nFEJL (${problemer.length}):\n  ` + problemer.join("\n  "));
  process.exit(1);
}
console.log("\nAlle tjek bestået.");
