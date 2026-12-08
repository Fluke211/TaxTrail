// Screenshots each screen of the web preview, dark and light, at iPhone 14 width.
//   node shoot.js <url> <outdir>
const { chromium } = require('playwright');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const errors = [];
  for (const scheme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 1400 }, deviceScaleFactor: 1, colorScheme: scheme });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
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
