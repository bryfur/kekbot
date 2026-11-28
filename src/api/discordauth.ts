import { Router } from "express";

import * as config from "../config.js";

interface DiscordUser {
    id?: string;
    username?: string;
    discriminator?: string;
}

async function fetchUser(accessToken: string | undefined): Promise<DiscordUser> {
    if (!accessToken) {
        return {};
    }
    const response = await fetch(`${config.discordApi}/users/@me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
        return {};
    }
    return await response.json() as DiscordUser;
}

// True when the Discord access token in the session belongs to user `id`.
export async function IsUserAuthorized(accessToken: string | undefined, id: unknown): Promise<boolean> {
    if (!accessToken || typeof id !== "string" || !id) {
        return false;
    }
    const user = await fetchUser(accessToken);
    return user.id === id;
}

export function discordauth(): Router {
    const router = Router();

    router.get("/login", (_req, res) => {
        const params = new URLSearchParams({
            client_id: config.clientId,
            scope: "identify",
            response_type: "code",
            redirect_uri: config.redirectUri,
        });
        res.redirect(`https://discord.com/oauth2/authorize?${params}`);
    });

    router.get("/logout", (req, res) => {
        req.session = null;
        res.redirect("/");
    });

    router.get("/callback", async (req, res) => {
        const code = req.query.code;
        if (typeof code !== "string" || !code) {
            throw new Error("NoCodeProvided");
        }
        const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
        const response = await fetch(`${config.discordApi}/oauth2/token`, {
            method: "POST",
            headers: {
                Authorization: `Basic ${credentials}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
                grant_type: "authorization_code",
                code,
                redirect_uri: config.redirectUri,
            }),
        });
        const json = await response.json() as { access_token?: string };
        if (response.ok && json.access_token && req.session) {
            req.session.discordtoken = json.access_token;
        }
        res.redirect("/");
    });

    // The page calls this on load; an empty object means "not logged in".
    router.get("/user", async (req, res) => {
        res.json(await fetchUser(req.session?.discordtoken));
    });

    return router;
}
