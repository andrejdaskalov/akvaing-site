import fs from "fs";
import path from "path";
import Post from "../model/Post";

// Reads the content files managed by TinaCMS (see tina/config.ts) at build time.
// Only used from getStaticProps/getStaticPaths, so `fs` never reaches the browser bundle.
const CONTENT_DIR = path.join(process.cwd(), "content");

// content/projects/<id>.json: fields shared by all languages + one text block per language (key = locale code).
type Translation = { title?: string; location?: string; purpose?: string; concept?: string };
type ProjectFile = {
    name?: string;
    type?: string;
    priority?: number;
    date?: string;
    images?: string[];
    [locale: string]: Translation | string | number | string[] | undefined;
};

// Thumbnails are generated at build time by scripts/make-thumbs.mjs as small_<name>.
export function thumbnailFor(imageUrl: string): string {
    const dir = path.posix.dirname(imageUrl);
    return `${dir}/small_${path.posix.basename(imageUrl)}`;
}

class Repository {
    // A project shows up in a language only if it has a title in that language
    // (same behaviour as before: untranslated projects are hidden, not shown in another language).
    private readProjects(locale: string): { post: Post; priority: number }[] {
        const dir = path.join(CONTENT_DIR, "projects");
        if (!fs.existsSync(dir)) return [];
        const result: { post: Post; priority: number }[] = [];
        for (const f of fs.readdirSync(dir)) {
            if (!f.endsWith(".json")) continue;
            const id = f.replace(/\.json$/, "");
            const raw: ProjectFile = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
            const tr = raw[locale] as Translation | undefined;
            if (typeof tr !== "object" || !tr?.title?.trim()) continue;
            const images = (raw.images as string[] | undefined) ?? [];
            const post = new Post(
                id,
                tr.title,
                images,
                images.map(thumbnailFor),
                tr.location,
                tr.purpose,
                raw.date as string | undefined,
                tr.concept,
                undefined,
                undefined,
                undefined,
                locale,
                raw.type as string | undefined
            );
            result.push({ post, priority: (raw.priority as number | undefined) ?? 1 });
        }
        return result;
    }

    private byType(locale: string, type: string): Post[] {
        return this.readProjects(locale)
            .filter((p) => p.post.type === type)
            // same order as the Strapi query (priority:desc); ties fall back to the id
            .sort((a, b) => b.priority - a.priority || a.post.id.localeCompare(b.post.id, undefined, { numeric: true }))
            .map((p) => p.post);
    }

    public async getAllPosts(locale: string): Promise<Post[]> {
        return this.readProjects(locale).map((p) => p.post);
    }

    public async getArchitecturalProjects(locale: string): Promise<Post[]> {
        return this.byType(locale, "architecture");
    }

    public async getHydrotechnicalProjects(locale: string): Promise<Post[]> {
        return this.byType(locale, "hydro");
    }

    public async getInteriorProjects(locale: string): Promise<Post[]> {
        return this.byType(locale, "interior");
    }

    public async getUrbanPlanningProjects(locale: string): Promise<Post[]> {
        return this.byType(locale, "urban");
    }

    public async getPostById(id: string, locale: string): Promise<Post | undefined> {
        return this.readProjects(locale).find((p) => p.post.id === String(id))?.post;
    }

    public async getCertificates(): Promise<string[]> {
        const file = path.join(CONTENT_DIR, "certificates.json");
        if (!fs.existsSync(file)) return [];
        return JSON.parse(fs.readFileSync(file, "utf8")).images ?? [];
    }
}

export default Repository;
