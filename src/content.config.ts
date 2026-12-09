import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

// One folder per project: src/content/projects/<slug>/index.md + visual + images/
// If the owner saves something invalid here, the build fails and the live site stays as it was.
const projects = defineCollection({
  loader: glob({ pattern: "*/index.md", base: "./src/content/projects", generateId: ({ entry }) => entry.split("/")[0] }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      client: z.string().default(""),
      tags: z.array(z.string()).default([]),
      year: z.number().int().optional(),
      order: z.number(),
      visual: image(),
      images: z.array(image()).default([]),
    }),
});

// Editable studio texts (one entry, id "site"). Paths in it are relative to the JSON file.
const settings = defineCollection({
  loader: file("./src/content/settings/site.json"),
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
    }),
});

export const collections = { projects, settings };
