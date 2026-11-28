// Shooting stars over the wallpaper. Each one starts in open sky to the left or right of
// the emblem, falls at an angle, and ends where it meets the mountains. The streak itself
// is drawn and animated by CSS (.star in styles/site.css); this picks each flight.

// Height of the mountain ridge in the picture (3225 x 1350), sampled every 75 px from the left.
const ridge = [760, 744, 736, 708, 644, 628, 628, 676, 704, 704, 680, 672, 668, 632, 600, 600, 604, 620, 620, 576, 576, 700, 700, 576, 576, 600, 636, 688, 704, 720, 720, 716, 684, 652, 648, 592, 592, 612, 648, 668, 684, 692, 700, 704];
const streak = 300;     // length of the streak (see the <rect> in index.html)

function ridgeAt(x: number): number {
    const i = Math.min(ridge.length - 1, Math.max(0, x / 75));
    const a = ridge[Math.floor(i)], b = ridge[Math.ceil(i)];
    return a + (b - a) * (i - Math.floor(i));
}

function launch(star: SVGGElement): void {
    const leftSide = Math.random() < 0.5;           // which side of the emblem
    const outward = Math.random() < 0.6;            // heading away from the middle, or towards it
    const leftward = leftSide === outward;
    // start high, far enough from the middle that the fall ends before reaching the emblem
    const x0 = leftSide ? (outward ? 520 + Math.random() * 620 : 60 + Math.random() * 300)
                        : (outward ? 2085 + Math.random() * 620 : 2865 + Math.random() * 300);
    const y0 = 20 + Math.random() * 170;
    const slope = (32 + Math.random() * 16) * Math.PI / 180;      // 32 to 48 degrees below level
    const dx = (leftward ? -1 : 1) * Math.cos(slope), dy = Math.sin(slope);

    // walk along the path until the head would touch the ridge (or leave the picture)
    let travelled = streak;
    while (travelled < 1500) {
        const x = x0 + dx * travelled, y = y0 + dy * travelled;
        if (x < 0 || x > 3225 || y >= ridgeAt(x) - 6) {
            break;
        }
        travelled += 12;
    }
    star.style.setProperty("--sx", `${Math.round(x0)}px`);
    star.style.setProperty("--sy", `${Math.round(y0)}px`);
    star.style.setProperty("--sa", `${(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1)}deg`);
    star.style.setProperty("--len", `${Math.round(travelled - streak)}px`);
    star.style.setProperty("--fly", `${(0.55 + travelled / 1100).toFixed(2)}s`);     // longer falls take longer

    star.classList.remove("is-flying");
    void star.getBoundingClientRect();      // restart the animation
    star.classList.add("is-flying");
}

export function startSky(): void {
    const fx = document.querySelector(".wallpaper-fx");
    const hero = document.querySelector(".hero");
    if (!fx || !hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }
    // Nothing over the wallpaper needs to run while the landing is scrolled away.
    new IntersectionObserver(entries => {
        fx.classList.toggle("is-paused", !entries[0].isIntersecting);
    }).observe(hero);

    // Each star flies, waits a few seconds, then flies again somewhere else.
    for (const [i, star] of [...fx.querySelectorAll<SVGGElement>(".star")].entries()) {
        const next = (wait: number) => setTimeout(() => {
            if (fx.classList.contains("is-paused") || document.hidden) {
                next(1500);
                return;
            }
            launch(star);
            next(2500 + Math.random() * 6000);
        }, wait);
        next(1200 + i * 2300);
    }
}
