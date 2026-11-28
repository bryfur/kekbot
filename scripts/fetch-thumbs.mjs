#!/usr/bin/env node
// Downloads the thumbnail of every video in web/src/data/highlights.txt from YouTube and
// stores it as web/public/thumbs/<id>.webp (480 x 270), so the site serves its own pictures.
// Run it after adding videos; ones already present are skipped (--all fetches them again).
// A video without a file here still shows: the page falls back to YouTube's thumbnail.
//   node scripts/fetch-thumbs.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const dir = "web/public/thumbs";
const again = process.argv.includes("--all");
mkdirSync(dir, { recursive: true });

const ids = new Set();
for (const line of readFileSync("web/src/data/highlights.txt", "utf8").split("\n")) {
    const parts = line.trim().split(" | ");
    const id = parts.at(-2);
    if (!line.startsWith("#") && parts.length >= 4 && /^[\w-]{11}$/.test(id)) ids.add(id);
}

// Largest first. sddefault is 4:3 with black bars, which the 16:9 crop below removes.
const sizes = ["maxresdefault", "sddefault", "mqdefault"];
let fetched = 0, skipped = 0;
const failed = [];
for (const id of ids) {
    const file = `${dir}/${id}.webp`;
    if (!again && existsSync(file)) {
        skipped++;
        continue;
    }
    let done = false;
    for (const size of sizes) {
        const response = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`);
        if (!response.ok) continue;       // YouTube answers 404 (with a grey placeholder) when a size does not exist
        await sharp(Buffer.from(await response.arrayBuffer()))
            .resize(480, 270, { fit: "cover", withoutEnlargement: true })
            .webp({ quality: 72 })
            .toFile(file);
        done = true;
        fetched++;
        break;
    }
    if (!done) failed.push(id);
}
console.log(`${ids.size} videos: ${fetched} fetched, ${skipped} already here, ${failed.length} not available${failed.length ? `: ${failed.join(" ")}` : ""}`);
