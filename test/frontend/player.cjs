// The video overlay: how large it opens, and that "Watch on YouTube" pauses it.
//   test/frontend/run.sh player.cjs dist/web
const { chromium } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
(async () => {
    const root = path.resolve(process.argv[2]);
    const server = http.createServer((req, res) => {
        let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
    for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 900 }, { width: 390, height: 844 }]) {
        const page = await browser.newPage({ viewport });
        await page.route("**/api/**", route => route.fulfill({ json: {} }));
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
        await page.evaluate(() => {
            window.states = [];
            window.addEventListener("message", event => {
                try { const data = JSON.parse(event.data); if (data.info && "playerState" in data.info) window.states.push(data.info.playerState); } catch {}
            });
            document.querySelector(".card").click();
        });
        await page.waitForSelector("#player[open] iframe");
        await page.waitForTimeout(600);     // the opening animation scales it up
        const box = await page.evaluate(() => { const r = document.getElementById("player").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.bottom)]; });
        let states = "not checked";
        if (viewport.width === 1280) {
            const frame = page.frameLocator("#player iframe");
            await frame.locator("video").waitFor({ timeout: 20000 }).catch(() => {});
            await page.waitForTimeout(3000);
            await page.evaluate(() => document.querySelector("#player iframe").contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*"));
            await page.waitForTimeout(3000);
            const before = await page.evaluate(() => window.states.at(-1));
            await page.evaluate(() => { const a = document.querySelector("#player-caption a"); a.removeAttribute("target"); a.addEventListener("click", e => e.preventDefault()); a.click(); });
            await page.waitForTimeout(2500);
            states = `player state before ${before}, after the link ${await page.evaluate(() => window.states.at(-1))} (1 playing, 2 paused)`;
        }
        console.log(`${viewport.width}x${viewport.height}: overlay ${box[0]}x${box[1]}, top ${box[2]}, bottom ${box[3]}; ${states}`);
        await page.close();
    }
    await browser.close(); server.close();
})();
