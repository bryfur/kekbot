import type { Collection, Db } from "mongodb";
import type { GuildMember, Message, Role, TextChannel } from "discord.js";

interface PollDocument {
    _id: string;
    question: string;
    answers: string[];
    role: string;
    outputChannelid: string;
    messageid: string;
}

interface ResponseDocument {
    memberid: string;
    pollid: string;
    displayname: string;
    answer: string;
    message: string;
}

export async function PollFactory(name: string, question: string, answers: string[], role: Role,
                                  outputChannel: TextChannel, db: Db, recovery = false): Promise<Poll> {
    const polls = db.collection<PollDocument>("polls");
    const responses = db.collection<ResponseDocument>("responses");

    if (!recovery) {
        await polls.insertOne({
            _id: name,
            question,
            answers,
            role: role.id,
            outputChannelid: outputChannel.id,
            messageid: "",
        });

        if (role.members.size > 0) {
            await responses.insertMany(role.members.map(member => ({
                memberid: member.id,
                pollid: name,
                displayname: member.displayName,
                answer: "noanswer",
                message: "",
            })));
        }
    }
    return new Poll(name, question, answers, role, outputChannel, db);
}

export class Poll {
    private readonly polls: Collection<PollDocument>;
    private readonly responses: Collection<ResponseDocument>;
    private readonly header: string;
    private reportMessage?: Message;

    constructor(private readonly name: string, private readonly question: string,
                private readonly answers: string[], private readonly role: Role,
                private readonly outputChannel: TextChannel, db: Db) {
        this.polls = db.collection<PollDocument>("polls");
        this.responses = db.collection<ResponseDocument>("responses");
        this.header = `__***${name} ${new Date().toLocaleDateString()}***__\n **${question}**\n`;
    }

    async start(): Promise<void> {
        this.reportMessage = await this.outputChannel.send(await this.getMessage());

        // The 2018 version wrote the message id to the responses collection by
        // mistake; the poll document is where its `messageid` field lives.
        await this.polls.updateOne({ _id: this.name }, { $set: { messageid: this.reportMessage.id } });

        // A member with closed DMs must not fail the whole poll.
        await Promise.allSettled(this.role.members.map(member => member.send(this.question)));
    }

    async respond(member: GuildMember, tokens: string[]): Promise<boolean> {
        if (!member.roles.cache.has(this.role.id)) {
            return false;
        }

        await this.responses.updateOne(
            { memberid: member.id, pollid: this.name },
            {
                $set: {
                    displayname: member.displayName,
                    answer: (tokens[1] ?? "").toLowerCase(),
                    message: tokens[2] ?? "",
                },
            },
            { upsert: true },
        );

        if (this.reportMessage) {
            await this.reportMessage.edit(await this.getMessage());
        }
        return true;
    }

    private async getMessage(): Promise<string> {
        const lines = this.answers.map(() => "");
        const counts = this.answers.map(() => 0);
        let noAnswer = "";
        let noAnswerCount = 0;

        const documents = await this.responses.find({ pollid: this.name }).toArray();
        for (const document of documents) {
            const index = this.answers.findIndex(answer => answer.toLowerCase() === document.answer);
            if (index >= 0) {
                counts[index]++;
                lines[index] += `${document.displayname} ${document.message}\n`;
            } else {
                noAnswer += `${document.displayname}\n`;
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
