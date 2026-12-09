// @ts-check
import { defineConfig } from "astro/config";

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: "https://erastudio.fr", // TODO: final domain (used for absolute URLs)
  trailingSlash: "always",
  vite: {
    // Never inline scripts into the HTML: the Content-Security-Policy in public/_headers only allows script files
    build: { assetsInlineLimit: 0 },
    // Bundle `cookie` into the build instead of importing it at runtime: on this Mac a stray
    // ~/node_modules holds an old copy (0.7.2) that Node would pick up and break the build.
    environments: { prerender: { resolve: { noExternal: ["cookie"] } } },
  },
});
