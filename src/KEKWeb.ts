import type { Server } from "node:http";
import path from "node:path";

import cookieSession from "cookie-session";
import type { Client } from "discord.js";
import express, { type NextFunction, type Request, type Response } from "express";

import { application } from "./api/application.js";
import { discordauth } from "./api/discordauth.js";
import * as config from "./config.js";
import type { Store } from "./store.js";

// The site is built by Vite into dist/web (see web/ and vite.config.ts).
const webDir = path.resolve(process.env.WEB_DIR ?? "dist/web");

// Everything the page loads comes from this site, except the YouTube
// thumbnails and the YouTube player.
const contentSecurityPolicy = [
    "default-src 'self'",
    "img-src 'self' data: https://i.ytimg.com",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
].join("; ");

export function Start(client: Client, store: Store): Server {
    const app = express();

    // One proxy (Caddy) sits in front and terminates HTTPS.
    app.set("trust proxy", 1);
    app.disable("x-powered-by");

    app.use((_req, res, next) => {
        res.setHeader("Content-Security-Policy", contentSecurityPolicy);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        if (config.production) {
            res.setHeader("Strict-Transport-Security", "max-age=15552000");
        }
        next();
    });

    // For the container health check: the process is up and the database answers.
    app.get("/healthz", (_req, res) => {
        res.json({ status: "ok", applications: store.countApplications(), discord: client.isReady() });
    });

    app.use(express.json({ limit: "100kb" }));
    // Vite puts a content hash in the names under /assets, so those never change.
    app.use("/assets", express.static(path.join(webDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
    // Video thumbnails; a missing one must be a 404 so the page falls back to YouTube's.
    app.use("/thumbs", express.static(path.join(webDir, "thumbs"), { maxAge: "30d", fallthrough: false }));
    app.use(express.static(webDir));

    app.use(cookieSession({
        name: "session",
        keys: [config.sessionKey],
        maxAge: 24 * 60 * 60 * 1000,    // 24 hours
        httpOnly: true,
        sameSite: "lax",
        secure: config.production,
    }));

    app.use("/api/discordauth", discordauth());
    app.use("/api/application", application(store, client));
    app.use("/api", (_req, res) => {
        res.sendStatus(404);
    });

    // Anything else does not exist: the site is one page ("/", served above) and its sections
    // are #anchors. A real 404 keeps search engines from indexing made-up addresses.
    app.use((_req, res) => {
        res.status(404).type("html").send(
            '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex">' +
            '<title>Not found · KEK</title><p>There is nothing at this address. <a href="/">Back to kekguild.com</a></p></html>');
    });

    app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
        if (err.message === "NoCodeProvided") {
            res.status(400).send({ status: "ERROR", error: err.message });
            return;
        }
        if (err.status === 404) {
            res.sendStatus(404);
            return;
        }
        console.error(err);
        res.status(500).send({ status: "ERROR", error: "Internal error" });
    });

    const server = app.listen(config.port, () => {
        console.log(`Listening on port ${config.port}`);
    });
    server.on("error", error => {
        console.error(error);
        process.exit(1);
    });
    return server;
}
