// Measures the work the page does while the timeline is scrolled from end to end.
//   node test/frontend/perf.cjs <dir>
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
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route("**/api/**", route => route.fulfill({ json: {} }));
    await page.route("**ytimg**", route => route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
    const before = await metrics();
    const frames = await page.evaluate(async () => {
        const section = document.querySelector(".timeline");
        const from = section.offsetTop, to = from + section.offsetHeight - innerHeight, steps = 600, times = [];
        let last = performance.now();
        for (let i = 0; i <= steps; i++) {
            window.scrollTo(0, from + (to - from) * i / steps);
            await new Promise(requestAnimationFrame);
            const now = performance.now(); times.push(now - last); last = now;
        }
        times.sort((a, b) => a - b);
        return { frames: times.length, mean: times.reduce((a, b) => a + b, 0) / times.length, p95: times[Math.floor(times.length * 0.95)], worst: times.at(-1),
                 rendered: [...document.querySelectorAll(".stop")].filter(stop => getComputedStyle(stop).contentVisibility !== "hidden").length };
    });
    const after = await metrics();
    const ms = name => ((after[name] - before[name]) * 1000).toFixed(0);
    console.log(`script ${ms("ScriptDuration")} ms, style ${ms("RecalcStyleDuration")} ms, layout ${ms("LayoutDuration")} ms over ${frames.frames} frames | ` +
                `frame mean ${frames.mean.toFixed(1)} ms, p95 ${frames.p95.toFixed(1)} ms, worst ${frames.worst.toFixed(0)} ms | cards rendered at the end: ${frames.rendered}`);
    await browser.close(); server.close();
})();
