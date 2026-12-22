// Preview image of a link in a project's media (CMS "Médias" > Lien), looked up at build time.
// Adobe InDesign "Publish Online" (indd.adobe.com/view/ID): the share image from the publication's manifest.
// Any other page: its og:image, if it has one. No image, or the site is unreachable: null (the card stays plain).

const cache = new Map<string, Promise<string | null>>();

const HEADERS = {
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "accept": "text/html,application/xhtml+xml,*/*;q=0.8",
  "accept-language": "fr-FR,fr;q=0.9,en;q=0.8",
};

/** HTML of a page, with up to 3 tries (some sites are slow or refuse a request now and then from build servers). */
async function page(url: string): Promise<string> {
  let reason = "";
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
      if (res.ok) return await res.text();
      reason = `HTTP ${res.status}`;
    } catch (e) {
      reason = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  throw new Error(reason);
}

async function adobe(id: string): Promise<string | null> {
  const html = await page(`https://indd.adobe.com/view/${id}`);
  const data = html.match(/readerViewDataFromServer=(\{.*?\})<\/script>/)?.[1];
  if (!data) throw new Error("no publication data in the page");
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
    cache.set(url, (id ? adobe(id) : openGraph(url)).catch((e) => {
      console.warn(`[preview] ${url}: no preview (${e instanceof Error ? e.message : e})`);  // shows in the build log
      return null;
    }));
  }
  return cache.get(url)!;
}
