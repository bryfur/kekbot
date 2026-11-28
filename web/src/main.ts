import "@fontsource/orbitron/700.css";
import "@fontsource/orbitron/900.css";
import "@fontsource/exo-2/400.css";
import "@fontsource/exo-2/600.css";
import "./styles/site.css";

import { startForm } from "./form.js";
import { startPlayer } from "./player.js";
import { startReveal } from "./reveal.js";
import { startSky } from "./sky.js";
import { startTimeline } from "./timeline.js";

function start(): void {
    startTimeline();
    startPlayer();
    startReveal();
    startSky();
    void startForm();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
} else {
    start();
}
