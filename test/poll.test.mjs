import assert from "node:assert/strict";
import { test } from "node:test";

const { Poll, PollFactory } = await import("../dist/Poll.js");
const { Store } = await import("../dist/store.js");
const { KEKError } = await import("../dist/KEKError.js");

function fixtures() {
    const dms = [], sent = [], edits = [];
    const member = (id, name, roles = ["r1"], dmFails = false) => ({
        id, displayName: name,
        roles: { cache: new Map(roles.map(r => [r, true])) },
        send: async text => { if (dmFails) throw new Error("Cannot send messages to this user"); dms.push([id, text]); },
    });
    const list = [member("1", "Ann"), member("2", "Bob", ["r1"], true), member("3", "Cid")];
    const role = { id: "r1", members: { size: list.length, map: fn => list.map(fn) } };
    const channel = { id: "c1", send: async text => { sent.push(text); return { id: "m1", edit: async t => { edits.push(t); } }; } };
    return { store: new Store(":memory:"), role, channel, list, member, dms, sent, edits };
}

test("a poll posts its report, DMs every member and survives a closed DM", async () => {
    const f = fixtures();
    const poll = await PollFactory("raid", "Coming", ["Yes", "No"], f.role, f.channel, f.store);
    await poll.start();
    assert.equal(f.sent.length, 1);
    assert.match(f.sent[0], /\*\*Coming\*\*/);
    assert.match(f.sent[0], /__\*\*Yes\*\*__ - 0\n__\*\*No\*\*__ - 0\n__\*\*No Answer\*\*__ - 3\nAnn\nBob\nCid\n$/);
    assert.deepEqual(f.dms.map(d => d[0]), ["1", "3"]);     // Bob's DM failed, the others still got theirs
});

test("answers are counted case-insensitively and the report is edited", async () => {
    const f = fixtures();
    const poll = await PollFactory("raid", "Coming", ["Yes", "No"], f.role, f.channel, f.store);
    await poll.start();
    assert.equal(await poll.respond(f.list[0], ["raid", "YES", "late"]), true);
    assert.equal(await poll.respond(f.list[2], ["raid", "no"]), true);
    assert.match(f.edits.at(-1), /__\*\*Yes\*\*__ - 1\nAnn late\n__\*\*No\*\*__ - 1\nCid \n__\*\*No Answer\*\*__ - 1\nBob\n$/);
    assert.equal(await poll.respond(f.member("9", "Zed", ["other"]), ["raid", "yes"]), false);
    assert.equal(f.edits.length, 2);
});

test("a poll name can only be used once", async () => {
    const f = fixtures();
    await PollFactory("raid", "Coming", ["Yes"], f.role, f.channel, f.store);
    await assert.rejects(PollFactory("raid", "Again", ["Yes"], f.role, f.channel, f.store), KEKError);
    assert.ok(Poll);
});
