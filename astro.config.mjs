// @ts-check
import { defineConfig } from "astro/config";

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: "https://erastudio.fr", // TODO: final domain (used for absolute URLs)
  trailingSlash: "always",
  // Link previews in project media (src/lib/preview.ts) come from other sites: downloaded and resized at build time
  image: { remotePatterns: [{ protocol: "https" }] },
  vite: {
    // Never inline scripts into the HTML: the Content-Security-Policy in public/_headers only allows script files
    build: { assetsInlineLimit: 0 },
  },
});
