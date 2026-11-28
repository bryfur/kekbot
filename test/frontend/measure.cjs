// Prints where the main elements sit on a page (document coordinates), to find layout differences.
//   node test/frontend/measure.cjs <dir> [width] [height]
const { chromium } = require("playwright");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json" };
(async () => {
    const root = path.resolve(process.argv[2]); const width = +process.argv[3] || 1280, height = +process.argv[4] || 900;
    const server = http.createServer((req, res) => {
        let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
        if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
        res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width, height } });
    await page.route("**/api/discordauth/user", route => route.fulfill({ json: {} }));
    await page.route("**youtube**", route => route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: "[data-aos] { transition: none !important; transform: none !important; opacity: 1 !important }" });
    const rows = await page.evaluate(() => {
        const out = [];
        const add = (label, el) => { if (!el) return; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
            out.push(`${label.padEnd(26)} top ${(r.top + scrollY).toFixed(2).padStart(9)} left ${r.left.toFixed(2).padStart(8)} w ${r.width.toFixed(2).padStart(8)} h ${r.height.toFixed(2).padStart(8)}  font ${cs.fontSize}/${cs.lineHeight} ${cs.display}`); };
        add("header.hero", document.querySelector(".hero"));
        document.querySelectorAll(".section-title").forEach((el, i) => add("section-title " + i, el));
        document.querySelectorAll(".video").forEach((el, i) => add("video " + i, el));
        add("login button block", [...document.querySelectorAll(".text-center")].find(el => el.textContent.includes("Login")));
        document.querySelectorAll(".alert").forEach((el, i) => { if (el.offsetParent) add("alert " + el.className.split(" ")[1], el); });
        add("#recruitment-form", document.querySelector("#recruitment-form"));
        document.querySelectorAll(".bold").forEach((el, i) => add("question " + i, el));
        document.querySelectorAll("input.form-control, textarea.form-control").forEach((el, i) => add("field " + i, el));
        document.querySelectorAll("button.btn").forEach((el, i) => add("button " + i, el));
        add("footer", document.querySelector("footer"));
        out.push("scrollHeight " + document.documentElement.scrollHeight + " body " + document.body.getBoundingClientRect().height.toFixed(2));
        return out;
    });
    console.log(rows.join("\n")); await browser.close(); server.close();
})();
