# KEKBot

Discord bot and website (kekguild.com) for the KEK guild: a guild application form
that visitors fill in after logging in with Discord, posted by the bot as an embed
in a Discord channel and stored in MongoDB, plus a few admin text commands.

This is the 2026 port of the 2018 app, with the same behaviour and data on current software:

| | 2018 | now |
|---|---|---|
| Node.js | 8 | 26 LTS |
| discord.js | 11 | 14 |
| MongoDB driver / server | 2.2 / 4.0 | 7 / 8.0 |
| Express | 4 | 5 |
| TypeScript | 2.5 | 7 (strict) |

The static site in `public/` keeps its code; its CDN libraries are on the last releases of their lines
(AngularJS 1.8.3, jQuery 3.7.1, Bootstrap 3.4.1, ui-router 0.4.3, ui-bootstrap 2.5.6, AOS 2.3.4).
`test/frontend/compare.cjs` loads two copies of the site in headless Chromium and prints what each does.

## Run

Configuration comes from the environment; see `.env.example`. Secrets are no longer
compiled into the image.

    npm ci && npm run build
    npm start

    docker build -t kekbot:2 .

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
    MONGODB_URL=mongodb://localhost:27017/KEKBotTest npm test

The tests use a real MongoDB and stand-ins for Discord; nothing is posted.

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
