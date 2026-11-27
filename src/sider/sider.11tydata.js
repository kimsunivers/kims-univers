// Faste sider. Adressen følger filnavnet, fx /om-mig/.
// layouts/side.njk vælger selv den rigtige opbygning ud fra filnavnet.
export default {
  layout: "layouts/side.njk",
  permalink: (data) => `/${data.page.fileSlug}/`,
  eleventyComputed: {
    title: (data) => data.seo_titel || data.titel,
    description: (data) => data.seo_beskrivelse,
  },
};
