// Fælles opsætning for ydelserne. Adressen følger filnavnet, så den ikke ændrer sig, når titlen rettes.
export default {
  layout: "layouts/ydelse.njk",
  permalink: (data) => `/${data.page.fileSlug}/`,
  eleventyComputed: {
    title: (data) => data.seo_titel || data.titel,
    description: (data) => data.seo_beskrivelse || data.kort_tekst,
  },
};
