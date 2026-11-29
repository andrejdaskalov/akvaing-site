# akvaing.mk

Static Next.js site (`output: 'export'`) with content managed in [TinaCMS](https://tina.io).
Content is plain JSON files in this repo; there is no database or CMS server.

```
editor clicks Save in /admin  ->  Tina Cloud commits to GitHub  ->  GitHub Actions builds
-> FTPS upload to the cPanel host (SSH is disabled there)
```

- Editors: see [EDITING.md](EDITING.md).
- Content: `content/projects/<id>.json` (shared fields + one text block per language, keyed by locale code: `mk: {...}`, `en: {...}`), `content/certificates.json`; images in `public/images/`.
- Languages: `src/i18n/locales.ts` is the single list. To add one, add it there, add `src/i18n/translations.<code>.json` (and register it in `src/i18n/intl.js`), then fill in the new language group on projects in `/admin`. A project only appears in a language that has a title for it.
- Content model / admin UI: `tina/config.ts`. Site reads the files directly at build time
  (`src/repository/content_repo.ts`), so Tina Cloud is only needed for editing, never for building the pages.
- Thumbnails (`small_<name>`) are generated at build time by `scripts/make-thumbs.mjs`.
  Editors upload originals only.
- Old Strapi export (kept for reference): `scripts/export-strapi.mjs`.

## Develop

```bash
npm ci
npm run dev          # Tina + Next, admin at http://localhost:3000/admin (local mode, no login)
npm run build:local  # full static build into out/ without Tina Cloud
```

## Deploy (`.github/workflows/deploy.yml`)

Runs on every push to `master` and uploads `out/` over **explicit FTPS with certificate verification**.
It only uploads changed files and never deletes files it did not upload (e.g. `.well-known` for SSL renewal).

Repository **secrets**:

| Secret | Value |
|---|---|
| `FTP_SERVER` | the hosting server's real hostname (`s2872.fra1.stableserver.net`), **not** `ftp.akvaing.mk` (its certificate does not match) |
| `FTP_USERNAME` | FTP account (`deploy@akvaing.mk`) |
| `FTP_PASSWORD` | its password |
| `TINA_PUBLIC_CLIENT_ID` | Tina Cloud project client id |
| `TINA_TOKEN` | Tina Cloud read-only token |

Repository **variable** `FTP_DIR`: target folder relative to the FTP account root. Unset = `test/`
(safe default). Set it to `/` to publish to the live web root.

Without the two Tina secrets the workflow still builds and deploys, but `/admin` will not work.

## Rollback

Re-run the workflow on an earlier commit (Actions -> Run workflow, or revert the content commit).
