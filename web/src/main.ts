import "./styles/bootstrap3-subset.css";
import "./styles/reveal.css";
import "./styles/site.css";

import { startForm } from "./form.js";
import { startReveal } from "./reveal.js";

function start(): void {
    startReveal();
    void startForm();

    // "Scroll down" in the hero takes the visitor to the first section.
    document.querySelector<HTMLElement>(".hero__scroll")?.addEventListener("click", () => {
        document.querySelector("main")?.scrollIntoView({ behavior: "smooth" });
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
} else {
    start();
}
