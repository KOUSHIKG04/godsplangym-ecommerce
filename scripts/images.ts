// Builds sharp, web-optimised images from the full-resolution originals in /assets.
// Run with: bun run images   (re-run whenever an original in /assets changes)
//
// For every product it writes <name>-<width>.webp at several widths (never upscaled),
// plus <name>.webp (full size) and <name>-sm.webp (480w) so existing image paths keep working.
// The widths are recorded in apps/web/src/shared/lib/imageManifest.json, which the web app
// uses to build srcset attributes.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "assets");
const OUT = path.join(ROOT, "apps/web/public/images");
const MANIFEST = path.join(ROOT, "apps/web/src/shared/lib/imageManifest.json");

const PRODUCT_WIDTHS = [320, 480, 640, 960, 1280];
const PRODUCTS: Record<string, string> = {
  "gnc-weight-gainer.png": "gnc-weight-gainer",
  "c9-mass-gainer.png": "c9-mass-gainer",
  "outlast-iso-natural.png": "outlast-iso-natural",
};
// logos: [source, output name, width] — 3x their largest on-screen size
const LOGOS: [string, string, number][] = [
  ["gods-plan-logo-full.png", "logo-full", 660],
  ["gods-plan-logo-icon.png", "logo-icon", 192],
];

const webp = (img: sharp.Sharp) =>
  img.webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true });

async function resize(file: string, width: number, out: string): Promise<number> {
  const img = sharp(file).resize({ width, kernel: "lanczos3", withoutEnlargement: true });
  // a light sharpen restores the crispness lost when downscaling
  await webp(img.sharpen({ sigma: 0.8, m1: 0.5, m2: 3 })).toFile(out);
  return fs.statSync(out).size;
}

const kb = (n: number) => `${Math.round(n / 1024)} KB`;
const manifest: Record<string, number[]> = {};

for (const [file, name] of Object.entries(PRODUCTS)) {
  const src = path.join(SRC, file);
  const { width: max = 0 } = await sharp(src).metadata();
  const widths = [...new Set([...PRODUCT_WIDTHS.filter((w) => w < max * 0.9), max])];
  for (const w of widths) {
    const size = await resize(src, w, path.join(OUT, `${name}-${w}.webp`));
    console.log(`${name}-${w}.webp  ${kb(size)}`);
  }
  await resize(src, max, path.join(OUT, `${name}.webp`));
  await resize(src, 480, path.join(OUT, `${name}-sm.webp`));
  manifest[name] = widths;
}

for (const [file, name, width] of LOGOS) {
  const size = await resize(path.join(SRC, file), width, path.join(OUT, `${name}.webp`));
  console.log(`${name}.webp  ${kb(size)}`);
}

fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`Wrote ${path.relative(ROOT, MANIFEST)}`);
