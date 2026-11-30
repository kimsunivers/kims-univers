// Kim Nielsen, Healing & Clairvoyance
(function () {
  "use strict";

  // Menu på mobil
  var knap = document.querySelector(".menuknap");
  var menu = document.getElementById("hovedmenu");
  if (knap && menu) {
    knap.hidden = false;
    knap.addEventListener("click", function () {
      var aaben = knap.getAttribute("aria-expanded") === "true";
      knap.setAttribute("aria-expanded", String(!aaben));
      menu.classList.toggle("aaben", !aaben);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("aaben")) {
        knap.setAttribute("aria-expanded", "false");
        menu.classList.remove("aaben");
        knap.focus();
      }
    });
  }

  // Forsiden på computer: menuen i toppen vises først, når man har scrollet forbi knapperne i billedet
  var forsideTop = document.querySelector(".top--forside");
  var heroMenu = document.querySelector(".hero__menu");
  if (forsideTop && heroMenu && "IntersectionObserver" in window) {
    new IntersectionObserver(function (poster) {
      forsideTop.classList.toggle("top--synlig", !poster[0].isIntersecting);
    }).observe(heroMenu);
  } else if (forsideTop) {
    forsideTop.classList.add("top--synlig");
  }

  // Anbefalinger: én ad gangen med pile og prikker
  document.querySelectorAll("[data-karrusel]").forEach(function (karrusel) {
    var stemmer = karrusel.querySelectorAll("[data-stemme]");
    var styring = (karrusel.closest("[data-stemmer]") || karrusel.parentElement).querySelector("[data-styring]");
    if (stemmer.length < 2 || !styring) return;
    var prikker = styring.querySelectorAll("[data-prik]");
    var nu = 0;
    karrusel.classList.add("karrusel-aktiv");
    karrusel.setAttribute("aria-live", "polite");
    styring.hidden = false;
    function vis(nr) {
      nu = (nr + stemmer.length) % stemmer.length;
      stemmer.forEach(function (el, i) {
        var aktiv = i === nu;
        el.classList.toggle("aktiv", aktiv);
        el.setAttribute("aria-hidden", aktiv ? "false" : "true");
      });
      prikker.forEach(function (p, i) { p.setAttribute("aria-current", i === nu ? "true" : "false"); });
    }
    styring.querySelector("[data-forrige]").addEventListener("click", function () { vis(nu - 1); });
    styring.querySelector("[data-naeste]").addEventListener("click", function () { vis(nu + 1); });
    prikker.forEach(function (p) { p.addEventListener("click", function () { vis(+p.getAttribute("data-prik")); }); });
    // Swipe på mobil
    var startX = null;
    karrusel.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    karrusel.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) vis(nu + (dx < 0 ? 1 : -1));
      startX = null;
    });
    vis(0);
  });

  // Anbefalinger: vis kun dem om clairvoyance eller healing
  var brevfilter = document.querySelector("[data-brevfilter]");
  if (brevfilter) {
    brevfilter.hidden = false;
    var breve = document.querySelectorAll(".brev[data-ydelse]");
    brevfilter.querySelectorAll("[data-filter]").forEach(function (knap) {
      knap.addEventListener("click", function () {
        var valg = knap.getAttribute("data-filter");
        brevfilter.querySelectorAll("[data-filter]").forEach(function (k) { k.setAttribute("aria-pressed", k === knap ? "true" : "false"); });
        breve.forEach(function (b) {
          var y = b.getAttribute("data-ydelse");
          b.hidden = !(valg === "alle" || y === valg || y === "begge");
          if (!b.hidden) b.classList.add("vist");
        });
      });
    });
  }

    // Elementer glider blidt frem, når man scroller ned til dem (ikke hvis brugeren har bedt om mindre bevægelse)
  var rolig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!rolig && "IntersectionObserver" in window) {
    var udvalg = [
      ".sidetop .smal > *", ".sektion__overskrift", ".samtale__indre", ".hilsen__billede", ".hilsen__tekst", ".videoomtale__tekst", ".videoomtale__video", ".videoomtale__knapper",
      ".ydelseskort", ".ydelsesraekke__foto", ".ydelsesraekke__tekst", ".stemmer__indre", ".vaegkort", ".eventboks", ".prisboks", ".citat", ".harmonika__punkt", ".note",
      ".ydelse__tekst", ".bookboks", ".ommig__billede", ".ommig__tekst", ".kontaktkort", ".priskort",
      ".kontaktbaand .smal > *", ".video", ".events", ".tilmelding", ".eventfakta"
    ].join(",");
    var observer = new IntersectionObserver(function (poster) {
      poster.forEach(function (post) {
        if (post.isIntersecting) { post.target.classList.add("vist"); observer.unobserve(post.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    document.querySelectorAll(udvalg).forEach(function (el) {
      if (el.closest(".hero") || el.closest(".afslor")) return;
      // Søskende i samme række kommer lidt efter hinanden
      var nr = 0, f = el.previousElementSibling;
      while (f && nr < 6) { if (f.matches(udvalg)) nr++; f = f.previousElementSibling; }
      el.style.setProperty("--forsinkelse", (nr * 0.12) + "s");
      el.classList.add("afslor");
      observer.observe(el);
    });
  }

  // Afholdte arrangementer forsvinder dagen efter, også uden en ny build.
  // Datoerne står i dansk tid som "YYYY-MM-DD".
  var idag;
  try {
    idag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch (e) {
    var d = new Date();
    idag = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  var afholdt = function (el) {
    var dag = el.getAttribute("data-sidste-dag");
    return dag && dag < idag;
  };

  document.querySelectorAll("[data-events]").forEach(function (boks) {
    var synlige = 0;
    boks.querySelectorAll(".event[data-sidste-dag]").forEach(function (el) {
      if (afholdt(el)) el.hidden = true;
      else synlige++;
    });
    var tom = boks.querySelector("[data-tom]");
    var liste = boks.querySelector("[data-eventliste]");
    if (synlige === 0) {
      if (liste) liste.hidden = true;
      if (tom) tom.hidden = false;
      var tomKnap = document.querySelector("[data-tom-knap]");
      if (tomKnap) tomKnap.hidden = false;
    }
  });

  var besked = document.querySelector("[data-afholdt-besked]");
  if (besked && afholdt(besked)) {
    besked.hidden = false;
    var tilmelding = document.querySelector("[data-tilmelding]");
    if (tilmelding) tilmelding.hidden = true;
  }

  // YouTube-afspiller, der først hentes ved klik (ingen cookies før da). enablejsapi=1 får afspilleren til at
  // fortælle siden, hvad den laver (via postMessage), så vi kan reagere, når videoen er slut.
  var YT = "https://www.youtube-nocookie.com";
  function youtubeIframe(id, titel, ekstra) {
    var iframe = document.createElement("iframe");
    iframe.src = YT + "/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0" + (ekstra || "") +
      "&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
    iframe.title = titel || "Video";
    iframe.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture";
    iframe.allowFullscreen = true;
    return iframe;
  }
  // Kalder naarSlut(), når videoen er spillet færdig (afspillerens tilstand 0). Giver en oprydningsfunktion tilbage.
  // Svarer YouTube ikke, sker der bare ingenting, og man lukker selv videoen som før.
  function vedSlut(iframe, naarSlut) {
    var svar = false, forsoeg = 0, ping = null, faerdig = false;
    function send(besked) { try { iframe.contentWindow.postMessage(JSON.stringify(besked), YT); } catch (x) {} }
    function lyt() { send({ event: "listening", id: 1, channel: "widget" }); send({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" }); }
    function modtag(e) {
      if (e.origin !== YT || e.source !== iframe.contentWindow) return;
      var data;
      try { data = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
      if (!data || !data.event) return;
      svar = true;
      var tilstand = data.event === "onStateChange" ? data.info : (data.info && typeof data.info === "object" ? data.info.playerState : undefined);
      if (tilstand === 0 && !faerdig) { faerdig = true; ryd(); naarSlut(); }
    }
    function ryd() { window.removeEventListener("message", modtag); if (ping) clearInterval(ping); }
    window.addEventListener("message", modtag);
    iframe.addEventListener("load", function () {
      lyt();
      ping = setInterval(function () { if (svar || ++forsoeg > 20) { clearInterval(ping); ping = null; return; } lyt(); }, 500);
    });
    return ryd;
  }

  // Videokortet på forsiden: videoen åbnes i et vindue og hentes først fra YouTube ved klik.
  // Når videoen er slut, lukker vinduet af sig selv, så man er tilbage på siden.
  var vindue = document.querySelector("[data-videovindue-dialog]");
  if (vindue) {
    var vindueRamme = vindue.querySelector(".videovindue__ramme");
    var rydVindue = null;
    document.querySelectorAll("[data-videovindue]").forEach(function (kort) {
      kort.addEventListener("click", function () {
        var id = kort.getAttribute("data-videovindue");
        if (!id) return;
        if (typeof vindue.showModal !== "function") { window.open("https://www.youtube.com/watch?v=" + encodeURIComponent(id), "_blank", "noopener"); return; }
        var iframe = youtubeIframe(id, kort.getAttribute("data-titel"), "&playsinline=1");
        vindueRamme.className = "videovindue__ramme videovindue__ramme--" + (kort.getAttribute("data-format") || "staaende");
        vindueRamme.innerHTML = "";
        vindueRamme.appendChild(iframe);
        if (rydVindue) rydVindue();
        rydVindue = vedSlut(iframe, function () { if (vindue.open) vindue.close(); });
        vindue.showModal();
      });
    });
    vindue.querySelector(".videovindue__luk").addEventListener("click", function () { vindue.close(); });
    vindue.addEventListener("click", function (e) { if (e.target === vindue) vindue.close(); });
    vindue.addEventListener("close", function () { if (rydVindue) { rydVindue(); rydVindue = null; } vindueRamme.innerHTML = ""; });
  }

  // Videoer på Inspiration hentes først fra YouTube, når man klikker (ingen cookies før da).
  // Når en video er slut, vises stillbilledet igen i stedet for YouTubes slutskærm.
  document.querySelectorAll("[data-video]").forEach(function (ramme) {
    var start = ramme.querySelector(".video__start");
    if (!start) return;
    start.addEventListener("click", function () {
      var id = ramme.getAttribute("data-video");
      if (!id) return;
      var original = Array.prototype.slice.call(ramme.childNodes);
      var iframe = youtubeIframe(id, ramme.getAttribute("data-titel"));
      ramme.innerHTML = "";
      ramme.appendChild(iframe);
      vedSlut(iframe, function () {
        ramme.innerHTML = "";
        original.forEach(function (n) { ramme.appendChild(n); });
      });
    });
  });
})();
