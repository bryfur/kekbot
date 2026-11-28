// Storage: one SQLite file, through Node's built-in node:sqlite.
// (Until 2.1 this was MongoDB; scripts/import-mongo.mjs carries the data over.)
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const formFields = ["gw2name", "attendance", "mic", "class", "experience", "build", "record", "capacity"] as const;
export type FormField = typeof formFields[number];

// A guild application. The optional fields are absent until first set,
// exactly as the documents were in MongoDB.
export type Application = { id: string; discordaccount: string } & Record<FormField, string> & {
    saved?: boolean;
    submitted?: boolean;
    accepted?: boolean;
    alreadymember?: boolean;
    messageid?: string;
};

export interface PollResponse {
    memberid: string;
    displayname: string;
    answer: string;
    message: string;
}

type Row = Record<string, string | number | null>;

const flags = ["saved", "submitted", "accepted", "alreadymember"] as const;

const schema = `
CREATE TABLE IF NOT EXISTS applications (
    id             TEXT PRIMARY KEY,
    discordaccount TEXT NOT NULL DEFAULT '',
    gw2name        TEXT NOT NULL DEFAULT '',
    attendance     TEXT NOT NULL DEFAULT '',
    mic            TEXT NOT NULL DEFAULT '',
    class          TEXT NOT NULL DEFAULT '',
    experience     TEXT NOT NULL DEFAULT '',
    build          TEXT NOT NULL DEFAULT '',
    record         TEXT NOT NULL DEFAULT '',
    capacity       TEXT NOT NULL DEFAULT '',
    saved          INTEGER,
    submitted      INTEGER,
    accepted       INTEGER,
    alreadymember  INTEGER,
    messageid      TEXT,
    updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE TABLE IF NOT EXISTS polls (
    name              TEXT PRIMARY KEY,
    question          TEXT NOT NULL,
    answers           TEXT NOT NULL,        -- JSON array of strings
    role              TEXT NOT NULL,
    output_channel_id TEXT NOT NULL,
    message_id        TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE TABLE IF NOT EXISTS poll_responses (
    poll        TEXT NOT NULL REFERENCES polls(name) ON DELETE CASCADE,
    memberid    TEXT NOT NULL,
    displayname TEXT NOT NULL DEFAULT '',
    answer      TEXT NOT NULL DEFAULT 'noanswer',
    message     TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (poll, memberid)
) STRICT;
`;

export class Store {
    private readonly db: DatabaseSync;

    // `file` is a path, or ":memory:" for tests.
    constructor(file: string) {
        if (file !== ":memory:") {
            mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
        }
        this.db = new DatabaseSync(file);
        this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
        this.db.exec(schema);
    }

    close(): void {
        this.db.close();
    }

    getApplication(id: string): Application | undefined {
        const row = this.db.prepare("SELECT * FROM applications WHERE id = ?").get(id) as Row | undefined;
        if (!row) {
            return undefined;
        }
        const app = { id: String(row.id), discordaccount: String(row.discordaccount) } as Application;
        for (const field of formFields) {
            app[field] = String(row[field]);
        }
        for (const flag of flags) {
            if (row[flag] !== null) {
                app[flag] = row[flag] === 1;
            }
        }
        if (row.messageid !== null) {
            app.messageid = String(row.messageid);
        }
        return app;
    }

    // Insert or replace the whole application.
    saveApplication(app: Application): void {
        const flag = (value: boolean | undefined) => value === undefined ? null : Number(value);
        this.db.prepare(`
            INSERT INTO applications (id, discordaccount, gw2name, attendance, mic, class, experience, build, record,
                                      capacity, saved, submitted, accepted, alreadymember, messageid, updated_at)
            VALUES (:id, :discordaccount, :gw2name, :attendance, :mic, :class, :experience, :build, :record,
                    :capacity, :saved, :submitted, :accepted, :alreadymember, :messageid, datetime('now'))
            ON CONFLICT(id) DO UPDATE SET
                discordaccount = excluded.discordaccount, gw2name = excluded.gw2name, attendance = excluded.attendance,
                mic = excluded.mic, class = excluded.class, experience = excluded.experience, build = excluded.build,
                record = excluded.record, capacity = excluded.capacity, saved = excluded.saved,
                submitted = excluded.submitted, accepted = excluded.accepted, alreadymember = excluded.alreadymember,
                messageid = excluded.messageid, updated_at = excluded.updated_at
        `).run({
            id: app.id, discordaccount: app.discordaccount, gw2name: app.gw2name, attendance: app.attendance,
            mic: app.mic, class: app.class, experience: app.experience, build: app.build, record: app.record,
            capacity: app.capacity, saved: flag(app.saved), submitted: flag(app.submitted),
            accepted: flag(app.accepted), alreadymember: flag(app.alreadymember), messageid: app.messageid ?? null,
        });
    }

    countApplications(): number {
        return Number((this.db.prepare("SELECT count(*) AS n FROM applications").get() as Row).n);
    }

    // Creates the poll with one "noanswer" response per member. Fails if the name is taken.
    createPoll(poll: { name: string; question: string; answers: string[]; role: string; outputChannelId: string },
               members: { id: string; displayName: string }[]): void {
        this.db.exec("BEGIN");
        try {
            this.db.prepare("INSERT INTO polls (name, question, answers, role, output_channel_id) VALUES (?, ?, ?, ?, ?)")
                .run(poll.name, poll.question, JSON.stringify(poll.answers), poll.role, poll.outputChannelId);
            const insert = this.db.prepare("INSERT INTO poll_responses (poll, memberid, displayname) VALUES (?, ?, ?)");
            for (const member of members) {
                insert.run(poll.name, member.id, member.displayName);
            }
            this.db.exec("COMMIT");
        } catch (error) {
            this.db.exec("ROLLBACK");
            throw error;
        }
    }

    hasPoll(name: string): boolean {
        return this.db.prepare("SELECT 1 FROM polls WHERE name = ?").get(name) !== undefined;
    }

    setPollMessage(name: string, messageId: string): void {
        this.db.prepare("UPDATE polls SET message_id = ? WHERE name = ?").run(messageId, name);
    }

    setPollResponse(poll: string, response: PollResponse): void {
        this.db.prepare(`
            INSERT INTO poll_responses (poll, memberid, displayname, answer, message) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(poll, memberid) DO UPDATE SET
                displayname = excluded.displayname, answer = excluded.answer, message = excluded.message
        `).run(poll, response.memberid, response.displayname, response.answer, response.message);
    }

    pollResponses(poll: string): PollResponse[] {
        const rows = this.db.prepare(
            "SELECT memberid, displayname, answer, message FROM poll_responses WHERE poll = ? ORDER BY rowid",
        ).all(poll) as Row[];
        return rows.map(row => ({
            memberid: String(row.memberid), displayname: String(row.displayname),
            answer: String(row.answer), message: String(row.message),
        }));
    }
}
