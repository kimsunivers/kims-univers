import { erAfholdt } from "../_lib/datoer.js";

// Adressen følger filnavnet, som fastlægges når arrangementet oprettes.
export default {
  layout: "layouts/arrangement.njk",
  eleventyComputed: {
    permalink: (data) => (data.vis === false ? false : `/arrangementer/${data.page.fileSlug}/`),
    title: (data) => data.titel,
    description: (data) => data.kort_tekst,
    afholdt: (data) => erAfholdt(data.start, data.slut),
    noindex: (data) => erAfholdt(data.start, data.slut),
  },
};
