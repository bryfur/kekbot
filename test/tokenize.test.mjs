import assert from "node:assert/strict";
import { test } from "node:test";

import { tokenize } from "../dist/tokenize.js";

test("splits on anything that is not a letter, digit or underscore", () => {
    assert.deepEqual(tokenize("echo general Hello, world!"), ["echo", "general", "Hello", "world"]);
    assert.deepEqual(tokenize("  poll  raid_night   Coming? "), ["poll", "raid_night", "Coming"]);
    assert.deepEqual(tokenize("schedule my-poll"), ["schedule", "my", "poll"]);
});

test("empty and punctuation-only messages give no tokens", () => {
    assert.deepEqual(tokenize(""), []);
    assert.deepEqual(tokenize("?!... "), []);
});
