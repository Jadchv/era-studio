import { getCollection, getEntry } from "astro:content";
import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";

export async function getSettings() {
  const entry = await getEntry("settings", "site");
  if (!entry) throw new Error("src/content/settings/site.json: entry with id \"site\" is missing");
  return entry.data;
}

/** Projects in display order (the `order` field, then title). */
export async function getProjects() {
  const all = await getCollection("projects");
  return all.sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title));
}

/** Optimised WebP copy of an image, for the scripts that load images themselves (lens, ring, preview). */
export async function webp(src: ImageMetadata, width: number) {
  const img = await getImage({ src, width: Math.min(width, src.width), format: "webp", quality: 82 });
  return img.src;
}

export const pad = (n: number) => String(n).padStart(2, "0");
