// Tests the application API against a real MongoDB, with Discord replaced by
// stand-ins: no message is posted and no Discord request leaves the machine.
//
//   MONGODB_URL=mongodb://host:27017/KEKBotTest node --test test/
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import express from "express";
import { MongoClient } from "mongodb";

process.env.DISCORD_TOKEN ??= "test";
process.env.GUILD_ID ??= "1";
process.env.ADMIN_CHANNEL_ID ??= "2";
process.env.APPLICATION_CHANNEL_ID ??= "3";
process.env.DISCORD_CLIENT_ID ??= "4";
process.env.DISCORD_CLIENT_SECRET ??= "5";
process.env.SESSION_KEY ??= "6";

const { application } = await import("../dist/api/application.js");
const { ChannelType } = await import("discord.js");

const USER = "424242";          // the logged-in Discord user id
const sent = [];                // embeds "posted" to the application channel
const edited = [];
let members = new Set();
let nextMessageId = 1000;
const messages = new Map();

const fakeChannel = {
    type: ChannelType.GuildText,
    messages: {
        fetch: async id => {
            if (!messages.has(id)) throw new Error("Unknown Message");
            return { id, edit: async payload => { edited.push({ id, payload }); } };
        },
    },
    send: async payload => {
        const id = String(nextMessageId++);
        messages.set(id, payload);
        sent.push({ id, payload });
        return { id };
    },
};
const fakeClient = {
    channels: { fetch: async () => fakeChannel },
    guilds: {
        fetch: async () => ({
            members: { fetch: async id => { if (!members.has(id)) throw new Error("Unknown Member"); return { id }; } },
        }),
    },
};

// Discord's "who am I" call: the session token "good" belongs to USER.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
    if (String(url).startsWith("https://discord.com/")) {
        const ok = options?.headers?.Authorization === "Bearer good";
        return new Response(JSON.stringify(ok ? { id: USER, username: "tester" } : { message: "401: Unauthorized" }),
                            { status: ok ? 200 : 401 });
    }
    return realFetch(url, options);
};

let mongo, db, server, base;
let sessionToken = "good";

before(async () => {
    mongo = new MongoClient(process.env.MONGODB_URL ?? "mongodb://localhost:27017/KEKBotTest");
    await mongo.connect();
    db = mongo.db();
    await db.collection("applications").deleteMany({ id: USER });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.session = sessionToken ? { discordtoken: sessionToken } : {}; next(); });
    app.use("/api/application", application(db, fakeClient));
    await new Promise(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    base = `http://127.0.0.1:${server.address().port}/api/application`;
});

after(async () => {
    await db.collection("applications").deleteMany({ id: USER });
    await mongo.close();
    server.close();
});

const put = (path, body) => realFetch(`${base}${path}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const form = { id: USER, discordaccount: "tester#0", gw2name: "Tester.1234", attendance: "yes", mic: "yes",
               class: "Guardian", experience: "some", build: "http://example/build", record: "no", capacity: "full" };

test("not logged in: every route answers 401", async () => {
    sessionToken = "";
    assert.equal((await realFetch(`${base}/get?id=${USER}`)).status, 401);
    assert.equal((await put("/save", form)).status, 401);
    assert.equal((await put("/submit", form)).status, 401);
    sessionToken = "good";
});

test("logged in as someone else: 401", async () => {
    assert.equal((await realFetch(`${base}/get?id=999`)).status, 401);
    assert.equal((await put("/save", { ...form, id: "999" })).status, 401);
});

test("get with nothing stored reports membership only", async () => {
    const body = await (await realFetch(`${base}/get?id=${USER}`)).json();
    assert.deepEqual(body, { alreadymember: false });
    members = new Set([USER]);
    assert.equal((await (await realFetch(`${base}/get?id=${USER}`)).json()).alreadymember, true);
    members = new Set();
});

test("save stores the form, posts nothing, ignores extra fields", async () => {
    const response = await put("/save", { ...form, accepted: true, messageid: "666", _id: "x", evil: { $set: 1 } });
    assert.equal(response.status, 200);
    const stored = await db.collection("applications").findOne({ id: USER });
    assert.equal(stored.saved, true);
    assert.equal(stored.gw2name, "Tester.1234");
    assert.equal(stored.accepted, undefined);
    assert.equal(stored.messageid, undefined);
    assert.equal(stored.evil, undefined);
    assert.equal(sent.length, 0);
});

test("submit posts one embed and records its message id", async () => {
    const body = await (await put("/submit", form)).json();
    assert.equal(sent.length, 1);
    assert.equal(body.messageid, sent[0].id);
    assert.deepEqual([body.submitted, body.saved, body.accepted], [true, false, false]);
    const embed = sent[0].payload.embeds[0];
    assert.equal(embed.author.name, "tester#0");
    assert.equal(embed.fields.length, 8);
    assert.equal(embed.fields[0].value, "Tester.1234");
    const stored = await db.collection("applications").findOne({ id: USER });
    assert.equal(stored.messageid, sent[0].id);
});

test("submitting again edits the same message", async () => {
    await put("/submit", { ...form, class: "Necromancer" });
    assert.equal(sent.length, 1);
    assert.equal(edited.length, 1);
    assert.equal(edited[0].id, sent[0].id);
    assert.equal(edited[0].payload.embeds[0].fields[3].value, "Necromancer");
});

test("saving after a submit keeps submitted and the message id", async () => {
    const body = await (await put("/save", { ...form, capacity: "half" })).json();
    assert.deepEqual([body.saved, body.submitted, body.messageid], [true, true, sent[0].id]);
});

test("if the Discord message was deleted, submit posts a new one", async () => {
    messages.clear();
    const body = await (await put("/submit", form)).json();
    assert.equal(sent.length, 2);
    assert.equal(body.messageid, sent[1].id);
});

test("empty answers become '-' so Discord accepts the embed", async () => {
    messages.clear();
    await put("/submit", { id: USER });
    const embed = sent.at(-1).payload.embeds[0];
    assert.ok(embed.fields.every(field => field.value === "-"));
    assert.equal(embed.author.name, USER);
});

test("documents written by the 2018 version are returned unchanged", async () => {
    const old = await db.collection("applications").findOne({ id: { $ne: USER } });
    if (!old) return;       // empty test database
    members = new Set();
    const realId = old.id;
    // become that user for one request
    globalThis.fetch = async (url, options) => String(url).startsWith("https://discord.com/")
        ? new Response(JSON.stringify({ id: realId }), { status: 200 }) : realFetch(url, options);
    const body = await (await realFetch(`${base}/get?id=${realId}`)).json();
    for (const key of Object.keys(old)) {
        if (key === "_id" || key === "alreadymember") continue;
        assert.deepEqual(body[key], old[key], key);
    }
    assert.equal(body._id, undefined);
});
