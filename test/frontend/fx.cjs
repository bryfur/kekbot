// Screenshots of the landing for checking the wallpaper effects: one as it is, one with the road
// glow redrawn as a thin green line to see how well it follows the picture.
//   node test/frontend/fx.cjs <dir> <output dir>
const { chromium } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff" };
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
    const page = await browser.newPage({ viewport: { width: 1920, height: 804 } });   // the picture's own shape, so all of it shows
    await page.route("**/api/**", route => route.fulfill({ json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: ".road-glow { animation: none !important; opacity: 1 !important }" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, "fx-glow-full.png") });
    // the band of light held halfway across the sign, and the flicker at its darkest
    await page.addStyleTag({ content: ".sign-sweep { animation: none !important; opacity: 1 !important; transform: translateX(150px) skewX(-18deg) !important }" });
    await page.screenshot({ path: path.join(out, "fx-sign-sweep.png"), clip: { x: 700, y: 420, width: 520, height: 200 } });
    await page.addStyleTag({ content: ".sign-sweep { opacity: 0 !important } .sign-flicker { animation: none !important; opacity: 0.65 !important }" });
    await page.screenshot({ path: path.join(out, "fx-sign-flicker.png"), clip: { x: 700, y: 420, width: 520, height: 200 } });
    await page.addStyleTag({ content: ".sign-flicker { opacity: 0 !important }" });
    await page.addStyleTag({ content: ".road-glow path { stroke: #00ff3c !important; stroke-width: 3 !important; stroke-opacity: 1 !important } .hero__scroll, .nav { display: none !important }" });
    await page.screenshot({ path: path.join(out, "fx-road-line.png"), clip: { x: 0, y: 480, width: 1920, height: 324 } });
    await browser.close(); server.close();
})();
