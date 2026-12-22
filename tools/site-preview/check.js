// Renders site-next at phone and desktop width, light and dark; reports page
// errors, CSP violations, failed requests, horizontal overflow, broken images
// and axe-core accessibility violations. Screenshots go to OUT.
const { chromium } = require('playwright');
const fs = require('fs');
const [base, out, axePath] = process.argv.slice(2);
const AXE = fs.readFileSync(axePath, 'utf8');
const pages = (process.env.PAGES || '/,/privacy,/support').split(',');
const views = { phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1440, height: 900, deviceScaleFactor: 1 } };
(async () => {
  const b = await chromium.launch();
  let problems = 0;
  for (const p of pages) for (const [vn, v] of Object.entries(views)) for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.deviceScaleFactor, isMobile: !!v.isMobile, hasTouch: !!v.hasTouch, colorScheme: scheme });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push('pageerror ' + e));
    page.on('console', (m) => { if (m.type() === 'error' || /Content Security Policy/i.test(m.text())) errs.push('console ' + m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) errs.push(`${r.status()} ${r.url()}`); });
    page.on('requestfailed', (r) => errs.push('failed ' + r.url()));
    const resp = await page.goto(base + p, { waitUntil: 'load' });
    // Walk down the page so lazy images load, then back to the top.
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += v.height / 2) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(80); }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    const info = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      broken: [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.currentSrc || i.src),
      chosen: [...document.images].map((i) => (i.currentSrc || '').split('/').pop()).filter((s) => /webp$/.test(s)),
      bg: getComputedStyle(document.body).backgroundColor,
      title: document.title,
      dashes: (document.body.innerText.match(/[\u2014\u2013]/g) || []).length + (document.title.match(/[\u2014\u2013]/g) || []).length,
    }));
    const name = `${p === '/' ? 'index' : p.slice(1)}-${vn}-${scheme}.png`;
    await page.screenshot({ path: `${out}/${name}`, fullPage: true });
    await ctx.close();
    // axe in a context that lets the test script in (the page's CSP would refuse it).
    const actx = await b.newContext({ viewport: { width: v.width, height: v.height }, colorScheme: scheme, bypassCSP: true });
    const ap = await actx.newPage(); await ap.goto(base + p, { waitUntil: 'load' });
    await ap.evaluate(AXE);
    const axe = await ap.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] })).violations.map((x) => `${x.id} (${x.impact}) x${x.nodes.length}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
    await actx.close();
    const bad = errs.length || info.overflow > 0 || info.broken.length || axe.length || info.dashes;
    if (bad) problems++;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${name} status=${resp.status()} bg=${info.bg} overflow=${info.overflow} imgs=${info.chosen.join(',')}`);
    for (const e of errs) console.log('     ' + e);
    for (const x of info.broken) console.log('     broken image ' + x);
    for (const x of axe) console.log('     axe ' + x);
    if (info.dashes) console.log('     em/en dashes in text: ' + info.dashes);
  }
  await b.close();
  console.log(problems ? `${problems} view(s) with problems` : 'All views clean.');
})();
