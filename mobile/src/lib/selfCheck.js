/*
 * TaxTrail: does this receipt add up? (D-114, D-115)
 *
 * Reads only the OCR text and the figures about to be saved, and changes
 * nothing. It answers in one of three tiers:
 *
 *   CHECK        the receipt CONTRADICTS a figure, or one is missing; it names
 *                which and why. This is the only tier the app SHOWS.
 *   ADDS_UP      the receipt's own figures prove the total (and the tax)
 *   UNCONFIRMED  nothing proves it and nothing contradicts it
 *
 * Why only CHECK reaches the screen (SelfCheckLine.tsx). Two independent
 * reviews broke the claim that a receipt "adds up": the first in five ways,
 * the second in fourteen. A wrong total can look consistent in more ways than
 * rules written against forty receipts can foresee, and vouching for a wrong
 * number on a tax record is worse than saying nothing. A missed warning leaves
 * the user where the app was before. The positive tiers stay here, where the
 * OCR bench can measure them on receipts they were never written against.
 *
 * So the work below is mostly about CHECK: fire on a real contradiction, and
 * not on an ordinary receipt. Each rule names the case that shaped it.
 *
 * The rate in `opts.rate` must be independent of this receipt: remembered for
 * the city, or typed by the user. It only ever counts toward the positive
 * tiers. A WARNING is never raised from it, because rates the app derived
 * before r50 (D-109) are still in some phones' memory; only rates the receipt
 * prints can raise one.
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
 * only with a real decimal point. A trailing minus, a trailing CR and
 * parentheses all mean a credit.
 */
var AMT = /(\(\s?)?(-\s?)?\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)[.,{}\[\]|]\s?\d{2}|\.\d{2})(?![.,]?\d)(\s?-|\s?CR\b|\s?\))?/g;
var RATE = /(\d{1,2}(?:\.\d{1,4})?)\s?%/g;

var GUIDE_WORDS = /suggest|guide|based on|percentages|\(\s*t[il1]p\b|\(\s*[t7il1|]otal\s*(?::\s*)?(?:\$\s*)?\d|%\s*[:=(]|\bif you\b/i;
var CHANGE = /\bchange\b/i;
var CASH_BACK = /cash\s*(back|bk|out)|cashback|\bcb\s*amt\b/i;
var TENDER = /\bcash\b(?!\s*(back|bk|out))|\btend|\bpaid\b|\bpayment\b/i;
var CASHY = /\bcash\b|\bchange\b|\btend|\bpaid\b/i;
var CARD = /visa|master\s*card|mastercard|amex|american express|discover|debit|credit|\bcard\b|\bemv\b|\bchip\b|contactless|method|approved|amount\s*:|payment\s+amount|purchase/i;
// Figures that are not the charge: a gift card or rewards balance, a fuel
// pump's pre-authorisation, savings, a price before a discount.
var NOT_A_CHARGE = /balance|remaining|available|\bbal\b|auth|pre-?pay|hold|prev|reward|points|\bsav|saved|compare|original|deposit|applied|regular|you\s+paid\s+less/i;
var TOTALISH = /\b(total|balance|amount|due|charged)\b/i;
var SUBTOTALISH = /sub\s*-?\s*total|\btax\b|items?|\bqty\b|count/i;
var REFUND_WORDS = /refund|rfnd|\breturn(ed)?\b|credit\s+memo/i;
var PAYMENTISH = /payment|tend|\bcash\b|\bchange\b|deposit|applied|\bpaid\b|visa|master|amex|discover|debit|credit/i;
var DISCOUNTISH = /coupon|discount|\boff\b|savings?|promo|reward|markdown|instant|member/i;
// Any word for a tip, for the "a larger total follows" and "printed tip" rules.
var TIP_WORD = /\b(tips?|gratuity|grat|svc\s*chg|srv\s*fee|service\s*(charge|fee))\b/i;
// A strict tip LABEL, for proving a total from a bare figure in a column.
var TIP_LABEL = /^\W*(\+\s*)?((added|add|auto)\s+)?(tips?|gratuity|service\s*charge|svc\s*chg|srv\s*fee|service\s*fee)(\s+(amount|amt|added|adjust))?\b[^A-Za-z_]*$/i;
// Lodging and car rentals tax above any sales tax, on the TAX LINE itself:
// "ROOM TAX", "OCCUPANCY TAX". A bar called the Tap Room, or a resort's name
// in a restaurant header, is not that (D-115, both reviews).
var LODGING_TAX = /room|occupancy|lodging|hotel|motel|tourism|convention|transient|rental|concession/i;
// Several US taxes together (Chicago with soda and bag taxes, liquor excise)
// reach about 15%. A tip read as tax is 15% to 22%.
var CEILING = 0.155;

function r2(x) { return Math.round(x * 100) / 100; }
function near(a, b) { return Math.abs(a - b) < 0.005; }
function money(v) { return '$' + Math.abs(v).toFixed(2); }

/* A tip guide prints a percentage next to two or more figures. The rate
 * itself is not one of them: "TAX 8.25% 4.13" is a tax line. */
function isGuide(line) {
  if (GUIDE_WORDS.test(line)) return true;
  return /\d\s?%/.test(line) && (line.match(/\d[.,]\s?\d{2}(?![.,]?\d)(?!\s?%)/g) || []).length >= 2;
}

/*
 * A line that charges tax. Any tax word, Hawaii's GET only in upper case and
 * next to a rate or alone ("A 4.712% GET", "GET @3.710"), never a promotion
 * ("GET $5.00 OFF", "Get the app") or a statement that none was charged.
 */
var TAX_ANY = /\b(tax|tx|gst|hst|pst|qst|vat)\b/i;
var GET_TAX = /\d\s?%\s*GET\b|\bGET\s*(@|\d+(\.\d+)?\s?%)|^\W*GET\W*$/;
var NOT_TAX = /includ|exempt|taxable|tax[-\s]?free|\bid\b|invoice|#|sav|non[-\s]?tax|\bno\s+tax\b/i;
function isTaxLine(l) {
  if (NOT_TAX.test(l)) return false;
  return TAX_ANY.test(l) || GET_TAX.test(l);
}

function amountsIn(text) {
  var out = [];
  String(text || '').split('\n').forEach(function (line, i) {
    var m;
    AMT.lastIndex = 0;
    while ((m = AMT.exec(line)) !== null) {
      if (m[0].replace(/[^\d]/g, '').length === 0) continue;
      var rest = line.slice(m.index + m[0].length).replace(/^\s+/, '');
      if (rest.charAt(0) === '%') continue;
      var s = m[3].replace(/\s/g, '').replace(/[{}\[\]|]/, '.');
      if (/,\d{3}[.,]\d{2}$/.test(s)) s = s.replace(/,(?=\d{3})/g, '');
      s = s.replace(/,(\d{2})$/, '.$1');
      if (s.charAt(0) === '.') s = '0' + s;
      var v = parseFloat(s);
      if (!isFinite(v)) continue;
      /*
       * A thousands separator OCR broke apart: "$1, 087.50", "1.087.50". The
       * match is the tail of a bigger number, and reading it alone turns
       * $1,087.50 into $87.50 (D-115 review). Put it back together when the
       * tail is exactly three digits; otherwise it is ambiguous, so skip it.
       */
      var before = line.slice(0, m.index);
      if (/\d[,.]\s?$/.test(before)) {
        var lead = before.match(/(^|[^\d.,])(\d{1,3})[,.]\s?$/);
        var intPart = s.split('.')[0];
        if (lead && intPart.length === 3) v = parseInt(lead[2], 10) * 1000 + v;
        else continue;
      }
      var close = (m[4] || '').trim();
      var words = line.replace(m[0], ' ').replace(/[^A-Za-z]+/g, ' ').trim();
      out.push({
        v: v,
        negative: !!(m[2] || close === '-' || close === 'CR' || (m[1] && close === ')')),
        line: i,
        text: line,
        labelled: words.length >= 2,
        guide: isGuide(line),
      });
    }
  });
  return out;
}

/* Tax rates the receipt prints on its tax lines: not in an item's name
 * ("2% MILK"), not in a tip guide, not a discount. */
function printedTaxRates(lines) {
  var out = [];
  lines.forEach(function (l, i) {
    if (isGuide(l)) return;
    // A rate alone on its line counts when a tax label sits just above it, as
    // Mamaya prints "GET" then "4.712%" (a column layout).
    var bare = /^\W*\d{1,2}(\.\d{1,4})?\s?%\W*$/.test(l)
      && ((i > 0 && isTaxLine(lines[i - 1])) || (i > 1 && isTaxLine(lines[i - 2])));
    if (!isTaxLine(l) && !bare) return;
    var m;
    RATE.lastIndex = 0;
    while ((m = RATE.exec(l)) !== null) {
      var r = parseFloat(m[1]) / 100;
      if (r >= 0.0025 && r <= CEILING && out.indexOf(r) < 0) out.push(r);
    }
  });
  return out;
}

/* The shape of a rate someone printed or typed: at most four decimals of a
 * percent. Used only for the positive tiers (see the header). */
function cleanRate(r) {
  if (typeof r !== 'number' || !(r > 0) || r > CEILING) return null;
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
 * which is how cashTenderTotal in classifier.js proves it). Exact cash prints
 * CHANGE 0.00, so the tender may equal the balance. The first triple on the
 * receipt is never taken: there is nothing before it to be the bill's items.
 */
function tenderPurchase(am, lines) {
  var text = lines.join('\n');
  if (!TENDER.test(text) || !(CHANGE.test(text) || CASH_BACK.test(text))) return null;
  var lastOf = function (re, not) {
    var hit = null;
    am.forEach(function (a) { if (a.labelled && re.test(a.text) && !(not && not.test(a.text)) && !a.guide) hit = a; });
    return hit;
  };
  var tender = lastOf(TENDER, CHANGE);
  var change = lastOf(CHANGE);
  var back = lastOf(CASH_BACK);
  if (tender && (change || back)) {
    var handed = (change ? change.v : 0) + (back ? back.v : 0);
    var p = r2(tender.v - handed);
    if (p > 0) return { value: p, exact: handed === 0 };
  }
  var vals = am.filter(function (a) { return !a.labelled && !a.guide; });
  for (var k = vals.length - 3; k >= 1; k--) {
    var bal = vals[k].v, ten = vals[k + 1].v, chg = vals[k + 2].v;
    if (!(bal > 0) || ten < bal - 0.005 || !near(r2(ten - chg), bal)) continue;
    var biggest = true;
    for (var e = 0; e < k; e++) if (vals[e].v > bal + 0.005) { biggest = false; break; }
    // With no change, "balance, tender, 0.00" is the same figure printed
    // twice: it can contradict a different total but cannot prove one.
    if (biggest) return { value: bal, exact: chg === 0 };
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
  var charges = am.filter(function (a) { return !a.guide; });
  function printedAt(v, keep) {
    return charges.filter(function (a) { return near(a.v, v) && (!keep || keep(a)); });
  }
  function printed(v, keep) { return printedAt(v, keep).length > 0; }

  var strong = [], weak = [], bad = [];
  function contradict(field, message) { bad.push({ field: field, message: message }); }

  // ---------- refund or purchase: the sign is a figure too
  /*
   * A negative on a payment, tender or deposit line is money moving, not a
   * credit ("VISA PAYMENT -469.20" on a folio, "CASH -60.00"), and a return
   * line inside an exchange is one item. What reads as a refund is a credit
   * bigger than any charge, or refund wording on the line that carries the
   * total (D-115, second review).
   */
  var maxPos = 0, maxNeg = 0;
  charges.forEach(function (a) {
    if (a.negative && PAYMENTISH.test(a.text) && !REFUND_WORDS.test(a.text)) return;
    if (a.negative) maxNeg = Math.max(maxNeg, a.v); else maxPos = Math.max(maxPos, a.v);
  });
  var refundCarrier = printed(absT, function (a) { return REFUND_WORDS.test(a.text) && a.labelled; });
  var readsAsRefund = maxNeg > maxPos + 0.005 || refundCarrier;
  var creditOfT = printed(absT, function (a) { return a.negative && (!PAYMENTISH.test(a.text) || REFUND_WORDS.test(a.text)); });
  var chargeOfT = printed(absT, function (a) { return !a.negative && a.labelled && TOTALISH.test(a.text) && !REFUND_WORDS.test(a.text); });
  if (T > 0 && readsAsRefund) {
    contradict('total', 'The receipt reads as a refund, and this is recorded as a purchase.');
  }
  if (T < 0 && !readsAsRefund && (!creditOfT || chargeOfT)) {
    contradict('total', 'This is recorded as a refund, and the receipt prints it as a charge.');
  }

  // ---------- the total: strong evidence (all three figures printed)
  var sumPrinted = S !== null && X !== null && printed(S) && printed(X) && printed(absT);
  if (sumPrinted && near(r2(S + X), absT)) strong.push('subtotal and tax make the total');

  var tendered = tenderPurchase(am, lines);
  var purchase = tendered ? tendered.value : null;
  var cardAmounts = charges.filter(function (a) {
    return a.labelled && CARD.test(a.text) && !CASHY.test(a.text) && !CASH_BACK.test(a.text) && !NOT_A_CHARGE.test(a.text);
  });
  var backs = charges.filter(function (a) { return CASH_BACK.test(a.text); });
  if (purchase !== null) {
    if (near(purchase, absT)) { if (!tendered.exact) strong.push('the tender lines make the total'); }
    else if (T > 0 && !cardAmounts.some(function (k) { return near(r2(purchase + k.v), absT); })) {
      // A split between cash and a card is not a contradiction.
      contradict('total', 'The tender lines make ' + money(purchase) + '. The total reads ' + money(absT) + '.');
    }
  }

  var handedBack = CHANGE.test(text) || CASH_BACK.test(text);
  var tipLabelled = lines.some(function (l) { return TIP_LABEL.test(l) && !isGuide(l); });
  var gapProof = false;
  if (sumPrinted && absT > S + X + 0.005) {
    var gap = r2(absT - S - X);
    var sLine = printedAt(S)[0].line;
    var gapOk = printedAt(gap).some(function (a) {
      if (a.line < sLine || CASHY.test(a.text) || CASH_BACK.test(a.text)) return false;   // a fee inside the subtotal
      if (a.labelled) return TIP_LABEL.test(a.text) || /\bfee\b/i.test(a.text);
      // A bare figure in a column counts only under a tip label, and only when
      // no money was handed back: on such a slip the change is exactly this gap.
      return tipLabelled && !handedBack;
    });
    if (gapOk) { strong.push('subtotal, tax and the printed ' + money(gap) + ' make the total'); gapProof = true; }
  }

  // ---------- the total: weak evidence, two different total or card lines
  var carriers = {};
  charges.forEach(function (a) {
    if (!near(a.v, absT) || !a.labelled || a.negative || CASHY.test(a.text) || NOT_A_CHARGE.test(a.text)) return;
    if ((TOTALISH.test(a.text) && !SUBTOTALISH.test(a.text)) || CARD.test(a.text)) {
      carriers[a.text.replace(/\s+/g, ' ').trim().toLowerCase()] = true;
    }
  });
  if (Object.keys(carriers).length >= 2) weak.push('the total is printed on two lines');

  // ---------- the total: contradictions
  if (S !== null && X !== null && T > 0) {
    var sum = r2(S + X);
    // A coupon or discount after the total explains a total below the sum.
    var explained = printed(r2(sum - absT), function (a) { return a.negative || DISCOUNTISH.test(a.text); });
    if (!near(sum, absT) && absT < sum && printed(sum) && !explained) {
      contradict('total', 'Subtotal and tax make ' + money(sum) + '. The total reads ' + money(absT) + '.');
    } else if (near(absT, S) && printed(sum) && !explained) {
      contradict('total', 'The total reads the same as the subtotal, and the receipt prints ' + money(sum) + ' with tax.');
    }
  }
  if (T > 0 && cardAmounts.length) {
    var payMax = 0;
    cardAmounts.forEach(function (a) { if (!a.negative && a.v > payMax) payMax = a.v; });
    var byBack = backs.some(function (b) { return near(r2(absT + b.v), payMax); });
    if (payMax > absT + 0.005 && !byBack && !(purchase !== null && near(purchase, absT))) {
      contradict('total', 'A card line shows ' + money(payMax) + '. The total reads ' + money(absT) + '.');
    }
  }
  /*
   * A larger total printed elsewhere: "Grand Total 72.61" under a "Total
   * 61.61" with a tip between them, in any of the dozen ways registers word a
   * tip (D-115, second review), or an auto-gratuity followed by a tip.
   */
  if (T > 0) {
    var bigger = charges.filter(function (a) {
      return a.labelled && !a.negative && a.v > absT + 0.005 && TOTALISH.test(a.text)
        && !SUBTOTALISH.test(a.text) && !NOT_A_CHARGE.test(a.text) && !CASHY.test(a.text)
        && !backs.some(function (b) { return near(r2(absT + b.v), a.v); })
        // A coupon after the total brings it down to this one.
        && !printed(r2(a.v - absT), function (c) { return c.negative || DISCOUNTISH.test(c.text); });
    });
    if (bigger.length) {
      contradict('total', 'The receipt prints a larger total, ' + money(bigger[0].v) + '. The total reads ' + money(absT) + '.');
    }
  }
  // A tip the receipt charged, and the post-tip figure it prints (D-042).
  if (T > 0) {
    var columnTip = tipLabelled && !handedBack && S !== null && X !== null && near(r2(S + X), absT);
    var tips = charges.filter(function (a) {
      return a.v > 0 && a.v < absT && !CASHY.test(a.text) && !CASH_BACK.test(a.text)
        && (TIP_WORD.test(a.text) || (!a.labelled && columnTip));
    });
    for (var g = 0; g < tips.length; g++) {
      var after = r2(absT + tips[g].v);
      if (purchase !== null && near(after, purchase)) continue;
      if (printed(after, function (a) { return !CASHY.test(a.text) && !NOT_A_CHARGE.test(a.text); })) {
        contradict('total', 'The receipt prints a ' + money(tips[g].v) + ' tip and ' + money(after) + ' after it. The total reads ' + money(absT) + '.');
        break;
      }
    }
  }

  // ---------- the tax
  var taxState = 'absent', taxBad = null, taxBase = null;
  if (X !== null) {
    taxState = 'unproved';
    var base = S !== null && S > 0 ? S : absT - X;
    var lodging = lines.some(function (l) { return isTaxLine(l) && LODGING_TAX.test(l); });
    var printedRates = printedTaxRates(lines);
    var rateSum = printedRates.reduce(function (t, r) { return t + r; }, 0);
    // Taxes printed with no rate (Chicago's soda and bag taxes) add to what
    // the printed rate allows.
    var unrated = 0;
    am.forEach(function (a) {
      if (!a.negative && isTaxLine(a.text) && !/\d\s?%/.test(a.text)) unrated += a.v;
    });
    var onTipLine = printed(X, function (a) { return TIP_WORD.test(a.text) && !isTaxLine(a.text); })
      && !printed(X, function (a) { return isTaxLine(a.text); });
    if (X > absT) {
      taxBad = 'The tax reads more than the total.';
    } else if (base > 0 && X / base > CEILING && !lodging) {
      taxBad = 'The tax reads ' + money(X) + ', which is ' + (100 * X / base).toFixed(1) + '% of the purchase. That is higher than sales tax runs.';
    } else if (onTipLine) {
      taxBad = 'The tax reads ' + money(X) + ', which the receipt prints as a tip.';
    } else if (rateSum > 0 && base > 0 && X > rateSum * base + unrated + Math.max(0.02, 0.02 * X)) {
      // One-sided: part of a bill can be untaxed, which only LOWERS the tax.
      // A tax above the printed rate on the whole bill is something else,
      // usually a tip (Mamaya, D-096).
      taxBad = 'The tax reads ' + money(X) + '. The receipt\'s printed rate gives at most ' + money(rateSum * base) + '.';
    } else {
      if ((sumPrinted && near(r2(S + X), absT)) || gapProof) taxBase = 'sum';
      var rates = printedRates.slice();
      if (rate) rates.push(rate);
      for (var r = 0; !taxBase && r < rates.length; r++) {
        if (Math.abs(r2(absT - X) * rates[r] - X) <= Math.max(0.006, 0.01 * X)) taxBase = 'total';
      }
      if (taxBase) taxState = 'proved';
    }
    if (taxBad) taxState = 'contradicted';
  } else {
    var missed = missedTax(lines, am, absT, S, taxIsZero);
    if (missed) { taxState = 'suspect'; taxBad = missed; }
  }

  // ---------- the verdict
  if (bad.length) return { tier: CHECK, field: bad[0].field, message: bad[0].message, proofs: strong };
  if (taxBad) return { tier: CHECK, field: 'tax', message: taxBad, proofs: strong };

  var belowSum = S !== null && X !== null && T > 0 && absT < r2(S + X) - 0.005;
  /*
   * No tax read, and a tax label prints with no figure of its own: in a column
   * layout the tax is somewhere in the figures and was missed, which nothing
   * here can always prove (Safeway prints no subtotal). Not a warning, but
   * never "adds up" either (D-115, second review).
   */
  var labelOnly = X === null && !taxIsZero && lines.some(function (l, i) {
    return isTaxLine(l) && !am.some(function (a) { return a.line === i; }) && !/\b0?[.,]00\b/.test(l);
  });
  var taxOk = taxState === 'proved' || (taxState === 'absent' && !labelOnly);
  if (!belowSum && strong.length && taxOk) {
    return { tier: ADDS_UP, field: null, message: 'Adds up: ' + strong[0] + '.', proofs: strong.concat(weak) };
  }
  if (!belowSum && weak.length && ((taxState === 'absent' && !labelOnly) || taxBase === 'total' || taxBase === 'sum')) {
    return { tier: ADDS_UP, field: null, message: 'Matches the receipt: ' + weak[0] + '.', proofs: weak };
  }
  return { tier: UNCONFIRMED, field: null, message: 'Not confirmed by the receipt\'s own figures.', proofs: strong.concat(weak) };
}

/*
 * Did the receipt charge a tax that was not read? Returns the message, or null.
 *
 * A tax line with a non-zero figure of its own says so outright. In a column
 * layout the label prints apart from its figure, so then either total minus
 * subtotal is printed, or two printed figures, one tax-sized, make the total.
 * A tax the user set to 0 is their call: only a figure on a tax line itself
 * questions it. A zero on one tax line says nothing about the others.
 */
function missedTax(lines, am, absT, S, taxIsZero) {
  var labels = false;
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i];
    if (!isTaxLine(l) || isGuide(l)) continue;
    var own = am.filter(function (a) { return a.line === i && !a.negative; });
    var hit = own.filter(function (a) { return a.v > 0; });
    if (hit.length) return 'The receipt prints a tax of ' + money(hit[hit.length - 1].v) + ', and none was read.';
    if (!own.length && !/\b0?[.,]00\b/.test(l)) labels = true;
  }
  if (!labels || taxIsZero) return null;
  var vals = am.filter(function (a) { return !a.labelled && !a.guide && !a.negative && a.v > 0; });
  if (S !== null && S < absT) {
    var diff = r2(absT - S);
    if (diff <= S * CEILING && vals.some(function (a) { return near(a.v, diff); })) {
      return 'The receipt has a tax line, and no tax was read.';
    }
  }
  for (var a = 0; a < vals.length; a++) {
    for (var b = 0; b < vals.length; b++) {
      if (a === b) continue;
      if (vals[b].v <= vals[a].v * CEILING && near(r2(vals[a].v + vals[b].v), absT)) {
        return 'The receipt has a tax line, and no tax was read.';
      }
    }
  }
  return null;
}

module.exports = {
  selfCheck: selfCheck,
  ADDS_UP: ADDS_UP,
  CHECK: CHECK,
  UNCONFIRMED: UNCONFIRMED,
  // Exported for the tests.
  amountsIn: amountsIn,
  cleanRate: cleanRate,
  isTaxLine: isTaxLine,
};
