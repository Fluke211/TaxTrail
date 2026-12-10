#!/usr/bin/env node
/*
 * Synthetic receipts in the shapes the common card readers print: Square,
 * Toast and Clover (ROADMAP, "grow the bench": D-114, D-116).
 *
 * Kept apart from synth-corpus.js on purpose. That generator draws from one
 * random sequence, so adding a shape to it would shift every receipt after it
 * and break the baseline everything is ratcheted against. These have their
 * own seed and their own baseline (pos-baseline.json).
 *
 * What each family is modelled on, and how sure that is:
 *   Square  the suggested-tip line is Square's own published format,
 *           "18% (Tip: $8.82, Total: $62.17)" (Square Help, "Use Sign and Tip
 *           on Printed Receipts"); a Traditional receipt carries Tip and Total
 *           lines for the customer to fill in.
 *   Toast   restaurant checks: server, check and table numbers, and a
 *           "Suggested Tip" block computed on the check before discounts, or
 *           "Suggested Additional Tip" at 3/5/7% when a gratuity is already
 *           on the check (Toast support, "Display Suggested Tip Amounts").
 *   Clover  no published sample was found; the layout is the common one
 *           (order id, employee, card line with entry method, privacy footer).
 *
 * The traps are the point: suggested-tip lines that look like a tax or a total,
 * dollar signs on every figure, a rate in the tax label, a gratuity printed as
 * a charge, and a paid slip where the total that counts is the one after the
 * tip. Expected values describe what the receipt SAYS (the amount actually
 * charged), never what the parser is assumed to do.
 *
 * Clean text, no OCR noise: the OCR bench draws these and lets Apple Vision
 * add its own (tools/ocr-bench/synth-specs.js).
 */
'use strict';
const { rng } = require('./synth-corpus.js');

const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const usd = (c) => `$${(c / 100).toFixed(2)}`;
const pad = (left, right, w = 40) => `${left}${' '.repeat(Math.max(2, w - left.length - right.length))}${right}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const PLACES = {
  square: ['KONA COFFEE PURVEYORS', 'ISLAND VINTAGE SHAVE ICE', 'MAKAI FLOWER CO', 'NORTH SHORE SURF SHOP'],
  toast: ['MAMA KAKE KITCHEN', 'THE PIG AND THE LADY', 'HARBOR TAVERN', 'KAIMUKI SUPERETTE'],
  clover: ['ALOHA HARDWARE', 'PAWS PET SUPPLY', 'MANOA PRINT SHOP', 'KAILUA BIKE WORKS'],
};
const ITEMS = {
  square: ['Latte', 'Cold Brew', 'Shave Ice', 'Lei', 'Surf Wax', 'Croissant', 'Tote Bag'],
  toast: ['Loco Moco', 'Fish Tacos', 'Mai Tai', 'Poke Bowl', 'Garlic Shrimp', 'Iced Tea', 'Burger'],
  clover: ['Paint Brush Set', 'Dog Food 30 lb', 'Business Cards', 'Inner Tube', 'Zip Ties', 'Toner'],
};
const RATES = [0.04712, 0.04712, 0.045, 0.0725, 0.08875, 0.1025];
const rateText = (rate) => `${(rate * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}%`;

function header(r, family, L) {
  L.push(pick(r, PLACES[family]));
  L.push(`${int(r, 100, 3999)} ${pick(r, ['Kapahulu Ave', 'Waialae Ave', 'Kamehameha Hwy', 'Kailua Rd'])}`);
  L.push(`${pick(r, ['Honolulu', 'Kailua', 'Haleiwa'])}, HI ${int(r, 96701, 96826)}`);
  L.push(`(808) ${int(r, 200, 999)}-${String(int(r, 0, 9999)).padStart(4, '0')}`);
}

function lineItems(r, family, L) {
  const n = int(r, 1, 5);
  let sub = 0;
  for (let k = 0; k < n; k++) {
    const qty = r() < 0.25 ? 2 : 1;
    const each = int(r, 250, family === 'clover' ? 6999 : 2499);
    sub += qty * each;
    const name = pick(r, ITEMS[family]);
    if (family === 'toast') L.push(pad(`${qty} ${name}`, usd(qty * each)));
    else if (qty > 1) L.push(pad(`${name} x ${qty}`, usd(qty * each)));
    else L.push(pad(name, usd(each)));
  }
  return sub;
}

function makePosReceipt(r, i, family) {
  const L = [];
  const axes = { family, tipPaid: false, tipGuide: false, gratuity: false, rateInLabel: r() < 0.4, discount: r() < 0.2 };
  header(r, family, L);
  const d = new Date(2026, int(r, 0, 11), int(r, 1, 28));
  const time = `${int(r, 1, 12)}:${String(int(r, 0, 59)).padStart(2, '0')} ${pick(r, ['AM', 'PM'])}`;

  if (family === 'square') {
    L.push(`${MONTHS[d.getMonth()]} ${d.getDate()} ${d.getFullYear()} ${time}`);
    L.push(`Receipt #${pick(r, ['A', 'K', 'Q', 'Z'])}${int(r, 100, 999)}${pick(r, ['F', 'M', 'X'])}`);
  } else if (family === 'toast') {
    L.push(pad(`Server: ${pick(r, ['Keoni', 'Malia', 'Sam', 'Ana'])}`, `Check #${int(r, 1, 300)}`));
    L.push(pad(`Table ${int(r, 1, 40)}`, `Guests ${int(r, 1, 6)}`));
    L.push(`Ordered: ${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)} ${time}`);
  } else {
    L.push(`Order ${Math.floor(r() * 36 ** 6).toString(36).toUpperCase().padStart(6, '0')}${int(r, 10, 99)}`);
    L.push(`Employee: ${pick(r, ['Kai', 'Leilani', 'Ben', 'Noe'])}`);
    L.push(`${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${time}`);
  }
  L.push('');

  let subC = lineItems(r, family, L);
  if (axes.discount) {
    const off = Math.min(int(r, 100, 500), Math.floor(subC / 3));
    L.push(pad(pick(r, ['Discount', 'Kamaaina 10%', 'Coupon']), `-${usd(off)}`));
    subC -= off;
  }
  const rate = pick(r, RATES);
  const taxC = Math.round(subC * rate);
  const totalC = subC + taxC;

  // A restaurant that adds a gratuity prints it as a charge before the total.
  let gratC = 0;
  if (family === 'toast' && r() < 0.2) {
    axes.gratuity = true;
    gratC = Math.round(subC * 0.18);
  }
  const checkC = totalC + gratC;

  L.push(pad('Subtotal', usd(subC)));
  const taxLabel = family === 'clover'
    ? (axes.rateInLabel ? `Sales Tax ${rateText(rate)}` : 'Tax')
    : (axes.rateInLabel ? `Tax (${rateText(rate)})` : pick(r, ['Tax', 'Sales Tax']));
  L.push(pad(taxLabel, usd(taxC)));
  if (axes.gratuity) L.push(pad('Gratuity 18%', usd(gratC)));

  // The copy that was paid with a tip, or the one handed over before tipping.
  const mode = family === 'clover' ? (r() < 0.2 ? 'paid' : 'plain') : pick(r, ['plain', 'paid', 'guide']);
  let chargedC = checkC;
  if (mode === 'paid') {
    axes.tipPaid = true;
    const tipC = Math.round(subC * pick(r, [0.15, 0.18, 0.2]));
    chargedC = checkC + tipC;
    if (family === 'toast') {
      L.push(pad('Total', usd(checkC)));
      L.push(pad('Amount', usd(checkC)));
      L.push(pad('+ Tip', usd(tipC)));
      L.push(pad('= Total', usd(chargedC)));
    } else {
      L.push(pad('Tip', usd(tipC)));
      L.push(pad('Total', usd(chargedC)));
    }
  } else {
    L.push(pad('Total', usd(checkC)));
  }

  // Card line. The amount on it is what was charged.
  const card = `${pick(r, ['Visa', 'Mastercard', 'Amex', 'Discover'])} ${family === 'clover' ? 'Credit ' : ''}${'*'.repeat(family === 'square' ? 0 : 12)}${int(r, 1000, 9999)}`;
  L.push(pad(card + (family === 'square' ? ' (Chip)' : ''), usd(chargedC)));
  L.push(`${family === 'clover' ? 'Auth #' : 'Auth code: '}${int(r, 100000, 999999)}`);
  if (family === 'clover') L.push(`Entry Method: ${pick(r, ['Chip', 'Contactless', 'Swipe'])}`);

  if (mode === 'guide') {
    axes.tipGuide = true;
    // Suggested tips are worked out on the check, before any discount.
    const base = checkC;
    if (family === 'square') {
      for (const p of [18, 20, 25]) {
        const t = Math.round(base * p / 100);
        L.push(`[ ] ${p}% (Tip: ${usd(t)}, Total: ${usd(base + t)})`);
      }
      L.push('Tip: ________');
      L.push('Total: ________');
    } else {
      L.push(axes.gratuity ? 'Suggested Additional Tip' : 'Suggested Tip');
      for (const p of axes.gratuity ? [3, 5, 7] : [18, 20, 22]) {
        const t = Math.round(base * p / 100);
        L.push(pad(`${p}%`, `${usd(t)} (Total ${usd(base + t)})`));
      }
    }
  }

  if (family === 'square') L.push(`squareup.com/receipts`);
  if (family === 'toast') L.push('Powered by Toast');
  if (family === 'clover') { L.push('Clover Privacy Policy'); L.push('https://clover.com/privacy'); }

  const expected = { total: chargedC / 100, taxTotal: taxC / 100, subtotal: subC / 100 };
  if (axes.tipPaid) expected.totalPreTip = checkC / 100;
  return {
    name: `pos-${family}-${String(i).padStart(4, '0')}`,
    text: L.join('\n'),
    expected,
    axes,
  };
}

/** `count` receipts of each family, deterministic for a seed. */
function generatePos(seed, count) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    for (const family of ['square', 'toast', 'clover']) out.push(makePosReceipt(r, i, family));
  }
  return out;
}

module.exports = { generatePos, makePosReceipt };

if (require.main === module) {
  const rec = generatePos(Number(process.argv[2] || 7), 1);
  for (const x of rec) { console.log(`--- ${x.name} ${JSON.stringify(x.expected)} ${JSON.stringify(x.axes)}`); console.log(x.text); }
}
