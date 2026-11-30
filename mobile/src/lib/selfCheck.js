/*
 * TaxTrail: does this receipt add up? (D-114)
 *
 * Reads only the OCR text and the figures about to be saved, and changes
 * nothing. It answers in one of three tiers:
 *
 *   ADDS_UP      the receipt's own figures prove the total (and the tax, if any)
 *   CHECK        the receipt CONTRADICTS a figure, or one is missing; it names
 *                which and why
 *   UNCONFIRMED  nothing proves it and nothing contradicts it
 *
 * Why tiers. Run over every parser version ever shipped, against the 40 real
 * receipts, all 50 money mistakes landed in CHECK, none in UNCONFIRMED and
 * none in ADDS_UP. On correct receipts the loud tier fired only where the
 * parser really had missed something (a refund's tax). So CHECK can be loud
 * and UNCONFIRMED can be quiet, and nobody is trained to ignore a warning.
 *
 * Evidence comes in two strengths:
 *   strong  arithmetic the receipt prints: subtotal + tax = total, cash minus
 *           change = total, subtotal + tax + a printed tip = total, and a
 *           tax rate times its base = the tax
 *   weak    the same figure printed twice, which a coupon can also do
 * A contradiction always beats weak evidence.
 *
 * The rate given in `opts.rate` must be INDEPENDENT of this receipt: remembered
 * for the city, or typed by the user. A rate derived from this receipt's own
 * tax and subtotal would prove itself, so the caller must not pass one.
 *
 * Prototype and the measurements: tools/ocr-bench/prototype/ and
 * docs/PARSER_ACCURACY_2026-11.md.
 */
'use strict';

var ADDS_UP = 'adds-up';
var CHECK = 'check';
var UNCONFIRMED = 'unconfirmed';

// Vision reads a decimal point as . , { } [ ] | and sometimes as a space.
var AMT = /\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)[.,{}\[\]|]\s?\d{2})(?!\d)/g;
var RATE = /(\d{1,2}(?:\.\d{1,4})?)\s?%/g;
// Lines that print figures which are not charges: a tip guide, savings.
var NOT_A_CHARGE = /suggest|%|\bif you\b|guide/i;
// Card and payment lines. "Method: EMV" is how Mamaya's card line reads, after
// OCR turned its tip label into Cyrillic (D-114 injection test).
var PAYMENT = /(visa|master|amex|discover|debit|credit|amount:|approved|purchase|charge|paid|tender|method|\bemv\b|\bchip\b|contactless)/i;
// Percentages on these lines are not tax rates.
var NOT_TAXY = /suggest|tip|gratuity|off\b|save|saving|discount|fee/i;
var TAX_LABEL = /^\W*(sales\s+|state\s+|total\s+)?(tax|get|hst|gst)\b(?!\s*(id|invoice|exempt|#))/i;
var MAX_RATE = 0.125;

function r2(x) { return Math.round(x * 100) / 100; }
function near(a, b) { return Math.abs(a - b) < 0.005; }
function money(v) { return '$' + Math.abs(v).toFixed(2); }

function amountsIn(text) {
  var out = [];
  text.split('\n').forEach(function (line, i) {
    var m;
    AMT.lastIndex = 0;
    while ((m = AMT.exec(line)) !== null) {
      var after = line.slice(m.index + m[0].length).replace(/^\s+/, '').charAt(0);
      if (after === '%') continue;
      var s = m[1].replace(/\s/g, '').replace(/[{}\[\]|]/, '.');
      if (/,\d{3}[.,]\d{2}$/.test(s)) s = s.replace(/,(?=\d{3})/g, '');
      s = s.replace(/,(\d{2})$/, '.$1');
      var v = parseFloat(s);
      if (isFinite(v)) out.push({ v: v, line: i, text: line });
    }
  });
  return out;
}

function ratesIn(text) {
  var out = [];
  var taxy = text.split('\n').filter(function (l) { return !NOT_TAXY.test(l); }).join('\n');
  var m;
  RATE.lastIndex = 0;
  while ((m = RATE.exec(taxy)) !== null) {
    var r = parseFloat(m[1]) / 100;
    if (r >= 0.0025 && r <= MAX_RATE) out.push(r);
  }
  return out;
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) ? n : null;
}

/**
 * @param text    the receipt's OCR text
 * @param values  { total, subtotal, taxTotal } as they will be saved (numbers,
 *                or numeric strings; a refund may be negative)
 * @param opts    { rate } a tax rate independent of this receipt, or nothing
 * @returns { tier, field, message, proofs }
 */
function selfCheck(text, values, opts) {
  text = text || '';
  values = values || {};
  var rate = opts && typeof opts.rate === 'number' && opts.rate > 0 ? opts.rate : null;
  var T = num(values.total), S = num(values.subtotal), X = num(values.taxTotal);
  if (S !== null) S = Math.abs(S);
  if (X !== null) X = Math.abs(X);
  if (X === 0) X = null;

  if (T === null || T === 0) {
    return { tier: CHECK, field: 'total', message: 'No total was read.', proofs: [] };
  }
  var absT = Math.abs(T);
  var am = amountsIn(text);
  function printed(v, keep) {
    return am.filter(function (a) { return near(a.v, v) && (!keep || keep(a)); }).length;
  }
  function charge(a) { return !NOT_A_CHARGE.test(a.text); }

  // ---------- the total
  var strong = [], weak = [], bad = [];
  if (S !== null && X !== null && near(r2(S + X), absT)) strong.push('subtotal and tax make the total');
  var lines = text.split('\n');
  /*
   * Cash only on a receipt that says cash. A card receipt prints "CHANGE 0.00"
   * too, and Costco's next line is its GET: 140.35 - 6.29 is exactly the
   * subtotal, so a loose rule proved the subtotal was the total. And a CHANGE
   * label is read across to the next line only when it carries no amount of
   * its own (a column layout); otherwise its own amount is the change.
   */
  var paidCash = /\bcash\b|\btend/i.test(text);
  for (var c = 0; paidCash && c < am.length; c++) {
    var ch = am[c];
    if (!(ch.v > 0)) continue;
    var above = lines[ch.line - 1] || '';
    var labelAbove = /change/i.test(above) && !/\d[.,]\s?\d{2}/.test(above);
    if (!/change/i.test(ch.text) && !labelAbove) continue;
    var closes = am.some(function (a) { return a.v > absT && near(r2(a.v - ch.v), absT); });
    if (closes) { strong.push('cash minus change is the total'); break; }
  }
  // Column layout: the labels print apart from their values, so look for the
  // total followed directly by cash and change, the way cashTenderTotal in
  // classifier.js proves it.
  if (paidCash && strong.indexOf('cash minus change is the total') < 0) {
    for (var k = 0; k + 2 < am.length; k++) {
      if (near(am[k].v, absT) && am[k + 1].v > absT && near(r2(am[k + 1].v - am[k + 2].v), absT)) {
        strong.push('cash minus change is the total');
        break;
      }
    }
  }
  if (S !== null && X !== null && absT > S + X + 0.005) {
    var gap = r2(absT - S - X);
    if (printed(gap, charge) && /\b(tip|gratuity|fee|service)\b/i.test(text)) {
      strong.push('subtotal, tax and the printed ' + money(gap) + ' make the total');
    }
  }
  // Charge lines only: a receipt printed in two copies repeats its tip guide.
  if (printed(absT, charge) >= 2) weak.push('the total is printed twice');

  if (S !== null && X !== null) {
    var sum = r2(S + X);
    if (!near(sum, absT) && absT < sum && printed(sum)) {
      bad.push({ field: 'total', message: 'Subtotal and tax make ' + money(sum) + '. The total reads ' + money(absT) + '.' });
    }
    if (near(absT, S) && printed(sum)) {
      bad.push({ field: 'total', message: 'The total reads the same as the subtotal, and the receipt prints ' + money(sum) + ' with tax.' });
    }
  }
  if (T > 0) {
    var payMax = 0;
    am.forEach(function (a) { if (PAYMENT.test(a.text) && charge(a) && a.v > payMax) payMax = a.v; });
    if (payMax > absT + 0.005) {
      bad.push({ field: 'total', overrides: true,
        message: 'A payment line shows ' + money(payMax) + '. The total reads ' + money(absT) + '.' });
    }
  }
  // A tip the receipt really charged, and the post-tip total it prints (D-042).
  var tipLabelled = /^\W*(\+\s*)?(tip|gratuity)\b(?!.*%)/im.test(text);
  if (S !== null && X !== null && near(r2(S + X), absT) && tipLabelled) {
    var tips = am.filter(function (a) { return a.v > 0 && a.v < absT && charge(a); });
    for (var g = 0; g < tips.length; g++) {
      var after = r2(absT + tips[g].v);
      if (printed(after, charge)) {
        bad.push({ field: 'total', overrides: true,
          message: 'The receipt prints a ' + money(tips[g].v) + ' tip and ' + money(after) + ' after it. The total reads ' + money(absT) + '.' });
        break;
      }
    }
  }

  var totalState;
  /*
   * A card charged more than the total, or a printed tip with the post-tip
   * figure, beats even subtotal + tax = total: on a restaurant slip that sum
   * IS the pre-tip total, and the tip is what it leaves out (D-042). Mamaya's
   * tip label OCR'd as Cyrillic, and only its card line ("18.29 | Method: EMV")
   * says that $16.00 was not the bill.
   */
  var tipBad = bad.filter(function (b) { return b.overrides; });
  if (tipBad.length) totalState = 'contradicted';
  else if (bad.length && !strong.length) totalState = 'contradicted';
  else if (strong.length) totalState = 'proved';
  else if (weak.length) totalState = 'weak';
  else totalState = 'unproved';

  // ---------- the tax
  var taxState = 'absent', taxBad = null, taxProof = null;
  if (X !== null) {
    taxState = 'unproved';
    var base = S !== null && S > 0 ? S : absT - X;
    if (base > 0 && X / base > MAX_RATE) {
      taxState = 'contradicted';
      taxBad = { field: 'tax', message: 'The tax reads ' + money(X) + ', which is ' + (100 * X / base).toFixed(1) + '% of the purchase. No US sales tax is that high.' };
    } else if (X > absT) {
      taxState = 'contradicted';
      taxBad = { field: 'tax', message: 'The tax reads more than the total.' };
    } else {
      if (S !== null && near(r2(S + X), absT)) taxProof = 'subtotal and tax make the total';
      var rates = ratesIn(text);
      if (rate) rates.push(rate);
      var bases = [S, r2(absT - X)].filter(function (b) { return b !== null && b > 0; });
      for (var r = 0; !taxProof && r < rates.length; r++) {
        for (var b = 0; b < bases.length; b++) {
          if (Math.abs(bases[b] * rates[r] - X) <= 0.011) { taxProof = 'the tax matches the rate'; break; }
        }
      }
      if (taxProof) taxState = 'proved';
      else if (printed(X, charge) >= 2) taxState = 'weak';
    }
  } else if (lines.some(function (l) { return TAX_LABEL.test(l); })
      && !lines.some(function (l) { return TAX_LABEL.test(l) && /\b0[.,]00\b/.test(l); })) {
    // A receipt that prints "TAX 0.00" charged none, and that is not a miss.
    taxState = 'suspect';
    taxBad = { field: 'tax', message: 'The receipt has a tax line, and no tax was read.' };
  }

  // ---------- the verdict
  if (totalState === 'contradicted') {
    var first = tipBad.length ? tipBad[0] : bad[0];
    return { tier: CHECK, field: 'total', message: first.message, proofs: strong };
  }
  if (taxBad) return { tier: CHECK, field: 'tax', message: taxBad.message, proofs: strong };

  var totalOk = totalState === 'proved' || totalState === 'weak';
  var taxOk = taxState === 'proved' || taxState === 'weak' || taxState === 'absent';
  if (totalOk && taxOk) {
    var how = strong.length ? strong[0] : (taxProof || weak[0]);
    var word = strong.length ? 'Adds up: ' : 'Matches the receipt: ';
    return { tier: ADDS_UP, field: null, message: word + how + '.', proofs: strong.concat(weak) };
  }
  var msg = totalOk
    ? 'The total checks out. The tax could not be confirmed from the receipt.'
    : 'Not confirmed by the receipt\'s own figures.';
  return { tier: UNCONFIRMED, field: null, message: msg, proofs: strong.concat(weak) };
}

module.exports = {
  selfCheck: selfCheck,
  ADDS_UP: ADDS_UP,
  CHECK: CHECK,
  UNCONFIRMED: UNCONFIRMED,
  // Exported for the tests.
  amountsIn: amountsIn,
};
