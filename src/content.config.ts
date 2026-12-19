import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

// One folder per project: src/content/projects/<slug>/index.md + visual + images/
// Edited by the owner in the CMS (public/admin/config.yml): keep both files in step.
// If something invalid gets saved, the build fails and the live site stays as it was.
const projects = defineCollection({
  loader: glob({ pattern: "*/index.md", base: "./src/content/projects", generateId: ({ entry }) => entry.split("/")[0] }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      client: z.string().default(""),
      tags: z.array(z.string()).default([]),
      year: z.number().int().nullish(),   // the CMS may save an empty year as null
      visual: image(),
      images: z.array(image()).default([]),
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

export const collections = { projects, settings, order };
