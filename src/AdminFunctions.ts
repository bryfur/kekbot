import { ChannelType, type Message, type TextChannel } from "discord.js";

import { KEKError } from "./KEKError.js";
import { PollFactory } from "./Poll.js";
import type { Store } from "./store.js";

type GuildMessage = Message<true>;

function findTextChannel(message: GuildMessage, name: string): TextChannel {
    const channel = message.guild.channels.cache.find(c => c.name === name && c.type === ChannelType.GuildText);
    if (!channel) {
        throw new KEKError(`Channel {${name}} not found`);
    }
    return channel as TextChannel;
}

export async function echo(message: GuildMessage, tokens: string[]): Promise<void> {
    if (tokens.length < 2) {
        throw new KEKError("Command does not have enough arguments");
    }
    const echoChannel = findTextChannel(message, tokens[1]);
    const text = tokens.slice(2).join(" ");
    if (!text) {
        throw new KEKError("Command does not have enough arguments");
    }
    await echoChannel.send(text);
}

export async function poll(message: GuildMessage, tokens: string[], store: Store): Promise<void> {
    if (tokens.length < 6) {
        throw new KEKError("Command does not have enough arguments");
    }
    const role = message.guild.roles.cache.find(r => r.name === tokens[3]);
    if (!role) {
        throw new KEKError(`Role {${tokens[3]}} not found`);
    }
    const outputChannel = findTextChannel(message, tokens[4]);

    const created = await PollFactory(tokens[1], tokens[2], tokens.slice(5), role, outputChannel, store);
    await created.start();
}

// Not implemented in the 2018 version either: these commands are accepted and do nothing.
export async function info(_message: GuildMessage, _tokens: string[], _store: Store): Promise<void> {
}

export async function cancel(_message: GuildMessage, _tokens: string[], _store: Store): Promise<void> {
}

export async function help(message: GuildMessage): Promise<void> {
    await message.channel.send("***echo*** *ChannelName* Message...\n" +
                               "***poll*** *PollName Question Role OutputChannel* Answers...\n" +
                               "***delete*** *PollName*\n" +
                               "***schedule*** *PollName StartTime* Days...\n" +
                               "***cancel*** *PollName*\n" +
                               "***info***\n");
}
