// The highlights timeline. The section is as tall as one screen plus the
// length of the track; its content is pinned (position: sticky), and the
// distance scrolled through the section moves the track sideways. So plain
// vertical scrolling reads the timeline from left to right, and nothing is
// taken away from the browser's own scrolling.
import { eras, type Video } from "./data/highlights.js";
import { openPlayer } from "./player.js";


// Each era has its own accent colour (as "r, g, b"). The cards and era titles get theirs from the
// .accent-N classes in site.css (same values); this list colours the heading as eras go by.
const accents = ["255, 46, 136", "42, 246, 255", "160, 107, 255", "255, 210, 63"];

export function startTimeline(): void {
    const section = document.querySelector<HTMLElement>(".timeline");
    const pin = document.querySelector<HTMLElement>(".timeline__pin");
    const track = document.getElementById("timeline-track");
    const ticks = document.getElementById("era-ticks");
    const years = document.getElementById("era-years");
    const name = document.getElementById("era-name");
    const hint = document.getElementById("timeline-hint");
    if (!section || !pin || !track || !ticks || !years || !name) {
        return;
    }

    // The track and the era ticks are already in the page: vite.config.ts writes them into the
    // HTML at build time, from the same list, so search engines and visitors without script get
    // the videos too. Here they are only given their behaviour.
    const eraPanels = [...track.querySelectorAll<HTMLElement>(":scope > .era")];
    const revealable = [...track.children] as HTMLElement[];
    const videos: Video[] = eras.flatMap(era => era.videos).filter(video => video.id);
    track.querySelectorAll<HTMLButtonElement>("button.card").forEach((node, i) => {
        const video = videos[i];
        node.addEventListener("click", () => openPlayer(video));
        // Our own thumbnail (scripts/fetch-thumbs.mjs); YouTube's if we do not have one.
        const image = node.querySelector("img");
        if (image) {
            const fallback = () => {
                image.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
            };
            if (image.complete && image.naturalWidth === 0 && image.currentSrc) {
                fallback();     // it failed before this script ran
            } else {
                image.addEventListener("error", fallback, { once: true });
            }
        }
    });
    const tickButtons = [...ticks.querySelectorAll<HTMLButtonElement>("button")];
    tickButtons.forEach((button, i) => {
        button.addEventListener("click", () => {
            const top = section.getBoundingClientRect().top + window.scrollY;
            window.scrollTo({ top: top + Math.max(0, eraLefts[i] - window.innerWidth * 0.08), behavior: "smooth" });
        });
    });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let distance = 0;       // how far the track can move, in px
    let current = -1;

    // Where each item sits on the track, measured on load and on resize, never while scrolling.
    let lefts: number[] = [];
    let widths: number[] = [];
    let eraLefts: number[] = [];
    // What each item currently shows, so the page is only touched when that changes.
    const shown: (boolean | undefined)[] = [];
    const far: (boolean | undefined)[] = [];
    const cullable = revealable.map(node => node.classList.contains("stop"));

    const measure = () => {
        for (const node of revealable) {
            node.classList.remove("is-far");    // measure everything as laid out
        }
        far.length = 0;
        distance = Math.max(0, track.scrollWidth - pin.clientWidth);
        section.style.height = reduced.matches ? "" : `${window.innerHeight + distance}px`;
        lefts = revealable.map(node => node.offsetLeft);
        widths = revealable.map(node => node.offsetWidth);
        eraLefts = eraPanels.map(panel => panel.offsetLeft);
        eraLefts.forEach((left, i) => {
            tickButtons[i].style.left = `${distance ? Math.min(100, 100 * left / distance) : 0}%`;
        });
    };

    const update = () => {
        const scrolled = reduced.matches ? pin.scrollLeft : -section.getBoundingClientRect().top;
        const x = Math.min(distance, Math.max(0, scrolled));
        const progress = distance ? x / distance : 0;
        const screen = window.innerWidth;
        if (!reduced.matches) {
            track.style.transform = `translate3d(${-x}px, 0, 0)`;
        }
        pin.style.setProperty("--p", progress.toFixed(4));
        pin.style.setProperty("--x", x.toFixed(1));

        const edge = x + screen * 0.9;                              // items left of this have appeared
        const nearFrom = x - screen * 1.5, nearTo = x + screen * 2.5;   // items outside this are not rendered at all
        for (let i = 0; i < revealable.length; i++) {
            // Only video stops are skipped: they have a fixed width. An era panel is as wide as its
            // text, and an element that is not rendered counts as empty, so it would collapse.
            const isFar = cullable[i] && (lefts[i] + widths[i] < nearFrom || lefts[i] > nearTo);
            if (isFar !== far[i]) {
                far[i] = isFar;
                revealable[i].classList.toggle("is-far", isFar);
            }
            const isIn = lefts[i] < edge;
            if (isIn !== shown[i]) {
                shown[i] = isIn;
                revealable[i].classList.toggle("is-in", isIn);
            }
        }

        // The era whose panel has passed the left third of the screen is the current one.
        let now = 0;
        for (let i = 0; i < eraLefts.length; i++) {
            if (eraLefts[i] <= x + screen * 0.35) {
                now = i;
            }
        }
        if (now !== current) {
            current = now;
            years.textContent = eras[now].years;
            pin.style.setProperty("--accent", accents[now % accents.length]);
            name.textContent = [eras[now].name, eras[now].subtitle].filter(Boolean).join(" · ");
            tickButtons.forEach((button, i) => button.classList.toggle("is-current", i === now));
        }
        hint?.classList.toggle("is-done", progress > 0.02);
    };

    let scheduled = false;
    const onScroll = () => {
        if (!scheduled) {
            scheduled = true;
            requestAnimationFrame(() => {
                scheduled = false;
                update();
            });
        }
    };
    const refresh = () => {
        measure();
        update();
    };

    refresh();
    window.addEventListener("scroll", onScroll, { passive: true });
    pin.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    window.addEventListener("load", refresh);
    reduced.addEventListener("change", refresh);
    document.fonts?.ready.then(refresh);

    const pinned = () => {
        const rect = section.getBoundingClientRect();
        return !reduced.matches && rect.top <= 0 && rect.bottom >= window.innerHeight;
    };

    // A sideways wheel or trackpad swipe over the timeline moves it too.
    pin.addEventListener("wheel", event => {
        if (pinned() && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
            event.preventDefault();
            window.scrollBy(0, event.deltaX);
        }
    }, { passive: false });

    // So does dragging sideways with a finger.
    let touch: { x: number; y: number; sideways?: boolean } | undefined;
    pin.addEventListener("touchstart", event => {
        touch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    pin.addEventListener("touchmove", event => {
        if (!touch || !pinned()) {
            return;
        }
        const dx = event.touches[0].clientX - touch.x, dy = event.touches[0].clientY - touch.y;
        touch.sideways ??= Math.abs(dx) > Math.abs(dy) * 1.2;
        if (touch.sideways) {
            event.preventDefault();
            window.scrollBy(0, -dx);
            touch.x = event.touches[0].clientX;
            touch.y = event.touches[0].clientY;
        }
    }, { passive: false });
    pin.addEventListener("touchend", () => {
        touch = undefined;
    });

    // And the arrow keys, one card at a time.
    window.addEventListener("keydown", event => {
        if (!pinned() || (event.key !== "ArrowRight" && event.key !== "ArrowLeft")) {
            return;
        }
        if (document.querySelector("dialog[open]") || /INPUT|TEXTAREA/.test((event.target as HTMLElement).tagName)) {
            return;
        }
        event.preventDefault();
        window.scrollBy({ top: (event.key === "ArrowRight" ? 1 : -1) * window.innerWidth * 0.35, behavior: "smooth" });
    });

}
