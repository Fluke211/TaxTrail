/*
 * TaxTrail: does this receipt add up? (D-114, D-115)
 *
 * Reads only the OCR text and the figures about to be saved, and changes
 * nothing. It answers in one of three tiers:
 *
 *   ADDS_UP      the receipt's own figures prove the total (and the tax, if any)
 *   CHECK        the receipt CONTRADICTS a figure, or one is missing; it names
 *                which and why
 *   UNCONFIRMED  nothing proves it and nothing contradicts it
 *
 * THE CARDINAL RULE: a wrong total must never read ADDS_UP. That is a silent
 * error on a tax record, the app vouching for a wrong number. Everything below
 * is shaped by that, and by the independent review that broke the first
 * version (D-115): a cash sale's change looked like a printed tip, a debit
 * cash-back looked like a payment above the total, a figure printed twice on
 * two copies of a slip looked like proof, and a sign flipped by the Refund
 * switch was never questioned.
 *
 * Evidence:
 *   strong   arithmetic the receipt prints: subtotal + tax = total; tendered
 *            minus change (or cash back) = total; subtotal + tax + a tip the
 *            receipt labels = total
 *   weak     the total on two different total or card lines
 *   tax      subtotal + tax = total, or a rate times its base = the tax
 * A rate times the SUBTOTAL says nothing about the total, so only a rate
 * times (total - tax) can lift weak total evidence to ADDS_UP.
 *
 * The rate in `opts.rate` must be independent of this receipt: remembered for
 * the city, or typed by the user. Rates the app derived itself were learned
 * before r50 (D-109) and some are still in memory; they are the raw quotient
 * of a receipt's tax and subtotal, so a rate is only used here when it has the
 * shape of a printed one, at most four decimal places of a percent.
 *
 * Prototype and measurements: tools/ocr-bench/prototype/ and
 * docs/PARSER_ACCURACY_2026-11.md.
 */
'use strict';

var ADDS_UP = 'adds-up';
var CHECK = 'check';
var UNCONFIRMED = 'unconfirmed';

/*
 * Money. Vision reads a decimal point as . , { } [ ] | and sometimes puts a
 * space after it ("1. 49"). The lookahead refuses a match that runs on into
 * more digits ("QTY 2|12.99" is not 2.12). A bare ".99" or "$.99" is 0.99, but
 * only with a real decimal point: a stray "| 12" or ", 12" is not money. A
 * space ALONE ("22 06") is not read as a decimal point; it is too often two
 * numbers.
 */
var AMT = /(-\s?)?\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)[.,{}\[\]|]\s?\d{2}|\.\d{2})(?![.,]?\d)(\s?-)?/g;
var RATE = /(\d{1,2}(?:\.\d{1,4})?)\s?%/g;

// A suggested-tip guide, or a sentence about one: never a charge.
var GUIDE = /suggest|guide|based on|percentages|\(\s*tip\b|%\s*[:=(]|\bif you\b/i;
var CASHY = /\bcash\b|\bchange\b|\btend|\bpaid\b/i;
var CASH_BACK = /cash\s*back/i;
var CARD = /visa|master\s*card|mastercard|amex|american express|discover|debit|credit|\bcard\b|\bemv\b|\bchip\b|contactless|method|approved|amount\s*:/i;
// Card lines that do not report the charge: a gift card's remaining balance,
// a fuel pump's pre-authorisation.
var NOT_A_CHARGE_LINE = /balance|remaining|\bbal\b|auth|pre-?pay|hold/i;
var TOTALISH = /\b(total|balance|amount|due)\b/i;
var SUBTOTALISH = /sub\s*-?\s*total|\btax\b/i;
// A label that says a tip was charged: "Tip", "+ Tip:", "Gratuity 20.00",
// "Service Charge 20% 20.00". Not "Tip: ____" (blank, handwritten) and not a
// sentence about tips.
var TIP_LINE = /^\W*(\+\s*)?(tip|gratuity|service\s*charge|svc\s*chg|srv\s*fee|service\s*fee)\b[^A-Za-z_]*$/i;
// Lodging and car rentals tax above any sales tax. Their own wording only:
// a bar called the Tap Room is not a hotel (coin-op, D-115).
var LODGING = /occupancy|lodging|hotel|motel|resort|folio|room\s*(charge|tax|rate)|tourism|convention|transient|car\s*rental|rental\s*car|concession\s*(fee|recovery)/i;
var MAX_RATE = 0.13;

function r2(x) { return Math.round(x * 100) / 100; }
function near(a, b) { return Math.abs(a - b) < 0.005; }
function money(v) { return '$' + Math.abs(v).toFixed(2); }

function amountsIn(text) {
  var out = [];
  String(text || '').split('\n').forEach(function (line, i) {
    var m;
    AMT.lastIndex = 0;
    while ((m = AMT.exec(line)) !== null) {
      if (m[0].replace(/[^\d]/g, '').length === 0) continue;
      var rest = line.slice(m.index + m[0].length).replace(/^\s+/, '');
      if (rest.charAt(0) === '%') continue;
      var s = m[2].replace(/\s/g, '').replace(/[{}\[\]|]/, '.');
      if (/,\d{3}[.,]\d{2}$/.test(s)) s = s.replace(/,(?=\d{3})/g, '');
      s = s.replace(/,(\d{2})$/, '.$1');
      if (s.charAt(0) === '.') s = '0' + s;
      var v = parseFloat(s);
      if (!isFinite(v)) continue;
      var words = line.replace(m[0], ' ').replace(/[^A-Za-z]+/g, ' ').trim();
      out.push({
        v: v,
        negative: !!(m[1] || m[3]),
        line: i,
        text: line,
        labelled: words.length >= 2,
      });
    }
  });
  return out;
}

function ratesIn(lines) {
  var out = [];
  lines.forEach(function (l) {
    if (GUIDE.test(l) || /tip|gratuity|off\b|save|saving|discount|fee|service/i.test(l)) return;
    var m;
    RATE.lastIndex = 0;
    while ((m = RATE.exec(l)) !== null) {
      var r = parseFloat(m[1]) / 100;
      if (r >= 0.0025 && r <= MAX_RATE) out.push(r);
    }
  });
  return out;
}

/* The shape of a rate someone printed or typed: at most four decimals of a
 * percent. A rate the app derived is a raw quotient and fails this. */
function cleanRate(r) {
  if (typeof r !== 'number' || !(r > 0) || r > MAX_RATE) return null;
  var micro = r * 1e6;
  return Math.abs(micro - Math.round(micro)) < 1e-6 ? r : null;
}

function num(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  var n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) ? n : null;
}

/*
 * What the tender lines say the purchase was, if they say: cash or a card
 * tendered, minus change or cash back. Inline ("CASH 60.00" / "CHANGE 5.87")
 * or in a column (labels first, then the balance, the tender and the change as
 * three consecutive figures, the balance at least every figure before it,
 * which is how cashTenderTotal in classifier.js proves it).
 */
function tenderPurchase(am, lines) {
  var text = lines.join('\n');
  var tenderLabel = /\bcash\b(?!\s*back)|\btend/i.test(text);
  var backLabel = /\bchange\b/i.test(text) || CASH_BACK.test(text);
  if (!tenderLabel || !backLabel) return null;

  var tenders = am.filter(function (a) {
    return a.labelled && (/\bcash\b(?!\s*back)|\btend/i.test(a.text)) && !/\bchange\b/i.test(a.text);
  });
  var backs = am.filter(function (a) {
    return a.labelled && (/\bchange\b/i.test(a.text) || CASH_BACK.test(a.text));
  });
  if (tenders.length && backs.length) {
    var t = tenders[tenders.length - 1].v, b = 0;
    backs.forEach(function (x) { b += x.v; });
    if (t > b) return r2(t - b);
  }
  // Column layout.
  var vals = am.filter(function (a) { return !a.labelled && !GUIDE.test(a.text); });
  for (var k = vals.length - 3; k >= 0; k--) {
    var bal = vals[k].v, ten = vals[k + 1].v, chg = vals[k + 2].v;
    if (!(bal > 0) || ten <= bal || !near(r2(ten - chg), bal)) continue;
    var biggest = true;
    for (var e = 0; e < k; e++) if (vals[e].v > bal + 0.005) { biggest = false; break; }
    if (biggest) return bal;
  }
  return null;
}

/**
 * @param text    the receipt's OCR text
 * @param values  { total, subtotal, taxTotal } as they will be saved (numbers,
 *                or numeric strings; a refund is negative). A tax of 0 means
 *                "no tax"; a missing tax means "none was read".
 * @param opts    { rate } a tax rate independent of this receipt, or nothing
 * @returns { tier, field, message, proofs }
 */
function selfCheck(text, values, opts) {
  text = String(text || '');
  values = values || {};
  var rate = cleanRate(opts && opts.rate);
  var T = num(values.total), S = num(values.subtotal), X = num(values.taxTotal);
  var taxIsZero = X === 0;
  if (S !== null) S = Math.abs(S);
  if (X !== null) X = Math.abs(X);
  if (X === 0) X = null;

  if (T === null || T === 0) {
    return { tier: CHECK, field: 'total', message: 'No total was read.', proofs: [] };
  }
  var absT = Math.abs(T);
  var lines = text.split('\n');
  var am = amountsIn(text);
  function charge(a) { return !GUIDE.test(a.text); }
  function printed(v, keep) {
    return am.filter(function (a) { return near(a.v, v) && (!keep || keep(a)); }).length;
  }

  var strong = [], weak = [], bad = [];
  var gapProof = false;
  function contradict(field, message) { bad.push({ field: field, message: message }); }

  // ---------- refund or purchase: the sign is a figure too
  var maxPos = 0, maxNeg = 0;
  am.forEach(function (a) {
    if (!charge(a)) return;
    if (a.negative) maxNeg = Math.max(maxNeg, a.v); else maxPos = Math.max(maxPos, a.v);
  });
  // Not "credit": VISA CREDIT is a kind of card, not a refund.
  var refundWords = am.some(function (a) { return a.negative && /refund|rfnd|return/i.test(a.text); });
  var readsAsRefund = maxNeg > maxPos + 0.005 || refundWords;
  if (T > 0 && readsAsRefund) {
    contradict('total', 'The receipt reads as a refund, and this is recorded as a purchase.');
  }
  if (T < 0 && !readsAsRefund && !am.some(function (a) { return a.negative && near(a.v, absT); })) {
    contradict('total', 'This is recorded as a refund, and the receipt prints no credit.');
  }

  // ---------- the total: strong evidence
  if (S !== null && X !== null && near(r2(S + X), absT)) strong.push('subtotal and tax make the total');

  var purchase = tenderPurchase(am, lines);
  var cardAmounts = am.filter(function (a) {
    return a.labelled && CARD.test(a.text) && !CASHY.test(a.text) && !CASH_BACK.test(a.text)
      && !NOT_A_CHARGE_LINE.test(a.text) && charge(a);
  });
  if (purchase !== null) {
    if (near(purchase, absT)) strong.push('the tender lines make the total');
    else if (!cardAmounts.some(function (k) { return near(r2(purchase + k.v), absT); })) {
      // A split between cash and a card is not a contradiction.
      contradict('total', 'The tender lines make ' + money(purchase) + '. The total reads ' + money(absT) + '.');
    }
  }

  /*
   * Money handed back: cash given and change returned, or debit cash back. On
   * such a slip the amount handed back is exactly the gap between what was
   * tendered and subtotal + tax, so a bare figure there cannot be read as a
   * tip. "TENDER: VISA" is not this: a card gives no change (D-115 review).
   */
  var handedBack = (/\bcash\b(?!\s*back)/i.test(text) && /\bchange\b/i.test(text)) || CASH_BACK.test(text);
  var tipLabelled = lines.some(function (l) { return TIP_LINE.test(l) && !GUIDE.test(l); });
  if (S !== null && X !== null && absT > S + X + 0.005) {
    var gap = r2(absT - S - X);
    var gapOk = am.some(function (a) {
      if (!near(a.v, gap) || !charge(a) || CASHY.test(a.text) || CASH_BACK.test(a.text)) return false;
      if (a.labelled) return TIP_LINE.test(a.text) || /\bfee\b/i.test(a.text);
      // A bare figure in a column counts only when a tip label is printed and
      // no cash changed hands: on a cash slip the change is always exactly
      // this gap (D-115 review).
      return tipLabelled && !handedBack;
    });
    if (gapOk) { strong.push('subtotal, tax and the printed ' + money(gap) + ' make the total'); gapProof = true; }
  }

  // ---------- the total: weak evidence, two different total or card lines
  var carriers = {};
  am.forEach(function (a) {
    if (!near(a.v, absT) || !a.labelled || !charge(a) || CASHY.test(a.text)) return;
    if ((TOTALISH.test(a.text) && !SUBTOTALISH.test(a.text)) || (CARD.test(a.text) && !NOT_A_CHARGE_LINE.test(a.text))) {
      carriers[a.text.replace(/\s+/g, ' ').trim().toLowerCase()] = true;
    }
  });
  if (Object.keys(carriers).length >= 2) weak.push('the total is printed on two lines');

  // ---------- the total: contradictions
  if (S !== null && X !== null && T > 0) {
    var sum = r2(S + X);
    if (!near(sum, absT) && absT < sum && printed(sum)) {
      contradict('total', 'Subtotal and tax make ' + money(sum) + '. The total reads ' + money(absT) + '.');
    } else if (near(absT, S) && printed(sum)) {
      contradict('total', 'The total reads the same as the subtotal, and the receipt prints ' + money(sum) + ' with tax.');
    }
  }
  if (T > 0 && cardAmounts.length) {
    var payMax = 0;
    cardAmounts.forEach(function (a) { if (!a.negative && a.v > payMax) payMax = a.v; });
    var backs = am.filter(function (a) { return CASH_BACK.test(a.text); });
    var explained = backs.some(function (b) { return near(r2(absT + b.v), payMax); })
      || (purchase !== null && near(purchase, absT));
    if (payMax > absT + 0.005 && !explained) {
      contradict('total', 'A card line shows ' + money(payMax) + '. The total reads ' + money(absT) + '.');
    }
  }
  // A tip the receipt charged, and the post-tip figure it prints (D-042).
  if (S !== null && X !== null && near(r2(S + X), absT) && tipLabelled) {
    var tips = am.filter(function (a) {
      return a.v > 0 && a.v < absT && charge(a) && !CASHY.test(a.text) && !CASH_BACK.test(a.text);
    });
    for (var g = 0; g < tips.length; g++) {
      var after = r2(absT + tips[g].v);
      if (purchase !== null && near(after, purchase)) continue;
      var shown = am.some(function (a) { return near(a.v, after) && charge(a) && !CASHY.test(a.text); });
      if (shown && !(handedBack && !tips[g].labelled)) {
        contradict('total', 'The receipt prints a ' + money(tips[g].v) + ' tip and ' + money(after) + ' after it. The total reads ' + money(absT) + '.');
        break;
      }
    }
  }

  // ---------- the tax
  var taxState = 'absent', taxBad = null, taxProof = null, taxBase = null;
  if (X !== null) {
    taxState = 'unproved';
    var base = S !== null && S > 0 ? S : absT - X;
    if (X > absT) {
      taxState = 'contradicted';
      taxBad = 'The tax reads more than the total.';
    } else if (base > 0 && X / base > MAX_RATE && !LODGING.test(text)) {
      taxState = 'contradicted';
      taxBad = 'The tax reads ' + money(X) + ', which is ' + (100 * X / base).toFixed(1) + '% of the purchase. That is higher than sales tax runs.';
    } else {
      // The tax is inside the identity that proved the total, either way.
      if ((S !== null && near(r2(S + X), absT)) || gapProof) { taxProof = 'subtotal and tax make the total'; taxBase = 'sum'; }
      var rates = ratesIn(lines);
      if (rate) rates.push(rate);
      for (var r = 0; !taxProof && r < rates.length; r++) {
        if (Math.abs(r2(absT - X) * rates[r] - X) <= 0.011) { taxProof = 'the tax matches the rate'; taxBase = 'total'; }
        else if (S !== null && Math.abs(S * rates[r] - X) <= 0.011) { taxProof = 'the tax matches the rate'; taxBase = 'subtotal'; }
      }
      if (taxProof) taxState = 'proved';
    }
  } else if (!taxIsZero && missedTax(lines, am, absT)) {
    taxState = 'suspect';
    taxBad = 'The receipt has a tax line, and no tax was read.';
  }

  // ---------- the verdict
  if (bad.length) return { tier: CHECK, field: bad[0].field, message: bad[0].message, proofs: strong };
  if (taxBad) return { tier: CHECK, field: 'tax', message: taxBad, proofs: strong };

  var belowSum = S !== null && X !== null && T > 0 && absT < r2(S + X) - 0.005;
  var taxOk = taxState === 'proved' || taxState === 'absent';
  if (!belowSum && strong.length && taxOk) {
    return { tier: ADDS_UP, field: null, message: 'Adds up: ' + strong[0] + '.', proofs: strong.concat(weak) };
  }
  // Weak total evidence counts only when the tax proof ties the total too:
  // a rate times (total - tax). A rate times the subtotal says nothing about
  // the total (D-115 review).
  if (!belowSum && weak.length && (taxState === 'absent' || taxBase === 'total' || taxBase === 'sum')) {
    var why = taxBase === 'total' ? 'the total is printed on two lines, and the tax matches the rate' : weak[0];
    return { tier: ADDS_UP, field: null, message: 'Matches the receipt: ' + why + '.', proofs: weak };
  }
  var msg = !belowSum && strong.length
    ? 'The total checks out. The tax could not be confirmed from the receipt.'
    : 'Not confirmed by the receipt\'s own figures.';
  return { tier: UNCONFIRMED, field: null, message: msg, proofs: strong.concat(weak) };
}

/*
 * Did the receipt charge a tax that was not read?
 *
 * Yes when a tax line carries a non-zero amount of its own. In a column
 * layout the tax label prints apart from its figure, so then: a strict tax
 * label, and two printed figures where one plus a tax-sized other (at most
 * 13% of it) makes the total. A line that says tax was included, or prints a
 * zero, says nothing was missed on THAT line, and no other.
 */
var TAX_WORD = /^\W*(?:[A-Z]\s+)?(?:\d+(?:\.\d+)?\s?%\s*)?(?:(?:sales|state|county|city|local|total)\s+)?tax\b/i;
var GET_WORD = /\bGET\b/;   // Hawaii's general excise tax, upper case only: "Get the app" is not a tax

function isTaxLine(l) {
  if (/includ|exempt|\bid\b|invoice|#/i.test(l)) return false;
  return TAX_WORD.test(l) || (GET_WORD.test(l) && (/%|@|\d/.test(l) || /^\W*GET\W*$/.test(l)));
}

function missedTax(lines, am, absT) {
  var labels = false;
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i];
    if (!isTaxLine(l)) continue;
    var own = am.filter(function (a) { return a.line === i; });
    if (own.some(function (a) { return a.v > 0; })) return true;
    if (!own.length && !/\b0?[.,]00\b/.test(l)) labels = true;
  }
  if (!labels) return false;
  var vals = am.filter(function (a) { return !a.labelled && !GUIDE.test(a.text) && a.v > 0; });
  for (var a = 0; a < vals.length; a++) {
    for (var b = 0; b < vals.length; b++) {
      if (a === b) continue;
      var base = vals[a].v, tax = vals[b].v;
      if (tax <= base * MAX_RATE && near(r2(base + tax), absT)) return true;
    }
  }
  return false;
}

module.exports = {
  selfCheck: selfCheck,
  ADDS_UP: ADDS_UP,
  CHECK: CHECK,
  UNCONFIRMED: UNCONFIRMED,
  // Exported for the tests.
  amountsIn: amountsIn,
  cleanRate: cleanRate,
};
