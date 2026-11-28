// Shooting stars over the wallpaper. Each streak is animated by CSS (see .star in
// styles/site.css); every time one finishes, it gets a new place, angle and pause,
// so no two passes look the same.
export function startSky(): void {
    const stars = [...document.querySelectorAll<SVGGElement>(".wallpaper-fx .star")];
    const place = (star: SVGGElement) => {
        // The streaks are drawn over the picture (3225 x 1350), so they keep to open sky: left or
        // right of the emblem in the middle, and high enough to finish above the mountains.
        const leftward = Math.random() < 0.5;
        const onLeftSide = Math.random() < 0.5;
        const from = onLeftSide ? (leftward ? 700 : 150) : (leftward ? 2700 : 2100);
        star.style.setProperty("--sx", `${Math.round(from + Math.random() * 380)}px`);
        star.style.setProperty("--sy", `${Math.round(30 + Math.random() * 200)}px`);
        star.style.setProperty("--sa", `${Math.round(leftward ? 162 + Math.random() * 13 : 5 + Math.random() * 13)}deg`);
        star.style.setProperty("--sd", `${(5 + Math.random() * 9).toFixed(1)}s`);
    };
    for (const [i, star] of stars.entries()) {
        place(star);
        star.style.setProperty("--delay", `${(1.5 + i * 3.7).toFixed(1)}s`);
        star.querySelector(".star__streak")?.addEventListener("animationiteration", () => place(star));
    }

    // Nothing over the wallpaper needs to run while the landing is scrolled away.
    const fx = document.querySelector(".wallpaper-fx");
    const hero = document.querySelector(".hero");
    if (fx && hero) {
        new IntersectionObserver(entries => {
            fx.classList.toggle("is-paused", !entries[0].isIntersecting);
        }).observe(hero);
    }
}
