# Era Studio — site

Static portfolio built with [Astro](https://docs.astro.build), hosted on Cloudflare (Workers static assets).

## Commands

| Command        | What it does                                              |
| -------------- | --------------------------------------------------------- |
| `pnpm install` | Install dependencies (once)                               |
| `pnpm dev`     | Local site with live reload at http://localhost:4321      |
| `pnpm build`   | Build the final files into `dist/`                        |
| `pnpm preview` | Serve `dist/` locally, exactly what goes online           |
| `pnpm exec wrangler dev` | Serve `dist/` like Cloudflare does, with `public/_headers` |

Node ≥ 22.23 is required. If your Node is older, pnpm downloads the right one by itself (`devEngines` in package.json).

## Content

- **Projects**: one folder per project in `src/content/projects/<slug>/`
  - `index.md`: `title`, `client`, `tags`, `year`, `order` (position in the carousel and list), `visual`, `images`; the text below the `---` is the project description.
  - `visual.jpg`: the project visual (carousel, home hero, Works hover preview).
  - `images/`: the gallery, shown in the listed order on the project page.
- **Studio texts**: `src/content/settings/site.json` (name, contact, socials, bio, lists, portrait).
- Rules for valid content live in `src/content.config.ts`: an invalid project makes the build fail, so the live site stays unchanged.

Export photos at ~2500 px wide max, JPEG quality 80–85: Astro generates the WebP copies used on the pages.

`scripts/import-portfolio.mjs` was used once to convert the original `portfolio/` + `Visuels/` folders.

## Deploy

Every push to `main` is built and deployed by Cloudflare (`pnpm build`, then `npx wrangler deploy`, see `wrangler.jsonc`).
Security headers: `public/_headers`. Scripts are never inlined (see `astro.config.mjs`) so the CSP can stay at `script-src 'self'`.
