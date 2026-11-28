// Elements with class "reveal" rise into place the first time they are scrolled to.
export function startReveal(): void {
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-in");
                observer.unobserve(entry.target);
            }
        }
    }, { threshold: 0.15 });
    for (const node of document.querySelectorAll(".reveal")) {
        observer.observe(node);
    }
}
