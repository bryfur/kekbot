const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.json':'application/json', '.xml':'text/xml' };
function serve(root) {
  return new Promise(res => { const s = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split('?')[0]); let f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
    rsp.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rsp);
  }).listen(0, '127.0.0.1', () => res(s)); });
}
(async () => {
  const [label, root, outdir] = process.argv.slice(2);
  const server = await serve(path.resolve(root)); const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(); const result = { label };
  for (const mode of ['loggedout', 'loggedin']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); const errors = [], failed = [], puts = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 160)));
    page.on('requestfailed', r => failed.push(r.url().slice(0, 100)));
    page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url().slice(0, 100)); });
    await page.route('**/api/discordauth/user', r => r.fulfill({ json: mode === 'loggedin' ? { id: '42', username: 'tester', discriminator: '0' } : {} }));
    await page.route('**/api/application/get**', r => r.fulfill({ json: { alreadymember: false, id: '42', gw2name: 'Tester.1234', attendance: 'yes', saved: true, submitted: false } }));
    await page.route('**/api/application/save', r => { puts.push(['save', r.request().postDataJSON()]); r.fulfill({ json: { ...r.request().postDataJSON(), saved: true } }); });
    await page.route('**/api/application/submit', r => { puts.push(['submit', r.request().postDataJSON()]); r.fulfill({ json: { ...r.request().postDataJSON(), submitted: true, saved: false } }); });
    await page.route('**youtube.com/**', r => r.abort());
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    // First load after logging in, before any refresh: the form must already be usable.
    const first = page.locator('[ng-model="formData.gw2name"]').first();
    const firstLoad = { formDisabled: await first.isDisabled().catch(() => 'n/a'), gw2name: await first.inputValue().catch(() => 'n/a'),
                        loginPrompt: await page.locator('text=Please login with Discord to apply.').count() };
    if (mode === 'loggedin') await page.reload({ waitUntil: 'networkidle' });   // also check a normal reload
    const r = { angular: await page.evaluate(() => window.angular && angular.version.full), jquery: await page.evaluate(() => window.jQuery && jQuery.fn.jquery) };
    r.firstLoad = firstLoad;
    r.homeText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 90);
    r.navLinks = await page.locator('a[ui-sref], a[href^="#/"]').count();
    await page.screenshot({ path: `${outdir}/${label}-${mode}-home.png` });
    await page.goto(base + '/#/application', { waitUntil: 'networkidle' }); await page.waitForTimeout(600);
    r.formFields = await page.locator('[ng-model^="formData."]').count();
    r.disabled = await page.locator('[ng-model="formData.gw2name"]').isDisabled().catch(() => 'n/a');
    r.gw2nameValue = await page.locator('[ng-model="formData.gw2name"]').inputValue().catch(() => 'n/a');
    if (mode === 'loggedin') {
      await page.locator('[ng-model="formData.class"]').fill('Guardian').catch(e => errors.push('fill: ' + e.message.slice(0, 80)));
      const btns = await page.locator('button, input[type=submit], input[type=button]').allInnerTexts(); r.buttons = btns.map(b => b.trim()).filter(Boolean);
      for (const name of ['Save', 'Submit']) { const b = page.locator(`button:has-text("${name}")`).first(); if (await b.count()) { await b.click().catch(e => errors.push(name + ': ' + e.message.slice(0, 80))); await page.waitForTimeout(400); } }
      r.puts = puts.map(([k, b]) => `${k}:${b.id}/${b.class}/${b.discordaccount}`);
    }
    await page.screenshot({ path: `${outdir}/${label}-${mode}-application.png`, fullPage: true });
    r.errors = [...new Set(errors)]; r.failed = [...new Set(failed)].filter(u => !u.includes('youtube'));
    result[mode] = r; await ctx.close();
  }
  await browser.close(); server.close(); console.log(JSON.stringify(result, null, 1));
})();
