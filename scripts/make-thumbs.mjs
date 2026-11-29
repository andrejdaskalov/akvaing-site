// Build step for public/images:
//  1. downscales oversized originals in place (max 2400px; only the build workspace, git keeps what was uploaded)
//  2. generates small_<name> thumbnails (replaces the "small" format Strapi used to generate).
// Skips thumbnails that are up to date.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "images");
const THUMB_WIDTH = 500;
const MAX_SIDE = 2400;
const exts = new Set([".jpg", ".jpeg", ".png", ".webp"]);

if (!fs.existsSync(dir)) {
  console.log("no public/images, nothing to do");
  process.exit(0);
}

let made = 0, skipped = 0, resized = 0;
for (const name of fs.readdirSync(dir)) {
  if (name.startsWith("small_") || !exts.has(path.extname(name).toLowerCase())) continue;
  const src = path.join(dir, name);
  const meta = await sharp(src, { failOn: "none" }).metadata();
  if ((meta.width ?? 0) > MAX_SIDE || (meta.height ?? 0) > MAX_SIDE) {
    const buf = await sharp(src, { failOn: "none" })
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .toBuffer();
    fs.writeFileSync(src, buf);
    resized++;
  }
  const dest = path.join(dir, `small_${name}`);
  if (fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) {
    skipped++;
    continue;
  }
  await sharp(src, { failOn: "none" })
    .rotate()
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .toFile(dest);
  made++;
}
console.log(`images: ${resized} oversized originals downscaled; thumbnails: ${made} created, ${skipped} up to date`);
