import { ChannelType, type APIEmbed, type Client, type TextChannel } from "discord.js";
import { Router } from "express";

import * as config from "../config.js";
import { formFields, type Application, type Store } from "../store.js";
import { IsUserAuthorized } from "./discordauth.js";

function text(value: unknown, max: number): string {
    return typeof value === "string" ? value.slice(0, max) : "";
}

// Only the form's own fields are taken from the browser. The bookkeeping fields
// (messageid, submitted, accepted) come from the stored document, never the request.
function readForm(body: Record<string, unknown>, id: string): Application {
    const form = { id, discordaccount: text(body.discordaccount, 100) } as Application;
    for (const field of formFields) {
        form[field] = text(body[field], 1024);
    }
    return form;
}

function buildEmbed(app: Application): APIEmbed {
    const answer = (value: string) => value || "-";   // Discord rejects empty field values
    return {
        color: 15323198,
        timestamp: new Date().toISOString(),
        author: { name: app.discordaccount || app.id },
        fields: [
            { name: "**What is your name and your GW2 ingame name (Example.1234)?**", value: answer(app.gw2name) },
            { name: "**We raid Sun/Mon/Weds 9:30 EST, are you available all these times?**", value: answer(app.attendance) },
            { name: "**Will you actively use your mic to contribute to the guild during raids and other times?**", value: answer(app.mic) },
            { name: "**What is/are your main classes?**", value: answer(app.class) },
            { name: "**What is your prior experience in wvw guilds?**", value: answer(app.experience) },
            { name: "**Show us the build you are currently running in WvW?**", value: answer(app.build) },
            { name: "**Do you have footage/can you record?**", value: answer(app.record) },
            { name: "**What's your capacity right now?**", value: answer(app.capacity) },
        ],
    };
}

export function application(store: Store, client: Client): Router {
    const router = Router();

    async function applicationChannel(): Promise<TextChannel> {
        const channel = await client.channels.fetch(config.applicationChannelId);
        if (!channel || channel.type !== ChannelType.GuildText) {
            throw new Error("Application channel not available");
        }
        return channel;
    }

    async function isMember(id: string): Promise<boolean> {
        try {
            const guild = await client.guilds.fetch(config.guildId);
            await guild.members.fetch(id);
            return true;
        } catch {
            return false;   // unknown member, or Discord not reachable
        }
    }

    router.get("/get", async (req, res) => {
        const id = req.query.id;
        if (typeof id !== "string" || !await IsUserAuthorized(req.session?.discordtoken, id)) {
            res.sendStatus(401);
            return;
        }
        res.json({ ...store.getApplication(id), alreadymember: await isMember(id) });
    });

    router.put("/submit", async (req, res) => {
        const id = req.body?.id;
        if (typeof id !== "string" || !await IsUserAuthorized(req.session?.discordtoken, id)) {
            res.sendStatus(401);
            return;
        }
        const stored = store.getApplication(id);
        const form = readForm(req.body, id);
        const channel = await applicationChannel();

        // Edit the existing Discord message if there is one, otherwise post a new one.
        let messageid = stored?.messageid;
        let edited = false;
        if (messageid) {
            try {
                const message = await channel.messages.fetch(messageid);
                await message.edit({ embeds: [buildEmbed(form)] });
                edited = true;
            } catch {
                // the message was deleted: fall through and post a new one
            }
        }
        if (!edited) {
            messageid = (await channel.send({ embeds: [buildEmbed(form)] })).id;
        }

        const document: Application = {
            ...form,
            alreadymember: stored?.alreadymember ?? false,
            messageid,
            submitted: true,
            saved: false,
            accepted: false,
        };
        store.saveApplication(document);
        res.json(document);
    });

    router.put("/save", async (req, res) => {
        const id = req.body?.id;
        if (typeof id !== "string" || !await IsUserAuthorized(req.session?.discordtoken, id)) {
            res.sendStatus(401);
            return;
        }
        const stored = store.getApplication(id);
        const document: Application = {
            ...readForm(req.body, id),
            alreadymember: stored?.alreadymember ?? false,
            ...(stored?.messageid ? { messageid: stored.messageid } : {}),
            ...(stored?.submitted !== undefined ? { submitted: stored.submitted } : {}),
            ...(stored?.accepted !== undefined ? { accepted: stored.accepted } : {}),
            saved: true,
        };
        store.saveApplication(document);
        res.json(document);
    });

    return router;
}
