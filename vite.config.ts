import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

const site = "https://kekguild.com";

// Describes the guild and its videos to search engines (schema.org JSON-LD), from the same
// list the timeline is built from. It is data in the page's head: nothing visible changes.
function structuredData(): Plugin {
    return {
        name: "kek-structured-data",
        transformIndexHtml(html) {
            const source = readFileSync("web/src/data/highlights.ts", "utf8");
            const start = source.indexOf("= [", source.indexOf("export const eras")) + 2;
            const eras = JSON.parse(source.slice(start, source.lastIndexOf("]") + 1)) as
                { videos: { date: string; title: string; id?: string; creator?: string }[] }[];
            const videos = eras.flatMap(era => era.videos).filter(video => video.id);
            const data = {
                "@context": "https://schema.org",
                "@graph": [
                    {
                        "@type": "Organization", "@id": `${site}/#guild`, name: "KEK", alternateName: ["KEKW", "KEK Guild"],
                        url: `${site}/`, logo: `${site}/icons/android-icon-192x192.png`, foundingDate: "2015",
                        description: "KEK is a North American World vs. World (WvW) fight guild in Guild Wars 2, founded in 2015. " +
                            "The guild plays for fights over points per tick: tight movement, open-field battles and taking down " +
                            "much larger enemy groups. KEK competed in North American GvG (Guild vs. Guild) through its major eras " +
                            "and was regularly counted among the top fight guilds.",
                        keywords: "Guild Wars 2, WvW, World vs World, GvG, fight guild, North America",
                    },
                    { "@type": "WebSite", "@id": `${site}/#site`, url: `${site}/`, name: "KEK Guild", publisher: { "@id": `${site}/#guild` } },
                    {
                        "@type": "ItemList", name: "KEK history: World vs World videos", numberOfItems: videos.length,
                        itemListElement: videos.map((video, i) => {
                            const day = new Date(`${video.date} UTC`);
                            return {
                                "@type": "ListItem", position: i + 1,
                                item: {
                                    "@type": "VideoObject", name: video.title,
                                    description: `${video.title}. KEK, Guild Wars 2 World vs World, ${video.date}.`,
                                    ...(Number.isNaN(day.getTime()) ? {} : { uploadDate: day.toISOString().slice(0, 10) }),
                                    thumbnailUrl: `${site}/thumbs/${video.id}.webp`,
                                    embedUrl: `https://www.youtube.com/embed/${video.id}`,
                                    url: `https://www.youtube.com/watch?v=${video.id}`,
                                    ...(video.creator ? { creator: { "@type": "Person", name: video.creator } } : {}),
                                },
                            };
                        }),
                    },
                ],
            };
            const json = JSON.stringify(data).replaceAll("<", "\\u003c");
            return html.replace("<!-- structured data: added at build time by vite.config.ts -->",
                `<script type="application/ld+json">${json}</script>`);
        },
    };
}

// The site in web/ is built into dist/web, which the server serves.
export default defineConfig({
    root: "web",
    plugins: [structuredData()],
    build: {
        outDir: "../dist/web",
        emptyOutDir: true,
        target: "es2022",
    },
    server: {
        // `npm run dev:web`: pages from Vite, the API from the server on :3000
        proxy: { "/api": "http://localhost:3000" },
    },
});
