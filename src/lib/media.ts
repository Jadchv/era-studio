// Project media (the "Médias" list in the CMS): images, video files and YouTube/Vimeo videos.

/** Display formats offered for videos, as CSS aspect ratios (a video's size isn't known before it loads). */
export const FORMATS = { "16:9": "16 / 9", "4:3": "4 / 3", "1:1": "1 / 1", "4:5": "4 / 5", "9:16": "9 / 16" } as const;
export type Format = keyof typeof FORMATS;

/**
 * Player URL for a YouTube or Vimeo link, or null if the link is neither.
 * YouTube goes through youtube-nocookie.com (no tracking cookie until play); Vimeo gets dnt=1 (do not track).
 * Accepted: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, vimeo.com/ID (and unlisted vimeo.com/ID/HASH).
 */
export function embedSrc(link: string): string | null {
  let u: URL;
  try { u = new URL(link); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const yt = host === "youtu.be" ? u.pathname.slice(1)
    : host === "youtube.com" ? u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
    : undefined;
  if (yt && /^[\w-]{6,}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0`;
  const vm = host === "vimeo.com" ? u.pathname.match(/^\/(\d+)(?:\/([\da-f]+))?/) : null;
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?dnt=1${vm[2] ? `&h=${vm[2]}` : ""}`;
  return null;
}
