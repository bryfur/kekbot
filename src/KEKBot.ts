import { ChannelType, Client, Events, GatewayIntentBits, Partials, type Message } from "discord.js";

import * as AdminFunctions from "./AdminFunctions.js";
import * as config from "./config.js";
import { KEKError } from "./KEKError.js";
import * as KEKWeb from "./KEKWeb.js";
import { Store } from "./store.js";
import { tokenize } from "./tokenize.js";

// Reading admin commands needs the message text, and polls need the member
// list. Discord calls both "privileged": they must be switched on for the bot
// in the Discord Developer Portal (Bot -> Privileged Gateway Intents).
const baseIntents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages];
const privilegedIntents = [GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers];

async function handleMessage(message: Message, store: Store): Promise<void> {
    if (message.author.bot) {
        return;
    }
    if (message.channel.type === ChannelType.DM) {
        return;     // poll answers by direct message were never finished
    }
    if (message.channelId !== config.adminChannelId || !message.inGuild()) {
        return;
    }

    try {
        const tokens = tokenize(message.content);
        switch (tokens[0]?.toLowerCase()) {
            case "echo":
                await AdminFunctions.echo(message, tokens);
                break;
            case "schedule":
            case "poll":
                await AdminFunctions.poll(message, tokens, store);
                break;
            case "info":
                await AdminFunctions.info(message, tokens, store);
                break;
            case "cancel":
                await AdminFunctions.cancel(message, tokens, store);
                break;
            case "help":
                await AdminFunctions.help(message);
                break;
            default:
                throw new KEKError("Command not recognized.");
        }
    } catch (error) {
        console.error(error);
        await message.channel.send(error instanceof KEKError ? error.message : "A System Error has occured.");
    }
}

function createClient(intents: GatewayIntentBits[], store: Store): Client {
    const client = new Client({ intents, partials: [Partials.Channel] });
    client.once(Events.ClientReady, ready => {
        console.log(`I am ready! Logged in as ${ready.user.tag}`);
    });
    client.on(Events.MessageCreate, message => {
        handleMessage(message, store).catch(error => console.error(error));
    });
    client.on(Events.Error, error => console.error(error));
    return client;
}

// Log in with the privileged intents; if Discord refuses them because they are
// not enabled for this bot, log in without, so the website keeps working.
async function login(store: Store): Promise<Client> {
    const client = createClient([...baseIntents, ...privilegedIntents], store);
    try {
        await client.login(config.token);
        return client;
    } catch (error) {
        const refused = error instanceof Error && /disallowed intents/i.test(error.message);
        if (!refused) {
            throw error;
        }
        await client.destroy();
        console.warn("Discord refused the privileged intents (Message Content, Server Members). " +
                     "Admin text commands and polls will not work until they are enabled in the Developer Portal.");
        const limited = createClient(baseIntents, store);
        await limited.login(config.token);
        return limited;
    }
}

const store = new Store(config.databaseFile);
console.log(`Database ${config.databaseFile}: ${store.countApplications()} applications`);

// If Discord is unreachable or the token is rejected, the website still starts
// (logging in to the site and the form need Discord, the pages do not) and the
// bot keeps trying to log in.
let client: Client;
try {
    client = await login(store);
} catch (error) {
    console.error("Discord login failed, retrying every minute:", error);
    client = createClient(baseIntents, store);
    const pending = client;
    const retry = setInterval(() => {
        pending.login(config.token).then(() => clearInterval(retry), () => undefined);
    }, 60_000);
    retry.unref();
}
const server = KEKWeb.Start(client, store);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
        server.close();
        client.destroy().catch(() => undefined).finally(() => {
            store.close();
            process.exit(0);
        });
    });
}
