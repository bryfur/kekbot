// All configuration comes from the environment (see .env.example).
// The 2018 version compiled its secrets into the image; this one does not.

function required(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing environment variable ${name}`);
    }
    return value;
}

// Web
export const port = Number.parseInt(process.env.PORT ?? "3000", 10);
export const dburl = process.env.MONGODB_URL ?? "mongodb://mongo:27017/KEKBot";
export const production = process.env.NODE_ENV === "production";

// Discord bot
export const token = required("DISCORD_TOKEN");
export const guildId = required("GUILD_ID");
export const adminChannelId = required("ADMIN_CHANNEL_ID");
export const applicationChannelId = required("APPLICATION_CHANNEL_ID");

// Discord OAuth (website login)
export const clientId = required("DISCORD_CLIENT_ID");
export const clientSecret = required("DISCORD_CLIENT_SECRET");
export const redirectUri = process.env.OAUTH_REDIRECT_URI ?? "https://kekguild.com/api/discordauth/callback";

// Session cookie signing key
export const sessionKey = required("SESSION_KEY");

export const discordApi = "https://discord.com/api/v10";
