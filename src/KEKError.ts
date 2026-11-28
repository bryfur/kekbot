// An error whose message is safe to show to the admin who typed the command.
export class KEKError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "KEKError";
    }
}
