/*
 * The accuracy plan (D-114): lines rebuilt from Vision's positions, readings
 * that compete, and a store's memory of which line holds its total. The store
 * memory is wired into the scan and edit screens from js r57; the positions
 * path after r61, behind the developer switch "Read with positions" (D-124).
 * These pin what each was measured to do.
 *
 *   node __tests__/accuracy.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { rebuildLines } = require('../src/lib/layout.js');
const R = require('../src/lib/readings.js');
const SM = require('../src/lib/storeMemory.js');
const C = require('../src/lib/classifier.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra !== undefined ? `  ← got: ${extra}` : ''}`); }
}

// ------------------------------------------------------- layout.js
// Real Apple Vision output for three drawn receipts, four renderings each,
// from tools/ocr-bench (a macOS runner, VNRecognizeTextRequest revision 3).
const FIX = path.join(__dirname, '..', '..', 'tools', 'ocr-bench', 'fixtures');
const truth = {
  'cafe-tip': { total: 4.99, taxTotal: 0.19, subtotal: 4.0, pairs: [['Subtotal', '$4.00'], ['Tax', '$0.19'], ['Tip', '$0.80'], ['Total', '$4.99']] },
  warehouse: { total: 100.04, taxTotal: 4.5, subtotal: 95.54, pairs: [['SUBTOTAL', '95.54'], ['TAX', '4.50'], ['**** TOTAL', '100.04'], ['A 4.712% GET', '4.50']] },
  hardware: { total: 55.87, taxTotal: 2.51, subtotal: 53.36, pairs: [['SUBTOTAL', '53.36'], ['TOTAL', '55.87'], ['CASH TEND', '60.00'], ['CHANGE DUE', '4.13']] },
};
const squash = (s) => s.replace(/\s+/g, '').toLowerCase();
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;
for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith('.json')).sort()) {
  const name = f.replace('.json', '');
  const t = truth[Object.keys(truth).find((k) => name.startsWith(k))];
  const { width, height, fragments } = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  const { lines } = rebuildLines(fragments, width, height);
  const paired = t.pairs.every(([L, V]) => lines.some((ln) => squash(ln).startsWith(squash(L).slice(0, 4)) && squash(ln).includes(squash(V))));
  check(`${name}: each label is back on the line with its figure`, paired, lines.join(' / '));
  const p = C.parseReceipt(lines.join('\n'));
  check(`${name}: the parser reads total, tax and subtotal from rebuilt lines`,
    near(p.total, t.total) && near(p.taxTotal, t.taxTotal) && near(p.subtotal, t.subtotal),
    `${p.total} ${p.taxTotal} ${p.subtotal}`);
}
check('no fragments, no lines', rebuildLines([], 1600, 2000).lines.length === 0);

// ------------------------------------------------------- readings.js
{
  const costco = fs.readFileSync(path.join(__dirname, 'corpus', 'costco-2026-09-16-29.txt'), 'utf8');
  const parser = { source: 'parser', text: costco, total: 126.41, subtotal: 126.41, taxTotal: 5.82 };
  const memory = { source: 'store', text: costco, total: 132.23, subtotal: 126.41, taxTotal: 5.82 };
  const w = R.pick([parser, memory]);
  check('a reading that proves itself beats one the receipt contradicts', w && w.reading.source === 'store', w && w.reading.source);
  const same = { source: 'parser', text: costco, total: 132.23, subtotal: 126.41, taxTotal: 5.82 };
  const w2 = R.pick([same, { ...memory, source: 'store' }]);
  check('on a tie the more trusted, earlier reading stays', w2 && w2.reading.source === 'parser', w2 && w2.reading.source);
  check('a source with no answer is skipped', R.pick([null, same]).reading.source === 'parser');
  // The second review (D-115): "adds up" is never a reason to switch.
  const sw = fs.readFileSync(path.join(__dirname, 'corpus', 'safeway-2026-07-17-13.txt'), 'utf8');
  const unconfirmed = { source: 'parser', text: sw, total: 8.88, subtotal: null, taxTotal: 0.40 };
  const consistent = { source: 'store', text: 'TOTAL 5.00\nVISA 5.00', total: 5.00, subtotal: null, taxTotal: null };
  const w3 = R.pick([unconfirmed, consistent]);
  check('a self-consistent reading does not replace one the receipt merely cannot confirm',
    w3 && w3.reading.source === 'parser', w3 && `${w3.reading.source} ${w3.verdict.tier}`);
  check('no readings, no winner', R.pick([]) === null);
}

// ---------------------------------------------------- storeMemory.js
{
  const july = fs.readFileSync(path.join(__dirname, 'corpus', 'costco-2026-07-16-12.txt'), 'utf8');
  const sept = fs.readFileSync(path.join(__dirname, 'corpus', 'costco-2026-09-16-29.txt'), 'utf8');
  const safeway = fs.readFileSync(path.join(__dirname, 'corpus', 'safeway-2026-07-17-13.txt'), 'utf8');
  const pj = C.parseReceipt(july);
  // r26 read this receipt as $12.99; the user saved $172.37 (D-087).
  check('a correction the receipt vouches for is learned',
    SM.worthLearning(july, 12.99, { total: 172.37, subtotal: pj.subtotal, taxTotal: pj.taxTotal }) === true);
  check('a deliberate edit (the business share) is not',
    SM.worthLearning(july, 172.37, { total: 50, subtotal: pj.subtotal, taxTotal: pj.taxTotal }) === false);
  check('an unchanged total is not a correction',
    SM.worthLearning(july, 172.37, { total: 172.37, subtotal: pj.subtotal, taxTotal: pj.taxTotal }) === false);
  const mem = SM.learn([], july, 172.37);
  const cues = SM.cuesForStore(mem, sept);
  check('the same store is recognised on its next receipt', !!cues);
  // September's TOTAL line was misread by Vision as 132.41; its AMOUNT line is right.
  const got = SM.recallTotal(cues, sept);
  check('and the line it learned gives that receipt\'s right total', got && near(got.total, 132.23), got && JSON.stringify(got));
  check('another store does not match', SM.cuesForStore(mem, safeway) === null);
  check('nothing to learn from a figure not printed anywhere', SM.learn([], july, 999.99) === null);

  // offerTotal: what the scan screen offers (js r57).
  const ps = C.parseReceipt(sept);
  const misread = { total: 5.82, subtotal: ps.subtotal, taxTotal: ps.taxTotal };   // the tax taken for the total
  const o1 = SM.offerTotal(sept, misread, cues);
  check('a total the receipt disputes is replaced by the remembered line',
    o1.fromStore && near(o1.total, 132.23), JSON.stringify(o1));
  const o2 = SM.offerTotal(sept, ps, cues);
  check('a total the receipt does not dispute is left alone',
    !o2.fromStore && near(o2.total, ps.total), JSON.stringify(o2));
  const above = { total: 132.41, subtotal: ps.subtotal, taxTotal: ps.taxTotal };   // above S+X: a tip could explain it
  const o3 = SM.offerTotal(sept, above, cues);
  check('even a wrong total stays when the receipt cannot dispute it (D-115)',
    !o3.fromStore && near(o3.total, 132.41), JSON.stringify(o3));
  const o4 = SM.offerTotal(sept, { total: null, subtotal: ps.subtotal, taxTotal: ps.taxTotal }, cues);
  check('no total read: the remembered line fills it', o4.fromStore && near(o4.total, 132.23), JSON.stringify(o4));
  const o5 = SM.offerTotal(sept, { total: -5.82, subtotal: ps.subtotal, taxTotal: ps.taxTotal }, cues);
  check('a refund is never touched', !o5.fromStore && o5.total === -5.82, JSON.stringify(o5));
  const o6 = SM.offerTotal(sept, misread, null);
  check('a store never corrected offers the parser\'s total', !o6.fromStore && o6.total === 5.82, JSON.stringify(o6));
  const o7 = SM.offerTotal(sept, ps, [{ kind: 'label', arg: 'subtotal' }]);
  check('a memory pointing at the wrong line cannot override a right total',
    !o7.fromStore && near(o7.total, ps.total), JSON.stringify(o7));
  const o8 = SM.offerTotal(sept, misread, [{ kind: 'label', arg: 'subtotal' }]);
  check('nor replace a wrong one with another figure the receipt disputes',
    !o8.fromStore, JSON.stringify(o8));
}

// ---------------------------------------------------- review 4 of the store memory
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, 'corpus', f), 'utf8');
  const july = rd('costco-2026-07-16-12.txt');
  const sept = rd('costco-2026-09-16-29.txt');
  const cues = SM.cuesForStore(SM.learn([], july, 172.37), sept);
  // A one-digit misread of the remembered line, on a receipt whose subtotal
  // and tax prove the parser's total.
  const misreadLine = sept.replace('AMOUNT: $132.23', 'AMOUNT: $133.23');
  const pm = C.parseReceipt(misreadLine);
  const o1 = SM.offerTotal(misreadLine, pm, cues);
  check('a misread remembered line never replaces a total the receipt proves',
    !o1.fromStore && near(o1.total, 132.23), JSON.stringify(o1));

  // Saving the business share and emptying the tax is not a correction.
  const hd = rd('home-depot-2026-08-17-11.txt');
  const ph = C.parseReceipt(hd);
  check('a business share saved with the tax emptied is not learned',
    SM.worthLearning(hd, 75.29, { total: 59.92, subtotal: ph.subtotal, taxTotal: null }) === false);
  check('a refund is never learned',
    SM.worthLearning(hd, -12.99, { total: -75.29, subtotal: ph.subtotal, taxTotal: ph.taxTotal }) === false);
  check('nor with the tax kept',
    SM.worthLearning(hd, 75.29, { total: 59.92, subtotal: ph.subtotal, taxTotal: 3.39 }) === false);

  // A dispute about the tax alone is not a dispute about the total.
  const cm = rd('city-mill-2026-06-13-22.txt');
  const visit2 = cm.replace('5 C1008980', '3 C1008980').replace('39.95T', '23.97T')
    .replace('39.95\n1.88\n$41.83\n$41.83', '23.97\n1.13\n$25.10\n$25.10').replace('Jun 13', 'Jul 02');
  const p2 = C.parseReceipt(visit2);
  const o2 = SM.offerTotal(visit2, { ...p2, taxTotal: null }, [{ kind: 'label', arg: 'shock each' }]);
  check('a tax the parser missed does not let the memory replace a right total',
    !o2.fromStore && near(o2.total, 25.10), JSON.stringify(o2));

  // A label printed twice (bill, then tip) is learned only if recall reads that line.
  const slip = ['KONA GRILL', 'ALA MOANA CENTER', '1450 ALA MOANA BLVD', 'SERVER: KEOKI', 'CHECK #4471',
    'FISH TACOS 18.00', 'POKE BOWL 22.00', 'MAI TAI 15.00', 'SUBTOTAL 55.00', 'TAX 2.59', 'TOTAL 57.59',
    'TIP 10.00', 'TOTAL 67.59', 'VISA 67.59'].join('\n');
  const slipCues = SM.cuesFor(slip, 67.59);
  check('a label whose first line holds another figure is not learned',
    !slipCues.some((c) => c.kind === 'label' && c.arg === 'total'), JSON.stringify(slipCues));
  const back = SM.recallTotal(slipCues, slip);
  check('so what was learned reads the corrected total back', back && near(back.total, 67.59), JSON.stringify(back));

  // Two stores in one ZIP code are two stores (D-118).
  const costco = rd('costco-2026-03-22-9.txt');
  const safeway = rd('safeway-2026-03-22-26.txt');
  check('Costco and Safeway in the same ZIP code do not share a store memory',
    SM.cuesForStore(SM.learn([], safeway, 48.42), costco) === null);
  const MM = require('../src/lib/merchantMemory.js');
  check('nor a merchant name', MM.lookup(MM.learn([], safeway, 'Safeway'), costco) === null);
}

// ---------------------------------------------------- the store memory under misreads
/*
 * The corpus guard below changes only the parser's figure. Here the receipt
 * text itself is misread: one digit of one printed amount, on every receipt
 * the memory knows a store for, re-parsed. The memory must never replace a
 * right total, fill a missing one wrongly, or swap one wrong total for another.
 */
{
  const D = path.join(__dirname, 'corpus');
  const recs = fs.readdirSync(D).filter((f) => f.endsWith('.txt')).map((f) => ({
    text: fs.readFileSync(path.join(D, f), 'utf8'),
    exp: JSON.parse(fs.readFileSync(path.join(D, f.replace(/\.txt$/, '.expected.json')), 'utf8')),
  }));
  const AMT = /\d+[.,]\s?\d{2}(?![.,]?\d)/g;
  let cases = 0, fixed = 0, rightReplaced = 0, wrongToWrong = 0, filledWrong = 0;
  for (const B of recs) {
    const T = B.exp.total;
    if (!(T > 0)) continue;
    let cues = null;
    for (const A of recs) {
      if (A === B || !(A.exp.total > 0)) continue;
      const mem = SM.learn([], A.text, A.exp.total);
      cues = mem && SM.cuesForStore(mem, B.text);
      if (cues) break;
    }
    if (!cues) continue;
    const lines = B.text.split('\n');
    lines.forEach((line, i) => {
      let m; AMT.lastIndex = 0;
      while ((m = AMT.exec(line)) !== null) {
        for (let k = 0; k < m[0].length; k++) {
          if (!/\d/.test(m[0][k])) continue;
          for (const d of ['1', '3', '8']) {
            if (d === m[0][k]) continue;
            const copy = lines.slice();
            copy[i] = line.slice(0, m.index) + m[0].slice(0, k) + d + m[0].slice(k + 1) + line.slice(m.index + m[0].length);
            const text = copy.join('\n');
            const p = C.parseReceipt(text);
            cases++;
            const o = SM.offerTotal(text, p, cues);
            if (!o.fromStore) continue;
            const pRight = near(p.total, T), oRight = near(o.total, T);
            if (oRight && !pRight) fixed++;
            else if (pRight && !oRight) rightReplaced++;
            else if (!oRight) { if (p.total == null) filledWrong++; else wrongToWrong++; }
          }
        }
      }
    });
  }
  console.log(`  misreads: ${cases} one-digit misreads, ${fixed} fixed by the memory`);
  check('misreads: the memory never replaces a right total', rightReplaced === 0, rightReplaced);
  check('misreads: never fills a missing total wrongly', filledWrong === 0, filledWrong);
  check('misreads: never swaps one wrong total for another', wrongToWrong === 0, wrongToWrong);
  check('misreads: and still fixes some', fixed >= 30, fixed);
}

// ---------------------------------------------------- the store memory over the corpus
/*
 * Every pair of real receipts the store fingerprint links: learn from one's
 * true total, then offer on the other, with the parser's figure and with
 * every other printed amount standing in for a misread total. The memory may
 * fail to help; it must never make a figure worse.
 */
{
  const SCk = require('../src/lib/selfCheck.js');
  const D = path.join(__dirname, 'corpus');
  const recs = fs.readdirSync(D).filter((f) => f.endsWith('.txt')).map((f) => {
    const text = fs.readFileSync(path.join(D, f), 'utf8');
    const exp = JSON.parse(fs.readFileSync(path.join(D, f.replace(/\.txt$/, '.expected.json')), 'utf8'));
    return { text, exp, p: C.parseReceipt(text) };
  });
  let pairs = 0, rightChanged = 0, fixed = 0, harmed = 0, filled = 0, filledWrong = 0;
  for (const A of recs) {
    if (A.exp.total == null || A.exp.total <= 0) continue;
    const mem = SM.learn([], A.text, A.exp.total);
    if (!mem) continue;
    for (const B of recs) {
      const cues = B === A ? null : SM.cuesForStore(mem, B.text);
      if (!cues) continue;
      pairs++;
      const T = B.exp.total;
      const base = { subtotal: B.p.subtotal, taxTotal: B.p.taxTotal };
      const o = SM.offerTotal(B.text, { total: B.p.total, ...base }, cues);
      if (near(B.p.total, T) && o.fromStore && !near(o.total, T)) rightChanged++;
      const n = SM.offerTotal(B.text, { total: null, ...base }, cues);
      if (n.fromStore) { if (near(n.total, T)) filled++; else filledWrong++; }
      const seen = new Set();
      for (const a of SCk.amountsIn(B.text)) {
        const v = Math.abs(a.v);
        if (near(v, Math.abs(T)) || seen.has(v.toFixed(2))) continue;
        seen.add(v.toFixed(2));
        const w = SM.offerTotal(B.text, { total: v, ...base }, cues);
        if (w.fromStore) { if (near(w.total, T)) fixed++; else harmed++; }
      }
    }
  }
  console.log(`  corpus: ${pairs} same-store pairs, ${fixed} misread totals fixed, ${filled} missing filled`);
  check('the corpus links receipts from the same store', pairs >= 95, pairs);
  check('the memory never changes a right total', rightChanged === 0, rightChanged);
  check('it never turns a wrong total into another wrong one', harmed === 0, harmed);
  check('it never fills a missing total wrongly', filledWrong === 0, filledWrong);
  check('and it does fix most misread totals', fixed >= 600, fixed);
}

// ------------------------------------------------- the positions path (D-124)
/*
 * positions.js: the scan reads each page today's way and, with the switch on,
 * through the receipt-ocr module too; readings.pick decides which text the
 * receipt keeps. The fixtures are the OCR bench's own Vision output, positions
 * and all, for five synthetic receipts (vision-positions.json).
 */
const P = require('../src/lib/positions.js');
const E = require('../src/lib/edited.js');
const VP = JSON.parse(fs.readFileSync(path.join(__dirname, 'vision-positions.json'), 'utf8')).receipts;
const vp = (name) => VP.find((r) => r.name === name);
const textOf = (page) => page.fragments.map((f) => f.text).join('\n');
const rebuiltOf = (page) => rebuildLines(page.fragments, page.width, page.height).lines.join('\n');
const benchPages = FIXTURE_PAGES();

function FIXTURE_PAGES() {
  const out = VP.map((r) => ({ name: r.name, page: r }));
  for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith('.json')).sort()) {
    out.push({ name: f.replace('.json', ''), page: JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8')) });
  }
  return out;
}

// r61's page loop, copied from ocr.ts as it was before positions existed.
async function r61(sourceUris, resizeTo, extractTextFromImage) {
  const pages = [];
  for (const uri of sourceUris) {
    const ocrUri = await resizeTo(uri, 1600, 0.92);
    const lines = await extractTextFromImage(ocrUri);
    pages.push((lines || []).join('\n'));
  }
  return pages.join('\n');
}

/*
 * A phone that has scanned these pages: the working copy, expo-text-extractor
 * (Vision's fragment texts in its order) and the module (the same fragments
 * with positions). `recognize` can be replaced to make the module misbehave.
 */
function phone(pages, recognize) {
  const byUri = new Map(pages.map((pg, i) => [`page${i}.jpg`, pg]));
  const calls = { resize: [], extract: [], recognize: [] };
  // The working copy's name carries the size it was asked for, so a wrong
  // size reaches no page and the text differs from r61's.
  const working = (uri, width, q) => `${uri}@${width}/${q}`;
  const pageAt = (u) => byUri.get(u.replace('@1600/0.92', ''));
  return {
    uris: [...byUri.keys()],
    calls,
    resizeTo: async (uri, width, q) => working(uri, width, q),
    deps: (over) => ({
      resizeTo: async (uri, width, q) => { calls.resize.push([uri, width, q]); return working(uri, width, q); },
      extract: async (u) => { calls.extract.push(u); const pg = pageAt(u); return pg ? pg.fragments.map((f) => f.text) : ['WRONG SIZE']; },
      module: {
        version: 1,
        recognize: (u) => {
          calls.recognize.push(u);
          if (recognize) return recognize(u, calls.recognize.length);
          const pg = pageAt(u);
          return Promise.resolve({ width: pg.width, height: pg.height, fragments: pg.fragments });
        },
      },
      ...over,
    }),
    extractOnly: async (u) => pageAt(u).fragments.map((f) => f.text),
  };
}

/* One receipt photographed as two pages: the fragments above and below the
 * widest gap between lines near the middle, each page with its own height. */
function twoPages(r) {
  const cy = (f) => f.quad.reduce((t, q) => t + q[1], 0) / 4;
  const ys = r.fragments.map(cy).sort((a, b) => a - b);
  let cut = null, gap = -1;
  for (let i = 1; i < ys.length; i++) {
    if (ys[i - 1] < 0.3 || ys[i] > 0.7) continue;
    if (ys[i] - ys[i - 1] > gap) { gap = ys[i] - ys[i - 1]; cut = (ys[i] + ys[i - 1]) / 2; }
  }
  const remap = (fr, lo, hi) => fr.map((f) => ({ ...f, quad: f.quad.map(([x, y]) => [x, (y - lo) / (hi - lo)]) }));
  return [
    { width: r.width, height: r.height * (1 - cut), fragments: remap(r.fragments.filter((f) => cy(f) >= cut), cut, 1) },
    { width: r.width, height: r.height * cut, fragments: remap(r.fragments.filter((f) => cy(f) < cut), 0, cut) },
  ];
}

const okFigures = (text, want) => {
  const p = C.parseReceipt(text);
  return near(p.total, want.total) && (want.taxTotal === undefined || near(p.taxTotal, want.taxTotal))
    && (want.subtotal === undefined || near(p.subtotal, want.subtotal));
};

// --- the switch
check('positions: the switch is on by default from build 9 (D-133)', P.READ_WITH_POSITIONS_DEFAULT === true && P.settingFrom(null) === true);
check('positions: what is stored wins over the default',
  P.settingFrom('1') === true && P.settingFrom('0') === false && P.settingFrom('junk') === P.READ_WITH_POSITIONS_DEFAULT);
check('positions: only the module shape this code knows is used',
  P.usableModule({ version: 1, recognize() {} }) !== null && P.usableModule({ version: 2, recognize() {} }) === null
  && P.usableModule(null) === null);

// --- the choice, on Vision's own output
{
  for (const name of ['synth-01312-the-rusty-grill', 'synth-00597-delta-air-lines', 'synth-01307-the-rusty-grill']) {
    const r = vp(name);
    const c = P.choose(textOf(r), rebuiltOf(r));
    check(`positions: ${name}: the receipt disputes today's reading, so the rebuilt lines are kept`,
      c.path === 'positions' && c.text === rebuiltOf(r) && c.tiers.text === 'check', JSON.stringify(c.tiers));
    check(`positions: ${name}: and they read the right total, tax and subtotal`, okFigures(c.text, r.expected),
      JSON.stringify(C.parseReceipt(c.text)));
  }
  // Today's reading is wrong here (the total), but the receipt does not
  // dispute it, and "adds up" on the other side is never a reason (D-115).
  const lowes = vp('synth-00090-lowes');
  const c1 = P.choose(textOf(lowes), rebuiltOf(lowes));
  check('positions: a reading the receipt does not dispute is kept, even where the rebuilt one adds up',
    c1.path === 'text' && c1.text === textOf(lowes) && c1.tiers.text === 'unconfirmed' && c1.tiers.positions === 'adds-up',
    JSON.stringify(c1));
  const square = vp('pos-square-0017');
  const c2 = P.choose(textOf(square), rebuiltOf(square));
  check('positions: when the receipt disputes both readings, today\'s stays',
    c2.path === 'text' && c2.text === textOf(square) && c2.tiers.positions === 'check', JSON.stringify(c2.tiers));
  const toast = vp('pos-toast-0005');
  const c3 = P.choose(textOf(toast), rebuiltOf(toast));
  check('positions: when both agree, today\'s text is kept byte for byte', c3.path === 'text' && c3.text === textOf(toast));
  // The twelve images the layout was measured on: the parser already reads all of them.
  const moved = benchPages.filter((b) => !b.name.startsWith('synth-') && !b.name.startsWith('pos-'))
    .filter((b) => P.choose(textOf(b.page), rebuiltOf(b.page)).path !== 'text');
  check('positions: none of the twelve measured images leaves today\'s text', moved.length === 0, moved.map((b) => b.name).join(', '));
  // A remembered rate only ever counts toward "adds up", so it cannot move the choice.
  const sameWithRate = benchPages.every((b) => P.choose(textOf(b.page), rebuiltOf(b.page), { rate: 0.04712 }).path
    === P.choose(textOf(b.page), rebuiltOf(b.page)).path);
  check('positions: a remembered rate does not change which text is kept', sameWithRate);

  /*
   * Lines paired one row off at the foot (a curled receipt, say). The self-
   * check never disputes a total below the subtotal or above it, so these read
   * "unconfirmed" and pick takes them; a moved total that does not add up must
   * be printed twice (D-117's rule), and a misplaced tax figure is printed once.
   * The reviewer's probes on two of the fixtures.
   */
  const delta = vp('synth-00597-delta-air-lines');
  const deltaRows = (foot) => ['DELTA AIR LINES', 'Store #3416', 'TONER CARTRIDGE    84.00', 'SUB-TOTAL    84.00', ...foot, '06/12/2026    17:52'].join('\n');
  const dRight = P.choose(textOf(delta), deltaRows(['TAX    6.09', 'AMOUNT DUE    90.09']));
  check('positions: delta, rows paired right: kept', dRight.path === 'positions');
  const dLow = P.choose(textOf(delta), deltaRows(['TAX', 'AMOUNT DUE    6.09', '90.09']));
  check('positions: delta, the foot paired one row low ($6.09 as the total): today\'s right $90.09 stays',
    dLow.path === 'text' && dLow.tiers.positions === 'unconfirmed' && near(C.parseReceipt(dLow.text).total, 90.09), JSON.stringify(dLow.tiers));
  const dHigh = P.choose(textOf(delta), deltaRows(['TAX    90.09', 'AMOUNT DUE']));
  check('positions: delta, the foot paired one row high: today\'s stays', dHigh.path === 'text');
  const grill = vp('synth-01312-the-rusty-grill');
  const grillHead = ['THE RUSTY GRILL', '4177 DILLINGHAM BLVD', 'HONOLULU HI 96814', 'Store #788', 'NOTEBOOK    22.60',
    'NOTEBOOK    62.47', 'NOTEBOOK    9.51', 'NOTEBOOK    52.23', 'DRYWALL SCREWS    64.25', 'USB-C CABLE    31.59', 'Subtotal    242.65'];
  const grillRows = (foot) => [...grillHead, ...foot, '2026-04-08    8:15'].join('\n');
  const gTax = P.choose(textOf(grill), grillRows(['STATE TAX 4.50%', 'GRAND TOTAL    10.92', '253.57', 'TIP    43.68', 'AMOUNT PAID    297.25']));
  check('positions: grill, the tax figure paired with GRAND TOTAL ($10.92 as the total): today\'s stays',
    gTax.path === 'text' && gTax.tiers.positions === 'unconfirmed', JSON.stringify(gTax.tiers));
  const gTip = P.choose(textOf(grill), grillRows(['STATE TAX 4.50%    10.92', 'GRAND TOTAL    253.57', 'TIP', 'AMOUNT PAID    43.68', '297.25']));
  check('positions: grill, the tip row one off but the total kept and proved: kept for the tax it adds',
    gTip.path === 'positions' && near(C.parseReceipt(gTip.text).total, 253.57) && near(C.parseReceipt(gTip.text).taxTotal, 10.92));
  // A moved total is still taken when the receipt proves it, or prints it twice.
  const twice = vp('synth-01307-the-rusty-grill');
  const cm = P.choose(textOf(twice), rebuiltOf(twice));
  check('positions: a moved total that does not add up but is printed twice (paid, and the card line) is kept',
    cm.path === 'positions' && cm.tiers.positions === 'unconfirmed' && okFigures(cm.text, twice.expected),
    JSON.stringify(C.parseReceipt(cm.text)));
  const cg = P.choose(textOf(grill), rebuiltOf(grill));
  check('positions: a moved total printed once is kept when the rebuilt reading adds up',
    cg.path === 'positions' && cg.tiers.positions === 'adds-up' && near(C.parseReceipt(cg.text).total, 297.25));

  // pick skips a reading with no total; the rebuilt one must still be undisputed.
  const disputed = 'TOTAL 41.88\nSUBTOTAL 40.00\nTAX 1.88\nVISA 51.88';
  check('positions: no total read, and a rebuilt total the receipt disputes does not fill it',
    SC_tier(disputed) === 'check' && P.choose('THANK YOU\nCOME AGAIN', disputed).path === 'text');
  const proved = 'SUBTOTAL 40.00\nTAX 1.88\nTOTAL 41.88\nVISA 41.88';
  check('positions: no total read, and an undisputed rebuilt total fills it',
    P.choose('THANK YOU\nCOME AGAIN', proved).path === 'positions');
  // A column refund whose stray last figure turned it into a purchase. The
  // receipt disputes that, and the rebuilt lines read the refund (constructed
  // text, modelled on the AutoZone returns in the corpus).
  const colRefund = 'AUTOZONE 06390\nRETURN\nSUBTOTAL\nGET @4.712\nTOTAL\nVISA\n40.00-\n1.88-\n41.88-\n41.88-\n18.40';
  const rowRefund = 'AUTOZONE 06390\nRETURN\nSUBTOTAL    40.00-\nGET @4.712    1.88-\nTOTAL    41.88-\nVISA    41.88-\n18.40';
  const cr = P.choose(colRefund, rowRefund);
  check('positions: a refund read as a purchase is put right by the rebuilt lines',
    C.parseReceipt(colRefund).total > 0 && cr.path === 'positions' && near(C.parseReceipt(cr.text).total, -41.88),
    `${C.parseReceipt(colRefund).total} -> ${cr.path} ${C.parseReceipt(cr.text).total}`);
}
function SC_tier(text) {
  const SCk = require('../src/lib/selfCheck.js');
  const p = C.parseReceipt(text);
  return SCk.selfCheck(text, { total: p.total, subtotal: p.subtotal, taxTotal: p.taxTotal }).tier;
}

// --- the scan path, with the module and expo-text-extractor stood in for
(async () => {
  // Switch off: r61, exactly, and the module is never asked.
  let identical = 0, untouched = true, noRecord = true;
  const sets = benchPages.map((b) => [b.page]).concat([
    twoPages(vp('synth-01312-the-rusty-grill')),
    [vp('pos-toast-0005'), vp('synth-00090-lowes'), vp('synth-00597-delta-air-lines')],
  ]);
  for (const pages of sets) {
    const ph = phone(pages);
    const want = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const got = await P.readPages(ph.uris, ph.deps({ positions: false }));
    if (got.text === want) identical++;
    if (ph.calls.recognize.length) untouched = false;
    if (got.reading !== undefined) noRecord = false;
  }
  check(`positions: switch off, every scan's text is r61's byte for byte (${sets.length} scans, one to three pages)`,
    identical === sets.length, `${identical} of ${sets.length}`);
  check('positions: switch off, the module is never asked', untouched);
  check('positions: switch off, nothing is recorded, so the saved receipt is r61\'s too', noRecord);
  {
    const snap = E.snapshotOf(C.parseReceipt(textOf(vp('pos-toast-0005'))));
    check('positions: switch off, the stored snapshot is the very object r61 stored',
      P.withReading(snap, undefined) === snap && JSON.stringify(P.withReading(snap, undefined)) === JSON.stringify(snap));
    const withRec = P.withReading(snap, { v: 1, path: 'text', positions: 'not chosen' });
    check('positions: switch on, the snapshot gains `reading` and keeps every field',
      withRec.reading.path === 'text' && Object.keys(snap).every((k) => withRec[k] === snap[k]) && snap.reading === undefined);
  }
  {
    // The working copy is r61's: 1600 px, quality 0.92, for every page.
    const ph = phone([vp('pos-toast-0005'), vp('synth-00090-lowes')]);
    await P.readPages(ph.uris, ph.deps({ positions: true }));
    check('positions: every page is resized as r61 did, 1600 px at 0.92, and the extractor reads that copy',
      ph.calls.resize.length === 2 && ph.calls.resize.every(([, w, q]) => w === 1600 && q === 0.92)
      && ph.calls.extract.every((u) => /@1600\/0\.92$/.test(u)), JSON.stringify(ph.calls.resize));
  }
  {
    // r61 joins whatever the extractor hands back, untrimmed: padding, empty
    // strings, even a null entry, and a page with no lines at all.
    const pages = [['  COFFEE    3.50  ', '', null, 'TOTAL 3.50 ', '\tVISA 3.50'], null, [], ['', '  ']];
    const resizeTo = async (uri, w, q) => `${uri}@${w}/${q}`;
    const extract = async (u) => pages[Number(u.match(/^p(\d)/)[1])];
    const uris = pages.map((_, i) => `p${i}.jpg`);
    const want = await r61(uris, resizeTo, extract);
    let same = true;
    for (const on of [false, true]) {
      const got = await P.readPages(uris, { resizeTo, extract, positions: on, module: null });
      if (got.text !== want) same = false;
    }
    check('positions: odd extractor output is joined exactly as r61 joins it, switch off or on',
      same && want === '  COFFEE    3.50  \n\n\nTOTAL 3.50 \n\tVISA 3.50\n\n\n\n  ', JSON.stringify(want));
  }

  // Switch on: the bench's own outcome. Today's text is kept, byte for byte,
  // everywhere the rebuilt lines are not chosen.
  let keptSame = 0, kept = 0, chosen = 0, chosenRight = 0;
  for (const b of benchPages) {
    const ph = phone([b.page]);
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const on = await P.readPages(ph.uris, ph.deps({ positions: true }));
    if (on.reading.path === 'text') { kept++; if (on.text === off) keptSame++; }
    else { chosen++; if (b.page.expected && okFigures(on.text, b.page.expected)) chosenRight++; }
  }
  check('positions: switch on, a receipt that keeps today\'s reading keeps its text byte for byte', kept === keptSame && kept === 15,
    `${keptSame} of ${kept}`);
  check('positions: switch on, the rebuilt lines are kept on the three receipts the bench says they fix, and read right',
    chosen === 3 && chosenRight === 3, `${chosenRight} of ${chosen}`);

  // What is recorded.
  {
    const r = vp('synth-01312-the-rusty-grill');
    let t = 1000;
    const ph = phone([r]);
    const got = await P.readPages(ph.uris, ph.deps({ positions: true, now: () => (t += 250) }));
    const rec = got.reading;
    check('positions: the record says which text was kept, and why', rec.path === 'positions' && rec.positions === 'chosen'
      && rec.tiers.text === 'check' && rec.same === true && rec.ms === 250 && rec.tilt.length === 1, JSON.stringify(rec));
    check('positions: without developer options it keeps no fragments, but the raw text rides along when the rebuilt lines win',
      rec.pages === undefined && rec.otherText === textOf(r) && rec.otherText.length < 2300);
    check('positions: the module reads the same working copy as expo-text-extractor',
      ph.calls.recognize.length === 1 && ph.calls.recognize[0] === ph.calls.extract[0]);
    const ph2 = phone([r]);
    const kept2 = await P.readPages(ph2.uris, ph2.deps({ positions: true, keepPositions: true }));
    const back = kept2.reading.pages.map((pg) => rebuildLines(pg.fragments, pg.width, pg.height).lines.join('\n')).join('\n');
    check('positions: with developer options, the stored fragments rebuild the kept text, and the other text rides along',
      back === kept2.text && kept2.reading.otherText === textOf(r) && JSON.stringify(kept2.reading).length < 20000,
      JSON.stringify(kept2.reading).length);
  }

  // Multi-page: each page rebuilt on its own, joined as today's pages are.
  {
    const r = vp('synth-01312-the-rusty-grill');
    const pages = twoPages(r);
    const ph = phone(pages);
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const on = await P.readPages(ph.uris, ph.deps({ positions: true }));
    check('positions: a two-page scan is read page by page and keeps the rebuilt lines',
      on.reading.path === 'positions' && on.text === pages.map(rebuiltOf).join('\n') && ph.calls.recognize.length === 2,
      JSON.stringify(on.reading));
    check('positions: and reads the right figures', okFigures(on.text, r.expected), JSON.stringify(C.parseReceipt(on.text)));
    check('positions: today\'s two-page text is still r61\'s', off === pages.map(textOf).join('\n'));
  }

  // Every way the module can fail leaves today's text, and never throws.
  const failures = [
    ['throws', () => { throw new Error('ERR_RECEIPT_OCR_IMAGE'); }, 'error'],
    ['rejects', () => Promise.reject(new Error('The image could not be read')), 'error'],
    ['never answers', () => new Promise(() => {}), 'timeout'],
    ['answers with nothing', () => Promise.resolve({ width: 1600, height: 2000, fragments: [] }), 'empty'],
    ['answers null', () => Promise.resolve(null), 'empty'],
    ['answers a shape it does not know', () => Promise.resolve({ width: 1600, height: 2000, fragments: [{ text: 'TOTAL', quad: [[0, 0], [1, 0]] }] }), 'unreadable'],
    ['answers without a size', () => Promise.resolve({ fragments: [{ text: 'TOTAL', quad: [[0, 0], [1, 0], [1, 1], [0, 1]] }] }), 'unreadable'],
  ];
  for (const [how, recognize, status] of failures) {
    const r = vp('synth-01312-the-rusty-grill');   // a receipt the rebuilt lines WOULD fix
    const ph = phone([r], recognize);
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    let got = null, threw = null;
    try { got = await P.readPages(ph.uris, ph.deps({ positions: true, timeoutMs: 30 })); } catch (e) { threw = e; }
    check(`positions: the module ${how}: today's text, recorded as ${status}, nothing thrown`,
      !threw && got.text === off && got.reading.path === 'text' && got.reading.positions === status,
      threw ? String(threw) : JSON.stringify(got.reading));
  }
  for (const [how, mod, status] of [['is not in this build', null, 'not in this build'],
    ['is a newer version', { version: 2, recognize: () => { throw new Error('asked'); } }, 'unknown module version']]) {
    const r = vp('synth-01312-the-rusty-grill');
    const ph = phone([r]);
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const got = await P.readPages(ph.uris, { ...ph.deps({ positions: true }), module: mod });
    check(`positions: the module ${how}: today's text, recorded as ${status}`,
      got.text === off && got.reading.positions === status && got.reading.ms === undefined, JSON.stringify(got.reading));
  }
  {
    // Page two of three fails: the whole receipt is read today's way, and
    // page three is not asked.
    const pages = [...twoPages(vp('synth-01312-the-rusty-grill')), vp('pos-toast-0005')];
    const ph = phone(pages, (u, n) => (n === 2 ? Promise.reject(new Error('page two')) : Promise.resolve({ ...pages[n - 1] })));
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const got = await P.readPages(ph.uris, ph.deps({ positions: true }));
    check('positions: one page failing means today\'s text for the whole receipt, and later pages are not asked',
      got.text === off && got.reading.positions === 'error' && got.reading.error === 'page two' && ph.calls.recognize.length === 2,
      JSON.stringify(got.reading));
  }
  {
    // A blank page is blank both ways: positions still read the rest.
    const r = vp('synth-01312-the-rusty-grill');
    const blank = { width: 1600, height: 900, fragments: [] };
    const ph = phone([r, blank]);
    const off = await r61(ph.uris, ph.resizeTo, ph.extractOnly);
    const got = await P.readPages(ph.uris, ph.deps({ positions: true }));
    check('positions: a blank page is not a failure: the rebuilt lines are still kept',
      off === textOf(r) + '\n' && got.reading.path === 'positions' && got.text === rebuiltOf(r) + '\n' && got.reading.same === true,
      JSON.stringify(got.reading));
    const ph2 = phone([r], () => Promise.resolve({ width: 1600, height: 900, fragments: [] }));
    const got2 = await P.readPages(ph2.uris, ph2.deps({ positions: true }));
    check('positions: but no fragments for a page that has text is a failure', got2.reading.positions === 'empty' && got2.text === textOf(r));
  }
  {
    // A failing extractor is a failed scan, as in r61, with the switch on or off.
    for (const on of [false, true]) {
      const ph = phone([vp('pos-toast-0005')]);
      let threw = false;
      try { await P.readPages(ph.uris, ph.deps({ positions: on, extract: () => Promise.reject(new Error('vision')) })); } catch { threw = true; }
      check(`positions: switch ${on ? 'on' : 'off'}, an expo-text-extractor failure still fails the scan, as in r61`, threw);
    }
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
