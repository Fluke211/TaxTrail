/*
 * The accuracy plan (D-114): lines rebuilt from Vision's positions, readings
 * that compete, and a store's memory of which line holds its total. The store
 * memory is wired into the scan and edit screens from js r57; the rest is
 * not yet. These pin what each was measured to do.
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
  check('the corpus links receipts from the same store', pairs >= 100, pairs);
  check('the memory never changes a right total', rightChanged === 0, rightChanged);
  check('it never turns a wrong total into another wrong one', harmed === 0, harmed);
  check('it never fills a missing total wrongly', filledWrong === 0, filledWrong);
  check('and it does fix most misread totals', fixed >= 600, fixed);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
