#!/usr/bin/env node
// One-time move from MongoDB to SQLite: reads the `applications` collection as
// written by `mongoexport` (one JSON document per line) and stores each one.
//
//   mongoexport --db KEKBot --collection applications | node scripts/import-mongo.mjs data/kekbot.db
//
// Safe to run again: an application with the same id is replaced.
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { formFields, Store } from "../dist/store.js";

const text = value => typeof value === "string" ? value : "";
const flag = value => typeof value === "boolean" ? value : undefined;

// Turns one MongoDB document into an application; returns undefined if it has no id.
export function toApplication(document) {
    if (typeof document?.id !== "string" || !document.id) {
        return undefined;
    }
    const app = { id: document.id, discordaccount: text(document.discordaccount) };
    for (const field of formFields) {
        app[field] = text(document[field]);
    }
    for (const name of ["saved", "submitted", "accepted", "alreadymember"]) {
        app[name] = flag(document[name]);
    }
    app.messageid = typeof document.messageid === "string" && document.messageid ? document.messageid : undefined;
    return app;
}

export function importApplications(store, documents) {
    let imported = 0, skipped = 0;
    for (const document of documents) {
        const app = toApplication(document);
        if (app) {
            store.saveApplication(app);
            imported++;
        } else {
            skipped++;
        }
    }
    return { imported, skipped };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const file = process.argv[2];
    if (!file) {
        console.error("usage: mongoexport ... | node scripts/import-mongo.mjs <database file>");
        process.exit(2);
    }
    const documents = [];
    for await (const line of createInterface({ input: process.stdin })) {
        if (line.trim()) {
            documents.push(JSON.parse(line));
        }
    }
    const store = new Store(file);
    const result = importApplications(store, documents);
    console.log(`imported ${result.imported}, skipped ${result.skipped}; the database now holds ${store.countApplications()} applications`);
    store.close();
}
