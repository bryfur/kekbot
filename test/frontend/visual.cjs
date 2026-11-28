// Visual comparison of two builds of the site, pixel by pixel.
//
//   node test/frontend/visual.cjs <reference dir> <candidate dir> <output dir>
//
// Both are served locally with the API faked; each is scrolled through at a
// desktop and a phone size, logged out and logged in, and every screenshot of
// the candidate is compared with the reference. Needs playwright, pngjs and
// pixelmatch (see test/frontend/run.sh).
const { chromium } = require("playwright");
const { PNG } = require("pngjs");
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp",
                ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json", ".xml": "text/xml" };

function serve(root) {
    return new Promise(resolve => {
        const server = http.createServer((req, res) => {
            let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
            if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
            res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
            fs.createReadStream(file).pipe(res);
        }).listen(0, "127.0.0.1", () => resolve(server));
    });
}

const viewports = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };
const states = {
    loggedout: { user: {}, application: {} },
    saved: { user: { id: "42", username: "tester", discriminator: "0" },
             application: { alreadymember: false, id: "42", gw2name: "Tester.1234", attendance: "yes", mic: "yes", class: "Guardian",
                            experience: "Three years of WvW.\nCommanded occasionally.", build: "http://gw2skills.net/editor/?abc", record: "Yes", capacity: "Full", saved: true, submitted: false } },
    submitted: { user: { id: "42", username: "tester", discriminator: "0" },
                 application: { alreadymember: false, id: "42", gw2name: "Tester.1234", attendance: "yes", saved: false, submitted: true } },
    member: { user: { id: "42", username: "tester", discriminator: "0" },
              application: { alreadymember: true, id: "42", gw2name: "Tester.1234", saved: false, submitted: true } },
};

async function capture(browser, base, viewport, state, shots) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(String(error).slice(0, 120)));
    await page.route("**/api/discordauth/user", route => route.fulfill({ json: state.user }));
    await page.route("**/api/application/get**", route => route.fulfill({ json: state.application }));
    await page.route("**youtube**", route => route.abort());
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" });     // the 2018 page only notices a login on its second load
    // The bouncing chevron never stops; hold it still so both pages are captured in the same pose.
    await page.addStyleTag({ content: ".chevron { animation: none !important } * { caret-color: transparent !important }" });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    const step = Math.round(viewport.height * 0.8);
    const images = [];
    for (let y = 0; y < height && images.length < shots; y += step) {
        await page.evaluate(top => window.scrollTo(0, top), y);
        await page.waitForTimeout(2600);    // the longest entrance animation is 0.8 s delay + 1.5 s
        images.push({ y, png: PNG.sync.read(await page.screenshot()) });
    }
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
    await context.close();
    return { height, images, text, errors };
}

(async () => {
    const pixelmatch = require("pixelmatch").default;     // an ES module; Node 22+ can require it
    const [referenceDir, candidateDir, out] = process.argv.slice(2).map(p => path.resolve(p));
    fs.mkdirSync(out, { recursive: true });
    const servers = [await serve(referenceDir), await serve(candidateDir)];
    const [referenceBase, candidateBase] = servers.map(s => `http://127.0.0.1:${s.address().port}`);
    const browser = await chromium.launch();
    const rows = [];
    for (const [viewName, viewport] of Object.entries(viewports)) {
        for (const [stateName, state] of Object.entries(states)) {
            const reference = await capture(browser, referenceBase, viewport, state, 12);
            const candidate = await capture(browser, candidateBase, viewport, state, 12);
            const row = { view: viewName, state: stateName, height: [reference.height, candidate.height],
                          sameText: reference.text === candidate.text, errors: [reference.errors.length, candidate.errors.length], shots: [] };
            if (!row.sameText) row.text = [reference.text.slice(0, 300), candidate.text.slice(0, 300)];
            for (let i = 0; i < Math.min(reference.images.length, candidate.images.length); i++) {
                const a = reference.images[i].png, b = candidate.images[i].png;
                const diff = new PNG({ width: a.width, height: a.height });
                const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
                const percent = +(100 * changed / (a.width * a.height)).toFixed(3);
                row.shots.push(percent);
                const name = `${viewName}-${stateName}-${String(i).padStart(2, "0")}`;
                fs.writeFileSync(path.join(out, `${name}-reference.png`), PNG.sync.write(a));
                fs.writeFileSync(path.join(out, `${name}-candidate.png`), PNG.sync.write(b));
                if (changed) fs.writeFileSync(path.join(out, `${name}-diff.png`), PNG.sync.write(diff));
            }
            rows.push(row);
        }
    }
    await browser.close();
    servers.forEach(s => s.close());
    fs.writeFileSync(path.join(out, "visual.json"), JSON.stringify(rows, null, 1));
    for (const row of rows) {
        console.log(`${row.view.padEnd(8)}${row.state.padEnd(10)} height ${row.height.join(" vs ")}  text ${row.sameText ? "same" : "DIFFERS"}  ` +
                    `page errors ${row.errors.join(" vs ")}  changed pixels per screen (%): ${row.shots.join(" ")}`);
    }
    const worst = Math.max(...rows.flatMap(row => row.shots));
    console.log(`worst screen: ${worst} % of pixels differ`);
})();
