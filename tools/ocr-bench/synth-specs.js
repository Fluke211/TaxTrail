#!/usr/bin/env node
/*
 * Receipts for the OCR bench to DRAW (D-114, step 3).
 *
 * The synthetic generator (mobile/scripts/synth-corpus.js) writes receipts as
 * text, with OCR noise imitated by hand. Here the same receipts are generated
 * clean, their padded lines split back into a label and a price, and handed to
 * draw-and-read.swift, which draws them and reads them with real Apple Vision.
 * So the noise is Vision's own, which is what D-041 said a text generator
 * could not supply, and the ground truth is still exact.
 *
 *   node tools/ocr-bench/synth-specs.js <count> <seed> > out/specs.json
 */
'use strict';
const path = require('path');
const G = require(path.join(__dirname, '..', '..', 'mobile', 'scripts', 'synth-corpus.js'));

const count = parseInt(process.argv[2] || '300', 10);
const seed = parseInt(process.argv[3] || '20261130', 10);
const r = G.rng(seed);
const receipts = [];
for (let i = 0; receipts.length < count; i++) {
  const rec = G.makeReceipt(r, i);
  // The drawing supplies its own noise; the text generator's imitation of it
  // would be noise on noise.
  if (rec.axes.noise !== 'none' || rec.axes.spacedCents || rec.axes.glyphLabel) continue;
  const rows = rec.text.split('\n').map((line) => {
    const m = line.match(/^(.*?\S)\s{2,}(\S.*)$/);
    return m ? [m[1], m[2]] : [line, ''];
  });
  receipts.push({ name: rec.name, rows, expected: rec.expected, axes: rec.axes });
}
process.stdout.write(JSON.stringify({ seed, receipts }));
