import { getCollection, getEntry } from "astro:content";
import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";

export async function getSettings() {
  const entry = await getEntry("settings", "site");
  if (!entry) throw new Error("src/content/settings/site.json: entry with id \"site\" is missing");
  return entry.data;
}

async function getOrder() {
  const entry = await getEntry("order", "order");
  return entry?.data ?? { carousel: [], works: [] };
}

/** Every project, in the Works order: order.json's `works` list first, then any project missing from it, by title. */
export async function getProjects() {
  const [all, { works }] = await Promise.all([getCollection("projects"), getOrder()]);
  const rank = (id: string) => (works.includes(id) ? works.indexOf(id) : Infinity);
  return all.sort((a, b) => rank(a.id) - rank(b.id) || a.data.title.localeCompare(b.data.title));
}

/** Projects of the home carousel, in order.json's `carousel` order (unknown names skipped); all projects if it is empty. */
export async function getCarousel() {
  const [all, { carousel }] = await Promise.all([getProjects(), getOrder()]);
  const picked = carousel.flatMap((id) => all.find((p) => p.id === id) ?? []);
  return picked.length ? picked : all;
}

/** Optimised WebP copy of an image, for the scripts that load images themselves (lens, ring, preview). */
export async function webp(src: ImageMetadata, width: number) {
  const img = await getImage({ src, width: Math.min(width, src.width), format: "webp", quality: 82 });
  return img.src;
}

export const pad = (n: number) => String(n).padStart(2, "0");
