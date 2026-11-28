// Checks that no era title on the timeline overlaps a video card.
//   node test/frontend/overlap.cjs <dir>
const { chromium } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff" };
(async () => {
    const root = path.resolve(process.argv[2]);
    const server = http.createServer((req, res) => {
        let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch(); let bad = 0;
    for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, laptop: { width: 1280, height: 720 }, wide: { width: 1920, height: 1080 }, phone: { width: 390, height: 844 } })) {
        const page = await browser.newPage({ viewport });
        await page.route("**/api/**", route => route.fulfill({ json: {} }));
        await page.route("**ytimg**", route => route.abort());
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
        const found = await page.evaluate(() => {
            document.querySelectorAll(".stop, .era").forEach(node => node.classList.add("is-in"));
            const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
            const cards = [...document.querySelectorAll(".card")].map(card => ({ rect: card.getBoundingClientRect(), title: card.querySelector(".card__title").textContent }));
            const out = [];
            for (const era of document.querySelectorAll(".era")) {
                for (const part of era.children) {
                    const range = document.createRange(); range.selectNodeContents(part);
                    const rect = range.getBoundingClientRect();
                    for (const card of cards) if (hit(rect, card.rect)) out.push(`"${part.textContent}" overlaps card "${card.title.slice(0, 40)}"`);
                }
            }
            return out;
        });
        console.log(`${name.padEnd(8)} ${viewport.width}x${viewport.height}: ${found.length ? found.length + " overlaps" : "no era title overlaps a card"}`);
        found.slice(0, 4).forEach(line => console.log("   " + line));
        bad += found.length; await page.close();
    }
    await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
