// The site's API (see src/api in the server).

export interface DiscordUser {
    id: string;
    username: string;
    discriminator?: string;
}

export const formFields = ["gw2name", "attendance", "mic", "class", "experience", "build", "record", "capacity"] as const;
export type FormField = typeof formFields[number];

export type Application = Partial<Record<FormField, string>> & {
    id?: string;
    discordaccount?: string;
    alreadymember?: boolean;
    saved?: boolean;
    submitted?: boolean;
    accepted?: boolean;
};

export class NotLoggedIn extends Error {}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, { credentials: "same-origin", ...init });
    if (response.status === 401) {
        throw new NotLoggedIn();
    }
    if (!response.ok) {
        throw new Error(`${init?.method ?? "GET"} ${url}: ${response.status}`);
    }
    return await response.json() as T;
}

// The logged-in Discord user, or undefined.
export async function currentUser(): Promise<DiscordUser | undefined> {
    const user = await request<Partial<DiscordUser>>("/api/discordauth/user");
    return user.id && user.username ? user as DiscordUser : undefined;
}

export function loadApplication(id: string): Promise<Application> {
    return request<Application>(`/api/application/get?id=${encodeURIComponent(id)}`);
}

function put(action: "save" | "submit", application: Application): Promise<Application> {
    return request<Application>(`/api/application/${action}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(application),
    });
}

export const saveApplication = (application: Application) => put("save", application);
export const submitApplication = (application: Application) => put("submit", application);
