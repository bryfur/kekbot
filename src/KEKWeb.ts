import path from "node:path";

import cookieSession from "cookie-session";
import type { Client } from "discord.js";
import express, { type NextFunction, type Request, type Response } from "express";
import type { Db } from "mongodb";

import { application } from "./api/application.js";
import { discordauth } from "./api/discordauth.js";
import * as config from "./config.js";

const publicDir = path.resolve("public");

export function Start(client: Client, db: Db): void {
    const app = express();

    // One proxy (Caddy) sits in front and terminates HTTPS.
    app.set("trust proxy", 1);
    app.disable("x-powered-by");

    app.use(express.json({ limit: "100kb" }));
    app.use(express.urlencoded({ extended: true, limit: "100kb" }));
    app.use(express.static(publicDir));

    // The 2018 version signed this cookie with the bot token. It now has its own key.
    app.use(cookieSession({
        name: "session",
        keys: [config.sessionKey],
        maxAge: 24 * 60 * 60 * 1000,    // 24 hours
        httpOnly: true,
        sameSite: "lax",
        secure: config.production,
    }));

    app.use("/api/discordauth", discordauth());
    app.use("/api/application", application(db, client));

    // Everything else is the single-page site.
    app.get("/{*path}", (_req, res) => {
        res.sendFile(path.join(publicDir, "index.html"));
    });

    app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
        if (err.message === "NoCodeProvided") {
            res.status(400).send({ status: "ERROR", error: err.message });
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
}
