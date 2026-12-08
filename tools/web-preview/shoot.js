// Screenshots each screen of the web preview, dark and light, at iPhone 14 width.
//   node shoot.js <url> <outdir>
const { chromium } = require('playwright');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const errors = [];
  for (const scheme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: Number(process.env.HEIGHT || 1400) }, deviceScaleFactor: Number(process.env.SCALE || 1), colorScheme: scheme });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    // A missing favicon is the dev server's, not the app's.
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    for (const s of ['capture', 'review', 'receipts', 'summary', 'settings']) {
      await page.goto(`${url}/?s=${s}`);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}/${s}-${scheme}.png` });
    }
    await ctx.close();
  }
  await browser.close();
  console.log(errors.length ? `Page errors:\n${errors.slice(0, 10).join('\n')}` : 'No page errors.');
})();
