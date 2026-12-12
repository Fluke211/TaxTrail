/*
 * TaxTrail: which sales-tax rate a receipt uses, and which rates are worth
 * remembering for its city.
 *
 * Lifted out of CaptureScreen, where the priority sat inline and nothing could
 * test it, for the reason this project keeps rules in pure modules (D-043).
 *
 * The priority is unchanged: printed on the receipt, then remembered for the
 * city, then derived from the receipt's own tax and subtotal, then last used.
 *
 * What changes is what gets REMEMBERED. CaptureScreen used to store whichever
 * rate the receipt ended up with, derived ones included (D-109).
 */
'use strict';

var PRINTED = 'printed on receipt';
var REMEMBERED = 'remembered for this city';
var DERIVED = 'derived from receipt';
var LAST_USED = 'last used';
var NONE = 'not detected';
// Typed by the user on the review screen (D-112). Outranks everything, because
// the user is reading the paper and the parser is reading a photograph of it.
var ENTERED = 'entered by you';

/**
 * @param parsed  { taxRatePrinted, taxRate } from parseReceipt
 * @param mem     { rate, fromCity } from taxMemLookup, or null
 * @returns       { taxRate, rateSource }
 */
function pickRate(parsed, mem) {
  if (parsed && parsed.taxRatePrinted) return { taxRate: parsed.taxRatePrinted, rateSource: PRINTED };
  if (mem && mem.fromCity) return { taxRate: mem.rate, rateSource: REMEMBERED };
  if (parsed && parsed.taxRate) return { taxRate: parsed.taxRate, rateSource: DERIVED };
  if (mem) return { taxRate: mem.rate, rateSource: LAST_USED };
  return { taxRate: null, rateSource: NONE };
}

/*
 * Only a PRINTED rate is remembered for the city.
 *
 * A derived rate is tax divided by subtotal, and the classifier's own notes say
 * why that is not a rate: "tax / subtotal can only ever UNDERSTATE the true
 * rate, because non-taxable items sit inside the subtotal." It is a floor, and
 * storing a floor as the city's rate turns it into the answer for every receipt
 * after it, because a remembered city rate outranks a later receipt's own
 * derived one.
 *
 * Tyler's Aberdeen Safeway receipt is the case. Washington does not tax most
 * groceries, so $2.36 of tax over $141.49 derives 1.67% against a real rate
 * near 9.1%. Most US states exempt groceries, so this was not one receipt's
 * problem: every grocery scan in those states would have taught its city a rate
 * several points too low.
 *
 * Re-storing a remembered or last-used rate would only echo what is already
 * stored, so neither is learned either.
 */
function shouldLearn(rateSource, rate) {
  return (rateSource === PRINTED || rateSource === ENTERED) && rate > 0;
}

/*
 * A rate the user typed, as a fraction, or why it was refused (D-112).
 *
 * The field is a percent, because that is what a receipt prints: "4.712" means
 * 4.712%. Two typing mistakes are worth catching because each would be stored
 * and, for a city, reused:
 *
 *  - A fraction typed as a percent. "0.04712" would become 0.04712%, a rate no
 *    US town charges. Below a quarter of a percent is refused with an example.
 *  - A missing decimal point. "4712" would become 4712%. The ceiling is 20%,
 *    not the parser's 12%: a few towns really do charge more than 12% (Gillham,
 *    Arkansas, 12.625%), and the person holding the receipt knows better than
 *    the parser's sanity check. Above 12% it is used but not remembered, which
 *    learnNote says, so the D-105 write gate still holds.
 *
 * Zero is allowed and means no sales tax on this receipt.
 * An empty field returns { rate: null }: the caller treats it as "never mind".
 */
var MIN_PERCENT = 0.25;
var MAX_PERCENT = 20;

function parseRateInput(text) {
  var t = String(text == null ? '' : text).trim().replace(/%$/, '').trim().replace(',', '.');
  if (t === '') return { rate: null };
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) {
    return { error: 'Enter the rate as a number, like 4.712.' };
  }
  var pct = parseFloat(t);
  if (!isFinite(pct)) return { error: 'Enter the rate as a number, like 4.712.' };
  if (pct === 0) return { rate: 0 };
  if (pct < MIN_PERCENT) {
    return { error: 'Enter it as a percent: 4.712 means 4.712%.' };
  }
  if (pct > MAX_PERCENT) {
    return { error: 'That is higher than any US sales tax. Enter it as a percent, like 4.712.' };
  }
  // Four decimals of a percent covers every published rate (9.125%, 4.712%)
  // and keeps float noise out of what is stored and shown.
  return { rate: Math.round(pct * 10000) / 1000000 };
}

/** "4.712%" from 0.04712. Trailing zeros dropped; zero reads "0%". */
function formatRate(rate) {
  if (rate == null || !isFinite(rate)) return 'unknown';
  return (rate * 100).toFixed(3).replace(/\.?0+$/, '') + '%';
}

function titleCity(city) {
  return String(city).toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
}

/*
 * What happens to an entered rate when the receipt is saved, said before it
 * happens. Correcting one city's rate is the point of the override: the
 * alternative was Settings' "Forget learned sales-tax rates", which clears
 * every city to fix one, and Tyler said that felt like throwing away data he
 * wanted to keep.
 */
function learnNote(rate, city, maxLearnable) {
  if (rate == null) return '';
  if (rate === 0) return 'No sales tax on this receipt. Nothing is remembered.';
  if (maxLearnable != null && rate > maxLearnable) {
    return 'Used for this receipt. Rates above ' + formatRate(maxLearnable)
      + ' are not remembered for a city.';
  }
  if (!city) return 'Used for this receipt. No city was read from it, so it is not remembered for one.';
  return 'Used for this receipt, and remembered for ' + titleCity(city) + ' from now on.';
}

/*
 * What Save does with a rate box that is still open (D-113; the r58 review).
 *
 * Opening the box fills in the rate already there, so a box that was opened
 * and never edited holds the receipt's own rate. Reading that back as a rate
 * the user ENTERED made a derived or last-used rate one the app learns for
 * the city, which is D-109's poisoning by another door. Untouched, it changes
 * nothing.
 *
 *   { apply: false }          close the box, nothing to use
 *   { apply: true, rate }     a typed rate, used as entered
 *   { error }                 refuse the save; the box shows why
 */
function rateAtSave(text, openedWith) {
  if (text == null) return { apply: false };
  if (openedWith != null && String(text).trim() === String(openedWith).trim()) return { apply: false };
  var r = parseRateInput(text);
  if (r.error) return { error: r.error };
  if (r.rate === null) return { apply: false };
  return { apply: true, rate: r.rate };
}

/*
 * Where a rate came from, as the screen says it (pre-launch review). The
 * constants above are identities the code compares against, so they stay as
 * they are; only the words under "Tax rate" change. None of them is stored on
 * a receipt or written into an export: a saved receipt keeps the rate alone.
 *
 * "Derived from receipt" was the one the review flagged. What it means is that
 * no rate was printed, so the rate is the receipt's tax over its subtotal.
 */
var SOURCE_TEXT = {};
SOURCE_TEXT[PRINTED] = 'Printed on the receipt';
SOURCE_TEXT[REMEMBERED] = 'Remembered for this city';
SOURCE_TEXT[DERIVED] = 'Worked out from the tax and subtotal';
SOURCE_TEXT[LAST_USED] = 'The rate used last time';
SOURCE_TEXT[NONE] = 'Not found on the receipt';
SOURCE_TEXT[ENTERED] = 'Entered by you';

function sourceText(source) {
  if (!source) return '';
  if (Object.prototype.hasOwnProperty.call(SOURCE_TEXT, source)) return SOURCE_TEXT[source];
  var t = String(source);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

module.exports = {
  sourceText: sourceText,
  rateAtSave: rateAtSave,
  pickRate: pickRate,
  shouldLearn: shouldLearn,
  parseRateInput: parseRateInput,
  formatRate: formatRate,
  learnNote: learnNote,
  ENTERED: ENTERED,
  PRINTED: PRINTED,
  REMEMBERED: REMEMBERED,
  DERIVED: DERIVED,
  LAST_USED: LAST_USED,
  NONE: NONE,
};
