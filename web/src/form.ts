// The guild application form: who may edit it, which notice is shown, and
// saving and submitting.
import { currentUser, formFields, loadApplication, NotLoggedIn, saveApplication, submitApplication,
         type Application, type DiscordUser } from "./api.js";

// What the page shows; each flag is one notice above the form.
interface View {
    login: boolean;         // "please log in" and the login button
    accepted: boolean;      // already a guild member
    edited: boolean;        // saved changes to an application that was already submitted
    saved: boolean;
    submitted: boolean;
    disabled: boolean;      // the form cannot be edited
}

function element<T extends HTMLElement>(id: string): T {
    const found = document.getElementById(id);
    if (!found) {
        throw new Error(`#${id} is missing from the page`);
    }
    return found as T;
}

export async function startForm(): Promise<void> {
    const form = element<HTMLFormElement>("application-form");
    const controls = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("input, textarea, button")];
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;

    const view: View = { login: false, accepted: false, edited: false, saved: false, submitted: false, disabled: true };
    const render = () => {
        element("login-button").hidden = !view.login;
        element("notice-login").hidden = !view.login;
        element("notice-accepted").hidden = !view.accepted;
        element("notice-edited").hidden = !view.edited;
        element("notice-saved").hidden = !view.saved;
        element("notice-submitted").hidden = !view.submitted;
        for (const control of controls) {
            control.disabled = view.disabled;
        }
    };
    const showLoggedOut = () => {
        Object.assign(view, { login: true, accepted: false, edited: false, saved: false, submitted: false, disabled: true });
        render();
    };

    let user: DiscordUser | undefined;
    try {
        user = await currentUser();
    } catch (error) {
        console.error(error);
    }
    if (!user) {
        showLoggedOut();
        return;
    }
    const account = user.discriminator && user.discriminator !== "0"
        ? `${user.username}#${user.discriminator}` : user.username;
    element("user-name").textContent = account;
    element("user-chip").hidden = false;

    // Fill the form with what the visitor saved earlier.
    try {
        const stored = await loadApplication(user.id);
        for (const name of formFields) {
            field(name).value = stored[name] ?? "";
        }
        if (stored.alreadymember) {
            Object.assign(view, { accepted: true, disabled: true });
        } else if (stored.submitted && stored.saved) {
            Object.assign(view, { edited: true, submitted: true, disabled: false });
        } else {
            Object.assign(view, { saved: !!stored.saved, submitted: !!stored.submitted, disabled: false });
        }
        render();
    } catch (error) {
        if (error instanceof NotLoggedIn) {
            showLoggedOut();
            return;
        }
        console.error(error);
        view.disabled = false;
        render();
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        const action = (event.submitter as HTMLButtonElement | null)?.value === "save" ? "save" : "submit";
        const application: Application = { id: user.id, discordaccount: account };
        for (const name of formFields) {
            application[name] = field(name).value;
        }
        try {
            if (action === "submit") {
                const result = await submitApplication(application);
                Object.assign(view, { saved: !!result.saved, submitted: !!result.submitted, edited: false });
            } else {
                const result = await saveApplication(application);
                if (result.submitted && result.saved) {
                    view.edited = true;
                } else {
                    Object.assign(view, { saved: !!result.saved, submitted: !!result.submitted });
                }
            }
            render();
        } catch (error) {
            if (error instanceof NotLoggedIn) {
                showLoggedOut();    // the session ran out
                return;
            }
            console.error(error);
        }
    });
}
