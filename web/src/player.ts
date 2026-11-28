// Plays a highlight in an overlay, without leaving the page.
import type { Video } from "./data/highlights.js";

const playerOrigin = "https://www.youtube-nocookie.com";

export function openPlayer(video: Video): void {
    const dialog = document.getElementById("player") as HTMLDialogElement | null;
    const frame = document.getElementById("player-frame");
    const caption = document.getElementById("player-caption");
    if (!dialog || !frame || !caption || !video.id) {
        return;
    }
    const player = document.createElement("iframe");
    // enablejsapi lets the page tell the player to pause (see the link below).
    player.src = `${playerOrigin}/embed/${video.id}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    player.title = video.title;
    player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    player.allowFullscreen = true;
    frame.replaceChildren(player);

    const link = document.createElement("a");
    link.href = `https://www.youtube.com/watch?v=${video.id}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Watch on YouTube";
    // The video opens on YouTube in a new tab: pause this one so the two do not play together.
    link.addEventListener("click", () => {
        player.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), playerOrigin);
    });
    caption.replaceChildren(`${video.date} · ${video.title}${video.creator ? ` · ${video.creator}` : ""} · `, link);
    dialog.showModal();
}

export function startPlayer(): void {
    const dialog = document.getElementById("player") as HTMLDialogElement | null;
    if (!dialog) {
        return;
    }
    document.getElementById("player-close")?.addEventListener("click", () => dialog.close());
    // A click on the dimmed area around the player closes it.
    dialog.addEventListener("click", event => {
        if (event.target === dialog) {
            dialog.close();
        }
    });
    // Stop the video when the player closes (also on Escape).
    dialog.addEventListener("close", () => document.getElementById("player-frame")?.replaceChildren());
}
