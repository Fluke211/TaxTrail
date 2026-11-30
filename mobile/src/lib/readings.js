/*
 * Several readings of one receipt compete, and the receipt's own arithmetic
 * picks the winner (D-114).
 *
 * A reading is a candidate set of figures from one source: the parser on the
 * text Vision hands over today, the parser on lines rebuilt from positions,
 * the line a store's memory points at, or the marks Apple's on-device model
 * chose. Each is judged by selfCheck.js against its own text.
 *
 * The rule is as conservative as the screen (D-115). A newer reading replaces
 * the first one (the parser on today's text, which is what every receipt got
 * before this) ONLY when the receipt contradicts the parser's figure and does
 * not contradict the newer one. "Adds up" is never a reason to switch: the
 * second review showed a self-consistent WRONG reading can look better than a
 * correct one the receipt simply cannot confirm. Among readings that clear
 * the contradiction, the more trusted (earlier) one wins.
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
  var judged = [];
  (readings || []).forEach(function (r, i) {
    if (!r || r.total === null || r.total === undefined) return;
    var verdict = SC.selfCheck(r.text || '', {
      total: r.total, subtotal: r.subtotal, taxTotal: r.taxTotal,
    }, opts);
    judged.push({ reading: r, verdict: verdict, index: i });
  });
  if (!judged.length) return null;
  var first = judged[0];
  if (first.verdict.tier !== 'check') return first;
  for (var k = 1; k < judged.length; k++) {
    if (judged[k].verdict.tier !== 'check') return judged[k];
  }
  return first;
}

module.exports = { pick: pick, RANK: RANK };
