import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

const site = "https://kekguild.com";

interface Era {
    years: string;
    name: string;
    subtitle: string;
    videos: { date: string; title: string; id?: string; creator?: string }[];
}

// Describes the guild and its videos to search engines (schema.org JSON-LD), from the same
// list the timeline is built from. It is data in the page's head: nothing visible changes.
function structuredData(): Plugin {
    return {
        name: "kek-structured-data",
        transformIndexHtml(html) {
            const eras = readEras();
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

function readEras(): Era[] {
    const source = readFileSync("web/src/data/highlights.ts", "utf8");
    const start = source.indexOf("= [", source.indexOf("export const eras")) + 2;
    return JSON.parse(source.slice(start, source.lastIndexOf("]") + 1)) as Era[];
}

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// Writes the timeline (era panels, video cards, era ticks) into the page itself, so the video
// titles are in the HTML the server sends. web/src/timeline.ts then only attaches behaviour;
// the class names here are the ones site.css styles and timeline.ts looks for.
function timelineMarkup(): Plugin {
    return {
        name: "kek-timeline-markup",
        transformIndexHtml(html) {
            const eras = readEras();
            let index = 0;
            const track = eras.map((era, e) => {
                const accent = `accent-${e % 4}`;
                const panel = `<div class="era ${accent}"><div class="era__years">${escapeHtml(era.years)}</div>` +
                    `<p class="era__name">${escapeHtml(era.name)}</p>${era.subtitle ? `<p class="era__sub">${escapeHtml(era.subtitle)}</p>` : ""}</div>`;
                const stops = era.videos.map((video, n) => {
                    const side = index++ % 2 ? "stop--down" : "stop--up";
                    const last = n === era.videos.length - 1 ? " stop--last" : "";
                    const body = `<div class="card__body"><p class="card__title">${escapeHtml(video.title)}</p>` +
                        `${video.creator ? `<p class="card__by">${escapeHtml(video.creator)}</p>` : ""}</div>`;
                    const card = video.id
                        ? `<button type="button" class="card"><div class="card__thumb"><img src="/thumbs/${video.id}.webp" alt="" ` +
                          `width="320" height="180" loading="lazy" decoding="async"></div>${body}</button>`
                        : `<div class="card card--lost"><div class="card__thumb">Lost footage</div>${body}</div>`;
                    return `<div class="stop ${side}${last} ${accent}"><span class="stop__date">${escapeHtml(video.date)}</span>${card}</div>`;
                }).join("");
                return panel + stops;
            }).join("");
            // the full range, or just the first year where space is tight (see the small-screen rules)
            const ticks = eras.map(era => `<button type="button" title="${escapeHtml(era.name)}"><span class="tick__long">${escapeHtml(era.years)}</span>` +
                `<span class="tick__short">${escapeHtml(era.years.slice(0, 4))}</span></button>`).join("");
            return html
                .replace("<!-- timeline: written at build time by vite.config.ts -->", track)
                .replace("<!-- era ticks: written at build time by vite.config.ts -->", ticks);
        },
    };
}

// The site in web/ is built into dist/web, which the server serves.
export default defineConfig({
    root: "web",
    plugins: [structuredData(), timelineMarkup()],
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
