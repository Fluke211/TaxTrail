#!/usr/bin/env node
// Would the self-check have caught the money mistakes we actually shipped?
//
// Runs every shipped parser version (from git history) over today's real
// corpus, whose .expected.json files are ground truth, and sorts each money
// mistake into "caught" (the self-check asked) or "silent" (it would have been
// saved without a word).
//
// Caveat, stated where the number is: the self-check was written while
// looking at these same 40 receipts. The number is optimistic until it meets
// receipts it has never seen, which is what the OCR bench is for.
//
//   node tools/ocr-bench/prototype/retro.js [-v] [--strict]
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { selfCheck } = require('./selfcheck');

const REPO = path.join(__dirname, '..', '..', '..');
const CORPUS = path.join(REPO, 'mobile', '__tests__', 'corpus');
const versions = [
  ['21ac5c7', 'r26 (before real receipts)'], ['3b07316', 'r35'], ['11e8d1c', 'r38'], ['5c223d4', 'r39'],
  ['bc8d31b', 'r40'], ['5322aac', 'r42'], ['5439ad7', 'r45'], ['753db63', 'r50'], ['HEAD', 'this checkout'],
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-'));
const verbose = process.argv.includes('-v');
const POLICY = process.argv.includes('--strict') ? 'strict' : 'lenient';
const near = (a, b) => (a == null && b == null) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.005);
const files = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.txt')).sort();

console.log(`policy: ${POLICY}\n`);
const all = { caught: 0, silent: 0, verified: 0, asked: 0 };
for (const [sha, label] of versions) {
  const file = path.join(tmp, `classifier-${sha}.js`);
  fs.writeFileSync(file, execFileSync('git', ['-C', REPO, 'show', `${sha}:mobile/src/lib/classifier.js`]));
  const C = require(file);
  const t = { caught: 0, silent: 0, verified: 0, asked: 0 };
  const notes = [];
  for (const f of files) {
    const name = f.replace(/\.txt$/, '');
    const exp = path.join(CORPUS, `${name}.expected.json`);
    if (!fs.existsSync(exp)) continue;
    const want = JSON.parse(fs.readFileSync(exp, 'utf8'));
    const text = fs.readFileSync(path.join(CORPUS, f), 'utf8');
    let p;
    try { p = C.parseReceipt(text); } catch (e) { p = { total: null }; }
    const wrong = !near(p.total, want.total) || ('taxTotal' in want && !near(p.taxTotal, want.taxTotal));
    const sc = selfCheck(text, p);
    const asked = sc[POLICY] !== 'verified';
    if (wrong && asked) t.caught++;
    else if (wrong) { t.silent++; notes.push(`   SILENT ${name}: total ${p.total} tax ${p.taxTotal}, want ${want.total} / ${want.taxTotal}`); }
    else if (asked) t.asked++;
    else t.verified++;
    if (verbose && wrong && asked) notes.push(`   caught ${name}: total ${p.total} tax ${p.taxTotal}, want ${want.total} / ${want.taxTotal} · ${sc.why.join('; ')}`);
  }
  for (const k of Object.keys(all)) all[k] += t[k];
  console.log(`${label.padEnd(28)} money wrong ${String(t.caught + t.silent).padStart(2)}  caught ${String(t.caught).padStart(2)}  silent ${t.silent}` +
    `   | right ${t.verified + t.asked}: verified ${t.verified}, asked ${t.asked}`);
  if (verbose || notes.some((n) => n.includes('SILENT'))) notes.forEach((n) => console.log(n));
}
console.log(`\nall versions: caught ${all.caught}, silent ${all.silent}, right and verified ${all.verified}, right but asked ${all.asked}`);
fs.rmSync(tmp, { recursive: true, force: true });
