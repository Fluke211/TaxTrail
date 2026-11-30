/*
 * Which printed line holds a store's total, learned from the user's own
 * corrections (D-114, step 4).
 *
 * A Costco receipt's total is the AMOUNT line; a Safeway receipt's is the card
 * line; a cash register's is cash minus change. When the parser misses one and
 * the user corrects it, this remembers which kind of line the right figure was
 * on, for that store, and offers that line next time.
 *
 * Two rules keep it from learning the wrong thing or doing harm:
 *
 *   LEARN only from a correction that the receipt itself vouches for: the
 *   corrected total must read "adds up", or must clear a "check this" that the
 *   parser's figure raised. Someone saving only the business share of a bill
 *   is making a deliberate edit, not correcting the parser, and that edit will
 *   not add up, so it is never learned as "the total is on this line".
 *
 *   OFFER, never impose. What it recalls is one more reading in readings.js,
 *   and a reading only replaces the parser's when it proves itself strictly
 *   better. A store memory can never make a receipt worse than the parser did.
 *
 * Keyed by the same store fingerprint as the merchant-name memory, so a store
 * the app already knows by name is the same store here. Plain JS and free of
 * storage, like merchantMemory.js; memory.ts is the AsyncStorage wrapper.
 */
'use strict';

var M = require('./merchantMemory.js');
var SC = require('./selfCheck.js');
var R = require('./readings.js');

var MAX_ENTRIES = 200;
var CARD = /visa|master\s*card|mastercard|amex|american express|discover|debit|credit|\bcard\b|\bemv\b|method|approved|amount\s*:/i;
var NOT_CARD = /\bcash\b|\bchange\b|\btend|cash\s*back|balance|remaining|\bbal\b|auth/i;
var GUIDE = /suggest|guide|based on|percentages|\(\s*tip\b|%\s*[:=(]/i;

function near(a, b) { return Math.abs(a - b) < 0.005; }
function letters(line) {
  return String(line || '').toLowerCase().replace(/[^a-z]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/*
 * The ways a receipt can say which figure is its total. Each is a pure
 * function of the text, so what was learned on one receipt can be asked of
 * the next one from the same store.
 */
var STRATEGIES = {
  // The first figure on a line whose words are exactly these.
  label: function (am, arg) {
    for (var i = 0; i < am.length; i++) if (am[i].labelled && letters(am[i].text) === arg && !am[i].negative) return am[i].v;
    return null;
  },
  // The largest figure on a card line.
  'card-max': function (am) {
    var best = null;
    am.forEach(function (a) {
      if (a.labelled && CARD.test(a.text) && !NOT_CARD.test(a.text) && !GUIDE.test(a.text) && !a.negative && (best === null || a.v > best)) best = a.v;
    });
    return best;
  },
  // The largest figure printed more than once.
  'repeated-max': function (am) {
    var seen = {}, best = null;
    am.forEach(function (a) {
      if (GUIDE.test(a.text) || a.negative) return;
      var k = a.v.toFixed(2);
      seen[k] = (seen[k] || 0) + 1;
      if (seen[k] >= 2 && (best === null || a.v > best)) best = a.v;
    });
    return best;
  },
};

/** Every strategy that finds `total` on this receipt, most specific first. */
function cuesFor(text, total) {
  var am = SC.amountsIn(text);
  var absT = Math.abs(total);
  var cues = [];
  var labels = {};
  am.forEach(function (a) {
    if (!a.labelled || !near(a.v, absT) || GUIDE.test(a.text)) return;
    var arg = letters(a.text);
    if (arg.length < 3 || labels[arg]) return;
    labels[arg] = true;
    // Recall reads the FIRST line with these words; learn only what it will read.
    var first = STRATEGIES.label(am, arg);
    if (first !== null && near(first, absT)) cues.push({ kind: 'label', arg: arg });
  });
  ['card-max', 'repeated-max'].forEach(function (k) {
    var v = STRATEGIES[k](am);
    if (v !== null && near(v, absT)) cues.push({ kind: k });
  });
  return cues;
}

/** What a store's cues find on this receipt, first that answers. */
function recallTotal(cues, text) {
  var am = SC.amountsIn(text);
  for (var i = 0; i < (cues || []).length; i++) {
    var c = cues[i];
    var fn = STRATEGIES[c.kind];
    if (!fn) continue;
    var v = fn(am, c.arg);
    if (v !== null && v > 0) return { total: v, cue: c };
  }
  return null;
}

var RANK = { 'adds-up': 2, unconfirmed: 1, check: 0 };

/*
 * Should this save teach the store's memory? Only when the user changed the
 * total, the new one is printed on the receipt, and the receipt vouches for
 * the change: it adds up, or it clears a contradiction the parser's figure
 * raised.
 */
function worthLearning(text, parsedTotal, saved, opts) {
  // A refund is never learned (offerTotal never touches one either).
  if (saved.total === null || saved.total === undefined || !(saved.total > 0)) return false;
  if (parsedTotal !== null && parsedTotal !== undefined && near(Math.abs(parsedTotal), Math.abs(saved.total))) return false;
  var after = SC.selfCheck(text, saved, opts);
  if (after.tier === 'adds-up') return true;
  if (after.tier !== 'unconfirmed' || parsedTotal === null || parsedTotal === undefined) return false;
  var before = SC.selfCheck(text, { total: parsedTotal, subtotal: saved.subtotal, taxTotal: saved.taxTotal }, opts);
  // A blank tax field is the user's edit, and the old total judged with it
  // is disputed about the TAX ("a tax line, and no tax was read"): clearing
  // that is not evidence the new total is right (a business share is not).
  if (before.field !== 'total' && (saved.taxTotal === null || saved.taxTotal === undefined || saved.taxTotal === '')) return false;
  return RANK[before.tier] < RANK[after.tier];
}

/** Entries after learning this receipt's cues, or null if there is nothing to learn. */
function learn(entries, text, total) {
  var cues = cuesFor(text, total);
  if (!cues.length) return null;
  var fp = M.fingerprint(text);
  if (fp.length < 2) return null;
  var list = (entries || []).slice();
  var i = M.bestIndex(list, fp);
  var entry = { fp: fp, cues: cues };
  if (i >= 0) list.splice(i, 1);
  list.unshift(entry);
  if (list.length > MAX_ENTRIES) list.length = MAX_ENTRIES;
  return list;
}

/** The store's cues for this receipt, or null. */
function cuesForStore(entries, text) {
  var i = M.bestIndex(entries || [], M.fingerprint(text));
  return i >= 0 ? entries[i].cues : null;
}

/*
 * The total to offer on a fresh scan: the parser's, unless the receipt
 * contradicts it ("check this") and the line this store's memory points at
 * gives a figure the receipt does not contradict. readings.pick makes that
 * call, so the memory can only ever replace a figure the receipt itself
 * already disputes (D-115), and never a refund, which is not learned.
 *
 * @param parsed  the parser's figures: { total, subtotal, taxTotal }
 * @param cues    this store's cues (cuesForStore), or null
 * @param opts    { rate } for selfCheck, independent of this receipt
 * @returns       { total, fromStore }
 */
function offerTotal(text, parsed, cues, opts) {
  var p = parsed ? parsed.total : null;
  var keep = { total: p === undefined ? null : p, fromStore: false };
  if (!cues || !cues.length) return keep;
  if ((p !== null && p !== undefined && p < 0) || (parsed.taxTotal !== null && parsed.taxTotal !== undefined && parsed.taxTotal < 0)) return keep;
  var recalled = recallTotal(cues, text);
  if (!recalled || (p !== null && p !== undefined && near(recalled.total, p))) return keep;
  var base = { text: text, subtotal: parsed.subtotal, taxTotal: parsed.taxTotal };
  var win = R.pick([
    { source: 'parser', text: base.text, total: keep.total, subtotal: base.subtotal, taxTotal: base.taxTotal },
    { source: 'store', text: base.text, total: recalled.total, subtotal: base.subtotal, taxTotal: base.taxTotal },
  ], opts);
  if (!win || win.reading.source !== 'store' || win.verdict.tier === SC.CHECK) return keep;
  /*
   * When two printed figures disagree, the larger is never contradicted (a
   * tip could explain it), so "not check" is no evidence for it. A parser
   * figure the receipt's own arithmetic proves (subtotal + tax, the tender
   * lines) gives way only to a remembered figure that is proved as well.
   */
  if (p !== null && p !== undefined && win.verdict.tier !== SC.ADDS_UP) {
    /*
     * And the remembered figure must be printed on two lines at least. A
     * one-digit misread of the remembered line ("AMOUNT $372.37" for 172.37)
     * is printed once, and on a receipt where the parser was ALSO wrong it
     * would replace one wrong total with another and take the warning away.
     * Measured on 3,041 single-digit misreads: 12 such cases to none, for 12
     * of 50 fixes; over the corpus pairs, 637 fixes of 653 kept (D-117).
     */
    var times = SC.amountsIn(text).filter(function (a) { return !a.negative && near(Math.abs(a.v), recalled.total); }).length;
    if (times < 2) return keep;
    var pv = SC.selfCheck(text, { total: p, subtotal: parsed.subtotal, taxTotal: parsed.taxTotal }, opts);
    if (pv.proofs && pv.proofs.length) return keep;
    // "A tax line, and no tax was read" disputes the TAX. When it depends on
    // the total at all, it fires because the total IS subtotal plus a
    // tax-sized figure, which is evidence for the parser's total, not against.
    var X = parsed.taxTotal;
    if (pv.field === 'tax' && (X === null || X === undefined || X === 0)) return keep;
  }
  return { total: recalled.total, fromStore: true };
}

module.exports = {
  offerTotal: offerTotal,
  cuesFor: cuesFor,
  recallTotal: recallTotal,
  worthLearning: worthLearning,
  learn: learn,
  cuesForStore: cuesForStore,
  MAX_ENTRIES: MAX_ENTRIES,
};
