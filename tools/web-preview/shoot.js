// Screenshots each screen of the web preview, dark and light, at iPhone 14 width.
//   node shoot.js <url> <outdir>
// WIDTH=375 HEIGHT=667 is an iPhone SE (the fallback paywall's fold).
// DEV=1 opens with developer options unlocked (the key SettingsScreen reads),
// so the Developer section is in the picture.
const { chromium } = require('playwright');
(async () => {
  const [url, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const errors = [];
  for (const scheme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: Number(process.env.WIDTH || 390), height: Number(process.env.HEIGHT || 1400) }, deviceScaleFactor: Number(process.env.SCALE || 1), colorScheme: scheme });
    if (process.env.DEV === '1') await ctx.addInitScript(() => { localStorage.setItem('rs.devMode.v1', '1'); });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    // A missing favicon is the dev server's, not the app's.
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    for (const s of (process.env.SCREENS || 'capture,review,receipts,summary,settings,picker,feedback,paywall,lock').split(',')) {
      await page.goto(`${url}/?s=${s}`);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}/${s}-${scheme}.png` });
      if (s === 'capture' && scheme === 'dark') {
        // Capture has to fit an iPhone 14 without scrolling (D-082, D-084):
        // about 658 pt between the app header and the tab bar.
        const end = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('div')].filter((d) => d.textContent === 'All receipts');
          return rows.length ? Math.round(rows[rows.length - 1].getBoundingClientRect().bottom) : null;
        });
        console.log(`Capture ends at ${end} pt; an iPhone 14 shows about 658 between header and tab bar.`);
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(errors.length ? `Page errors:\n${errors.slice(0, 10).join('\n')}` : 'No page errors.');
})();
