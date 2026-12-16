// Cookiesamtykke og Meta-pixel.
// Pixlen hentes først, når den besøgende har trykket "Ja, gerne". Valget huskes i 12 måneder.
// Hændelser: "Lead" ved klik på SMS-links (booking), "Contact" ved klik på telefon og mail.
(function () {
  "use strict";

  var script = document.currentScript || document.querySelector("script[data-pixel]");
  var pixelId = script && script.getAttribute("data-pixel");
  var banner = document.querySelector("[data-cookiebanner]");
  if (!pixelId || !banner) return;

  var NOEGLE = "kims-univers-samtykke";
  var GYLDIG_I = 365 * 24 * 60 * 60 * 1000;
  var pixelHentet = false;

  function hentValg() {
    try {
      var v = JSON.parse(localStorage.getItem(NOEGLE) || "null");
      if (v && (v.valg === "ja" || v.valg === "nej") && Date.now() - v.tid < GYLDIG_I) return v.valg;
    } catch (e) {}
    return null;
  }

  function gemValg(valg) {
    try { localStorage.setItem(NOEGLE, JSON.stringify({ valg: valg, tid: Date.now() })); } catch (e) {}
  }

  // På egen computer (npm start) vises banneret, men pixlen hentes aldrig, så test ikke sender data til Meta
  var lokal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(location.hostname);

  function hentPixel() {
    if (pixelHentet || lokal) return;
    pixelHentet = true;
    /* Metas standardkode til pixlen */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    // Slår Metas automatiske hændelser fra (fx SubscribedButtonClick med knappernes tekst).
    // Vi sender kun PageView, Lead og Contact, som privatlivspolitikken beskriver.
    window.fbq("set", "autoConfig", false, pixelId);
    window.fbq("init", pixelId);
    window.fbq("track", "PageView");
  }

  // Fjerner Metas cookies (_fbp og _fbc), hvis man siger nej eller trækker samtykket tilbage
  function sletMetaCookies() {
    var vaert = location.hostname;
    var domaener = ["", vaert, "." + vaert, "." + vaert.replace(/^www\./, "")];
    ["_fbp", "_fbc"].forEach(function (navn) {
      domaener.forEach(function (d) {
        document.cookie = navn + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + (d ? "; domain=" + d : "");
      });
    });
  }

  function visBanner() { banner.hidden = false; }
  function skjulBanner() { banner.hidden = true; }

  banner.querySelectorAll("[data-cookie-valg]").forEach(function (knap) {
    knap.addEventListener("click", function () {
      var valg = knap.getAttribute("data-cookie-valg");
      var foer = hentValg();
      gemValg(valg);
      skjulBanner();
      if (valg === "ja") { hentPixel(); return; }
      sletMetaCookies();
      // Trækker man samtykket tilbage, genindlæses siden, så pixlen ikke længere kører
      if (foer === "ja" && pixelHentet) location.reload();
    });
  });

  document.querySelectorAll("[data-cookieindstillinger]").forEach(function (knap) {
    knap.addEventListener("click", visBanner);
  });

  // Klik på SMS, telefon og mail sendes som hændelser, men kun med samtykke
  document.addEventListener("click", function (e) {
    if (!pixelHentet || !window.fbq) return;
    var link = e.target.closest && e.target.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (href.indexOf("sms:") === 0) window.fbq("track", "Lead", { content_name: "Booking via SMS" });
    else if (href.indexOf("tel:") === 0) window.fbq("track", "Contact", { content_name: "Telefon" });
    else if (href.indexOf("mailto:") === 0) window.fbq("track", "Contact", { content_name: "Mail" });
  });

  var valg = hentValg();
  if (valg === "ja") hentPixel();
  else {
    sletMetaCookies();
    if (valg === null) visBanner();
  }
})();
