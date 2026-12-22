// Preview image of a link in a project's media (CMS "Médias" > Lien), looked up at build time.
// Adobe InDesign "Publish Online" (indd.adobe.com/view/ID): the share image from the publication's manifest.
// Any other page: its og:image, if it has one. No image, or the site is unreachable: null (the card stays plain).

const cache = new Map<string, Promise<string | null>>();

async function page(url: string) {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) });
  return res.ok ? res.text() : "";
}

async function adobe(id: string): Promise<string | null> {
  const html = await page(`https://indd.adobe.com/view/${id}`);
  const data = html.match(/readerViewDataFromServer=(\{.*?\})<\/script>/)?.[1];
  if (!data) return null;
  const { MANIFEST_BODY, VERSION_PREFIX } = JSON.parse(data);
  const manifest = JSON.parse(MANIFEST_BODY);
  const file = manifest.shareImage?.imageFile ?? manifest.coverImage?.imageFile;
  return file && VERSION_PREFIX ? `https://indd.adobe.com/view/publication/${id}/${VERSION_PREFIX}/${file}` : null;
}

async function openGraph(url: string): Promise<string | null> {
  const html = await page(url);
  const tag = html.match(/<meta[^>]+property=["']og:image(?::url)?["'][^>]*>/i)?.[0];
  const src = tag?.match(/content=["']([^"']+)["']/i)?.[1];
  return src ? new URL(src.replace(/&amp;/g, "&").replace(/&amp;/g, "&"), url).href : null;  // some pages escape "&" twice
}

export function linkPreview(url: string): Promise<string | null> {
  if (!cache.has(url)) {
    const id = url.match(/^https:\/\/indd\.adobe\.com\/view\/([\w-]+)/)?.[1];
    cache.set(url, (id ? adobe(id) : openGraph(url)).catch(() => null));
  }
  return cache.get(url)!;
}
