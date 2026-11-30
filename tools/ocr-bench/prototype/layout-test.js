#!/usr/bin/env node
// What the parser gets right from the text the app hands it today (Vision's
// fragment order), against the same fragments with printed lines rebuilt
// from their positions. Over every image the OCR bench read.
//
//   node tools/ocr-bench/prototype/layout-test.js [-v]
'use strict';
const fs = require('fs');
const path = require('path');
const { rebuildLines } = require('./layout');
const { selfCheck } = require('./selfcheck');
const C = require('../../../mobile/src/lib/classifier.js');

const FIX = path.join(__dirname, '..', 'fixtures');
const truth = {
  'cafe-tip': { total: 4.99, taxTotal: 0.19, subtotal: 4.0, date: '2026-09-22' },
  warehouse: { total: 100.04, taxTotal: 4.5, subtotal: 95.54, date: '2026-09-16' },
  hardware: { total: 55.87, taxTotal: 2.51, subtotal: 53.36, date: '2026-06-13' },
};
// The drawn label|price rows, read from the probe's own receipt specs.
const swift = fs.readFileSync(path.join(__dirname, '..', 'vision-probe.swift'), 'utf8');
const pairs = {};
for (const m of swift.matchAll(/\("([a-z-]+)", """\n([\s\S]*?)"""\)/g)) {
  pairs[m[1]] = m[2].split('\n').filter((l) => /\|./.test(l) && !l.startsWith('^')).map((l) => l.split('|'));
}
const squash = (s) => s.replace(/\s+/g, '').toLowerCase();
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;

const t = { paired: 0, pairs: 0, today: 0, rows: 0, fields: 0, vToday: 0, vRows: 0, n: 0 };
for (const f of fs.readdirSync(FIX).filter((f) => f.endsWith('.json')).sort()) {
  const name = f.replace('.json', '');
  const receipt = Object.keys(truth).find((k) => name.startsWith(k));
  const { width, height, fragments } = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
  const todayText = fragments.map((x) => x.text).join('\n');
  const { lines, tilt } = rebuildLines(fragments, width, height);
  const rowText = lines.join('\n');

  let paired = 0;
  for (const [L, R] of pairs[receipt]) {
    if (lines.some((ln) => squash(ln).includes(squash(R)) && squash(ln).startsWith(squash(L).slice(0, 4)))) paired++;
  }
  const score = (text) => {
    const p = C.parseReceipt(text);
    const want = truth[receipt];
    const miss = ['total', 'taxTotal', 'subtotal', 'date']
      .filter((k) => !(k === 'date' ? p[k] === want[k] : near(p[k], want[k])))
      .map((k) => `${k}=${p[k]}`);
    return { ok: 4 - miss.length, miss: miss.join(' '), verified: selfCheck(text, p).status === 'verified' };
  };
  const a = score(todayText), b = score(rowText);
  t.paired += paired; t.pairs += pairs[receipt].length; t.today += a.ok; t.rows += b.ok; t.fields += 4;
  t.vToday += a.verified; t.vRows += b.verified; t.n += 1;
  console.log(`${name.padEnd(26)} tilt ${tilt.toFixed(1).padStart(4)}  rows ${paired}/${pairs[receipt].length}` +
    `  today ${a.ok}/4 ${a.miss.padEnd(9)}  rebuilt ${b.ok}/4 ${b.miss}`);
  if (process.argv.includes('-v')) console.log(lines.map((l) => '      ' + l).join('\n'));
}
console.log(`\nlabel|price rows rebuilt          ${t.paired}/${t.pairs}`);
console.log(`money and date fields right       today ${t.today}/${t.fields}   rebuilt rows ${t.rows}/${t.fields}`);
console.log(`self-check verifies without asking today ${t.vToday}/${t.n}   rebuilt rows ${t.vRows}/${t.n}`);
