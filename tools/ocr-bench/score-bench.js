#!/usr/bin/env node
/*
 * Score the parser and the self-check on receipts Apple Vision really read
 * (D-114, step 3).
 *
 * For every drawn receipt: the parser on the text the app hands it today
 * (Vision's fragment order), the parser on lines rebuilt from positions, and
 * what the self-check would show the user. The number that matters most is
 * the last line: wrong figures that would be saved with no warning.
 *
 *   node tools/ocr-bench/score-bench.js out/specs.json out/read.json
 */
'use strict';
const fs = require('fs');
const path = require('path');
const M = path.join(__dirname, '..', '..', 'mobile', 'src', 'lib');
const C = require(path.join(M, 'classifier.js'));
const SC = require(path.join(M, 'selfCheck.js'));
const { rebuildLines } = require(path.join(M, 'layout.js'));

const specs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).receipts;
const read = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).results;
const byName = new Map(specs.map((s) => [s.name, s]));
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;

const tally = {
  n: 0,
  today: { total: 0, tax: 0, subtotal: 0, taxN: 0, subN: 0, split: 0, splitN: 0 },
  rows: { total: 0, tax: 0, subtotal: 0, taxN: 0, subN: 0, split: 0, splitN: 0 },
  shown: { wrongWarned: 0, wrongSilent: 0, rightWarned: 0, rightQuiet: 0 },
  addsUpWrong: 0, addsUpRight: 0,
};
const silent = [], falseAlarms = [], addsUpLeaks = [];

function score(text, want, t, split) {
  const p = C.parseReceipt(text);
  if (near(p.total, want.total)) t.total++;
  if (want.taxTotal !== undefined) {
    if (split) { t.splitN++; if (near(p.taxTotal, want.taxTotal)) t.split++; }
    else { t.taxN++; if (near(p.taxTotal, want.taxTotal)) t.tax++; }
  }
  if (want.subtotal !== undefined) { t.subN++; if (near(p.subtotal, want.subtotal)) t.subtotal++; }
  return p;
}

for (const r of read) {
  const spec = byName.get(r.name);
  if (!spec) continue;
  tally.n++;
  const want = { ...spec.expected };
  /*
   * The generator states no single tax when it prints state and county tax on
   * separate lines. For SCORING, their sum is the tax: a parser that reads the
   * tip as the tax there is wrong, and the self-check that says so is right
   * (the first run counted exactly that as a false alarm, twice).
   */
  if (want.taxTotal === undefined && spec.axes.splitTax) {
    const parts = spec.rows.filter(([l]) => /^(STATE|COUNTY) TAX$/.test(l)).map(([, v]) => parseFloat(v.replace(/,/g, '')));
    if (parts.length === 2) want.taxTotal = Math.round((parts[0] + parts[1]) * 100) / 100;
  }
  const todayText = r.fragments.map((f) => f.text).join('\n');
  const rowsText = rebuildLines(r.fragments, r.width, r.height).lines.join('\n');
  const p = score(todayText, want, tally.today, spec.axes.splitTax);
  score(rowsText, want, tally.rows, spec.axes.splitTax);

  // What the app would show for the parser's figures on today's text.
  const verdict = SC.selfCheck(todayText, { total: p.total, subtotal: p.subtotal, taxTotal: p.taxTotal });
  const wrong = !near(p.total, want.total) || (want.taxTotal !== undefined && !near(p.taxTotal, want.taxTotal));
  const warned = verdict.tier === 'check';
  if (wrong && warned) tally.shown.wrongWarned++;
  else if (wrong) { tally.shown.wrongSilent++; silent.push(`${r.name}: read ${p.total}/${p.taxTotal}, true ${want.total}/${want.taxTotal}`); }
  else if (warned) { tally.shown.rightWarned++; falseAlarms.push(`${r.name}: ${verdict.message}`); }
  else tally.shown.rightQuiet++;
  if (verdict.tier === 'adds-up') {
    if (wrong) { tally.addsUpWrong++; addsUpLeaks.push(`${r.name}: read ${p.total}/${p.taxTotal}, true ${want.total}/${want.taxTotal}: ${verdict.message}`); }
    else tally.addsUpRight++;
  }
}

const pct = (a, b) => (b ? `${a}/${b} (${(100 * a / b).toFixed(1)}%)` : 'n/a');
console.log(`Drawn receipts read by Apple Vision: ${tally.n}\n`);
console.log('Parser right                  today\'s text           rebuilt lines');
for (const [k, label, den] of [['total', 'total', 'n'], ['tax', 'tax, one tax line', 'taxN'],
  ['split', 'tax, state + county (sum)', 'splitN'], ['subtotal', 'subtotal', 'subN']]) {
  const d1 = den === 'n' ? tally.n : tally.today[den];
  const d2 = den === 'n' ? tally.n : tally.rows[den];
  console.log(`  ${label.padEnd(26)}  ${pct(tally.today[k], d1).padEnd(22)} ${pct(tally.rows[k], d2)}`);
}
console.log('\nWhat the user would see (parser on today\'s text)');
console.log(`  wrong figure, warned          ${tally.shown.wrongWarned}`);
console.log(`  wrong figure, NO warning      ${tally.shown.wrongSilent}`);
console.log(`  right figure, false alarm     ${tally.shown.rightWarned}`);
console.log(`  right figure, quiet           ${tally.shown.rightQuiet}`);
console.log(`\nInternal "adds up" (not shown): ${tally.addsUpRight} right, ${tally.addsUpWrong} WRONG`);
const show = (title, list) => { if (list.length) { console.log(`\n${title} (${list.length}, first 15):`); list.slice(0, 15).forEach((l) => console.log('  ' + l)); } };
show('Wrong with no warning', silent);
show('False alarms', falseAlarms);
show('"Adds up" on a wrong figure', addsUpLeaks);
