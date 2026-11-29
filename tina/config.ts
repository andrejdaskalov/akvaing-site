import { defineConfig, type Collection } from "tinacms";
import { LOCALES, LOCALE_LABELS } from "../src/i18n/locales";

// Content lives as JSON files in this repo; Tina Cloud only provides the editing UI + login
// and commits changes to GitHub. The site build reads the files directly (src/repository/content_repo.ts).

const branch = process.env.GITHUB_BRANCH || process.env.HEAD || "master";

// One project = shared fields (category, priority, date, images) + one text group per language.
// Adding a language to LOCALES automatically adds its group here.
const projectCollection: Collection = {
  name: "project",
  label: "Проекти / Projects",
  path: "content/projects",
  format: "json" as const,
  ui: {
    // New projects get a unique timestamp id as filename; migrated ones keep their old mk ids,
    // so the old /mk/project/<id>/ URLs keep working.
    filename: { readonly: true, slugify: () => String(Date.now()) },
  },
  fields: [
    {
      type: "string" as const,
      name: "name",
      label: "Име во листата / Name in the list (not shown on the site)",
      isTitle: true,
      required: true,
    },
    {
      type: "string" as const,
      name: "type",
      label: "Категорија / Category",
      required: true,
      options: [
        { value: "architecture", label: "Архитектура / Architecture" },
        { value: "hydro", label: "Хидротехника / Hydrotechnics" },
        { value: "interior", label: "Ентериер / Interior" },
        { value: "urban", label: "Урбанизам / Urban planning" },
      ],
    },
    { type: "number" as const, name: "priority", label: "Приоритет / Priority (higher shows first)" },
    { type: "datetime" as const, name: "date", label: "Датум / Date", ui: { dateFormat: "YYYY-MM-DD" } },
    // One group per language, right under the shared details so editors don't scroll past the photos.
    ...LOCALES.map((loc) => ({
      type: "object" as const,
      name: loc,
      label: `Текст / Text: ${LOCALE_LABELS[loc]}`,
      fields: [
        { type: "string" as const, name: "title", label: "Наслов / Title (leave empty to hide the project in this language)" },
        { type: "string" as const, name: "location", label: "Локација / Location" },
        { type: "string" as const, name: "purpose", label: "Намена / Purpose" },
        { type: "string" as const, name: "concept", label: "Опис / Description", ui: { component: "textarea" as const } },
      ],
    })),
    { type: "image" as const, name: "images", label: "Слики / Images (first = cover)", list: true },
  ],
};

export default defineConfig({
  branch,
  clientId: process.env.NEXT_PUBLIC_TINA_CLIENT_ID,
  token: process.env.TINA_TOKEN,

  build: {
    outputFolder: "admin",
    publicFolder: "public",
  },
  media: {
    tina: {
      mediaRoot: "images",
      publicFolder: "public",
    },
  },
  schema: {
    collections: [
      projectCollection,
      {
        name: "certificates",
        label: "Сертификати / Certificates",
        path: "content",
        format: "json",
        match: { include: "certificates" },
        ui: {
          allowedActions: { create: false, delete: false },
        },
        fields: [
          {
            type: "image",
            name: "images",
            label: "Слики / Images",
            list: true,
          },
        ],
      },
    ],
  },
});
