# Kim Nielsen, Healing & Clairvoyance

Live på https://www.kims-univers.dk. Repo: `kimsunivers/kims-univers`. Netlify-projekt: `kims-univers`. Den udførlige håndbog til Kim, Chanel og kommende udviklere ligger hos Morten (Claude Docs: "Kims Univers: håndbog til hjemmesiden").

Hjemmeside bygget med Eleventy 3 og Nunjucks. Indholdet ligger som markdown og JSON i `src/` og redigeres i kontrolpanelet (Sveltia CMS) på `/admin`. GitHub gemmer filerne og alle versioner. Netlify bygger og hoster siden og står for login til kontrolpanelet.

## Kom i gang lokalt

Kræver Node 22 eller nyere (Netlify bruger Node 24).

```bash
npm install
npm start
```

- Hjemmesiden: http://localhost:8080
- Kontrolpanelet: http://localhost:8081 (åbn i **Chrome**, vælg "Work with Local Repository" og peg på projektmappen)

`npm start` kører `scripts/dev.js`. Kontrolpanelet har sin egen server, så det ikke genindlæses, når siden bygges. Eleventy genstarter kun, når en fil faktisk slettes (så den slettede side også forsvinder), og aldrig ved Chromes midlertidige `.crswap`-filer.

Ændres `eleventy.config.js`, skal `npm start` genstartes.

## Byg og test

```bash
npm run build          # bygger siden til _site
npm test               # samlet test af alle sider på mobil og computer + test af events og datoer
npm run test:felter    # tester HVERT felt i kontrolpanelet hele vejen ud på siden
```

Testene kræver Playwright: `npm i -D playwright && npx playwright install chromium`. Skærmbilleder fra `npm test` ligger i `tests/skaermbilleder/`.

## Hvor ligger hvad

| I kontrolpanelet | Fil | Vises |
|---|---|---|
| Ydelser | `src/ydelser/*.md` | Egen side (fx `/healing/`), kort og pris på forsiden, prisliste, menu |
| Kommende events | `src/arrangementer/*.md` | `/arrangementer/`, egen side pr. event, boks på forsiden |
| Faste sider > Forside | `src/_data/forside.json` | Forsiden |
| Faste sider > Om mig | `src/sider/om-mig.md` | `/om-mig/` |
| Faste sider > Anbefalinger | `src/_data/anbefalinger.json` | `/anbefalinger/`, forsiden, ydelsessiderne |
| Faste sider > Pris og kontakt | `src/_data/prisside.json` | `/priser-og-kontakt/`, klippekort alle steder |
| Faste sider > Siden med kommende events | `src/_data/arrangementside.json` | `/arrangementer/`, tom-tekst på forsiden |
| Faste sider > Inspiration og videoer | `src/_data/inspiration.json` | `/inspiration/` (vises først når en video er slået til) |
| Faste sider > Privatlivspolitik | `src/sider/privatlivspolitik.md` | `/privatlivspolitik/` |
| Kontakt og indstillinger > Kontaktoplysninger | `src/_data/kontakt.json` | Top, bund, bookingknapper, Google-data |
| Kontakt og indstillinger > Gratis samtale og deling | `src/_data/generelt.json` | Boksen med gratis samtale, delingsbillede |

Andet:

- `src/_includes/` skabeloner. `src/assets/css/site.css` alt design. `src/assets/js/site.js` menu, events og videoer.
- `src/_lib/datoer.js` danske datoer. Datoer gemmes som tekst i dansk tid (`"YYYY-MM-DDTHH:mm"`) og læses uden tidszonefejl.
- `src/assets/uploads/` billeder fra kontrolpanelet. De gøres automatisk til webp og max 2400 px ved upload, og i flere størrelser ved build.
- `logo/` logoet Kims Univers (lysende globus) som SVG og PNG, ikonet uden tekst og et profilbillede til Instagram og Facebook. Mappen ligger uden for `src`, så den ikke kommer med på hjemmesiden. Faviconet (`src/assets/favicon.svg`) er en forenklet udgave af globussen.
- `src/assets/fonts/` skrifttyperne Cinzel (navn, forside, knapper), Cormorant Garamond (overskrifter), Jost (brødtekst) og Mrs Saint Delafield (underskrift) ligger på siden selv (ingen Google Fonts).
- `src/admin/` kontrolpanelet. Sveltia er låst til en bestemt version i `index.html`.
- `src/_data/site.json` sidens adresse og navnet "Kims Univers" (`brand`), som står i toppen og øverst på forsiden. **Ret `url`, når domænet er på plads.**

## Sådan virker det

- **Forsiden** følger Kims eget forslag: hele billedet vises i formatet 16:9 uden at blive beskåret, og navn, overskrift, menuknapper og knappen til en gratis samtale står i himlen til højre. Knappen er sidens almindelige mørke knap (`partials/samtaleknap.njk`) og bruges også nederst på Anbefalinger. Topmenuen dukker først op, når man scroller forbi knapperne. På mobil og tablet på højkant står teksten under billedet. Et nyt forsidebillede skal derfor være bredt (16:9), mindst 2400 px, med personen i venstre side og lys himmel til højre.

- **Events** forsvinder af sig selv dagen efter, de er afholdt, både når siden bygges og i browseren. Der skal altså ikke bygges hver dag. Er der ingen events, vises teksten "Nye events er under udarbejdelse" (rettes under Siden med kommende events).
- **Adresser** på ydelser og events laves ud fra titlen, første gang de gemmes, og ændrer sig ikke bagefter. Omdøbes en fil, ændres adressen, og delte links holder op med at virke.
- **Anbefalinger** vises kun, når der er flueben i "Kunden har givet samtykke".
- **Videoer** hentes først fra YouTube, når man klikker. Indtil da sættes ingen cookies. Siden sætter kun cookies, hvis den besøgende siger ja i cookiebanneret (Meta-pixel, se nedenfor).
- **Booking** foregår via SMS. Knapperne åbner en SMS med en færdig tekst på mobilen.

## Opsætning af GitHub og Netlify

1. Opret et **offentligt** repo på GitHub og skub projektet op. Netlifys gratis plan har kun ét medlem og blokerer udgivelser fra andre end ejeren på private repoer; offentlige repoer har ingen begrænsning. Der ligger ingen hemmeligheder i projektet.
2. Ret `repo:` i `src/admin/config.yml` til `brugernavn/repo`. Ret `site_url` samme sted og `url` i `src/_data/site.json`.
3. Netlify: "Add new site" > "Import from Git" > vælg repoet. Build-kommando og Node-version står i `netlify.toml`.
4. GitHub: Settings > Developer settings > OAuth Apps > New. Homepage: sidens adresse. Callback URL: `https://api.netlify.com/auth/done`.
5. Netlify: Site configuration > Access & security > OAuth > Install provider > GitHub, og indsæt Client ID og Secret.
6. Inviter kunden som collaborator på repoet. Kunden logger ind på `/admin` med GitHub.

## Godt at vide

- Netlifys gratisplan giver 300 credits om måneden, og hvert build koster 15 (ca. 20 udgivelser om måneden). Løber de tør, sættes siden på pause til næste måned. Derfor står `skip_ci: true` i `config.yml`: Gemninger i kontrolpanelet bygges ikke (commit-beskeden får `[skip ci]`), og Kim udgiver alt på én gang ved at vælge pilen ved **Gem** > **Gem og udgiv** på sin sidste rettelse. Sletninger (commit-beskeden starter med "Sletter") springes over af `ignore` i `netlify.toml` og kommer med ved næste udgivelse. Start derfor aldrig selv en commit-besked med "Sletter". Knappen **Udgiv ændringer** øverst virker kun, hvis der er sat en Netlify build hook ind under Indstillinger > Avanceret i den enkelte browser; den bruges ikke her (adressen må ikke stå i projektet, da det er offentligt). Egne `git push` bygger også, så saml rettelser.
- Vedligehold er minimalt, ca. 1 til 2 timer om året, fx når Node-versionen udløber (Node 24 er understøttet til april 2028).
- Sveltia opdateres ikke automatisk. Ret versionsnummeret i `src/admin/index.html`, og kør `npm run test:felter`, før det lægges online.

## Meta-pixel og cookiebanner

- Pixel-ID og domænetag står i `src/_data/site.json` (`meta_pixel`, `meta_domaene`). Står `meta_pixel` tom, forsvinder banner, pixel og knappen "Cookieindstillinger" helt.
- `src/assets/js/samtykke.js` henter først Metas pixel, når man trykker "Ja, gerne". Valget gemmes i browseren (localStorage `kims-univers-samtykke`) i 12 måneder. Siger man nej, slettes `_fbp` og `_fbc`.
- Hændelser: PageView, Lead ved klik på SMS-links og Contact ved klik på telefon og mail.
- Banneret ligger i `src/_includes/partials/cookiebanner.njk`. "Nej tak" og "Ja, gerne" skal altid være lige synlige.
- Ændres pixlen eller hændelserne, skal afsnittet "Cookies og Metas pixel" i privatlivspolitikken passe.

