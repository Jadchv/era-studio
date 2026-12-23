import { getCollection, getEntry } from "astro:content";
import { getImage } from "astro:assets";
import type { ImageMetadata } from "astro";
import type { Lang } from "../i18n";

// English values override the French ones only when they are filled in (an empty text or list keeps the French)
const filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : v != null);
function overlay<T extends object>(base: T, extra: object | undefined): T {
  return { ...base, ...Object.fromEntries(Object.entries(extra ?? {}).filter(([, v]) => filled(v))) };
}

export async function getSettings(lang: Lang = "fr") {
  const entry = await getEntry("settings", "site");
  if (!entry) throw new Error("src/content/settings/site.json: entry with id \"site\" is missing");
  if (lang === "fr") return entry.data;
  const { id: _, ...en } = ((await getEntry("settingsEn", "site"))?.data ?? {}) as Record<string, unknown>;
  return overlay(entry.data, en);
}

async function getOrder() {
  const entry = await getEntry("order", "order");
  return entry?.data ?? { carousel: [], works: [] };
}

/** Every project, in the Works order: order.json's `works` list first, then any project missing from it, by title. */
export async function getProjects(lang: Lang = "fr") {
  const [all, { works }, en] = await Promise.all([getCollection("projects"), getOrder(), lang === "fr" ? [] : getCollection("projectsEn")]);
  const rank = (id: string) => (works.includes(id) ? works.indexOf(id) : Infinity);
  const sorted = all.sort((a, b) => rank(a.id) - rank(b.id) || a.data.title.localeCompare(b.data.title));
  // `text` is the entry whose body is the page text: the English one when it has a text, else the French one
  return sorted.map((p) => {
    const tr = en.find((e) => e.id === p.id);
    return { ...p, data: overlay(p.data, tr?.data), text: tr?.body?.trim() ? tr : p };
  });
}

/** Projects of the home carousel, in order.json's `carousel` order (unknown names skipped); all projects if it is empty. */
export async function getCarousel(lang: Lang = "fr") {
  const [all, { carousel }] = await Promise.all([getProjects(lang), getOrder()]);
  const picked = carousel.flatMap((id) => all.find((p) => p.id === id) ?? []);
  return picked.length ? picked : all;
}

/** Optimised WebP copy of an image, for the scripts that load images themselves (lens, ring, preview). */
export async function webp(src: ImageMetadata, width: number) {
  // An animated GIF stays a GIF: the WebP conversion keeps only its first frame (often blank)
  if (src.format === "gif") return src.src;
  const img = await getImage({ src, width: Math.min(width, src.width), format: "webp", quality: 82 });
  return img.src;
}

export const pad = (n: number) => String(n).padStart(2, "0");
