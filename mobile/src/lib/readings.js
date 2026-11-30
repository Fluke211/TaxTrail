/*
 * Several readings of one receipt compete, and the receipt's own arithmetic
 * picks the winner (D-114).
 *
 * A reading is a candidate set of figures from one source: the parser on the
 * text Vision hands over today, the parser on lines rebuilt from positions,
 * the line a store's memory points at, or the marks Apple's on-device model
 * chose. Each is judged by selfCheck.js against its own text.
 *
 * The rule is deliberately conservative. A reading replaces the first one (the
 * parser on today's text, which is what every receipt got before this) only
 * when it is STRICTLY better: "adds up" beats "not confirmed" beats "check
 * this". On a tie the earlier, more trusted reading stays. So a receipt the
 * parser already proves can never be changed by a newer source, and a newer
 * source can only win by proving itself where the old reading could not.
 */
'use strict';

var SC = require('./selfCheck.js');

var RANK = { 'adds-up': 2, unconfirmed: 1, check: 0 };

/**
 * @param readings  [{ source, text, total, subtotal, taxTotal, ... }], most
 *                  trusted first. Nulls are skipped (a source with no answer).
 * @param opts      { rate } passed to selfCheck: independent of the receipt
 * @returns         { reading, verdict, index } for the winner, or null
 */
function pick(readings, opts) {
  var best = null;
  (readings || []).forEach(function (r, i) {
    if (!r || r.total === null || r.total === undefined) return;
    var verdict = SC.selfCheck(r.text || '', {
      total: r.total, subtotal: r.subtotal, taxTotal: r.taxTotal,
    }, opts);
    var rank = RANK[verdict.tier];
    if (!best || rank > best.rank) best = { reading: r, verdict: verdict, index: i, rank: rank };
  });
  if (!best) return null;
  return { reading: best.reading, verdict: best.verdict, index: best.index };
}

module.exports = { pick: pick, RANK: RANK };
