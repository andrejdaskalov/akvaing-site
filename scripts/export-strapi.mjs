// One-time export of the Strapi content (read-only SELECTs) into files tracked in git.
//
//   node scripts/export-strapi.mjs            -> writes content/ and downloads images
//   node scripts/export-strapi.mjs --no-images -> content only
//
// DB credentials are read from ../akvaing-cms/.env (gitignored) and are never printed.
// Images are fetched from the already-public live site and resized (max 2400px).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.resolve(root, '../akvaing-cms/.env');
const skipImages = process.argv.includes('--no-images');
const LIVE_IMAGES = 'https://akvaing.mk/images/';
const MAX_SIDE = 2400;

const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT || 3306),
  user: env.DATABASE_USERNAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  ssl: env.DATABASE_SSL === 'true' ? {} : undefined,
  dateStrings: true,
  charset: 'utf8mb4',
  connectTimeout: 15000,
});

const baseName = (url) => url.split('/').pop();

// --- projects: one file per project, languages paired via Strapi's localization links ---
// Output: content/projects/<id>.json
//   { name, type, priority, date, images[], mk: {title,...}, en: {title,...} }
// <id> is the mk row id (so existing /mk/project/<id>/ URLs keep working); projects that only exist
// in another language use that row's id. Unpublished (draft) rows are skipped, as the live site did.
const LOCALES = ['mk', 'en'];
const [projects] = await conn.query(
  `SELECT id, locale, title, location, purpose, concept, date, type, priority, published_at
     FROM projects ORDER BY id`
);
const [links] = await conn.query('SELECT project_id, inv_project_id FROM projects_localizations_links');
const [morphs] = await conn.query(
  `SELECT m.related_id, m.\`order\`, f.url
     FROM files_related_morphs m JOIN files f ON f.id = m.file_id
    WHERE m.related_type = 'api::project.project' AND m.field = 'ImageUrls'
    ORDER BY m.related_id, m.\`order\``
);
const imagesByProject = new Map();
for (const m of morphs) {
  if (!imagesByProject.has(m.related_id)) imagesByProject.set(m.related_id, []);
  imagesByProject.get(m.related_id).push(baseName(m.url));
}

// union-find over localization links -> groups of rows that are the same project
const parent = new Map(projects.map((p) => [p.id, p.id]));
const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
for (const l of links) if (parent.has(l.project_id) && parent.has(l.inv_project_id)) parent.set(find(l.project_id), find(l.inv_project_id));
const groups = new Map();
for (const p of projects) {
  const g = find(p.id);
  if (!groups.has(g)) groups.set(g, []);
  groups.get(g).push(p);
}

const outDir = path.join(root, 'content');
fs.rmSync(path.join(outDir, 'projects'), { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'projects'), { recursive: true });

const wanted = new Set();
const stats = { files: 0, translations: {}, draftsSkipped: [], noImages: [], sharedFieldDiffs: [], idMap: [] };
for (const rows of groups.values()) {
  const published = rows.filter((r) => r.published_at);
  for (const r of rows) if (!r.published_at) stats.draftsSkipped.push(`${r.locale}/${r.id}`);
  if (published.length === 0) continue;

  const byLocale = Object.fromEntries(published.map((r) => [r.locale, r]));
  const base = byLocale.mk ?? published[0];           // source of the shared fields
  const id = base.id;                                  // file name / URL id

  // shared fields are non-localized in Strapi, so they should be identical across the pair
  for (const r of published) {
    for (const f of ['type', 'priority', 'date']) {
      if (String(r[f]) !== String(base[f])) stats.sharedFieldDiffs.push(`${id}: ${f} ${base[f]} vs ${r[f]} (${r.locale})`);
    }
    const a = JSON.stringify([...new Set(imagesByProject.get(r.id) || [])]);
    const b = JSON.stringify([...new Set(imagesByProject.get(base.id) || [])]);
    if (a !== b) stats.sharedFieldDiffs.push(`${id}: images differ (${r.locale})`);
  }

  const images = [...new Set(imagesByProject.get(base.id) || imagesByProject.get(published[0].id) || [])];
  if (images.length === 0) stats.noImages.push(String(id));
  images.forEach((n) => wanted.add(n));

  const translations = {};
  for (const loc of LOCALES) {
    const r = byLocale[loc];
    if (!r) continue;
    translations[loc] = { title: r.title ?? '', location: r.location ?? '', purpose: r.purpose ?? '', concept: r.concept ?? '' };
    stats.translations[loc] = (stats.translations[loc] || 0) + 1;
    stats.idMap.push(`${loc}:${r.id}->${id}`);
  }
  const doc = {
    name: (byLocale.mk ?? base).title ?? '',
    type: base.type ?? 'architecture',
    priority: base.priority ?? 1,
    date: base.date ?? '',
    images: images.map((n) => `/images/${n}`),
    ...translations, // one text block per language: mk: {...}, en: {...}
  };
  fs.writeFileSync(path.join(outDir, 'projects', `${id}.json`), JSON.stringify(doc, null, 2) + '\n');
  stats.files++;
}
fs.writeFileSync(path.join(outDir, 'projects', '.id-map.txt'), stats.idMap.join('\n') + '\n');

// --- certificates ---------------------------------------------------------------
const [certMorphs] = await conn.query(
  `SELECT f.url FROM files_related_morphs m JOIN files f ON f.id = m.file_id
    WHERE m.related_type = 'api::certificates.certificates' AND m.field = 'images'
    ORDER BY m.\`order\``
);
// the DB holds duplicate relation rows for the same file; keep first occurrence, in order
const certImages = [...new Set(certMorphs.map((m) => baseName(m.url)))];
certImages.forEach((n) => wanted.add(n));
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'certificates.json'),
  JSON.stringify({ images: certImages.map((n) => `/images/${n}`) }, null, 2) + '\n'
);
await conn.end();

console.log('project files:', stats.files, '| translations:', stats.translations, '| drafts skipped:', stats.draftsSkipped.join(', ') || 'none');
console.log('projects without images:', stats.noImages.length ? stats.noImages.join(', ') : 'none');
console.log('shared-field differences between languages:', stats.sharedFieldDiffs.length ? '\n  ' + stats.sharedFieldDiffs.join('\n  ') : 'none');
console.log('certificate images:', certImages.length, '| distinct images referenced:', wanted.size);

// --- images ---------------------------------------------------------------------
if (!skipImages) {
  const imgDir = path.join(root, 'public', 'images');
  fs.mkdirSync(imgDir, { recursive: true });
  let done = 0, failed = [], before = 0, after = 0;
  for (const name of wanted) {
    const dest = path.join(imgDir, name);
    try {
      const res = await fetch(LIVE_IMAGES + encodeURIComponent(name));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const input = Buffer.from(await res.arrayBuffer());
      before += input.length;
      let img = sharp(input, { failOn: 'none' }).rotate().resize({
        width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true,
      });
      const ext = path.extname(name).toLowerCase();
      if (ext === '.jpg' || ext === '.jpeg') img = img.jpeg({ quality: 85, mozjpeg: true });
      else if (ext === '.png') img = img.png({ compressionLevel: 9 });
      const output = await img.toBuffer();
      const best = output.length < input.length ? output : input;
      fs.writeFileSync(dest, best);
      after += best.length;
      done++;
    } catch (e) {
      failed.push(`${name} (${e.message})`);
    }
  }
  console.log(`images: ${done}/${wanted.size} ok, ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
  if (failed.length) console.log('FAILED:\n' + failed.join('\n'));
}
