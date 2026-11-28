import type { GuildMember, Message, Role, TextChannel } from "discord.js";

import { KEKError } from "./KEKError.js";
import type { Store } from "./store.js";

export async function PollFactory(name: string, question: string, answers: string[], role: Role,
                                  outputChannel: TextChannel, store: Store): Promise<Poll> {
    if (store.hasPoll(name)) {
        throw new KEKError(`Poll {${name}} already exists`);
    }
    store.createPoll(
        { name, question, answers, role: role.id, outputChannelId: outputChannel.id },
        role.members.map(member => ({ id: member.id, displayName: member.displayName })),
    );
    return new Poll(name, question, answers, role, outputChannel, store);
}

export class Poll {
    private readonly header: string;
    private reportMessage?: Message;

    constructor(private readonly name: string, private readonly question: string,
                private readonly answers: string[], private readonly role: Role,
                private readonly outputChannel: TextChannel, private readonly store: Store) {
        this.header = `__***${name} ${new Date().toLocaleDateString()}***__\n **${question}**\n`;
    }

    async start(): Promise<void> {
        this.reportMessage = await this.outputChannel.send(this.getMessage());
        this.store.setPollMessage(this.name, this.reportMessage.id);

        // A member with closed DMs must not fail the whole poll.
        await Promise.allSettled(this.role.members.map(member => member.send(this.question)));
    }

    async respond(member: GuildMember, tokens: string[]): Promise<boolean> {
        if (!member.roles.cache.has(this.role.id)) {
            return false;
        }
        this.store.setPollResponse(this.name, {
            memberid: member.id,
            displayname: member.displayName,
            answer: (tokens[1] ?? "").toLowerCase(),
            message: tokens[2] ?? "",
        });
        if (this.reportMessage) {
            await this.reportMessage.edit(this.getMessage());
        }
        return true;
    }

    private getMessage(): string {
        const lines = this.answers.map(() => "");
        const counts = this.answers.map(() => 0);
        let noAnswer = "";
        let noAnswerCount = 0;

        for (const response of this.store.pollResponses(this.name)) {
            const index = this.answers.findIndex(answer => answer.toLowerCase() === response.answer);
            if (index >= 0) {
                counts[index]++;
                lines[index] += `${response.displayname} ${response.message}\n`;
            } else {
                noAnswer += `${response.displayname}\n`;
                noAnswerCount++;
            }
        }

        let message = this.header;
        this.answers.forEach((answer, i) => {
            message += `__**${answer}**__ - ${counts[i]}\n${lines[i]}`;
        });
        message += `__**No Answer**__ - ${noAnswerCount}\n${noAnswer}`;
        return message;
    }
}
