// Felttest af kontrolpanelet: `npm run test:felter`
//
// 1. Kopierer projektet til en midlertidig mappe (dine rigtige filer røres ikke).
// 2. Åbner kontrolpanelet i en browser og skriver en unik testværdi i HVERT tekst-, tal- og datofelt.
// 3. Gemmer og tjekker, at værdien er havnet i præcis den fil, som feltet hører til.
// 4. Bygger siden og tjekker, at hver værdi faktisk vises på hjemmesiden.
// Billedfelter testes ved at sætte et nyt billede direkte i filen.
//
// Kræver Playwright med Chromium (npx playwright install chromium).

import { cp, mkdtemp, readFile, writeFile, readdir, symlink, rm, mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projektFiler, forberedSide, opfsInit, laesFil } from "./cms-hjaelper.mjs";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }

const ROD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TMP = await mkdtemp(path.join(os.tmpdir(), "kim-felttest-"));
const PORT = 8091;
const SVELTIA_VERSION = (await readFile(path.join(ROD, "src/admin/index.html"), "utf8")).match(/@sveltia\/cms@([\d.]+)/)[1];

// ---------- forbered kopi ----------
for (const f of ["src", "package.json", "eleventy.config.js"]) await cp(path.join(ROD, f), path.join(TMP, f), { recursive: true });
await symlink(path.join(ROD, "node_modules"), path.join(TMP, "node_modules"));

const config = yaml.load(await readFile(path.join(TMP, "src/admin/config.yml"), "utf8"));

// Mål: én pr. fil i kontrolpanelet
const maal = [];
for (const c of config.collections) {
  if (c.files) for (const f of c.files) maal.push({ hash: `#/collections/${c.name}/entries/${f.name}`, fil: f.file, felter: f.fields, navn: `${c.label} > ${f.label}` });
  if (c.folder) {
    const filer = (await readdir(path.join(TMP, c.folder))).filter((n) => n.endsWith(".md"));
    if (!filer.length) {
      // Ingen sider i mappen (fx ingen events lige nu): testen laver selv en i sin midlertidige kopi
      const felter = Object.fromEntries(c.fields.filter((f) => f.name !== "body").map((f) => [f.name, f.widget === "datetime" ? "2030-01-15T18:00" : f.widget === "boolean" ? true : f.widget === "image" ? "" : "Felttest"]));
      await writeFile(path.join(TMP, c.folder, "felttest.md"), `---\n${yaml.dump(felter)}---\n\nFelttest\n`);
      filer.push("felttest.md");
    }
    for (const n of filer) {
      const slug = n.replace(/\.md$/, "");
      maal.push({ hash: `#/collections/${c.name}/entries/${slug}`, fil: `${c.folder}/${n}`, felter: c.fields, navn: `${c.label} > ${slug}`, mappe: true });
    }
  }
}

// Billeder og synlighed sættes direkte i filerne, før kontrolpanelet åbnes
let billedNr = 0;
const forventninger = [];
const kildeBillede = path.join(TMP, "src/assets/uploads/kim-velkommen.webp");

function* gennemgaa(felter, prefix = "") {
  for (const f of felter) {
    const sti = prefix ? `${prefix}.${f.name}` : f.name;
    if (f.widget === "object") yield* gennemgaa(f.fields, sti);
    else if (f.widget === "list" && f.fields) yield* gennemgaa(f.fields, `${sti}.0`);
    else yield { felt: f, sti };
  }
}
function saetSti(obj, sti, vaerdi) {
  const dele = sti.split(".");
  let o = obj;
  // Tomme lister og objekter (fx ingen videoer endnu) oprettes undervejs
  dele.slice(0, -1).forEach((d, i) => { if (o[d] == null) o[d] = /^\d+$/.test(dele[i + 1]) ? [] : {}; o = o[d]; });
  o[dele.at(-1)] = vaerdi;
}
async function aendrFil(fil, fn) {
  const p = path.join(TMP, fil);
  const tekst = await readFile(p, "utf8");
  if (fil.endsWith(".json")) {
    const data = JSON.parse(tekst);
    fn(data);
    await writeFile(p, JSON.stringify(data, null, 2));
  } else {
    const m = tekst.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    const data = yaml.load(m[1]);
    fn(data);
    await writeFile(p, `---\n${yaml.dump(data)}---\n${m[2]}`);
  }
}

for (const m of maal) {
  await aendrFil(m.fil, (data) => {
    for (const { felt, sti } of gennemgaa(m.felter)) {
      if (felt.widget === "image") {
        const navn = `felttest-${++billedNr}.webp`;
        saetSti(data, sti, `/assets/uploads/${navn}`);
        forventninger.push({ maal: m.navn, sti, type: "image", vaerdi: `/assets/uploads/${navn}`, fil: m.fil, billede: true });
      }
      // Alt der kan skjules, slås til, så det kan ses på siden
      if (felt.widget === "boolean" && /^(vis|samtykke|forside|ydelsesside)$/.test(felt.name)) saetSti(data, sti, true);
    }
  });
}
for (let i = 1; i <= billedNr; i++) await cp(kildeBillede, path.join(TMP, `src/assets/uploads/felttest-${i}.webp`));

// ---------- kontrolpanelet ----------
const server = createServer(async (req, res) => {
  const u = new URL(req.url, "http://x").pathname;
  const f = { "/": "src/admin/index.html", "/config.yml": "src/admin/config.yml", "/favicon.svg": "src/assets/favicon.svg" }[u];
  if (!f) return res.writeHead(404).end();
  const type = u === "/" ? "text/html" : u.endsWith(".svg") ? "image/svg+xml" : "text/yaml";
  res.writeHead(200, { "content-type": type }).end(await readFile(path.join(TMP, f)));
}).listen(PORT);

const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: "en-US", viewport: { width: 1400, height: 1000 } });
if (process.env.SVELTIA_DIST) {
  // Uden internet: hent Sveltia fra en lokal kopi af npm-pakken
  await ctx.route(`https://unpkg.com/@sveltia/cms@${SVELTIA_VERSION}/**`, async (route) => {
    const rel = new URL(route.request().url()).pathname.replace(`/@sveltia/cms@${SVELTIA_VERSION}/`, "");
    try {
      await route.fulfill({ body: await readFile(path.join(process.env.SVELTIA_DIST, rel)), contentType: rel.endsWith(".js") ? "text/javascript" : undefined });
    } catch { await route.fulfill({ status: 404 }); }
  });
}
const side = await ctx.newPage();
const fejl = [];
side.on("pageerror", (e) => fejl.push(e.message));
await side.addInitScript(opfsInit);
await side.goto(`http://localhost:${PORT}/`);
await forberedSide(side, await projektFiler(TMP));
await side.getByRole("button", { name: /local repository/i }).click();
await side.waitForSelector("text=Collections", { timeout: 20000 });

let nr = 0;
const token = () => `Fx${++nr}q${"abcdefghij"[nr % 10]}z`;
const MAANEDER = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

for (const m of maal) {
  // Gå først til listen, så vi er sikre på, at den rigtige fil åbnes bagefter
  await side.evaluate((h) => { location.hash = h; }, m.hash.replace(/\/entries\/.*$/, ""));
  await side.waitForFunction(() => !document.querySelector("[data-key-path]"), null, { timeout: 15000 });
  await side.evaluate((h) => { location.hash = h; }, m.hash);
  await side.waitForSelector("[data-key-path]", { timeout: 15000 });
  await side.waitForTimeout(600);
  // Fold første punkt ud i lister
  for (const liste of await side.locator('[data-field-type="list"]').all()) {
    const pil = liste.locator('button:has-text("chevron_right")').first();
    if (await pil.count()) await pil.click();
  }
  await side.waitForTimeout(300);

  for (const { felt, sti } of gennemgaa(m.felter)) {
    const sektion = side.locator(`[data-key-path="${sti}"]`).first();
    // Kontrolpanelet viser først felterne, når man scroller ned til dem
    const foraelderSti = sti.split(".").slice(0, -1).join(".");
    const foraelder = foraelderSti ? side.locator(`[data-key-path="${foraelderSti}"]`).first() : null;
    for (let forsoeg = 0; forsoeg < 10 && foraelder && !(await sektion.count()) && (await foraelder.count()); forsoeg++) {
      await foraelder.evaluate((e, n) => { e.scrollIntoView({ block: "start" }); e.closest("[class*=scroll], main, body")?.scrollBy?.(0, n); window.scrollBy(0, n); }, forsoeg * 220);
      await side.mouse.move(700, 600);
      await side.mouse.wheel(0, forsoeg * 220);
      await side.waitForTimeout(150);
    }
    for (let forsoeg = 0; forsoeg < 25 && !(await sektion.count()); forsoeg++) {
      await side.locator("[data-key-path]").last().scrollIntoViewIfNeeded();
      await side.mouse.move(700, 600);
      await side.mouse.wheel(0, 700);
      await side.waitForTimeout(150);
    }
    if (await sektion.count()) await sektion.scrollIntoViewIfNeeded();
    if (!(await sektion.count())) {
      forventninger.push({ maal: m.navn, sti, type: felt.widget, fejl: "Feltet blev ikke fundet i kontrolpanelet" });
      continue;
    }
    if (["string", "text"].includes(felt.widget)) {
      let v = token();
      if (felt.name === "youtube") v = `https://youtu.be/${(v + "AAAAAAAAAAA").slice(0, 11)}`;
      await sektion.locator("input, textarea").first().fill(v);
      const vist = felt.name === "youtube" ? v.split("/").pop() : v;
      forventninger.push({ maal: m.navn, sti, type: felt.widget, vaerdi: v, vist, fil: m.fil });
    } else if (felt.widget === "number") {
      const v = 9100 + ++nr;
      await sektion.locator("input").first().fill(String(v));
      forventninger.push({ maal: m.navn, sti, type: "number", vaerdi: String(v), vist: [String(v), v.toLocaleString("da-DK")], fil: m.fil });
    } else if (felt.widget === "markdown") {
      const v = token();
      const editor = sektion.locator("[contenteditable=true]").first();
      await editor.click();
      await side.keyboard.press("ControlOrMeta+A");
      await side.keyboard.type(v);
      forventninger.push({ maal: m.navn, sti, type: "markdown", vaerdi: v, vist: v, fil: m.fil });
    } else if (felt.widget === "datetime") {
      const dag = 10 + (++nr % 18);
      const v = `2031-05-${dag}T${sti === "slut" ? "21" : "19"}:30`;
      await sektion.locator("input").first().fill(v);
      forventninger.push({ maal: m.navn, sti, type: "datetime", vaerdi: v, vist: `${dag}. ${MAANEDER[4]} 2031`, fil: m.fil });
    }
  }

  const gem = side.getByRole("button", { name: /^Save/ }).first();
  if (await gem.isDisabled()) {
    if (process.env.BEHOLD) await side.screenshot({ path: path.join(TMP, `fejl-${m.navn.replace(/\W+/g, "_")}.png`), fullPage: true });
    throw new Error(`Kan ikke gemme ${m.navn}. Kontrolpanelet melder fejl i et felt.`);
  }
  await gem.click();
  await side.waitForTimeout(1500);
  const indhold = await laesFil(side, m.fil);
  await writeFile(path.join(TMP, m.fil), indhold);
  for (const f of forventninger.filter((x) => x.maal === m.navn && x.vaerdi && !x.billede)) {
    f.iFil = indhold.includes(f.vaerdi);
    if (f.type === "datetime" && m.fil.endsWith(".md")) f.citeret = indhold.includes(`"${f.vaerdi}"`);
  }
}
await browser.close();
server.close();

// ---------- byg og kontrollér ----------
function byg(ud, env = {}) {
  execFileSync(process.execPath, [path.join(TMP, "node_modules/@11ty/eleventy/cmd.cjs"), `--output=${ud}`, "--quiet"], { cwd: TMP, env: { ...process.env, FELTTEST: "1", ...env }, stdio: "pipe" });
}
async function alHtml(mappe) {
  let ud = "";
  async function gaa(d) {
    for (const e of await readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await gaa(p);
      else if (/\.(html|xml|txt)$/.test(e.name)) ud += await readFile(p, "utf8");
    }
  }
  await gaa(mappe);
  return ud;
}
byg(path.join(TMP, "_site_a"));
const htmlA = await alHtml(path.join(TMP, "_site_a"));
// Variant B: alt skjult, så tom-tekster vises
for (const m of maal) {
  await aendrFil(m.fil, (data) => {
    for (const { felt, sti } of gennemgaa(m.felter)) if (felt.widget === "boolean" && felt.name === "vis") saetSti(data, sti, false);
    // Også elementer længere nede i lister (fx video nr. 2), som kun det første element dækker ovenfor
    const skjul = (o) => { if (Array.isArray(o)) o.forEach(skjul); else if (o && typeof o === "object") { if (typeof o.vis === "boolean") o.vis = false; Object.values(o).forEach(skjul); } };
    skjul(data);
  });
}
byg(path.join(TMP, "_site_b"));
const htmlB = await alHtml(path.join(TMP, "_site_b"));
const alt = htmlA + htmlB;

let fejlAntal = 0;
const linjer = [];
for (const f of forventninger) {
  if (f.fejl) { fejlAntal++; linjer.push(`FEJL  ${f.maal} > ${f.sti}: ${f.fejl}`); continue; }
  const vist = [].concat(f.vist || f.vaerdi);
  const paaSiden = vist.some((v) => alt.includes(v));
  const ok = paaSiden && f.iFil !== false && f.citeret !== false;
  if (!ok) fejlAntal++;
  const noter = [];
  if (f.iFil === false) noter.push("ikke gemt i filen");
  if (!paaSiden) noter.push("vises ikke på siden");
  if (f.citeret === false) noter.push("klokkeslæt ikke i anførselstegn");
  linjer.push(`${ok ? "ok  " : "FEJL"}  ${f.maal} > ${f.sti} (${f.type})${noter.length ? ": " + noter.join(", ") : ""}`);
}
console.log(linjer.join("\n"));
if (fejl.length) console.log("\nJavaScript-fejl i kontrolpanelet:\n" + fejl.join("\n"));
console.log(`\n${forventninger.length - fejlAntal} af ${forventninger.length} felter virker hele vejen fra kontrolpanel til hjemmeside.`);
if (!process.env.BEHOLD) await rm(TMP, { recursive: true, force: true });
else console.log("Testmappe: " + TMP);
process.exit(fejlAntal || fejl.length ? 1 : 0);
