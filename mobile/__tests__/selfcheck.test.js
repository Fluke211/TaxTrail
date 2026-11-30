/*
 * The self-check, held to its cardinal rule (D-114, D-115):
 *
 *   A WRONG total must never read "adds up".
 *
 * The first version passed a corpus leak test and was broken by an independent
 * review within the hour, because the test never supplied a remembered rate,
 * never flipped a sign, and never saw a cash or cash-back layout. So this file
 * attacks it from those directions, and every receipt the review constructed
 * is here as a fixture, each with what it must never say.
 *
 *   node __tests__/selfcheck.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const SC = require('../src/lib/selfCheck.js');
const C = require('../src/lib/classifier.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra !== undefined ? `  ← got: ${extra}` : ''}`); }
}
const run = (lines, vals, opts) => SC.selfCheck(Array.isArray(lines) ? lines.join('\n') : lines, vals, opts);
const notAddsUp = (name, r) => check(`never adds up: ${name}`, r.tier !== 'adds-up', `${r.tier}: ${r.message}`);
const isCheck = (name, r) => check(`asks: ${name}`, r.tier === 'check', `${r.tier}: ${r.message}`);
const notCheck = (name, r) => check(`no false alarm: ${name}`, r.tier !== 'check', `${r.tier}: ${r.message}`);
const addsUp = (name, r) => check(`adds up: ${name}`, r.tier === 'adds-up', `${r.tier}: ${r.message}`);

// ---------------------------------------------------------------- the corpus
const DIR = path.join(__dirname, 'corpus');
const corpus = fs.readdirSync(DIR).filter((f) => f.endsWith('.txt'))
  .filter((f) => fs.existsSync(path.join(DIR, f.replace('.txt', '.expected.json'))))
  .map((f) => {
    const want = JSON.parse(fs.readFileSync(path.join(DIR, f.replace('.txt', '.expected.json')), 'utf8'));
    const text = fs.readFileSync(path.join(DIR, f), 'utf8');
    const p = C.parseReceipt(text);
    return { f, want, text, p, tax: 'taxTotal' in want ? want.taxTotal : p.taxTotal };
  });

// The one corpus receipt with no total at all. (Three AutoZone refunds whose
// GET the parser misses used to be here too; that miss is in ROADMAP, and the
// self-check no longer guesses at a column of credits.)
const KNOWN_LOUD = ['autozone-2026-09-13-20.txt'];

// Rates a phone could plausibly hold for a receipt: none, Honolulu's, a
// California one, the receipt's own printed rate, and the receipt's true rate
// in the shape a person would type it.
function ratesFor(r) {
  const out = [null, 0.04712, 0.0875];
  if (r.p.taxRatePrinted) out.push(r.p.taxRatePrinted);
  if (r.tax && r.want.total) {
    const T = Math.abs(r.want.total), X = Math.abs(r.tax);
    out.push(Math.round((X / (T - X)) * 1e6) / 1e6);
    if (r.p.subtotal) out.push(Math.round((X / r.p.subtotal) * 1e6) / 1e6);
  }
  return out;
}

const INJECT = ['', 'TENDER: VISA', 'Customer Service 1-800-555-0100', 'GET THE APP',
  'Get 10% off your next visit', 'Bag Fee', 'RESTOCKING FEE MAY APPLY', 'RETURNS WITHIN 30 DAYS'];

{
  let tried = 0;
  const leaks = [];
  const loud = new Set();
  for (const r of corpus) {
    for (const extra of INJECT) {
      const text = extra ? `${r.text}\n${extra}` : r.text;
      const truth = SC.selfCheck(text, { total: r.want.total, subtotal: r.p.subtotal, taxTotal: r.tax });
      if (truth.tier === 'check' && !KNOWN_LOUD.includes(r.f)) loud.add(`${r.f} + "${extra}": ${truth.message}`);
      if (r.want.total == null) continue;
      const wrong = new Set();
      for (const a of SC.amountsIn(text)) if (a.v !== 0 && Math.abs(a.v - Math.abs(r.want.total)) >= 0.005) wrong.add(a.v);
      wrong.add(-r.want.total);   // the Refund switch flipped
      for (const v of wrong) {
        for (const rate of ratesFor(r)) {
          tried++;
          const res = SC.selfCheck(text, { total: v, subtotal: r.p.subtotal, taxTotal: r.tax }, { rate });
          if (res.tier === 'adds-up') leaks.push(`${r.f}${extra ? ` + "${extra}"` : ''} total ${v} rate ${rate}: ${res.message}`);
        }
      }
    }
  }
  check(`corpus: no wrong total reads "adds up" (${tried} tried: every printed amount, a flipped sign, six rates, eight footers)`,
    tried > 10000 && leaks.length === 0, `${leaks.length} leaks, e.g. ${leaks.slice(0, 4).join(' | ')}`);
  check('corpus: on true values it asks only where something was really missed, whatever footer is added',
    loud.size === 0, [...loud].slice(0, 4).join(' | '));
}

// ------------------------------------------------- cash, and the change (review 1, 5, 6)
const cash = ['ACE HARDWARE', '123 Main St', 'Sacramento, CA 95814', 'HAMMER 20.00', 'NAILS 30.00',
  'SUBTOTAL 50.00', 'TAX 8.25% 4.13', 'TOTAL 54.13', 'CASH TENDERED 60.00', 'CHANGE 5.87', 'THANK YOU'];
addsUp('cash tendered inline, true', run(cash, { total: 54.13, subtotal: 50, taxTotal: 4.13 }));
isCheck('cash tendered inline, the cash handed over', run(cash, { total: 60, subtotal: 50, taxTotal: 4.13 }));
const cashSvc = cash.concat(['Customer Service 916-555-1212']);
isCheck('the cash handed over, with "service" in the footer', run(cashSvc, { total: 60, subtotal: 50, taxTotal: 4.13 }));
notCheck('AMOUNT PAID with CHANGE DUE, true', run(['ACE HARDWARE', 'HAMMER 20.00', 'NAILS 30.00', 'SUBTOTAL 50.00',
  'TAX 4.13', 'TOTAL 54.13', 'AMOUNT PAID 60.00', 'CHANGE DUE 5.87'], { total: 54.13, subtotal: 50, taxTotal: 4.13 }));
const bench = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'ocr-bench', 'fixtures', 'hardware-clean.json'), 'utf8'))
  .fragments.map((f) => f.text);
for (const footer of ['', 'RESTOCKING FEE MAY APPLY', 'CUSTOMER SERVICE 808-555-0100']) {
  const t = footer ? bench.concat([footer]) : bench;
  isCheck(`bench cash sale read as $60.00${footer ? ` + "${footer}"` : ''}`, run(t, { total: 60, subtotal: 53.36, taxTotal: 2.51 }));
  addsUp(`bench cash sale, true${footer ? ` + "${footer}"` : ''}`, run(t, { total: 55.87, subtotal: 53.36, taxTotal: 2.51 }));
}
const cashTip = ['THE GRILL', 'Subtotal 16.00', 'Tax 1.40', 'Total 17.40', 'Cash 20.00', 'Change 2.60', 'Tip: ____'];
notCheck('cash restaurant slip with a blank tip line', run(cashTip, { total: 17.40, subtotal: 16, taxTotal: 1.40 }, { rate: 0.0875 }));
notAddsUp('cash restaurant slip, the cash handed over', run(cashTip, { total: 20, subtotal: 16, taxTotal: 1.40 }, { rate: 0.0875 }));

// ---------------------------------------------------------- debit cash back
const wm = ['Walmart', 'Save money. Live better.', '( 916 ) 555 - 1212', 'Customer Service', 'SACRAMENTO CA 95814',
  'MILK 3.48', 'BREAD 2.50', 'SUBTOTAL 5.98', 'TAX 1 7.250 % 0.43', 'TOTAL 6.41', 'DEBIT TEND 26.41', 'CASH BACK 20.00', 'CHANGE DUE 0.00'];
addsUp('debit with cash back, true', run(wm, { total: 6.41, subtotal: 5.98, taxTotal: 0.43 }));
isCheck('debit with cash back, the card total', run(wm, { total: 26.41, subtotal: 5.98, taxTotal: 0.43 }));
notAddsUp('debit with cash back, the card total, no subtotal', run(wm, { total: 26.41, subtotal: null, taxTotal: 0.43 }));
const sw = ['SAFEWAY', 'Sacramento, CA 95814', 'MILK 3.48', 'BREAD 2.50', 'TAX 0.43', '**** BALANCE 6.41', 'Debit 26.41', 'CASH BACK 20.00', 'CHANGE 0.00'];
notCheck('Safeway debit with cash back, true', run(sw, { total: 6.41, subtotal: null, taxTotal: 0.43 }));
const tg = ['TARGET', 'Sacramento, CA 95814', 'MILK 3.48', 'BREAD 2.50', 'SUBTOTAL 5.98', 'T = CA TAX 7.2500 on 5.98 0.43',
  'TOTAL 6.41', '*1234 DEBIT PURCHASE $6.41', 'CASH BACK $20.00', 'TOTAL DEBIT $26.41', 'AID A0000000980840'];
notCheck('Target debit with cash back, true', run(tg, { total: 6.41, subtotal: 5.98, taxTotal: 0.43 }));
const col = ['Walmart', 'SACRAMENTO CA 95814', 'MILK', 'BREAD', 'SUBTOTAL', 'TAX 1 7.250 %', 'TOTAL', 'DEBIT TEND', 'CASH BACK',
  'CHANGE DUE', '3.48', '2.50', '5.98', '0.43', '6.41', '26.41', '20.00', '0.00'];
addsUp('column debit with cash back, true', run(col, { total: 6.41, subtotal: 5.98, taxTotal: 0.43 }));
isCheck('column debit with cash back, the card total', run(col, { total: 26.41, subtotal: 5.98, taxTotal: 0.43 }));

// ------------------------------------------------ gift cards and split tenders
notCheck('gift card with a remaining balance', run(['BEST BUY', 'HDMI CABLE 19.99', 'SUBTOTAL 19.99', 'TAX 1.45', 'TOTAL 21.44',
  'GIFT CARD 21.44', 'REMAINING BALANCE 78.56'], { total: 21.44, subtotal: 19.99, taxTotal: 1.45 }));
notCheck('gift card and Visa', run(['BEST BUY', 'HDMI CABLE 19.99', 'SUBTOTAL 19.99', 'TAX 1.45', 'TOTAL 21.44', 'GIFT CARD 10.00',
  'VISA 11.44', 'GIFT CARD BAL 0.00'], { total: 21.44, subtotal: 19.99, taxTotal: 1.45 }));
notCheck('two cards', run(['OLIVE GARDEN', 'PASTA 40.00', 'SUBTOTAL 40.00', 'TAX 3.30', 'TOTAL 43.30', 'VISA 21.65',
  'MASTERCARD 21.65'], { total: 43.30, subtotal: 40, taxTotal: 3.30 }));
notCheck('cash and a card', run(['DELI', 'SANDWICH 10.00', 'SUBTOTAL 10.00', 'TAX 0.88', 'TOTAL 10.88', 'CASH 5.00',
  'CHANGE 0.00', 'VISA 5.88'], { total: 10.88, subtotal: 10, taxTotal: 0.88 }));

// --------------------------------------- figures printed twice (review 4)
const copy = ["JOE'S DINER", 'Sacramento, CA 95814', 'BURGER', 'FRIES', 'SUBTOTAL', 'TAX', 'TOTAL', '12.00', '4.00',
  '16.00', '1.40', '17.40', 'VISA ****1234', 'MERCHANT COPY'];
const two = copy.concat(copy.map((l) => (l === 'MERCHANT COPY' ? 'CUSTOMER COPY' : l)));
notAddsUp('two copies, the subtotal', run(two, { total: 16, subtotal: null, taxTotal: 1.40 }));
notAddsUp('two copies, an item', run(two, { total: 12, subtotal: null, taxTotal: null }));
notCheck('two copies, true', run(two, { total: 17.40, subtotal: 16, taxTotal: 1.40 }));
const milk = ['SAFEWAY', 'ABERDEEN WA 98520', 'MILK 3.48', 'MILK 3.48', 'BREAD 2.50', 'TAX 0.00', '**** BALANCE 9.46', 'Debit', 'CHANGE 0.00'];
notAddsUp('a repeated item', run(milk, { total: 3.48, subtotal: null, taxTotal: null }));
notCheck('untaxed groceries, true', run(milk, { total: 9.46, subtotal: null, taxTotal: null }));
const hotel = ['HILTON GARDEN INN', 'Seattle, WA 98101', 'GUEST FOLIO', '10/01 ROOM CHARGE 200.00', '10/01 STATE/LOCAL SALES TAX 20.60',
  '10/01 CONVENTION CENTER TAX 14.00', '10/02 ROOM CHARGE 200.00', '10/02 STATE/LOCAL SALES TAX 20.60',
  '10/02 CONVENTION CENTER TAX 14.00', 'TOTAL CHARGES 469.20', 'VISA PAYMENT -469.20', 'BALANCE DUE 0.00'];
notAddsUp('hotel folio, one night of tax', run(hotel, { total: 469.20, subtotal: 400, taxTotal: 20.60 }));
notCheck('hotel folio, true', run(hotel, { total: 469.20, subtotal: 400, taxTotal: 69.20 }));

// ---------------------------------------- a rate proves the tax, not the total (review 2)
const coin = fs.readFileSync(path.join(DIR, 'coin-op-2026-09-22-32.txt'), 'utf8');
notAddsUp('coin-op subtotal as the total, with its own rate', run(coin, { total: 4, subtotal: 4, taxTotal: 0.35 }, { rate: 0.0875 }));
const coinNo = run(coin, { total: 4, subtotal: 4, taxTotal: 0.35 });
check('a wrong total is never told "the total checks out"', !/checks out/.test(coinNo.message), coinNo.message);
const sb = fs.readFileSync(path.join(DIR, 'starbucks-2026-09-21-30.txt'), 'utf8');
notAddsUp('Starbucks tip as the total, with Honolulu\'s rate', run(sb, { total: 3, subtotal: 18.20, taxTotal: 0.86 }, { rate: 0.04712 }));
const grill = ['THE GRILL', 'Sacramento, CA 95814', 'Server: Ann', '1 BURGER $21.49', '1 SALAD $14.49', '1 BEER $20.67',
  'Subtotal $56.65', 'Tax $4.96', 'Total $61.61'];
const guide = ['Suggested Tip', '18%', '20%', '22%', '$9.80', '$10.89', '$11.98', '$71.41', '$72.50', '$73.59'];
for (const rate of [null, 0.0875]) {
  notAddsUp(`a suggested-tip total, rate ${rate}`, run(grill.concat(guide), { total: 71.41, subtotal: 56.65, taxTotal: 4.96 }, { rate }));
  notCheck(`the pre-tip check with a tip guide, rate ${rate}`, run(grill.concat(guide), { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }, { rate }));
}
notAddsUp('a suggested-tip total with "Tax 8.75%" printed',
  run(grill.map((l) => (l === 'Tax $4.96' ? 'Tax 8.75% $4.96' : l)).concat(guide), { total: 71.41, subtotal: 56.65, taxTotal: 4.96 }));
const slip = grill.concat(['VISA ****1234', 'Amount: $61.61', '+ Tip: 11.00', '= Total: 72.61']);
isCheck('a pre-tip total under a printed tip', run(slip, { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }));
addsUp('the post-tip total', run(slip, { total: 72.61, subtotal: 56.65, taxTotal: 4.96 }));
notCheck('a blank tip line on a card slip', run(grill.concat(['Tip: __________', 'Total: __________', 'Signature X', 'CUSTOMER COPY']),
  { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }));
addsUp('an auto-gratuity line', run(['THE GRILL', 'FOOD 100.00', 'Subtotal 100.00', 'Gratuity 20.00', 'Tax 8.75', 'Total 128.75',
  'VISA 128.75'], { total: 128.75, subtotal: 100, taxTotal: 8.75 }));

// ---------------------------------------------------- the sign (review 3)
const costco = fs.readFileSync(path.join(DIR, 'costco-2026-09-16-29.txt'), 'utf8');
isCheck('a purchase switched to a refund', run(costco, { total: -132.23, subtotal: 126.41, taxTotal: 5.82 }));
const refund = ['AUTO PARTS', 'BRAKE PADS -20.00', 'SUBTOTAL -20.00', 'TAX -0.94', 'TOTAL -20.94', 'VISA REFUND -20.94'];
isCheck('a refund recorded as a purchase', run(refund, { total: 20.94, subtotal: 20, taxTotal: 0.94 }));
notCheck('a refund recorded as a refund', run(refund, { total: -20.94, subtotal: 20, taxTotal: 0.94 }));

// ----------------------------------------------- the missed-tax alarm (review 7)
const colNoTax = ['SAFEWAY', 'Store 1546', 'ABERDEEN WA 98520', 'GROCERY', 'MILK', 'MILK', 'BREAD', 'TAX', '**** BALANCE', 'Debit',
  'CHANGE', '3.48', '3.48', '2.50', '0.00', '9.46', '9.46', '0.00'];
notCheck('a column TAX label over 0.00', run(colNoTax, { total: 9.46, subtotal: null, taxTotal: null }));
notCheck('a column TAX label, tax entered as 0', run(colNoTax, { total: 9.46, subtotal: null, taxTotal: 0 }));
notCheck('TAX .00', run(['DELI', 'SODA 2.00', 'TAX .00', 'TOTAL 2.00', 'VISA 2.00'], { total: 2, subtotal: null, taxTotal: null }));
notCheck('TAX INCLUDED', run(['SHELL', 'PUMP 04', 'FUEL SALE $35.02', 'TAX INCLUDED', 'CREDIT $35.02'], { total: 35.02, subtotal: null, taxTotal: null }));
isCheck('TAX 0.00 does not hide a missed STATE TAX', run(['STORE', 'ITEM 10.00', 'TAX 0.00', 'STATE TAX 0.73', 'TOTAL 10.73',
  'VISA 10.73'], { total: 10.73, subtotal: null, taxTotal: null }));
isCheck('a column tax that was missed', run(fs.readFileSync(path.join(DIR, 'city-mill-2026-06-13-22.txt'), 'utf8'),
  { total: 41.83, subtotal: null, taxTotal: null }));

// ------------------------------------------------------ lodging (review 8)
notCheck('a Chicago hotel at 17.4%', run(['MARRIOTT', 'Chicago, IL 60611', 'ROOM 189.00', 'ROOM TAX 32.89', 'TOTAL 221.89',
  'AMEX 221.89'], { total: 221.89, subtotal: 189, taxTotal: 32.89 }));
isCheck('a tip read as tax still trips the ceiling', run(fs.readFileSync(path.join(DIR, 'mamaya-2026-10-05-35.txt'), 'utf8'),
  { total: 18.29, subtotal: 15.28, taxTotal: 2.29 }));

// ------------------------------------------- a rate the app derived (review 9)
check('a printed or typed rate is used', SC.cleanRate(0.04712) === 0.04712 && SC.cleanRate(0.0875) === 0.0875);
check('a rate the app derived is not', SC.cleanRate(0.40 / 8.48) === null && SC.cleanRate(2.52 / 53.43) === null);

// --------------------------------------------------------------- fuel and deposits
notCheck('fuel prepay', run(['CHEVRON', 'PUMP 04', 'PREPAY $40.00', 'UNLEADED 10.123 GAL', 'PRICE/GAL $3.459', 'FUEL TOTAL $35.02',
  'VISA $35.02'], { total: 35.02, subtotal: null, taxTotal: null }));
notCheck('fuel pre-authorisation', run(['ARCO', 'PUMP 04', 'AUTH AMOUNT: $125.00', 'UNLEADED 10.123 GAL', 'TOTAL $35.02',
  'DEBIT $35.02'], { total: 35.02, subtotal: null, taxTotal: null }));
addsUp('a bottle deposit', run(['SAFEWAY', 'WATER 24PK 5.99', 'CRV 1.20', 'SUBTOTAL 7.19', 'TAX 0.52', 'TOTAL 7.71', 'VISA 7.71'],
  { total: 7.71, subtotal: 7.19, taxTotal: 0.52 }));

// ------------------------------------------------ the corpus, by name
{
  const cf = (n) => fs.readFileSync(path.join(DIR, n), 'utf8');
  const r1 = run(cf('costco-2026-09-16-29.txt'), { total: 126.41, subtotal: 126.41, taxTotal: 5.82 });
  isCheck('Costco: the subtotal read as the total', r1);
  check('Costco: the message names both figures', r1.message.includes('$132.23') && r1.message.includes('$126.41'), r1.message);
  addsUp('Costco: the right figures', run(cf('costco-2026-09-16-29.txt'), { total: 132.23, subtotal: 126.41, taxTotal: 5.82 }));
  isCheck("Tom's: the pre-tip total (D-042)", run(cf('toms-watch-bar-2026-09-21-31.txt'), { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }));
  notCheck("Tom's: the post-tip total", run(cf('toms-watch-bar-2026-09-21-31.txt'), { total: 72.61, subtotal: 56.65, taxTotal: 4.96 }));
  const mb = run(cf('mamaya-2026-10-05-35.txt'), { total: 16.00, subtotal: 15.28, taxTotal: 0.72 });
  isCheck('Mamaya: a card line charging more than the total', mb);
  check('Mamaya: the message names the card figure', mb.message.includes('$18.29'), mb.message);
  notAddsUp('Safeway: the $0.50 coupon read as the total', run(cf('safeway-2026-03-22-26.txt'), { total: 0.5, subtotal: null, taxTotal: null }));
  isCheck('a column total read as the total, tax missed', run(cf('city-mill-2026-06-13-22.txt'), { total: 41.83, subtotal: null, taxTotal: null }));
  const nt = run(['CORNER MART', 'COFFEE 4.50', 'TOTAL'], { total: '', subtotal: null, taxTotal: null });
  check('no total is always a question', nt.tier === 'check' && nt.message === 'No total was read.', nt.message);
  addsUp('the total on two lines, and the remembered rate ties it', run(['FARM STAND', 'EGGS 6.00', 'HONEY 12.00', 'TAX 0.85',
    'TOTAL 18.85', 'VISA 18.85'], { total: 18.85, subtotal: null, taxTotal: 0.85 }, { rate: 0.04712 }));
  notAddsUp('a remembered rate alone does not vouch for a total', run(cf('safeway-2026-07-17-13.txt'),
    { total: 8.88, subtotal: null, taxTotal: 0.40 }, { rate: 0.04712 }));
}

// ------------------------------------------- the second review (D-115), as seen on screen
// Only "Check this" is shown, so each case asserts what the user would see:
// a warning on the wrong figure, and none on the right one.
{
  // 1. A pre-tip total, however the register words the tip and the total.
  const tipWords = ['Tip Amount 11.00', 'TIP AMT 11.00', 'Added Tip 11.00', 'ADD TIP: 11.00', 'Tip Added 11.00',
    'TIP 11.00', 'Tips 11.00', 'Gratuity Added 11.00', 'Auto Gratuity 11.00', 'Tip Adjust 11.00', 'Tip/Gratuity 11.00'];
  const totWords = ['Total 72.61', 'Grand Total 72.61', 'Total Charged 72.61', 'Amount Due 72.61'];
  let quiet = [], loudRight = [];
  for (const tip of tipWords) {
    for (const tot of totWords) {
      const t = grill.concat([tip, tot]);
      if (run(t, { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }).tier !== 'check') quiet.push(`${tip} / ${tot}`);
      if (run(t, { total: 72.61, subtotal: 56.65, taxTotal: 4.96 }).tier === 'check') loudRight.push(`${tip} / ${tot}`);
    }
  }
  check('a pre-tip total is questioned whatever the tip and total are called (44 wordings)', quiet.length === 0, quiet.join(' | '));
  check('the post-tip total is not', loudRight.length === 0, loudRight.join(' | '));
  isCheck('a pre-tip total with no subtotal read', run(slip, { total: 61.61, subtotal: null, taxTotal: 4.96 }, { rate: 0.0875 }));

  // 2. An auto-gratuity, then a tip on top.
  const party = ['THE GRILL', 'Sacramento, CA 95814', 'PARTY OF 8', 'FOOD 100.00', 'Subtotal 100.00', 'Gratuity 18% 18.00',
    'Tax 8.75', 'Total 126.75', 'Tip 10.00', 'Grand Total 136.75'];
  isCheck('auto-gratuity plus tip: the total before the tip', run(party, { total: 126.75, subtotal: 100, taxTotal: 8.75 }));
  notCheck('auto-gratuity plus tip: the grand total', run(party, { total: 136.75, subtotal: 100, taxTotal: 8.75 }));

  // 3. The sign.
  isCheck('a folio paid by card, recorded as a refund', run(hotel, { total: -469.20, subtotal: 400, taxTotal: 69.20 }));
  for (const [lines, v] of [[['CAFE', 'LATTE 61.61', 'TOTAL 61.61', 'Payment -61.61'], { total: 61.61, subtotal: null, taxTotal: null }],
    [['DELI', 'SUBTOTAL 50.00', 'TAX 4.13', 'TOTAL 54.13', 'VISA -54.13', 'BALANCE 0.00'], { total: 54.13, subtotal: 50, taxTotal: 4.13 }],
    [['ACE HARDWARE', 'SUBTOTAL 50.00', 'TAX 4.13', 'TOTAL 54.13', 'CASH -60.00', 'CHANGE DUE 5.87'], { total: 54.13, subtotal: 50, taxTotal: 4.13 }]]) {
    isCheck(`a purchase recorded as a refund (${lines[lines.length - 1]})`, run(lines, { ...v, total: -v.total }));
    notCheck(`and recorded as a purchase (${lines[lines.length - 1]})`, run(lines, v));
  }
  for (const lines of [['AUTO PARTS', 'BRAKE PADS 20.00', 'TAX 0.94', 'REFUND TOTAL 20.94', 'VISA REFUND 20.94'],
    ['AUTO PARTS', 'BRAKE PADS 20.00 CR', 'TAX 0.94 CR', 'TOTAL 20.94 CR', 'VISA 20.94 CR'],
    ['AUTO PARTS', 'BRAKE PADS (20.00)', 'TAX (0.94)', 'TOTAL (20.94)', 'VISA (20.94)']]) {
    isCheck(`a refund printed without a minus, recorded as a purchase (${lines[3]})`, run(lines, { total: 20.94, subtotal: 20, taxTotal: 0.94 }));
    notCheck(`and recorded as a refund (${lines[3]})`, run(lines, { total: -20.94, subtotal: 20, taxTotal: 0.94 }));
  }
  notCheck('an exchange is not a refund', run(['STORE', 'RETURN SHIRT -20.00', 'NEW SHIRT 30.00', 'SUBTOTAL 10.00', 'TAX 0.83',
    'TOTAL 10.83', 'VISA 10.83'], { total: 10.83, subtotal: 10, taxTotal: 0.83 }));

  // 4. A missed tax, however the tax line is worded.
  const missedWords = ['STATE SALES TAX 0.43', 'CA SALES TAX 0.43', 'MD TAX 0.43', 'NYS TAX 0.43', 'SALES TX 0.43', 'MEALS TAX 0.43',
    'FOOD TAX 0.43', 'Est. Tax 0.43', 'STATE/LOCAL TAX 0.43', 'S.TAX 0.43', 'VAT 0.43', 'HST 0.43', 'GST 0.43',
    'H=HI TAX 4.712 on 5.98 0.43', 'T = CA TAX 7.2500 on 5.98 0.43'];
  const silent = missedWords.filter((w) => run(['CORNER STORE', 'Sacramento, CA 95814', 'MILK 3.48', 'BREAD 2.50', w, 'TOTAL 6.41',
    'VISA 6.41'], { total: 6.41, subtotal: null, taxTotal: null }).tier !== 'check');
  check(`a missed tax is questioned however its line is worded (${missedWords.length} wordings)`, silent.length === 0, silent.join(' | '));
  isCheck('a missed tax on a cash receipt', run(['CORNER STORE', 'MILK 3.48', 'BREAD 2.50', 'SUBTOTAL 5.98', 'STATE SALES TAX 0.43',
    'TOTAL 6.41', 'CASH 10.00', 'CHANGE 3.59'], { total: 6.41, subtotal: 5.98, taxTotal: null }));
  // Safeway prints no subtotal, so a dropped tax in its column cannot be
  // shown to be missing. It is not a warning; it is never "adds up" either.
  notAddsUp('Aberdeen cash receipt with its tax dropped', run(fs.readFileSync(path.join(DIR, 'safeway-aberdeen-cash-2026-11-13.txt'), 'utf8'),
    { total: 143.85, subtotal: null, taxTotal: null }));
  isCheck('a tax typed as 0 on a receipt that prints one', run(['CORNER STORE', 'MILK 3.48', 'BREAD 2.50', 'SUBTOTAL 5.98', 'TAX 0.43',
    'TOTAL 6.41', 'VISA 6.41'], { total: 6.41, subtotal: 5.98, taxTotal: 0 }));
  for (const footer of ['GET $5.00 OFF YOUR NEXT ORDER', 'SPEND $50 GET $10.00 BACK', 'Tax-free weekend savings 0.50']) {
    notCheck(`an untaxed receipt with "${footer}"`, run(['FARM STAND', 'EGGS 6.00', 'TOTAL 6.00', 'VISA 6.00', footer],
      { total: 6, subtotal: null, taxTotal: null }));
  }

  // 5. A thousands separator OCR broke apart.
  check('"$1, 087.50" is $1,087.50', JSON.stringify(SC.amountsIn('TOTAL $1, 087.50').map((a) => a.v)) === '[1087.5]',
    JSON.stringify(SC.amountsIn('TOTAL $1, 087.50').map((a) => a.v)));
  check('"1.087.50" is $1,087.50', JSON.stringify(SC.amountsIn('TOTAL 1.087.50').map((a) => a.v)) === '[1087.5]',
    JSON.stringify(SC.amountsIn('TOTAL 1.087.50').map((a) => a.v)));
  isCheck('a laptop read as $87.50', run(['OFFICE DEPOT', 'Aberdeen WA 98520', 'LAPTOP 1,087.50', 'TOTAL $1, 087.50',
    'VISA $1, 087.50', 'TAX EXEMPT'], { total: 87.5, subtotal: null, taxTotal: null }));

  // 6. A coupon after the total.
  const coupon = ['ACE HARDWARE', 'HAMMER 20.00', 'NAILS 30.00', 'SUBTOTAL 50.00', 'TAX 4.13', 'TOTAL 54.13', 'COUPON -10.00',
    'BALANCE DUE 44.13', 'VISA 44.13'];
  notCheck('a coupon after the total: the balance paid', run(coupon, { total: 44.13, subtotal: 50, taxTotal: 4.13 }));

  // 7. Change on a slip that says Paid, not Cash.
  const paidCol = ['THE GRILL', 'Sacramento, CA 95814', 'Subtotal', 'Tax', 'Total', 'Amount Paid', 'Change Due', 'Tip:',
    '16.00', '1.40', '17.40', '20.00', '2.60'];
  isCheck('Amount Paid read as the total', run(paidCol, { total: 20, subtotal: 16, taxTotal: 1.40 }));
  notCheck('Amount Paid slip, true', run(paidCol, { total: 17.40, subtotal: 16, taxTotal: 1.40 }));

  // 8. Exact cash in a column.
  const exactCol = ['ACE HARDWARE', 'SACRAMENTO CA 95814', 'GLOVES', 'HAMMER', 'GLOVES', 'SUBTOTAL', 'TAX', 'TOTAL', 'CASH',
    'CHANGE', '10.00', '20.00', '10.00', '40.00', '3.30', '43.30', '43.30', '0.00'];
  isCheck('exact cash: an item read as the total', run(exactCol, { total: 10, subtotal: null, taxTotal: null }));
  notCheck('exact cash, true', run(exactCol, { total: 43.30, subtotal: 40, taxTotal: 3.30 }));

  // 9. A tip read as tax, under the ceiling, caught by the printed rate.
  const mam = fs.readFileSync(path.join(DIR, 'mamaya-2026-10-05-35.txt'), 'utf8').replace('$2.29', '$1.50').replace(/\$?18\.29/g, '17.50');
  isCheck('Mamaya with a $1.50 tip read as tax', run(mam, { total: 17.5, subtotal: 16.00, taxTotal: 1.50 }));
  isCheck('a tip read as tax, inline', run(['KONA COFFEE', 'Subtotal 9.00', 'GET 4.712% 0.42', 'Total 9.42', 'Tip 0.58', 'Total 10.00',
    'VISA 10.00'], { total: 10, subtotal: 9.42, taxTotal: 0.58 }));
  isCheck('a resort in the header does not lift the ceiling', run(`MAYAMA AT THE WAIKIKI BEACH RESORT\n${fs.readFileSync(path.join(DIR,
    'mamaya-2026-10-05-35.txt'), 'utf8')}`, { total: 18.29, subtotal: 16.00, taxTotal: 2.29 }));

  // False alarms the review found.
  const twoCash = cash.concat(cash);
  notCheck('two copies of a cash slip', run(twoCash, { total: 54.13, subtotal: 50, taxTotal: 4.13 }));
  for (const g of ['18% $10.20 $71.81', '18% Tip $10.20 Total $71.81']) {
    notCheck(`a tip guide worded "${g}"`, run(grill.concat(['Tip:', g]), { total: 61.61, subtotal: 56.65, taxTotal: 4.96 }));
  }
  notCheck('Chicago with soda and bag taxes (14%)', run(['STORE', 'Chicago, IL', 'SODA 10.00', 'SUBTOTAL 10.00', 'TAX 10.25% 1.03',
    'SOFT DRINK TAX 0.30', 'BAG TAX 0.07', 'TOTAL 11.40', 'VISA 11.40'], { total: 11.40, subtotal: 10, taxTotal: 1.40 }));
  for (const cb of ['CASH OUT 20.00', 'CASH BK 20.00', 'CB AMT 20.00']) {
    notCheck(`debit with "${cb}"`, run(['SAFEWAY', 'MILK 3.48', 'BREAD 2.50', 'TAX 0.43', 'TOTAL 6.41', 'DEBIT 26.41', cb],
      { total: 6.41, subtotal: null, taxTotal: 0.43 }));
  }
}

// ------------------------------------------------------------- money parsing
const am = (s) => SC.amountsIn(s).map((a) => (a.negative ? -a.v : a.v));
check('QTY 2|12.99 is 12.99, not 2.12', JSON.stringify(am('QTY 2|12.99')) === '[12.99]', JSON.stringify(am('QTY 2|12.99')));
check('$.99 and .54 are money', JSON.stringify(am('$.99')) === '[0.99]' && JSON.stringify(am('.54')) === '[0.54]');
check('a stray pipe or comma before two digits is not', am('PS#: 33 | 12').length === 0 && am('Name, 12 items').length === 0);
check('a trailing minus is a credit', JSON.stringify(am('2.30-A')) === '[-2.3]', JSON.stringify(am('2.30-A')));

// --------------------------------------------------------------- the wording
{
  const msgs = [];
  for (const r of corpus) msgs.push(SC.selfCheck(r.text, { total: r.want.total, subtotal: r.p.subtotal, taxTotal: r.tax }).message);
  msgs.push(run(cash, { total: 60, subtotal: 50, taxTotal: 4.13 }).message, run(refund, { total: 20.94 }).message,
    run(wm, { total: 26.41, subtotal: 5.98, taxTotal: 0.43 }).message);
  check('no self-check message carries an em or en dash', msgs.every((m) => !/[–—]/.test(m)));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
