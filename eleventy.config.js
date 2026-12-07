import Image, { eleventyImageTransformPlugin } from "@11ty/eleventy-img";
import markdownIt from "markdown-it";
import path from "node:path";
import * as datoer from "./src/_lib/datoer.js";

const md = markdownIt({ html: false, breaks: false, linkify: true, typographer: false });

export default function (eleventyConfig) {
  // Filer der kopieres direkte
  eleventyConfig.addPassthroughCopy({
    "src/assets/fonts": "assets/fonts",
    "src/assets/css": "assets/css",
    "src/assets/js": "assets/js",
    "src/assets/uploads": "assets/uploads",
    "src/admin": "admin",
    "src/assets/favicon.svg": "favicon.svg",
    "src/assets/favicon.ico": "favicon.ico",
    "src/assets/favicon-192.png": "favicon-192.png",
    "src/assets/apple-touch-icon.png": "apple-touch-icon.png",
  });

  // Chromes midlertidige filer fra kontrolpanelet må ikke udløse en ny build
  eleventyConfig.watchIgnores.add("**/*.crswap");
  eleventyConfig.watchIgnores.add("src/admin/**");
  eleventyConfig.setServerOptions({ port: 8080, showAllHosts: false });

  // Billeder: laver mindre webp-udgaver automatisk, så siden åbner hurtigt.
  // (Slås fra under felttesten, så testen kan se præcis hvilket billede der er valgt.)
  if (!process.env.FELTTEST) eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    formats: ["webp"],
    widths: [480, 800, 1200, 1800, 2400],
    urlPath: "/assets/billeder/",
    outputDir: "_site/assets/billeder/",
    failOnError: false,
    htmlOptions: {
      imgAttributes: { loading: "lazy", decoding: "async", sizes: "100vw" },
      pictureAttributes: {},
    },
  });

  // Markdown fra kontrolpanelets tekstfelter
  eleventyConfig.addFilter("md", (tekst) => (tekst ? md.render(String(tekst)) : ""));
  eleventyConfig.addFilter("mdInline", (tekst) => (tekst ? md.renderInline(String(tekst)) : ""));

  // Priser: 3500 -> "3.500 kr."
  eleventyConfig.addFilter("kr", (beloeb) => {
    if (beloeb === undefined || beloeb === null || beloeb === "") return "";
    return `${Number(beloeb).toLocaleString("da-DK")} kr.`;
  });

  // Telefon: "21 45 17 02" -> "+4521451702"
  const tlf = (nr) => {
    const cifre = String(nr || "").replace(/[^\d+]/g, "");
    return cifre.startsWith("+") ? cifre : `+45${cifre}`;
  };
  eleventyConfig.addFilter("telLink", (nr) => `tel:${tlf(nr)}`);
  eleventyConfig.addFilter("smsLink", (nr, tekst) => {
    const krop = tekst ? `?&body=${encodeURIComponent(tekst)}` : "";
    return `sms:${tlf(nr)}${krop}`;
  });

  // Datoer (dansk tid, gemt som tekst)
  eleventyConfig.addFilter("datoTekst", datoer.datoTekst);
  eleventyConfig.addFilter("klokkeTekst", datoer.klokkeTekst);
  eleventyConfig.addFilter("periodeTekst", (start, slut) => datoer.periodeTekst(start, slut));
  eleventyConfig.addFilter("kalenderblad", datoer.kalenderblad);
  eleventyConfig.addFilter("isoDK", datoer.isoDK);
  eleventyConfig.addFilter("sidsteDag", (start, slut) => datoer.sidsteDagNoegle(start, slut));
  eleventyConfig.addFilter("erAfholdt", (start, slut) => datoer.erAfholdt(start, slut));

  // YouTube: henter video-id fra alle almindelige link-typer
  eleventyConfig.addFilter("youtubeId", (url) => {
    const m = String(url || "").match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : "";
  });

  // Forsidebillede til videoer: Kims eget billede, ellers YouTubes eget billede.
  // Det hentes, når siden bygges, og ligger på hjemmesiden selv, så besøgende ikke kontakter YouTube før de klikker.
  eleventyConfig.addAsyncShortcode("videoBillede", async function (id, eget, alt, format) {
    const ud = eleventyConfig.directories?.output || "_site";
    if (process.env.FELTTEST && eget) return `<img class="video__billede" src="${eget}" alt="${alt || ""}">`;
    const youtube = id ? [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`] : [];
    if (id && format === "staaende") youtube.unshift(`https://i.ytimg.com/vi/${id}/oardefault.jpg`); // stående billede til Shorts
    const kilder = eget ? [`src${eget}`] : youtube;
    for (const kilde of kilder) {
      try {
        const meta = await Image(kilde, {
          widths: [480, 960],
          formats: ["webp"],
          outputDir: path.join(ud, "assets/billeder"),
          urlPath: "/assets/billeder/",
          cacheOptions: { duration: "1d" },
        });
        return Image.generateHTML(meta, {
          alt: alt || "", class: "video__billede", sizes: "(min-width: 48em) 30rem, 100vw",
          loading: "lazy", decoding: "async", "eleventy:ignore": "",
        });
      } catch {
        // Prøv næste kilde. Lykkes ingen, vises den farvede baggrund.
      }
    }
    return "";
  });

  // Første sætning af en tekst (bruges som smagsprøve på anbefalinger)
  eleventyConfig.addFilter("foersteSaetning", (tekst) => {
    const ren = String(tekst || "").replace(/\s+/g, " ").trim();
    const m = ren.match(/^.+?[.!?](?=\s|$)/);
    return m ? m[0] : ren;
  });

  eleventyConfig.addFilter("absolutUrl", (sti, base) => {
    try { return new URL(sti || "/", base).href; } catch { return sti; }
  });
  eleventyConfig.addFilter("json", (v) => JSON.stringify(v));
  eleventyConfig.addFilter("erPladsholder", (v) => /PLADSHOLDER/i.test(String(v || "")));

  // Fælles menu, så toppen, forsiden og bunden altid er ens
  eleventyConfig.addFilter("menuPunkter", (collections, inspiration) => {
    const menu = (collections.ydelser || []).map((y) => ({ tekst: y.data.titel, url: y.url }));
    menu.push({ tekst: "Anbefalinger", url: "/anbefalinger/" });
    menu.push({ tekst: "Om mig", url: "/om-mig/" });
    if ((collections.kommendeArrangementer || []).length) menu.push({ tekst: "Events", url: "/arrangementer/" });
    if ((inspiration?.videoer || []).some((v) => v.vis)) menu.push({ tekst: "Inspiration", url: "/inspiration/" });
    menu.push({ tekst: "Pris og kontakt", url: "/priser-og-kontakt/" });
    return menu;
  });
  eleventyConfig.addFilter("tilYdelse", (liste, slug) => (liste || []).filter((a) => a.ydelse === slug || a.ydelse === "begge"));
  eleventyConfig.addFilter("undtagen", (liste, url) => (liste || []).filter((x) => x.url !== url));
  eleventyConfig.addFilter("synlige", (liste, felt = "vis") => (liste || []).filter((x) => x && x[felt]));

  // Samlinger
  eleventyConfig.addCollection("ydelser", (api) =>
    api.getFilteredByGlob("src/ydelser/*.md").sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99)),
  );

  const arrangementer = (api) =>
    api.getFilteredByGlob("src/arrangementer/*.md")
      .filter((e) => e.data.vis !== false)
      .sort((a, b) => String(a.data.start).localeCompare(String(b.data.start)));

  // Kommende: dem der ikke er afholdt, når siden bygges. Browseren skjuler resten dagen efter.
  eleventyConfig.addCollection("kommendeArrangementer", (api) =>
    arrangementer(api).filter((e) => !datoer.erAfholdt(e.data.start, e.data.slut)),
  );
  eleventyConfig.addCollection("alleArrangementer", arrangementer);

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    templateFormats: ["njk", "md"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
}
