// Takes screenshots of a build of the site while scrolling through it.
//   node test/frontend/shots.cjs <dir> <output dir>
const { chromium } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".json": "application/json" };
(async () => {
    const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
    fs.mkdirSync(out, { recursive: true });
    const server = http.createServer((req, res) => {
        let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch();
    for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 }, small: { width: 375, height: 667 } })) {
        const page = await browser.newPage({ viewport });
        const errors = [];
        page.on("pageerror", error => errors.push(String(error).slice(0, 160)));
        page.on("console", message => { if (message.type() === "error") errors.push(message.text().slice(0, 160)); });
        await page.route("**/api/discordauth/user", route => route.fulfill({ json: { id: "42", username: "tester", discriminator: "0" } }));
        await page.route("**/api/application/get**", route => route.fulfill({ json: { alreadymember: false, id: "42", gw2name: "Tester.1234", attendance: "yes", saved: true } }));
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
        const info = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, top: document.querySelector(".timeline").offsetTop, length: document.querySelector(".timeline").offsetHeight, cards: document.querySelectorAll(".stop").length }));
        const stops = { "1-landing": 0, "2-timeline-start": info.top + 5, "3-timeline-era1": info.top + info.length * 0.07, "4-timeline-mid": info.top + info.length * 0.45, "5-timeline-end": info.top + info.length - viewport.height - 5, "6-apply": info.top + info.length + 250 };
        for (const [label, y] of Object.entries(stops)) {
            await page.evaluate(top => window.scrollTo({ top, behavior: "instant" }), y);
            await page.waitForTimeout(1500);
            await page.screenshot({ path: path.join(out, `${name}-${label}.png`) });
        }
        console.log(name, JSON.stringify(info), "errors:", JSON.stringify([...new Set(errors)]));
        await page.close();
    }
    await browser.close(); server.close();
})();
