// Fades elements in as they scroll into view: adds the class "aos-animate" to
// every [data-aos] element once the top of it is `offset` pixels inside the
// viewport, and removes it again when the page is scrolled back above that
// point. Same rule and same numbers as AOS 2.3.4, which the site used to load;
// the animations themselves are in styles/reveal.css.

const offset = 120;     // px an element must be inside the viewport before it appears

interface Target {
    element: HTMLElement;
    trigger: number;    // scroll position from which the element is shown
}

// Distance from the top of the document, ignoring CSS transforms (the hidden
// state is a transform, so getBoundingClientRect would give the wrong place).
function documentTop(element: HTMLElement): number {
    let top = 0;
    for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) {
        top += node.offsetTop - (node.tagName === "BODY" ? 0 : node.scrollTop);
    }
    return top;
}

export function startReveal(): void {
    const elements = [...document.querySelectorAll<HTMLElement>("[data-aos]")];
    let targets: Target[] = [];

    const measure = () => {
        targets = elements.map(element => ({ element, trigger: documentTop(element) - window.innerHeight + offset }));
    };
    const update = () => {
        for (const { element, trigger } of targets) {
            element.classList.toggle("aos-animate", window.scrollY >= trigger);
        }
    };

    let scheduled = false;
    const onScroll = () => {
        if (scheduled) {
            return;
        }
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            update();
        });
    };
    const refresh = () => {
        measure();
        update();
    };

    refresh();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    window.addEventListener("load", refresh);       // positions can shift once images and frames have loaded
}
