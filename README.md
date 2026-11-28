# KEKBot

Discord bot and website (kekguild.com) for the KEK guild: a guild application form
that visitors fill in after logging in with Discord, posted by the bot as an embed
in a Discord channel and stored in SQLite, plus a few admin text commands.

This is the 2026 port of the 2018 app, with the same behaviour and data on current software:

| | 2018 | now |
|---|---|---|
| Node.js | 8 | 26 LTS |
| discord.js | 11 | 14 |
| Database | MongoDB 4.0 | SQLite (built into Node) |
| Express | 4 | 5 |
| TypeScript | 2.5 | 7 (strict) |

The site in `web/` is plain HTML, CSS and TypeScript built with Vite: no framework and no CDNs
(fonts are bundled; only YouTube thumbnails and the player come from outside). It has three
sections: the landing, a highlights timeline that moves sideways as you scroll, and the
application form. To add a video, add a line to `web/src/data/highlights.txt`.
Then run `npm run thumbs` to store its thumbnail in `web/public/thumbs` (without that the page
uses YouTube's).

## Run

Configuration comes from the environment; see `.env.example`. Secrets are no longer
compiled into the image.

    npm ci && npm run build
    npm start

    docker build -t kekbot:VERSION .      # the database is /data/kekbot.db: mount a volume at /data

`deploy/compose.yaml` is the file the live site runs from (bot and TeamSpeak, under gVisor).

## Updates and deployment

Dependabot proposes dependency, base-image and Actions updates weekly; patch and minor ones
merge themselves when the build passes. Every commit on `main` is published as
`ghcr.io/bryfur/kekbot:latest`, and the server pulls it nightly with `deploy/guild-update`,
which goes back to the previous image if the new one does not come up healthy.

## Discord setup

The bot needs two **privileged gateway intents**, switched on in the Discord Developer
Portal (Bot -> Privileged Gateway Intents):

- **Message Content**: to read admin commands in the admin channel
- **Server Members**: for polls (the members of a role)

Without them the bot still logs in and the website works, but admin commands and
polls do not; it logs a warning saying so.

## Admin commands (in the admin channel)

    echo ChannelName Message...
    poll PollName Question Role OutputChannel Answers...     (also: schedule)
    help

`info` and `cancel` are accepted and do nothing, as in 2018.

## Test

    npm run build
    npm test

The tests use an in-memory database and stand-ins for Discord; nothing is posted.
`test/frontend/run.sh shots.cjs dist/web <out>` takes screenshots of the built site in headless Chromium.

## Changes from the 2018 behaviour

- Secrets come from environment variables, not from a compiled `config.js`.
- The session cookie is signed with its own key (it used the bot token), and is
  `httpOnly`, `sameSite=lax` and `secure` in production.
- The API stores only the form's own fields; `messageid`, `submitted` and `accepted`
  can no longer be set from the browser.
- The website starts even if Discord is unreachable; the bot retries the login.
- Users' Discord access tokens are no longer written to the log.
- `natural`, `later`, `uws`, `erlpack`, `bufferutil`, `btoa`, `node-fetch`, `body-parser`
  and `mongod` are gone; Node and Express now cover what they did.
- Poll fixes: the poll's message id is stored on the poll (it was written to the
  wrong collection), answers are matched case-insensitively, and a member with
  closed DMs no longer aborts the poll.
