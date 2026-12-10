#!/usr/bin/env node
/*
 * Score the parser on the card-reader receipt shapes (synth-pos.js): Square,
 * Toast and Clover, per family and per trap.
 *
 *   node scripts/score-pos.js [--count 400] [--seed 7] [--verbose] [--update-baseline]
 *
 * Ratchets like score-synthetic.js: it fails only when a figure gets worse
 * than the committed pos-baseline.json, so a shape the parser does not yet
 * read is a number to improve, not a red build.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { generatePos } = require('./synth-pos.js');
const C = require('../src/lib/classifier.js');

const arg = (f, d) => { const i = process.argv.indexOf(f); return i === -1 ? d : process.argv[i + 1]; };
const has = (f) => process.argv.includes(f);
const COUNT = parseInt(arg('--count', '400'), 10);
const SEED = parseInt(arg('--seed', '7'), 10);
const BASELINE = path.join(__dirname, 'pos-baseline.json');

const near = (a, b) => a != null && b != null && Math.abs(a - b) < 0.005;
const stats = {};
const bump = (key, ok) => { stats[key] = stats[key] || { ok: 0, n: 0 }; stats[key].n++; if (ok) stats[key].ok++; };
const fails = [];

for (const rec of generatePos(SEED, COUNT)) {
  const p = C.parseReceipt(rec.text);
  const f = rec.axes.family;
  const traps = ['tipPaid', 'tipGuide', 'gratuity', 'rateInLabel', 'discount'].filter((k) => rec.axes[k]);
  for (const field of ['total', 'taxTotal', 'subtotal']) {
    const ok = near(p[field], rec.expected[field]);
    bump(`${f} ${field}`, ok);
    for (const t of traps) bump(`  ${f} ${t}: ${field}`, ok);
    if (!ok && fails.length < 400) fails.push(`${rec.name} ${field}: expected ${rec.expected[field]}, got ${p[field]} [${traps.join(' ')}]`);
  }
}

const pct = (s) => `${s.ok}/${s.n} (${(100 * s.ok / s.n).toFixed(1)}%)`;
const keys = Object.keys(stats).sort((a, b) => a.trim().localeCompare(b.trim()) || a.length - b.length);
console.log(`Card-reader shapes: ${COUNT} of each family, seed ${SEED}\n`);
for (const k of keys) if (!k.startsWith(' ')) console.log(`${k.padEnd(28)} ${pct(stats[k])}`);
console.log('\nBy trap');
for (const k of keys) if (k.startsWith(' ')) console.log(`${k.padEnd(36)} ${pct(stats[k])}`);
if (has('--verbose')) { console.log('\nFailures (first 40):'); fails.slice(0, 40).forEach((l) => console.log('  ' + l)); }

const rates = {};
for (const k of keys) rates[k.trim()] = stats[k].ok / stats[k].n;
if (has('--update-baseline')) {
  fs.writeFileSync(BASELINE, JSON.stringify({ seed: SEED, count: COUNT, rates }, null, 1) + '\n');
  console.log(`\nBaseline written: ${BASELINE}`);
  process.exit(0);
}
if (!fs.existsSync(BASELINE)) { console.log('\nNo baseline yet. Run with --update-baseline to record one.'); process.exit(0); }
const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
if (base.seed !== SEED || base.count !== COUNT) { console.log('\nBaseline is for another seed or count; not compared.'); process.exit(0); }
const worse = Object.keys(base.rates).filter((k) => (rates[k] ?? 0) < base.rates[k] - 1e-9);
if (worse.length) {
  console.log('\nWorse than the baseline:');
  worse.forEach((k) => console.log(`  ${k}: ${(100 * base.rates[k]).toFixed(1)}% -> ${(100 * (rates[k] ?? 0)).toFixed(1)}%`));
  process.exit(1);
}
console.log('\nNo regressions.');
