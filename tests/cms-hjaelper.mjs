// Hjælper til at teste kontrolpanelet (Sveltia CMS) automatisk i Playwright.
// Sveltias "Work with Local Repository" bruger Chromes mappevælger. I testen erstattes
// mappevælgeren med browserens egen private mappe (OPFS), som fyldes med projektets filer.
// Så kan testen redigere felter i kontrolpanelet og læse de gemte filer bagefter.

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

export async function projektFiler(rod) {
  const ud = [];
  async function gaa(mappe) {
    for (const e of await readdir(path.join(rod, mappe), { withFileTypes: true })) {
      const rel = path.posix.join(mappe, e.name);
      if (e.isDirectory()) await gaa(rel);
      else ud.push({ sti: rel, data: (await readFile(path.join(rod, rel))).toString("base64") });
    }
  }
  await gaa("src");
  ud.push({ sti: "package.json", data: (await readFile(path.join(rod, "package.json"))).toString("base64") });
  ud.push({ sti: ".git/HEAD", data: Buffer.from("ref: refs/heads/main\n").toString("base64") });
  ud.push({ sti: ".git/config", data: Buffer.from("[core]\n\trepositoryformatversion = 0\n").toString("base64") });
  return ud;
}

/** Lægger filerne i OPFS og erstatter mappevælgeren */
export async function forberedSide(side, filer) {
  await side.evaluate(async (filer) => {
    const rod = await navigator.storage.getDirectory();
    for await (const navn of rod.keys()) await rod.removeEntry(navn, { recursive: true });
    for (const f of filer) {
      const dele = f.sti.split("/");
      let mappe = rod;
      for (const d of dele.slice(0, -1)) mappe = await mappe.getDirectoryHandle(d, { create: true });
      const fh = await mappe.getFileHandle(dele.at(-1), { create: true });
      const w = await fh.createWritable();
      await w.write(Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)));
      await w.close();
    }
  }, filer);
}

export const opfsInit = () => {
  window.showDirectoryPicker = async () => {
    const rod = await navigator.storage.getDirectory();
    return rod;
  };
  // OPFS har altid skriveadgang
  if (window.FileSystemHandle) {
    FileSystemHandle.prototype.queryPermission = async () => "granted";
    FileSystemHandle.prototype.requestPermission = async () => "granted";
  }
};

/** Læser en fil fra OPFS som tekst */
export async function laesFil(side, sti) {
  return side.evaluate(async (sti) => {
    let mappe = await navigator.storage.getDirectory();
    const dele = sti.split("/");
    for (const d of dele.slice(0, -1)) mappe = await mappe.getDirectoryHandle(d);
    const fh = await mappe.getFileHandle(dele.at(-1));
    return (await fh.getFile()).text();
  }, sti);
}

export async function listMappe(side, sti) {
  return side.evaluate(async (sti) => {
    let mappe = await navigator.storage.getDirectory();
    for (const d of sti.split("/").filter(Boolean)) mappe = await mappe.getDirectoryHandle(d);
    const navne = [];
    for await (const n of mappe.keys()) navne.push(n);
    return navne.sort();
  }, sti);
}
