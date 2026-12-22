import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";
import { embedSrc, FORMATS, type Format } from "./lib/media";

const formatField = z.enum(Object.keys(FORMATS) as [Format, ...Format[]]).default("16:9");

// One folder per project: src/content/projects/<slug>/index.md + visual + images/
// Edited by the owner in the CMS (public/admin/config.yml): keep both files in step.
// If something invalid gets saved, the build fails and the live site stays as it was.
// Size and fit of a media on desktop (CMS "Largeur", "Hauteur", "Affichage"), see works/[slug].astro and global.css.
// Pixels are measured on a 1440×900 screen (a full-height media is 787 px high there) and scale with the screen.
const px = z.preprocess((v) => (v === "" || v === null || typeof v === "string" && !/^\d+$/.test(v) ? undefined : Number(v)), z.number().int().positive().optional());
const sizeFields = { width: px, height: px, fit: z.preprocess((v) => (v === "crop" || v === "fit" ? "fill" : v), z.enum(["fill", "original"]).default("fill")) };  // crop / fit: older names

const projects = defineCollection({
  loader: glob({ pattern: "*/index.md", base: "./src/content/projects", generateId: ({ entry }) => entry.split("/")[0] }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      client: z.string().default(""),
      tags: z.array(z.string()).default([]),
      year: z.number().int().nullish(),   // the CMS may save an empty year as null
      visual: image(),
      // Project page, in order (CMS "Médias"): images, video files (public/videos/) and YouTube/Vimeo links,
      // each with an optional size and fit (sizeFields)
      media: z.array(z.discriminatedUnion("type", [
        z.object({ type: z.literal("image"), src: image(), ...sizeFields }),
        z.object({ type: z.literal("video"), src: z.string().regex(/^\/videos\/[^/]+\.(mp4|webm)$/i, "fichier vidéo MP4 ou WebM attendu"), format: formatField, ...sizeFields }),
        z.object({ type: z.literal("embed"), url: z.string().refine((u) => embedSrc(u) !== null, "lien YouTube ou Vimeo attendu"), format: formatField, ...sizeFields }),
        // Link to an online presentation (Canva, Google Slides, Figma, Behance, PDF…), opened in a new tab
        // `image`: its preview; without one, the preview is looked up on the linked page at build time (src/lib/preview.ts)
        z.object({ type: z.literal("link"), url: z.url({ protocol: /^https?$/, error: "adresse web attendue (https://…)" }), label: z.string().default(""), labelEn: z.string().default(""), image: z.preprocess((v) => v || undefined, image().optional()), ...sizeFields }),
      ])).default([]),
    }),
});

// English version of a project: index.en.md next to index.md, written by the CMS (i18n). Only the texts;
// anything missing or empty falls back to the French version (src/lib/content.ts).
const projectsEn = defineCollection({
  loader: glob({ pattern: "*/index.en.md", base: "./src/content/projects", generateId: ({ entry }) => entry.split("/")[0] }),
  schema: z.object({
    title: z.string().optional(),
    client: z.string().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

// Editable studio texts: site.json is one plain object (the shape the CMS edits), loaded as the entry "site".
// Paths in it are relative to the JSON file.
const settings = defineCollection({
  loader: file("./src/content/settings/site.json", { parser: (text) => [{ id: "site", ...JSON.parse(text) }] }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      role: z.string(),
      city: z.string(),
      timezone: z.string(),
      email: z.email(),
      phone: z.string().default(""),
      address: z.string().default(""),
      socials: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
      bio: z.string(),
      contactIntro: z.string(),
      portrait: image().optional(),
      capabilities: z.array(z.string()).default([]),
      experience: z.array(z.string()).default([]),
      education: z.array(z.string()).default([]),
      // Logo carousel on the Info page; logos are dark on a light or transparent background, shown in white
      clients: z.array(z.object({ name: z.string(), logo: image() })).default([]),
      // Entry screen (components/Intro.astro): the bouncing logo (picture, optional word, disc and subtitle), its size,
      // how its colour changes at each bounce, and the invitation line
      introTitle: z.string().nullish().transform((v) => v ?? ""),
      introSubtitle: z.string().nullish().transform((v) => v ?? ""),
      introImage: z.preprocess((v) => v || undefined, image().optional()),
      introDisc: z.boolean().default(true),
      introSize: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.number().int().min(60).max(1200).default(220)),
      introColor: z.enum(["tint", "solid", "none"]).default("tint"),
      introHint: z.string().default("Cliquez n'importe où pour entrer"),
    }),
});

// English studio texts (site.en.json, written by the CMS): same fields as site.json, texts only, all optional
const settingsEn = defineCollection({
  loader: file("./src/content/settings/site.en.json", { parser: (text) => [{ id: "site", ...JSON.parse(text) }] }),
  schema: z.object({
    role: z.string().optional(),
    city: z.string().optional(),
    address: z.string().optional(),
    socials: z.array(z.object({ label: z.string(), url: z.url() })).optional(),
    bio: z.string().optional(),
    contactIntro: z.string().optional(),
    capabilities: z.array(z.string()).optional(),
    experience: z.array(z.string()).optional(),
    education: z.array(z.string()).optional(),
    introHint: z.string().optional(),
  }),
});

// Display order (order.json, entry "order"): project folder names for the home carousel and the Works
// list (projects missing from `works` come after the listed ones, by title)
const order = defineCollection({
  loader: file("./src/content/settings/order.json", { parser: (text) => [{ id: "order", ...JSON.parse(text) }] }),
  schema: z.object({
    carousel: z.array(z.string()).default([]),
    works: z.array(z.string()).default([]),
  }),
});

export const collections = { projects, projectsEn, settings, settingsEn, order };
