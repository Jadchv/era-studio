// Languages of the site: French at the root (/works/…), English under /en/ (/en/works/…).
// Every interface text is here, in both languages. The content itself (project texts, bio, lists…) is
// edited in the CMS, which keeps the English version next to the French one (index.en.md, site.en.json).

export const LANGS = ["fr", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "fr";

/** getStaticPaths for a page that exists in every language: the French one has no prefix. */
export const langPaths = () => LANGS.map((l) => ({ params: { lang: l === DEFAULT_LANG ? undefined : l } }));
/** Language of a page, from its URL. */
export const langOf = (url: URL): Lang => (url.pathname === "/en" || url.pathname.startsWith("/en/") ? "en" : "fr");
/** A site path ("/works/") in a language ("/en/works/"). */
export const localize = (path: string, lang: Lang) => (lang === DEFAULT_LANG ? path : `/${lang}${path}`);
/** The same page in another language. */
export const switchLang = (url: URL, to: Lang) => localize(url.pathname.replace(/^\/en(?=\/|$)/, "") || "/", to);

const ui = {
  fr: {
    nav: { gallery: "Galerie", works: "Projets", info: "Infos", contact: "Contact" },
    langName: "Français",
    portfolio: "Portfolio",
    carousel: "Carrousel des projets : glisser, faire défiler ou utiliser les flèches",
    openProject: "Ouvrir le projet",
    deliverable: "Livrable",
    client: "Client",
    year: "Année",
    nextProject: "Projet suivant",
    seeLink: "Voir la présentation",
    newTab: "s'ouvre dans un nouvel onglet",
    image: "image",
    video: "vidéo",
    capabilities: "Compétences",
    experience: "Expérience",
    education: "Formation",
    workedWith: "J'ai travaillé avec eux",
    portrait: "Portrait",
    email: "Email",
    phone: "Téléphone",
    studio: "Studio",
    form: {
      name: "Nom", namePh: "Votre nom",
      email: "Email", emailPh: "vous@entreprise.fr",
      company: "Entreprise", companyPh: "Marque ou agence",
      project: "Projet", projects: ["Identité de marque", "Packaging", "Site web", "Autre"],
      message: "Message", messagePh: "Quoi, quand et budget",
      send: "Envoyer la demande",
    },
    notFound: { title: "Page introuvable", text: "Cette page n'existe pas.", link: "Voir les projets" },
    enter: "Entrer sur le site",
  },
  en: {
    nav: { gallery: "Gallery", works: "Works", info: "Info", contact: "Contact" },
    langName: "English",
    portfolio: "Portfolio",
    carousel: "Projects carousel: drag, scroll or use the arrow keys",
    openProject: "Open project",
    deliverable: "Deliverable",
    client: "Client",
    year: "Year",
    nextProject: "Next project",
    seeLink: "See the presentation",
    newTab: "opens in a new tab",
    image: "image",
    video: "video",
    capabilities: "Capabilities",
    experience: "Experience",
    education: "Education",
    workedWith: "Worked with",
    portrait: "Portrait",
    email: "Email",
    phone: "Phone",
    studio: "Studio",
    form: {
      name: "Name", namePh: "Your name",
      email: "Email", emailPh: "you@company.com",
      company: "Company", companyPh: "Brand or agency",
      project: "Project", projects: ["Brand identity", "Packaging", "Website", "Other"],
      message: "Message", messagePh: "What, when and budget",
      send: "Send inquiry",
    },
    notFound: { title: "Page not found", text: "This page does not exist.", link: "See the projects" },
    enter: "Enter the site",
  },
} as const;

export type UI = (typeof ui)[Lang];
export const t = (lang: Lang): UI => ui[lang];
/** The entry screen's invitation, shown in both languages one after the other. */
export const ENTER_HINTS = ["Cliquez n'importe où pour entrer", "Click anywhere to enter"] as const;
