/*
 * The accuracy plan's groundwork for js r56 (D-114): lines rebuilt from
 * Vision's positions, readings that compete, and a store's memory of which
 * line holds its total. None of it is wired into a screen yet; these pin what
 * each was measured to do before it is.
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
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
