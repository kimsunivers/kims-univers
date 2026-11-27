// Lokal udvikling: `npm start`
//   Hjemmesiden:    http://localhost:8080
//   Kontrolpanelet: http://localhost:8081  (åbn i Chrome, vælg "Work with Local Repository")
//
// Kontrolpanelet kører på sin egen lille server, så det aldrig genindlæses, når siden bygges.
// Eleventy genstartes kun ved rigtige sletninger (så slettede sider forsvinder fra _site),
// og aldrig ved Chromes midlertidige .crswap-filer. Ellers bliver man logget ud af kontrolpanelet.

import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import chokidar from "chokidar";

const rod = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const eleventyCli = path.join(rod, "node_modules", "@11ty", "eleventy", "cmd.cjs");
const SIDE_PORT = 8080;
const ADMIN_PORT = 8081;

let eleventy = null;
let genstarter = false;

function startEleventy() {
  eleventy = spawn(process.execPath, [eleventyCli, "--serve", `--port=${SIDE_PORT}`], { cwd: rod, stdio: "inherit" });
  eleventy.on("exit", (kode) => {
    if (!genstarter && kode !== null && kode !== 0) console.log(`\nEleventy stoppede (kode ${kode}).`);
  });
}

async function genstartEleventy(aarsag) {
  if (genstarter) return;
  genstarter = true;
  console.log(`\n[dev] ${aarsag}. Genstarter Eleventy og rydder _site ...`);
  const gammel = eleventy;
  await new Promise((ok) => {
    if (!gammel || gammel.exitCode !== null) return ok();
    gammel.once("exit", ok);
    gammel.kill("SIGINT");
    setTimeout(() => { if (gammel.exitCode === null) gammel.kill("SIGKILL"); }, 4000);
  });
  await rm(path.join(rod, "_site"), { recursive: true, force: true });
  genstarter = false;
  startEleventy();
}

// Hold øje med sletninger i src (ikke .crswap og ikke admin)
let ventende = null;
const vagt = chokidar.watch(path.join(rod, "src"), {
  ignoreInitial: true,
  ignored: (sti) => sti.endsWith(".crswap") || sti.includes(`${path.sep}admin${path.sep}`),
});
vagt.on("unlink", (sti) => {
  clearTimeout(ventende);
  // Vent lidt: når en fil gemmes, kan den kortvarigt forsvinde og komme igen
  ventende = setTimeout(async () => {
    try {
      await readFile(sti);
      return; // filen findes stadig, så det var ikke en rigtig sletning
    } catch {
      genstartEleventy(`Filen ${path.relative(rod, sti)} er slettet`);
    }
  }, 800);
});

// Kontrolpanelet på sin egen server
const typer = { ".html": "text/html; charset=utf-8", ".yml": "text/yaml; charset=utf-8", ".svg": "image/svg+xml", ".js": "text/javascript" };
const filer = {
  "/": "src/admin/index.html",
  "/index.html": "src/admin/index.html",
  "/config.yml": "src/admin/config.yml",
  "/favicon.svg": "src/assets/favicon.svg",
};
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  const fil = filer[url];
  if (!fil) { res.writeHead(404).end("Ikke fundet"); return; }
  try {
    const indhold = await readFile(path.join(rod, fil));
    res.writeHead(200, { "Content-Type": typer[path.extname(fil)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(indhold);
  } catch {
    res.writeHead(500).end("Fejl");
  }
}).listen(ADMIN_PORT, () => {
  console.log(`\n[dev] Kontrolpanel: http://localhost:${ADMIN_PORT}  (åbn i Chrome og vælg "Work with Local Repository")`);
  console.log(`[dev] Hjemmeside:   http://localhost:${SIDE_PORT}\n`);
});

startEleventy();

const stop = () => { vagt.close(); eleventy?.kill("SIGINT"); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
