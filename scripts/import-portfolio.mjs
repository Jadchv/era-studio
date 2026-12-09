#!/usr/bin/env node
/**
 * One-off import: turns the client's folders into Astro content.
 *
 *   node scripts/import-portfolio.mjs <source-folder> [--force]
 *
 * <source-folder> must contain:
 *   portfolio/<PROJECT>/...        images of each project (subfolders like 16:9, 1:1 are read too)
 *   Visuels/MINIA <PROJECT>.jpg    the project visual (carousel, hero, Works hover); "_compress" suffix ignored
 *
 * Output, one folder per project:
 *   src/content/projects/<slug>/index.md      title, order, visual, images (+ client, tags, year, text to fill)
 *   src/content/projects/<slug>/visual.jpg
 *   src/content/projects/<slug>/images/01.jpg ...
 *
 * Rules: a project exists if it has a folder or a visual. No visual -> cover.* in the folder, else its first image.
 * A file present both in X/ and X/COMPRESS/ is kept once (the COMPRESS copy). Non-web files (.psd...) are skipped.
 */
import fs from "node:fs";
import path from "node:path";

const [src, ...flags] = process.argv.slice(2);
if (!src) {
  console.error("Usage: node scripts/import-portfolio.mjs <source-folder> [--force]");
  process.exit(1);
}
const OUT = path.resolve("src/content/projects");
const WEB = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"]);

const nfc = (s) => s.normalize("NFC");
const key = (s) => nfc(s).toUpperCase().trim();
const natural = (a, b) => a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" });
const slugify = (s) =>
  nfc(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "projet";
const isWeb = (f) => WEB.has(path.extname(f).toLowerCase());
const listFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((d) => d.isFile() && !d.name.startsWith("."))
    .map((d) => path.join(d.parentPath, d.name));

const portfolioDir = path.join(src, "portfolio");
const visualsDir = path.join(src, "Visuels");

// project name -> { folder?, visual? }
const projects = new Map();
const entry = (name) => projects.get(key(name)) ?? projects.set(key(name), { name: nfc(name).trim() }).get(key(name));

for (const d of fs.readdirSync(portfolioDir, { withFileTypes: true })) {
  if (d.isDirectory() && !d.name.startsWith(".")) entry(d.name).folder = path.join(portfolioDir, d.name);
}
for (const f of fs.existsSync(visualsDir) ? fs.readdirSync(visualsDir) : []) {
  const m = nfc(f).match(/^MINIA\s+(.+?)(?:_compress)?\.[a-z]+$/i);
  if (m && isWeb(f)) entry(m[1]).visual = path.join(visualsDir, f);
}

if (fs.existsSync(OUT) && fs.readdirSync(OUT).length) {
  if (!flags.includes("--force")) {
    console.error(`${OUT} is not empty. Re-run with --force to replace it.`);
    process.exit(1);
  }
  fs.rmSync(OUT, { recursive: true });
}

const yamlStr = (s) => JSON.stringify(s); // JSON strings are valid YAML
let order = 0;
for (const p of [...projects.values()].sort((a, b) => natural(a.name, b.name))) {
  let images = [];
  if (p.folder) {
    const files = listFiles(p.folder).filter(isWeb);
    const compressed = new Set(
      files.filter((f) => path.basename(path.dirname(f)).toUpperCase() === "COMPRESS").map((f) => path.basename(f)),
    );
    images = files
      .filter((f) => path.basename(path.dirname(f)).toUpperCase() === "COMPRESS" || !compressed.has(path.basename(f)))
      .sort((a, b) => natural(path.relative(p.folder, a), path.relative(p.folder, b)));
  }
  let visual = p.visual;
  if (!visual) {
    visual = images.find((f) => /^cover/i.test(path.basename(f))) ?? images[0];
    images = images.filter((f) => f !== visual);
  }
  if (!visual) {
    console.warn(`  ! ${p.name}: no image, skipped`);
    continue;
  }

  const slug = slugify(p.name);
  const dir = path.join(OUT, slug);
  fs.mkdirSync(path.join(dir, "images"), { recursive: true });
  const visualName = `visual${path.extname(visual).toLowerCase()}`;
  fs.copyFileSync(visual, path.join(dir, visualName));
  const gallery = images.map((f, i) => {
    const name = `images/${String(i + 1).padStart(2, "0")}${path.extname(f).toLowerCase()}`;
    fs.copyFileSync(f, path.join(dir, name));
    return name;
  });
  if (!gallery.length) fs.rmdirSync(path.join(dir, "images"));

  order += 1;
  const fm = [
    "---",
    `title: ${yamlStr(p.name)}`,
    `client: ""`,
    "tags: []",
    "# year: 2025",
    `order: ${order}`,
    `visual: ./${visualName}`,
    gallery.length ? "images:" : "images: []",
    ...gallery.map((g) => `  - ./${g}`),
    "---",
    "",
  ].join("\n");
  fs.writeFileSync(path.join(dir, "index.md"), fm);
  console.log(`  ${String(order).padStart(2, "0")}  ${p.name.padEnd(20)} ${slug.padEnd(20)} visual: ${p.visual ? "Visuels" : "from folder"}, ${gallery.length} images`);
}
console.log(`\n${order} projects -> ${path.relative(process.cwd(), OUT)}`);
