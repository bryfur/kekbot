#!/usr/bin/env node
// Turns web/src/data/highlights.txt (the list people edit) into web/src/data/highlights.ts.
//   node scripts/build-highlights.mjs
import { readFileSync, writeFileSync } from "node:fs";

const eras = [];
for (const raw of readFileSync("web/src/data/highlights.txt", "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || (line.startsWith("#") && !line.startsWith("##"))) continue;
    // a trailing "|" with nothing after it (an era without a subtitle) is not part of the name
    const parts = line.replace(/^##\s*/, "").replace(/\s*\|\s*$/, "").split(" | ").map(part => part.trim());
    if (line.startsWith("##")) {
        eras.push({ years: parts[0], name: parts[1], subtitle: parts[2] ?? "", videos: [] });
        continue;
    }
    // date | title (may itself contain " | ") | youtube id or - | creator
    const date = parts[0], creator = parts.at(-1), id = parts.at(-2), title = parts.slice(1, -2).join(" | ");
    if (!title || !/^(-|[\w-]{11})$/.test(id)) throw new Error(`cannot read: ${line}`);
    eras.at(-1).videos.push({ date, title, ...(id === "-" ? {} : { id }), ...(creator === "-" ? {} : { creator }) });
}
const count = eras.reduce((n, era) => n + era.videos.length, 0);
writeFileSync("web/src/data/highlights.ts", `// Generated from highlights.txt by scripts/build-highlights.mjs. Edit the .txt, not this file.

export interface Video {
    date: string;
    title: string;
    id?: string;        // YouTube video id; absent when the footage is lost
    creator?: string;
}

export interface Era {
    years: string;
    name: string;
    subtitle: string;
    videos: Video[];
}

export const eras: Era[] = ${JSON.stringify(eras, null, 4)};
`);
console.log(`${eras.length} eras, ${count} videos, ${eras.reduce((n, e) => n + e.videos.filter(v => !v.id).length, 0)} without a link`);
