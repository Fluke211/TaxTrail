// Classifier regression tests for the mobile copy — run with `npm run test:unit`.
// Uses the same real-receipt fixtures as the PWA suite; guards against the
// mobile copy of classifier.js drifting from the web copy.
const fs = require('fs');
const path = require('path');
const C = require('../src/lib/classifier.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ← got: ' + extra}`);
}

const fx = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

// Costco #1: total beats "items sold" + instant savings
const r1 = C.parseReceipt(fx('costco-raw.txt'));
check('costco1 total 140.35', r1.total === 140.35, r1.total);

// Costco #2: OCR-garbled "$172{37" wins; FSA lines excluded from total AND tax
const r2 = C.parseReceipt(fx('costco2-raw.txt'));
check('costco2 total 172.37 (not FSA 16.99)', r2.total === 172.37, r2.total);
check('costco2 tax 7.16 (not FSA 16.99)', r2.taxTotal === 7.16, r2.taxTotal);
check('costco2 printed rate 4.712%', Math.abs(r2.taxRatePrinted - 0.04712) < 1e-6, r2.taxRatePrinted);

// Safeway: double-column item lines
const r3 = C.parseReceipt(fx('safeway-raw.txt'));
check('safeway double-column items found', r3.items.length >= 2, r3.items.length);

// Synthetic totals
check('grand total beats subtotal', C.parseReceipt('MART\nSUBTOTAL 90.00\nTAX 7.20\nGRAND TOTAL 97.20').total === 97.20);
check('credit -A ignored', C.parseReceipt('STORE\nCOUPON 5.00-A\nTOTAL DUE 41.25').total === 41.25);

// Classification sanity
const meal = C.parseReceipt('The Rusty Grill\n123 Main St\nBURGER 12.99\nGRATUITY 3.00\nTOTAL 25.77');
check('meal categorized', meal.category === 'Business Meals', meal.category);

// Exporters (mobile copy)
const X = require('../src/lib/exporters.js');
const rows = [
  { date: '2026-07-01', merchant: 'Home Depot', amount: 74.45, category: 'Supplies & Materials', sc: 'Line 22 — Supplies', notes: '', rid: 'R1', split: '', business: true, taxPortion: 3.5 },
  { date: '2026-07-02', merchant: 'Ad Co', amount: 50.0, category: 'Advertising & Marketing', sc: 'Line 8 — Advertising', notes: '', rid: 'R2', split: '', business: true, taxPortion: null },
];
const csv = X.buildCpaCSV(rows);
check('CSV BOM + header', csv.charCodeAt(0) === 0xFEFF && csv.includes('Date,Merchant,Amount,Tax Form'));

// The BOM belongs on the CPA CSV, which a human opens in Excel, and NOT on the
// QuickBooks file, which is machine-read by QBO's importer — there a leading
// BOM can only be read as part of the first header name, and the mapping step
// then fails to match the "Date" column.
const qbo = X.buildQBO(rows);
check('QuickBooks CSV carries no BOM', qbo.charCodeAt(0) !== 0xFEFF);
check('QuickBooks CSV header is matchable', qbo.indexOf('Date,Description,Amount') === 0);
// Money out is negative, per Intuit's sample table ("Example of a payment /
// -100.00" against "Example of a deposit / 200.00").
check('QuickBooks amounts are negative for money out', qbo.includes(',-74.45'));
check('QuickBooks dates are MM/DD/YYYY', qbo.includes('07/01/2026'));
const txf = X.buildTXF(rows, new Date(2026, 7, 1));
check('TXF codes present', txf.content.includes('N304') && txf.content.includes('N301'));

// ---------------------------------------------------------------------------
// TXF v042 — byte-exact, because every field in this file is load-bearing and
// an importer that mis-reads one does not complain, it just files a wrong
// number. Checked field by field against the v042 spec (see D-046):
//
//   header      "The fields for the Header of the file are: V version /
//               A accounting program name/version / D export date"
//   date        v035 changelog: "Changed date format to mm/dd/yyyy" — so the
//               month and day are ZERO-PADDED. This used to emit "D8/1/2026".
//   order       "This is the recommended order: T type / N refnum / C copy /
//               L line / X detail" with "$ amount" before any X
//   sign        "Expenses, losses, and money spent ... are negative numbers"
//   format 1    T, N, C, L, $ — and nothing else. No X on a summary record.
//   line ends   CRLF, and a trailing CRLF after the final "^"
const TXF_EXPECT = [
  'V042', 'ATaxTrail 1.0.0 r16', 'D08/01/2026', '^',
  'TS', 'N301', 'C1', 'L1', '$-74.45', '^',
  'TS', 'N304', 'C1', 'L1', '$-50.00', '^',
].join('\r\n') + '\r\n';
const txfExact = X.buildTXF(rows, new Date(2026, 7, 1), '1.0.0 r16');
check('TXF is byte-exact', txfExact.content === TXF_EXPECT,
  JSON.stringify(txfExact.content));

// Refnum 302 is Record Format 3 ("$ amount / P description"), per the Frm
// column of the refnum table and the changelog line "RNum 302 changed to
// Record Format 3". Schedule C line 27 is itemized in Part V, so each category
// needs its OWN record with its own P and its own L — the spec's format-3
// example does exactly this, with N287 on L1 and again on L2.
//
// The old output merged every "other" category into ONE record and listed the
// names in an X line, which is not a field that belongs on a summary record at
// all. The itemization was lost.
const otherRows = [
  { date: '2026-07-01', merchant: 'Adobe', amount: 59.99, category: 'Software & Subscriptions', sc: '', notes: '', rid: 'R1', split: '', business: true, taxPortion: null },
  { date: '2026-07-02', merchant: 'Bank', amount: 12.00, category: 'Bank & Merchant Fees', sc: '', notes: '', rid: 'R2', split: '', business: true, taxPortion: null },
  { date: '2026-07-03', merchant: 'Adobe', amount: 40.01, category: 'Software & Subscriptions', sc: '', notes: '', rid: 'R3', split: '', business: true, taxPortion: null },
];
const other = X.buildTXF(otherRows, new Date(2026, 7, 1), '1.0.0 r16');
const OTHER_EXPECT = [
  'V042', 'ATaxTrail 1.0.0 r16', 'D08/01/2026', '^',
  'TS', 'N302', 'C1', 'L1', '$-12.00', 'PBank & Merchant Fees', '^',
  'TS', 'N302', 'C1', 'L2', '$-100.00', 'PSoftware & Subscriptions', '^',
].join('\r\n') + '\r\n';
check('TXF format 3: one record per category, P line, incrementing L',
  other.content === OTHER_EXPECT, JSON.stringify(other.content));
check('TXF: no X line on a summary record', other.content.indexOf('\r\nX') === -1);

// A category total CAN go negative, and the export used to emit a malformed
// record when it did. CaptureScreen stored the split remainder as
// total - sum(allocations) with nothing capping the splits, so a $50 receipt
// split into two $30 parts saved a -$10 allocation; the amount was then built
// by concatenating "$-" onto "-10.00", giving "$--10.00". An importer has no
// way to read that. (The UI now caps a split at what is left, but restored
// archives can carry anything, so the exporter must not depend on that.)
const negRows = [
  { date: '2026-07-01', merchant: 'Home Depot', amount: -10.00, category: 'Supplies & Materials', sc: '', notes: '', rid: 'R1', split: '1 of 3', business: true, taxPortion: null },
  { date: '2026-07-01', merchant: 'Home Depot', amount: 30.00, category: 'Advertising & Marketing', sc: '', notes: '', rid: 'R1', split: '2 of 3', business: true, taxPortion: null },
];
const neg = X.buildTXF(negRows, new Date(2026, 7, 1), 'v');
check('TXF: a negative category total never emits "$--"', neg.content.indexOf('$--') === -1, neg.content);
// Sgn=E means the normal sign is "-", so negating is not just well-formed, it
// is right: a category that nets to a credit belongs on the expense line as a
// positive number. Same thing GnuCash does via gnc-numeric-neg.
check('TXF: a credit reads as a positive amount on the expense line',
  neg.content.includes('$10.00') && neg.content.includes('$-30.00'), neg.content);
check('TXF: zero never prints as "-0.00"',
  X.buildTXF([{ date: '2026-07-01', merchant: 'M', amount: 0, category: 'Supplies & Materials', sc: '', notes: '', rid: 'R1', split: '', business: true, taxPortion: null }],
    new Date(2026, 7, 1), 'v').content.includes('$0.00'));

// Postage is Schedule C line 18 ("Include on this line your expenses for
// office supplies and postage"), which is refnum 313 — not the 302 catch-all.
// Employee benefits is line 14, refnum 308, which is what the app's own
// category label already claimed; 302 made the file contradict the UI.
const mapRows = [
  { date: '2026-07-01', merchant: 'USPS', amount: 20.00, category: 'Shipping & Postage', sc: '', notes: '', rid: 'R1', split: '', business: true, taxPortion: null },
  { date: '2026-07-02', merchant: 'Gusto', amount: 30.00, category: 'Employee Benefits', sc: '', notes: '', rid: 'R2', split: '', business: true, taxPortion: null },
];
const mapped = X.buildTXF(mapRows, new Date(2026, 7, 1), 'v');
check('postage maps to 313 (line 18), not the 302 catch-all',
  mapped.content.includes('N313') && !mapped.content.includes('N302'));
check('employee benefits maps to 308 (line 14)', mapped.content.includes('N308'));
check('app label and TXF code agree on employee benefits',
  /Line 14/.test(C.CATEGORIES.filter(function (c) { return c.name === 'Employee Benefits'; })[0].scheduleC));

// The IRS swapped these two sub-lines for tax year 2025: 27a became the
// energy-efficient-buildings deduction (Form 7205) and "Other expenses (from
// line 48)" moved to 27b. The 2026 draft keeps the 2025 ordering, so this is
// not a one-year blip. Every affected label is display-only, but a CPA reading
// "Line 27a" against a current return is being told the wrong box.
check('no category still claims line 27a',
  C.CATEGORIES.every(function (c) { return !/27a/.test(c.scheduleC || ''); }));
check('other-expense categories say 27b',
  /Line 27b/.test(C.CATEGORIES.filter(function (c) { return c.name === 'Software & Subscriptions'; })[0].scheduleC));
check('postage label moved to line 18',
  /Line 18/.test(C.CATEGORIES.filter(function (c) { return c.name === 'Shipping & Postage'; })[0].scheduleC));

// Amounts over $999 printed WITHOUT a thousands separator. MONEY began with
// [0-9]{1,3}, so it matched only the last three digits before the decimal:
// "1124.06" was read as 124.06 and "12345.67" as 345.67. Found by the synthetic
// corpus; on a tax record this silently understates a large purchase by an
// order of magnitude.
const big = C.parseReceipt(
  'HOME DEPOT\nLUMBER  1124.06\nSubtotal  1124.06\nTAX  81.49\nTOTAL  1205.55');
check('four figures, no separator: total', big.total === 1205.55, big.total);
check('four figures, no separator: subtotal', big.subtotal === 1124.06, big.subtotal);

const huge = C.parseReceipt('TRACTOR SUPPLY\nEQUIPMENT  12345.67\nTOTAL  12345.67');
check('five figures, no separator', huge.total === 12345.67, huge.total);

const grouped = C.parseReceipt('HOME DEPOT\nLUMBER  1,124.06\nTOTAL SALE  1,205.55');
check('thousands separator still parses', grouped.total === 1205.55, grouped.total);

const twoSeps = C.parseReceipt('EQUIPMENT CO\nEXCAVATOR  123,456.78\nTOTAL  123,456.78');
check('two separators still parse', twoSeps.total === 123456.78, twoSeps.total);

// Above $1,000,000 extractTotal declines on purpose — a receipt scanner for a
// sole proprietor seeing seven figures is far more likely to be reading OCR
// garbage than a real purchase. Asserted so the guard is deliberate, not lore.
const absurd = C.parseReceipt('AUCTION\nLOT 1  1,234,567.89\nTOTAL  1,234,567.89');
check('seven figures rejected as implausible', absurd.total === null, absurd.total);

// Must not start matching partway through a longer digit run, and must still
// ignore three-decimal unit prices.
const unitPrice = C.parseReceipt(
  'SAFEWAY\n2113016285 BLACK PEPPER   4.88 4.968\nTOTAL  4.88');
check('three-decimal unit price still ignored', unitPrice.total === 4.88, unitPrice.total);

// A printed tax rate on the SAME line as its amount. Found by the synthetic
// corpus (scripts/synth-corpus.js) on its first run: MONEY matched "8.25" out
// of "8.25%" and the RATE was returned as the tax. US receipts print this way
// constantly, so it was wrong on a large share of real input.
const rateSameLine = C.parseReceipt(
  'HOME DEPOT\n2X4 LUMBER  100.00\nSUBTOTAL  100.00\nTAX 8.25%   8.25\nTOTAL  108.25');
check('printed rate on the tax line is not the tax', rateSameLine.taxTotal === 8.25, rateSameLine.taxTotal);

const rateDiffers = C.parseReceipt(
  'OFFICE DEPOT\nCOPY PAPER  123.80\nSUB-TOTAL  123.80\nGET 8.00%   9.90\nAMOUNT DUE  133.70');
check('rate and tax differ: tax wins, not the rate', rateDiffers.taxTotal === 9.90, rateDiffers.taxTotal);
check('rate and tax differ: rate still read', Math.abs(rateDiffers.taxRatePrinted - 0.08) < 1e-9, rateDiffers.taxRatePrinted);
check('rate and tax differ: total unaffected', rateDiffers.total === 133.70, rateDiffers.total);

// The Bass Pro shape must keep working: there the money comes FIRST and the
// percent belongs to an "@" clause, so the amount is the taxable base and the
// tax is computed from it. The fix above must not touch this path.
const atRate = C.parseReceipt(
  'BASS PRO SHOPS\nLURE  13.98\nTAX  $13.98 @ 6.0%\nTOTAL  14.82');
check('taxable-base "@ rate%" still computes tax', Math.abs(atRate.taxTotal - 0.84) < 0.01, atRate.taxTotal);

// A tip is part of what the meal cost, so it counts toward the deductible
// total (D-042). Card slips print the pre-tip figure first and the real amount
// lower down, so the parser used to take the smaller one.
const tipped = C.parseReceipt(
  'THE RUSTY GRILL\nBURGER  240.00\nSTATE TAX  48.71\nAMOUNT CHARGED  288.71\nTIP  41.64\nAMOUNT PAID  330.35');
check('tip counts toward the total', tipped.total === 330.35, tipped.total);

// The dangerous direction is the opposite one: inflating a deduction. Adding a
// tip to a total that already includes it must not happen, so the post-tip
// figure has to be printed before it is trusted.
const alreadyIncluded = C.parseReceipt(
  'THE RUSTY GRILL\nBURGER  20.00\nTIP  4.00\nTOTAL  24.00');
check('tip not double-counted when total already includes it',
  alreadyIncluded.total === 24.00, alreadyIncluded.total);

// Handwritten tip: nothing printed to add, so the printed total stands.
const handwritten = C.parseReceipt(
  'THE RUSTY GRILL\nBURGER  20.00\nTAX  1.65\nTOTAL  21.65\nTIP  ________\nTOTAL  ________');
check('handwritten tip leaves the total alone', handwritten.total === 21.65, handwritten.total);

// A suggested-tip guide is advice, not a charge — and it prints plausible
// post-tip totals, which is exactly what would fool a careless rule.
const guide = C.parseReceipt(
  'THE RUSTY GRILL\nBURGER  20.00\nTOTAL  20.00\nSUGGESTED TIP\n15% = 3.00\n18% = 3.60\n20% = 4.00');
check('suggested-tip guide is not a charge', guide.total === 20.00, guide.total);

// GRATUITY is the same thing under another name.
const grat = C.parseReceipt(
  'CAFE\nLUNCH  50.00\nTOTAL  50.00\nGRATUITY  9.00\nTOTAL PAID  59.00');
check('gratuity counts too', grat.total === 59.00, grat.total);

// ---- Gating decisions (src/lib/gates.js) ----
// These were inline in CaptureScreen, where the only way to exercise "what
// happens on the 11th scan" was to scan eleven receipts on a phone.
const G = require('../src/lib/gates.js');

// The free-tier boundary. Off by one in either direction is a real cost: one
// way gives away a scan, the other blocks a user who was promised ten.
check('free tier: 9 used, not gated', G.isOverFreeLimit({ scansThisMonth: 9, limit: 10 }) === false);
check('free tier: 10 used, gated (the 11th scan)', G.isOverFreeLimit({ scansThisMonth: 10, limit: 10 }) === true);
check('free tier: 11 used, still gated', G.isOverFreeLimit({ scansThisMonth: 11, limit: 10 }) === true);
check('free tier: 0 used, not gated', G.isOverFreeLimit({ scansThisMonth: 0, limit: 10 }) === false);
check('free tier: pro is never gated', G.isOverFreeLimit({ isPro: true, scansThisMonth: 9999, limit: 10 }) === false);
// A missing or broken count must not lock a paying-nothing user out of the app.
check('free tier: undefined count treated as 0', G.isOverFreeLimit({ limit: 10 }) === false);
check('free tier: NaN count treated as 0', G.isOverFreeLimit({ scansThisMonth: NaN, limit: 10 }) === false);

// The review prompt. iOS allows three dialogs a YEAR, so spending one on the
// wrong moment is not recoverable for months.
check('review: not before the 3rd scan', G.shouldAskForReview({ lifetimeScans: 2, askAfter: 3 }) === false);
check('review: on the 3rd scan', G.shouldAskForReview({ lifetimeScans: 3, askAfter: 3 }) === true);
// The old code used `=== 3`, so saving two receipts before the check ran skipped
// the prompt forever. >= cannot be skipped.
check('review: still asks if the count jumped past 3',
  G.shouldAskForReview({ lifetimeScans: 7, askAfter: 3 }) === true);
// ...and once asked, never again. The old monthly count re-fired every month.
check('review: never asked twice',
  G.shouldAskForReview({ lifetimeScans: 500, alreadyAsked: true, askAfter: 3 }) === false);
check('review: garbage count does not trigger',
  G.shouldAskForReview({ lifetimeScans: NaN, askAfter: 3 }) === false);

// Restore-from-archive planning (pure half of exportShare.restoreArchive)
const RP = require('../src/lib/restorePlan.js');
const NOW = '2026-08-22T00:00:00.000Z';
const arch = [
  { merchant: 'Costco', date: '2026-07-01', total: 140.35, imageFile: 'a.jpg' },
  { merchant: 'Safeway', date: '2026-07-02', total: 22.10 },
];

// Fresh device: everything comes in.
const first = RP.planRestore(arch, new Set(), NOW);
check('restore: empty device imports all', first.toImport.length === 2 && first.skipped === 0);

// Same archive again, now that those receipts exist — the no-op the UI promises.
const onDevice = new Set(first.toImport.map(RP.fingerprint));
const second = RP.planRestore(arch, onDevice, NOW);
check('restore: re-importing the same archive is a no-op',
  second.toImport.length === 0 && second.skipped === 2);

// Partial overlap: only the missing one is added.
const partial = RP.planRestore(arch, new Set([RP.fingerprint(arch[0])]), NOW);
check('restore: only missing receipts are added',
  partial.toImport.length === 1 && partial.toImport[0].merchant === 'Safeway' && partial.skipped === 1);

// Fingerprint ignores id, case and cent formatting; a different total is a different receipt.
check('restore: fingerprint ignores id/case/whitespace',
  RP.fingerprint({ id: 7, merchant: '  COSTCO  ', date: '2026-07-01T12:00:00Z', total: 140.3 })
    === RP.fingerprint({ id: 91, merchant: 'costco', date: '2026-07-01', total: 140.30 }));
check('restore: a different total is a different receipt',
  RP.fingerprint({ merchant: 'Costco', date: '2026-07-01', total: 140.35 })
    !== RP.fingerprint({ merchant: 'Costco', date: '2026-07-01', total: 140.36 }));

// A duplicate inside one archive collapses, so a malformed export cannot double-insert.
const dupes = RP.planRestore([arch[0], { ...arch[0], id: 99 }], new Set(), NOW);
check('restore: duplicates within one archive collapse',
  dupes.toImport.length === 1 && dupes.skipped === 1);

// An older/sparser archive must still yield an importable row.
const sparse = RP.planRestore([{ merchant: 'Corner Store' }], new Set(), NOW);
const row = sparse.toImport[0];
check('restore: a sparse row is filled in, not dropped',
  sparse.toImport.length === 1 && row.total === 0 && row.date === '' &&
  Array.isArray(row.allocations) && row.salesTax === null && row.createdAt === NOW);
check('restore: non-array payload yields nothing', RP.planRestore(null, new Set(), NOW).toImport.length === 0);

// ---------------------------------------------------------------------------
// The decimal point Vision turns into a space.
//
// Every string below is verbatim from __tests__/corpus/costco-1.txt. Before the
// MONEY_SPACED fallback, none of these lines yielded an amount at all — the
// synthetic corpus recovered the total on 12.6% of receipts carrying this
// artifact. Fixtures, not paraphrases, because the whole point is that the real
// scanner produces exactly this.
check('spaced decimal: total on its own line',
  C.parseReceipt('COSTCO WHOLESALE\nwx TOTAL\n140. 35').total === 140.35);
check('spaced decimal: labelled amount',
  C.parseReceipt('COSTCO WHOLESALE\nAMOUNT: $140. 35').total === 140.35);
check('spaced decimal: item price',
  C.parseReceipt('COSTCO\nE 1955255 POWER VEG      1. 49 A\nTOTAL      1. 49').total === 1.49);
check('spaced decimal: thousands separator survives it',
  C.parseReceipt('LOWES\nTOTAL      1,234. 56').total === 1234.56);
check('spaced decimal: tax line too',
  C.parseReceipt('SAFEWAY\nSUBTOTAL   10. 00\nSALES TAX   0. 47\nTOTAL   10. 47').taxTotal === 0.47);

// A smudge fused onto the label — "wx TOTAL" in costco-1.txt. This already
// worked; pinned so a future tightening of TOTAL_HINTS cannot quietly undo it.
check('glyph-prefixed label still reads as a total',
  C.parseReceipt('HOME DEPOT\nwx TOTAL      52.10').total === 52.10);

// The guard on the loose pass. A comma before a space is ordinary prose, and
// reading it as money would invent an amount out of an address line, so the
// spaced form accepts a period and the OCR bracket glyphs only.
check('comma-space is not an amount',
  C.parseReceipt('CORNER STORE\nSuite 200, 50 Main St\nTOTAL 7.25').total === 7.25);
check('comma-space alone yields no total',
  C.parseReceipt('CORNER STORE\nSuite 200, 50 Main St').total === null);

// The loose pass runs ONLY when the strict pass came up empty, so a line that
// already parses cannot change meaning. Here "12.99" must win over any reading
// of "3. 50" on the same line.
check('strict match wins; loose never overrides it',
  C.parseReceipt('STAPLES\nTOTAL 12.99 qty 3. 50').total === 12.99);

// A printed rate is still not an amount, on either pass.
check('spaced rate is not mistaken for tax',
  C.parseReceipt('SAFEWAY\nSUBTOTAL 100. 00\nTAX 8. 25%   8. 25\nTOTAL 108. 25').total === 108.25);

// ---------------------------------------------------------------------------
// Splitting sales tax across a split receipt.
//
// The old code rounded each part on its own, which both LOST and INVENTED
// cents. Sales tax flows to Schedule A line 5a, so an over-reported figure is
// an over-claim on a filed return — the invented cent is the worse of the two.
const PR = require('../src/lib/prorate.js');
const sum = (a) => Math.round(a.reduce((s, v) => s + (v || 0), 0) * 100) / 100;

// The three cases that drifted, verbatim. Each previously summed to the wrong
// number; each must now sum to exactly the tax paid.
check('tax split: $1.00 three ways sums to $1.00',
  sum(PR.splitSalesTax(1.00, [1000, 1000, 1000], 3000)) === 1.00);
check('tax split: $0.01 two ways does not become $0.02',
  sum(PR.splitSalesTax(0.01, [5000, 5000], 10000)) === 0.01);
check('tax split: $5.00 seven ways sums to $5.00',
  sum(PR.splitSalesTax(5.00, [1000, 1000, 1000, 1000, 1000, 1000, 1000], 7000)) === 5.00);

// The odd cent goes to exactly one part, not to all of them and not to none.
const three = PR.splitSalesTax(1.00, [1000, 1000, 1000], 3000);
check('tax split: the odd cent lands on one part only',
  JSON.stringify(three) === JSON.stringify([0.34, 0.33, 0.33]), JSON.stringify(three));
check('tax split: $0.01 goes to one part and zero to the other',
  JSON.stringify(PR.splitSalesTax(0.01, [5000, 5000], 10000)) === JSON.stringify([0.01, 0]));

// Unsplit receipts — the overwhelming majority — must be untouched by all this.
check('tax split: a single allocation gets the whole tax',
  JSON.stringify(PR.splitSalesTax(8.25, [10000], 10000)) === JSON.stringify([8.25]));

// Proportional, not merely equal: a 90/10 split gets a 90/10 share of the tax.
check('tax split: follows the allocation weights',
  JSON.stringify(PR.splitSalesTax(10.00, [9000, 1000], 10000)) === JSON.stringify([9, 1]));

// No sales tax recorded means no column value, not a zero — a CPA reading
// "0.00" would conclude the receipt had no tax, which is a different claim
// from "we do not know".
check('tax split: absent tax yields nulls, not zeros',
  JSON.stringify(PR.splitSalesTax(null, [100, 100], 200)) === JSON.stringify([null, null]));
check('tax split: zero tax yields nulls', PR.splitSalesTax(0, [100], 100)[0] === null);

// Allocations covering only part of the receipt carry only that part of the
// tax, rather than silently absorbing all of it.
check('tax split: partial allocations carry a partial share',
  sum(PR.splitSalesTax(10.00, [5000], 10000)) === 5.00);

// Degenerate input must not produce NaN in a tax export.
check('tax split: zero weights do not divide by zero',
  JSON.stringify(PR.splitSalesTax(5.00, [0, 0], 0)) === JSON.stringify([0, 0]));
check('prorate: no weights, no parts', JSON.stringify(PR.prorateCents(100, [])) === JSON.stringify([]));
check('prorate: parts always sum to the whole, over many shapes', (function () {
  for (let total = 1; total <= 40; total++) {
    for (let n = 1; n <= 7; n++) {
      const w = []; for (let i = 0; i < n; i++) w.push(1 + ((total * 7 + i * 13) % 11));
      const parts = PR.prorateCents(total, w);
      if (parts.reduce((s, v) => s + v, 0) !== total) return false;
      if (parts.some((v) => v < 0)) return false;
    }
  }
  return true;
})());
// ---------------------------------------------------------------------------
// Renaming a category is a data migration (D-050).
//
// "Meals & Entertainment" became "Business Meals" because entertainment has
// been nondeductible since the TCJA and the Schedule C instructions say twice
// "Do not include entertainment expenses on this line" — the old name invited
// filing an entertainment receipt into a 50%-deductible bucket.
//
// The name is a string on every saved receipt AND inside every allocation AND
// inside every exported archive, so the old name keeps arriving forever.
check('rename: the old name maps to the new one',
  C.canonicalCategory('Meals & Entertainment') === 'Business Meals');
check('rename: an unrelated category passes through untouched',
  C.canonicalCategory('Insurance') === 'Insurance');
check('rename: surrounding whitespace still resolves',
  C.canonicalCategory('  Meals & Entertainment  ') === 'Business Meals');
check('rename: null and undefined do not throw',
  C.canonicalCategory(null) === null && C.canonicalCategory(undefined) === undefined);
check('rename: the old name is gone from the category list',
  C.CATEGORIES.every(function (c) { return c.name !== 'Meals & Entertainment'; }));
check('rename: the new category kept the TXF code', C.TXF_CODES['Business Meals'] === 294);
check('rename: the old name has no TXF code', C.TXF_CODES['Meals & Entertainment'] === undefined);
check('rename: a restaurant receipt lands in Business Meals',
  C.parseReceipt('THE RUSTY GRILL\nSERVER: MAY\nTOTAL 42.00').category === 'Business Meals');

// The label now matches the form. The 2025 instructions head this line
// "Deductible meals" and state "In most cases, the percentage is 50%".
check('rename: the label matches the 2025 form wording',
  C.CATEGORIES.filter(function (c) { return c.name === 'Business Meals'; })[0].scheduleC
    === 'Line 24b — Deductible meals (50%)');

// The migration rewrites allocations with a plain string replace on the QUOTED
// JSON form. This asserts the assumption that makes that safe: only the
// category value changes, the result is still valid JSON, and a Schedule C
// label or note mentioning the same words is untouched.
const allocBefore = JSON.stringify([
  { category: 'Meals & Entertainment', scheduleC: 'Line 24b — Meals (50% deductible)', amount: 12.34 },
  { category: 'Insurance', scheduleC: 'Line 15 — Insurance', amount: 5 },
]);
const allocAfter = allocBefore.split(JSON.stringify('Meals & Entertainment'))
  .join(JSON.stringify('Business Meals'));
const reparsed = JSON.parse(allocAfter);
check('migration: allocation category is rewritten', reparsed[0].category === 'Business Meals');
check('migration: the amount is untouched', reparsed[0].amount === 12.34);
check('migration: a label mentioning the same words is untouched',
  reparsed[0].scheduleC === 'Line 24b — Meals (50% deductible)');
check('migration: other allocations are untouched',
  reparsed[1].category === 'Insurance' && reparsed[1].amount === 5);

// Restore must map on the way in, or an old archive resurrects a category that
// no longer exists — and would export with no TXF code at all.
const oldArchive = RP.planRestore([{
  merchant: 'The Rusty Grill', date: '2026-07-01', total: 42,
  category: 'Meals & Entertainment',
  allocations: [{ category: 'Meals & Entertainment', scheduleC: '', amount: 42 }],
}], new Set(), NOW);
check('restore: an old archive imports under the new name',
  oldArchive.toImport[0].category === 'Business Meals');
check('restore: allocations inside an old archive are mapped too',
  oldArchive.toImport[0].allocations[0].category === 'Business Meals');

// ---------------------------------------------------------------------------
// Schedule C line 20a — the one uncovered line that is actually receipt-shaped.
//
// The 2025 instructions split line 20 cleanly: "If you rented or leased
// vehicles, machinery, or equipment, enter on line 20a" vs "Enter on line 20b
// amounts paid to rent or lease other property, such as office space in a
// building." Renting a lift produces a receipt; a mortgage interest statement
// and a pension plan filing do not, which is why those lines stay uncovered.
check('20a: the category exists and names the right line',
  C.CATEGORIES.filter(function (c) { return c.name === 'Equipment Rental'; })[0].scheduleC
    === 'Line 20a — Rent/lease: vehicles, machinery, equipment');
check('20a: refnum 299 ("Rent on vehicles, mach, eq")', C.TXF_CODES['Equipment Rental'] === 299);
check('20a: an equipment rental receipt lands there',
  C.parseReceipt('SUNBELT RENTALS\nSCISSOR LIFT\nTOTAL 240.00').category === 'Equipment Rental',
  C.parseReceipt('SUNBELT RENTALS\nSCISSOR LIFT\nTOTAL 240.00').category);
// 20b is space, and must not be pulled into 20a by the new keywords.
check('20b: office space rent still lands in Rent & Lease',
  C.parseReceipt('REGUS\nOFFICE RENT\nMONTHLY RENT\nTOTAL 800.00').category === 'Rent & Lease',
  C.parseReceipt('REGUS\nOFFICE RENT\nMONTHLY RENT\nTOTAL 800.00').category);
// A car rented on a business trip is travel (24a), not 20a. Left deliberately.
check('24a: a rental car on a trip still lands in Travel',
  C.parseReceipt('HERTZ\nRENTAL CAR\nTOTAL 310.00').category === 'Travel & Lodging',
  C.parseReceipt('HERTZ\nRENTAL CAR\nTOTAL 310.00').category);

// ---------------------------------------------------------------------------
// Three bugs from Tyler's first real diagnostics export (6 receipts, r19).
// Full receipts live in __tests__/corpus/; these pin the specific behaviours.

// 1. STACKED COLUMNS — the total was read as the subtotal.
//
// A real Target receipt prints every label, then every value, so the amounts
// line up by position rather than adjacency. "amount on this line or the next"
// handed TOTAL the subtotal and the receipt exported $1.50 light — silently,
// because $25.00 is a real number printed on the receipt.
const column = C.parseReceipt(
  'Glen Allen Broad St\nFURNITURE\n074110260 Room Esntls\nT\n$25.00\n' +
  'SUBTOTAL\nT = VA TAX 6.00000 on $25.00\nTOTAL\n$25.00\n$1.50\n$26.50\n' +
  '*2697 VISA CHARGE\n$26.50');
check('stacked columns: total is the total, not the subtotal', column.total === 26.50, column.total);
check('stacked columns: tax still reads correctly', column.taxTotal === 1.50, column.taxTotal);

// The repair must NOT fire on a tax-inclusive receipt where the total really
// does equal the subtotal. The guard is that subtotal + tax has to appear
// verbatim somewhere; here it does not, so the total stands.
const inclusive = C.parseReceipt(
  'CORNER STORE\nSUBTOTAL   10.00\nTAX INCLUDED   0.60\nTOTAL   10.00');
check('tax-inclusive receipt is left alone', inclusive.total === 10.00, inclusive.total);

// 2. PROMOTIONAL FOOTER — a coupon must not decide the category.
//
// A real Bass Pro receipt for fishing bait ends with a coupon for the
// Islamorada Fish Company RESTAURANT. That single word filed a bait purchase
// as a 50%-deductible business meal.
const promo = C.parseReceipt(
  'Bass Pro Shops\nYellow Replacement Ba\n$6.99\nTOTAL\n$14.82\n' +
  'Keep In Touch!\nFacebook.com/BassProShops\n' +
  'Bring your Bass Pro Shops receipt to our Islamorada Fish Company\n' +
  'Restaurant and receive $5 off your food purchase of $20.');
check('promo footer does not create a business meal', promo.category !== 'Business Meals', promo.category);

// A tail hit is not thrown away — it just cannot win alone. With a real body
// signal present, the category is still decided by the body.
const bodyWins = C.parseReceipt(
  'HOME DEPOT\nLUMBER  20.00\nTOTAL  20.00\nKeep In Touch!\nVisit our Restaurant');
check('body signal still wins over a tail hit',
  bodyWins.category === 'Supplies & Materials', bodyWins.category);

// The marker is only searched in the BACK HALF, because these phrases appear
// legitimately near the top: a real Cabelas receipt has "NOW HIRING" on line 3,
// and cutting there would discard the entire purchase.
const earlyMarker = C.parseReceipt(
  'NOW HIRING\nAPPLY ONLINE\nHOME DEPOT\nLUMBER 30.00\nDRYWALL 10.00\nTOTAL 40.00');
check('an early promo phrase does not truncate the receipt',
  earlyMarker.total === 40.00 && earlyMarker.category === 'Supplies & Materials',
  earlyMarker.category + '/' + earlyMarker.total);

// 3. SLOGAN — some receipts never print the store's name.
//
// A real Home Depot receipt opens "How doers get more done." across two lines.
// The merchant parsed as "How doers" and nothing matched, so a hardware
// purchase landed Uncategorized.
const slogan = C.parseReceipt(
  'How doers\nget more done.\n421 ALAKAWA STREET, HONOLULU,\n, HI 96817\n' +
  'SUBTOTAL\n71.90\nSALES TAX\n3.39\nTOTAL\n$75.29');
check('slogan names the merchant', slogan.merchant === 'Home Depot', slogan.merchant);
check('slogan reaches the right category',
  slogan.category === 'Supplies & Materials', slogan.category);
// Matching is whitespace-flattened because OCR wraps the slogan mid-phrase.
check('slogan matches across a line break',
  C.parseReceipt('How doers\nget more done.\nTOTAL 5.00').merchant === 'Home Depot');

// ---------------------------------------------------------------------------
// Money fields have to let you finish typing.
//
// The receipt edit fields were controlled inputs bound to a NUMBER, so every
// keystroke went text -> number -> text and anything not yet a finished number
// was erased on the way back. The decimal point could never be entered AT ALL:
// "1." parsed to 1 and rendered as "1". Every edit was silently integer-only.
// Tyler hit it correcting a sales tax to $0.40.
const MI = require('../src/lib/moneyInput.js');
const keystrokes = (s) => MI.sanitizeMoneyText(s);

// The exact sequence that failed. Each of these is a legal STATE on the way to
// a number, and a field that erases them is unusable.
check('money: a lone zero survives', keystrokes('0') === '0');
check('money: a lone dot survives', keystrokes('.') === '.');
check('money: "0." survives', keystrokes('0.') === '0.');
check('money: "0.4" survives', keystrokes('0.4') === '0.4');
check('money: "0.40" is reached', keystrokes('0.40') === '0.40');
check('money: a trailing dot is not eaten', keystrokes('1.') === '1.');

// ...and the values those states represent. "" and "." are not yet numbers,
// and null means "no value", not "zero" — a receipt with no recorded tax is a
// different claim from one with zero tax.
check('money: an unfinished entry has no value',
  MI.moneyValue('') === null && MI.moneyValue('.') === null);
check('money: "0." has no value yet', MI.moneyValue('0.') === null || MI.moneyValue('0.') === 0);
check('money: "0.40" is forty cents', MI.moneyValue('0.40') === 0.4);
check('money: ".4" is forty cents', MI.moneyValue('.4') === 0.4);
check('money: a real amount parses', MI.moneyValue('26.50') === 26.5);

// Cleaning, without destroying an in-progress entry.
check('money: letters are dropped', keystrokes('12a.3b4') === '12.34');
check('money: a comma becomes a decimal point', keystrokes('1,50') === '1.50');
check('money: only the first separator survives', keystrokes('1.2.3') === '1.23');
check('money: cents are capped at two places', keystrokes('1.2345') === '1.23');
check('money: leading zeros collapse but 0. is kept',
  keystrokes('007') === '7' && keystrokes('0.5') === '0.5');
check('money: empty stays empty', keystrokes('') === '');
check('money: null and undefined do not throw',
  keystrokes(null) === '' && keystrokes(undefined) === '');
// Truncating rather than rounding matters mid-keystroke: rounding would change
// digits the user already typed while they are still typing more.
check('money: cents truncate, never round', keystrokes('1.999') === '1.99');

// ---------------------------------------------------------------------------
// Export ranges and filenames (exportRange.js)
//
// Every export used to be labelled with the current year and contain ALL
// receipts, so `taxtrail-2026.csv` could hold three years of data and last
// year's return could not be exported at all.
// ---------------------------------------------------------------------------
const ER = require('../src/lib/exportRange.js');

const RANGE_NOW = new Date(2026, 7, 30);            // 30 Aug 2026, local time
const RCPTS = [
  { id: 1, date: '2026-08-15', total: 10 },
  { id: 2, date: '2026-01-01', total: 20 },   // the timezone trap, see below
  { id: 3, date: '2025-12-31', total: 30 },
  { id: 4, date: '2025-06-01', total: 40 },
  { id: 5, date: '', total: 50 },             // undated
];
const ids = (rs) => rs.map((r) => r.id).join(',');

check('range: ytd covers Jan 1 to today of the current year',
  ids(ER.filterByRange(RCPTS, ER.makeRange('ytd', { now: RANGE_NOW })).receipts) === '1,2',
  ids(ER.filterByRange(RCPTS, ER.makeRange('ytd', { now: RANGE_NOW })).receipts));
check('range: a whole year excludes the year either side',
  ids(ER.filterByRange(RCPTS, ER.makeRange('year', { year: 2025 })).receipts) === '3,4',
  ids(ER.filterByRange(RCPTS, ER.makeRange('year', { year: 2025 })).receipts));
check('range: all keeps everything, undated included',
  ER.filterByRange(RCPTS, ER.makeRange('all')).receipts.length === 5);
check('range: custom bounds are inclusive at both ends',
  ids(ER.filterByRange(RCPTS, ER.makeRange('custom', { from: '2025-12-31', to: '2026-01-01' })).receipts) === '2,3',
  ids(ER.filterByRange(RCPTS, ER.makeRange('custom', { from: '2025-12-31', to: '2026-01-01' })).receipts));
check('range: a backwards custom range is swapped, not made empty',
  ids(ER.filterByRange(RCPTS, ER.makeRange('custom', { from: '2026-01-01', to: '2025-12-31' })).receipts) === '2,3');

// A dateless receipt is unplaceable, not "outside the range". Dropping it from
// a tax export silently is how a deduction goes missing, so it is reported.
const ytd = ER.filterByRange(RCPTS, ER.makeRange('ytd', { now: RANGE_NOW }));
check('range: an undated receipt is reported, never silently dropped',
  ytd.undated.length === 1 && ytd.undated[0].id === 5);
check('range: undated receipts are not counted as in-range',
  ytd.receipts.every((r) => r.id !== 5));

// THE TIMEZONE TRAP. `new Date('2026-01-01')` is UTC midnight, which is
// 2025-12-31 anywhere in the US — so a Date-based year filter drops New Year's
// Day receipts for every American user. Comparing ISO strings has no timezone
// to get wrong. This test is the reason exportRange.js never constructs a Date
// from a receipt's date.
check('range: Jan 1 belongs to its own year, not the previous one (TZ trap)',
  ER.inRange('2026-01-01', ER.makeRange('year', { year: 2026 })) === true &&
  ER.inRange('2026-01-01', ER.makeRange('year', { year: 2025 })) === false);
check('range: Dec 31 belongs to its own year (TZ trap, other end)',
  ER.inRange('2025-12-31', ER.makeRange('year', { year: 2025 })) === true &&
  ER.inRange('2025-12-31', ER.makeRange('year', { year: 2026 })) === false);

// Filenames say what the file holds and when it was made. Exporting twice used
// to produce the same name twice, which iOS resolves by appending "(1)".
check('filename: a whole year',
  ER.exportFileName('taxtrail', 'csv', ER.makeRange('year', { year: 2025 }), RANGE_NOW)
    === 'taxtrail-2025-exported-2026-08-30.csv',
  ER.exportFileName('taxtrail', 'csv', ER.makeRange('year', { year: 2025 }), RANGE_NOW));
check('filename: year to date',
  ER.exportFileName('taxtrail', 'txf', ER.makeRange('ytd', { now: RANGE_NOW }), RANGE_NOW)
    === 'taxtrail-2026-ytd-exported-2026-08-30.txf');
check('filename: everything',
  ER.exportFileName('taxtrail', 'xlsx', ER.makeRange('all'), RANGE_NOW)
    === 'taxtrail-all-exported-2026-08-30.xlsx');
check('filename: a custom range spells out both ends',
  ER.exportFileName('taxtrail', 'csv', ER.makeRange('custom', { from: '2026-01-01', to: '2026-06-30' }), RANGE_NOW)
    === 'taxtrail-2026-01-01-to-2026-06-30-exported-2026-08-30.csv',
  ER.exportFileName('taxtrail', 'csv', ER.makeRange('custom', { from: '2026-01-01', to: '2026-06-30' }), RANGE_NOW));

// isoDay must use the DEVICE's calendar day. toISOString() would report the UTC
// day, which is tomorrow for anyone east of Greenwich late in the evening.
check('filename: the stamp is the local calendar day, not the UTC one',
  ER.isoDay(new Date(2026, 0, 1, 23, 30)) === '2026-01-01',
  ER.isoDay(new Date(2026, 0, 1, 23, 30)));

// The picker offers years that HAVE receipts. A fixed "this year / last year"
// would show an empty January and hide a year the user has data for.
check('range: years present, newest first',
  ER.yearsPresent(RCPTS).join(',') === '2026,2025', ER.yearsPresent(RCPTS).join(','));
check('range: no receipts means no years, not a crash',
  ER.yearsPresent([]).length === 0 && ER.yearsPresent(null).length === 0);

// ---------------------------------------------------------------------------
// Did the user have to correct the parser? (edited.js)
//
// Tyler asked for `edited: true` in diagnostics. The flag is derived from a
// snapshot of the classifier's own output rather than tracked, so there is no
// bookkeeping to fall out of sync — and the snapshot turns every correction
// into a labelled fixture.
// ---------------------------------------------------------------------------
const ED = require('../src/lib/edited.js');

const SNAP = { merchant: 'Target', date: '2026-08-15', total: 25.00, salesTax: 1.5, category: 'Supplies & Materials', confidence: 'high' };
const asStored = (over) => Object.assign({ merchant: 'Target', date: '2026-08-15', total: 25.00, salesTax: 1.5, category: 'Supplies & Materials' }, over || {});

check('edited: an untouched receipt is not edited',
  ED.wasEdited(SNAP, asStored()) === false);
check('edited: a corrected total is edited, and says which field',
  ED.wasEdited(SNAP, asStored({ total: 26.50 })) === true &&
  ED.changedFields(SNAP, asStored({ total: 26.50 })).join(',') === 'total',
  JSON.stringify(ED.changedFields(SNAP, asStored({ total: 26.50 }))));
check('edited: several corrections are all reported',
  ED.changedFields(SNAP, asStored({ total: 26.5, category: 'Business Meals' })).join(',') === 'total,category');

// Tyler's two real corrections, which are what this exists to capture.
check('edited: Safeway tax 3.49 -> 0.40 is a salesTax correction',
  ED.changedFields({ salesTax: 3.49 }, { salesTax: 0.40 }).join(',') === 'salesTax');
check('edited: Target total 25.00 -> 26.50 is a total correction',
  ED.changedFields({ total: 25.00 }, { total: 26.50 }).join(',') === 'total');

// NULL, not false. A row scanned before the snapshot column existed has no
// evidence either way, and reporting it as "unedited" would credit the parser
// with an answer nobody checked — inflating every future accuracy measurement.
check('edited: no snapshot means unknown, never "not edited"',
  ED.wasEdited(null, asStored()) === null &&
  ED.changedFields(null, asStored()) === null);
check('edited: a corrupt snapshot reads as unknown rather than throwing',
  ED.readSnapshot('{not json') === null && ED.wasEdited(ED.readSnapshot('{not json'), asStored()) === null);
check('edited: a JSON snapshot round-trips',
  ED.readSnapshot(JSON.stringify(SNAP)).merchant === 'Target');

// Money compares in whole cents: float arithmetic makes a sub-cent difference
// a real possibility, and it is not a user correction.
check('edited: a sub-cent float difference is not a correction',
  ED.wasEdited({ total: 0.1 + 0.2 }, { total: 0.3 }) === false, String(0.1 + 0.2));
check('edited: null tax and a typed tax are different',
  ED.changedFields({ salesTax: null }, { salesTax: 1.5 }).join(',') === 'salesTax');
check('edited: null tax left alone is not a correction',
  ED.wasEdited({ salesTax: null, merchant: '', date: '', total: null, category: '' },
               { salesTax: null, merchant: '', date: '', total: null, category: '' }) === false);

// Merchant compares case- and whitespace-insensitively: "target" and "Target "
// are the same answer, and flagging them would bury real corrections in noise.
check('edited: merchant case and padding are not a correction',
  ED.wasEdited({ merchant: 'target ' }, { merchant: 'Target' }) === false);

// Notes and taxRate are deliberately NOT compared. Notes are never parsed, and
// taxRate has four possible sources (printed, city memory, derived, last used),
// so a difference there says nothing about the parser.
check('edited: notes are not evidence about the parser',
  ED.COMPARED.indexOf('notes') === -1 && ED.COMPARED.indexOf('taxRate') === -1);

// snapshotOf freezes the CLASSIFIER's answer. taxTotal is the classifier's name
// for sales tax, and a zero or absent one is null (no value), not 0.
const snapped = ED.snapshotOf({ merchant: 'Costco', date: '2026-08-01', total: 140.35, taxTotal: 0, category: 'Uncategorized', confidence: 'low' });
check('edited: snapshotOf maps taxTotal -> salesTax and 0 -> null',
  snapped.salesTax === null && snapped.total === 140.35 && snapped.merchant === 'Costco',
  JSON.stringify(snapped));
check('edited: snapshotOf on an empty parse does not throw',
  ED.snapshotOf({}).merchant === '' && ED.snapshotOf(null).total === null);

// ---------------------------------------------------------------------------
// The hidden developer switch (devMode.js)
//
// Seven taps on the version stamp. Pure so the rule is a test rather than
// something verified by tapping a phone seven times.
// ---------------------------------------------------------------------------
const DM = require('../src/lib/devMode.js');

// A deliberate run of taps unlocks; each is 200ms after the last.
let st = { count: 0, lastAt: 0 };
let unlockedAt = 0;
for (let i = 1; i <= DM.TAPS_TO_UNLOCK; i++) {
  st = DM.tap(st, i * 200);
  if (st.unlocked) unlockedAt = i;
}
check(`devmode: ${DM.TAPS_TO_UNLOCK} quick taps unlock, and not fewer`,
  unlockedAt === DM.TAPS_TO_UNLOCK, unlockedAt);

// A slow tap restarts the count — otherwise seven presses spread over a minute
// of idle scrolling would enable it by accident.
let slow = { count: 0, lastAt: 0 };
for (let i = 0; i < 6; i++) slow = DM.tap(slow, i * 200);
const afterPause = DM.tap(slow, 6 * 200 + DM.TAP_GAP_MS + 1);
check('devmode: a pause restarts the count',
  afterPause.unlocked === false && afterPause.count === 1, JSON.stringify(afterPause));

// Silent the whole way. A countdown tells someone who tapped by accident that
// there is something here to find, which is the opposite of a hidden control
// (Tyler's call, 2026-09-02). Every tap before the unlock says nothing.
let quiet = { count: 0, lastAt: 0 };
let saidSomething = false;
for (let i = 1; i < DM.TAPS_TO_UNLOCK; i++) {
  quiet = DM.tap(quiet, i * 100);
  if (quiet.message !== null) saidSomething = true;
}
check('devmode: nothing is announced before the unlock',
  saidSomething === false && quiet.unlocked === false, quiet.message);

const revealed = DM.tap(quiet, DM.TAPS_TO_UNLOCK * 100);
check('devmode: the confirmation only appears after the unlock',
  revealed.unlocked === true && typeof revealed.message === 'string', JSON.stringify(revealed));

check('devmode: a null starting state does not throw',
  DM.tap(null, 0).count === 1);

// ---------------------------------------------------------------------------
// Feedback attachments (feedback.js)
//
// This is where the "Data Not Collected" label is kept or lost, so the rules
// are tested rather than trusted. Apple's optional-disclosure criteria and the
// reasoning are in feedback.js and D-059.
// ---------------------------------------------------------------------------
const FB = require('../src/lib/feedback.js');

const MB = 1024 * 1024;
const imgs = [
  { id: 1, imagePath: '/a.jpg', size: 3 * MB },
  { id: 2, imagePath: '/b.jpg', size: 3 * MB },
  { id: 3, imagePath: '/c.jpg', size: 3 * MB },
  { id: 4, imagePath: '/d.jpg', size: 3 * MB },
];

// A bounced support email is a SILENT failure — the user tapped Send, watched it
// leave, and nothing arrived. So the cap is enforced, and what did not fit is
// reported rather than dropped quietly.
const picked = FB.selectImages(imgs, 8 * MB);
check('feedback: images are capped at the size limit',
  picked.chosen.length === 2 && picked.bytes === 6 * MB, JSON.stringify(picked.bytes));
check('feedback: what did not fit is counted, not silently dropped',
  picked.skipped === 2, picked.skipped);
check('feedback: everything fits when it fits',
  FB.selectImages(imgs, 100 * MB).skipped === 0);
check('feedback: a receipt with no image is never attached',
  FB.selectImages([{ id: 9, imagePath: null, size: 10 }], 8 * MB).chosen.length === 0);
check('feedback: a zero-byte or unreadable image is skipped',
  FB.selectImages([{ id: 9, imagePath: '/x.jpg', size: 0 }], 8 * MB).chosen.length === 0);
check('feedback: no receipts does not throw',
  FB.selectImages([], 8 * MB).chosen.length === 0 && FB.selectImages(null).chosen.length === 0);

// The body restates what was attached, so a user reading the sent message later
// can still see what they sent — "it is clear to the user what data is
// collected" has to be true in the artifact, not only in a dismissed screen.
const bodyNone = FB.buildBody({ message: 'hello', version: 'v1 r23', receiptCount: 4 });
check('feedback: attaching nothing says so in the body',
  bodyNone.indexOf('Attached: nothing') !== -1, bodyNone);
check('feedback: the message and version survive into the body',
  bodyNone.indexOf('hello') === 0 && bodyNone.indexOf('v1 r23') !== -1);

const bodyBoth = FB.buildBody({
  message: 'wrong total', version: 'v1 r23', receiptCount: 1,
  includeDiagnostics: true, includeImages: true, imageCount: 1,
});
check('feedback: each attachment is named in the body',
  bodyBoth.indexOf(FB.ATTACHMENT_LABELS.diagnostics) !== -1
  && bodyBoth.indexOf(FB.ATTACHMENT_LABELS.images) !== -1, bodyBoth);

// The label text is what the user reads on the checkbox AND in the sent mail.
// "no photos" on the diagnostics option is load-bearing: it is the difference
// between someone attaching receipt text and thinking they attached pictures.
check('feedback: the diagnostics option states that it carries no photos',
  /no photos/i.test(FB.ATTACHMENT_LABELS.diagnostics), FB.ATTACHMENT_LABELS.diagnostics);

check('feedback: a scan report and general feedback have distinguishable subjects',
  FB.buildSubject('scan', 'v1').indexOf('scanning problem') !== -1
  && FB.buildSubject('general', 'v1').indexOf('scanning problem') === -1);

// ---------------------------------------------------------------------------
// Merchant from the shop's own domain (D-063)
//
// Real receipts routinely yield nothing usable from their header. Every one of
// these came out of the corpus wrong, and the merchant is what a CPA reads on
// the export and what merchant-memory keys off.
// ---------------------------------------------------------------------------
const bp = C.parseReceipt(fx('corpus/basspro-promo-footer-2026-08-02.txt'));
check('merchant: Bass Pro from its domain, not the truncated header',
  bp.merchant === 'Bass Pro Shops', bp.merchant);

const cab = C.parseReceipt(fx('corpus/cabelas-2026-08-08.txt'));
check("merchant: Cabela's from a domain OCR broke as \"CABELAS. COM\"",
  cab.merchant === "Cabela's", cab.merchant);

// THE TRAP. This receipt has an entire second receipt appended to it, so
// "cabelas. com/careers" appears at line 43 — after "target circle" at line 27.
// Taking any match would name it Cabela's; taking the EARLIEST names it Target.
const tgt = C.parseReceipt(fx('corpus/target-column-2026-08-07.txt'));
check('merchant: the earliest marker wins, so an appended receipt cannot steal it',
  tgt.merchant === 'Target', tgt.merchant);
check('merchant: fixing Target did not disturb its total', tgt.total === 26.50, tgt.total);

const sfw = C.parseReceipt(fx('corpus/safeway-double-column.txt'));
check('merchant: trailing OCR junk is dropped ("Safeway €)." -> "Safeway")',
  sfw.merchant === 'Safeway', sfw.merchant);

// A slogan still outranks a domain: the Home Depot receipt never prints the
// name and the slogan is the stronger signal.
const hd = C.parseReceipt(fx('corpus/homedepot-slogan-2026-08-17.txt'));
check('merchant: a slogan still outranks a domain marker',
  hd.merchant === 'Home Depot' && hd.category === 'Supplies & Materials', hd.merchant);

// The two Costco receipts print no name and no domain — OCR mangled the header
// to "Bw Yai Grup" and "Howat Kai #1", because a Costco receipt prints the
// warehouse location and never the word Costco. There is nothing to read, so
// the merchant comes from the receipt's own vocabulary instead (FINGERPRINTS).
const cos = C.parseReceipt(fx('corpus/costco-1.txt'));
check('merchant: Costco from its receipt vocabulary, with no name on the paper',
  cos.merchant === 'Costco' && cos.total === 140.35, `${cos.merchant} / ${cos.total}`);
const cos2 = C.parseReceipt(fx('corpus/costco-2-fsa.txt'));
check('merchant: the second Costco dump too, from a different marker set',
  cos2.merchant === 'Costco' && cos2.total === 172.37, `${cos2.merchant} / ${cos2.total}`);

// The guard that makes the above safe, and the reason two markers are required:
// Safeway prints "TOTAL NUMBER OF ITEMS SOLD" as well. On a one-marker
// threshold every Safeway receipt would have been renamed Costco. Pinned so a
// later marker addition cannot quietly lower the bar.
check('merchant: one shared marker is not a fingerprint — Safeway stays Safeway',
  sfw.merchant === 'Safeway', sfw.merchant);

// ---- Moving trucks land on Schedule C line 20a, not Travel (D-068) ----
//
// The IRS line is what the rental is FOR, not what it has wheels on: 24a is
// travel away from home overnight, 20a is "vehicles, machinery, or equipment"
// rented to do a job. So Hertz and U-Haul go to different lines on purpose.

const uhaul = C.classify(
  'U-HAUL TRUCK RENTAL\n2211 Kalihi St\nHonolulu HI\n' +
  'TRUCK 15FT   1 DAY\nMILEAGE 42 @ 0.99\nENV COVERAGE\nTOTAL  118.57',
  'U-Haul');
check('trucks: U-Haul is Equipment Rental (line 20a)',
  uhaul.name === 'Equipment Rental', uhaul.name);

const penske = C.classify('PENSKE TRUCK RENTAL\nRESERVATION 88213\n26FT BOX\nTOTAL 249.00',
  'Penske Truck Rental');
check('trucks: Penske too', penske.name === 'Equipment Rental', penske.name);

const ryder = C.classify('RYDER TRUCK RENTAL\nUNIT 4471\nDAILY RATE\nTOTAL 310.00',
  'Ryder Truck Rental');
check('trucks: Ryder too', ryder.name === 'Equipment Rental', ryder.name);

// Each truck brand has a sibling business that a bare brand keyword would
// misfile. These are the cases that forced every keyword to be scoped.
const storage = C.classify('U-HAUL SELF STORAGE\nUNIT 214\nMONTHLY RENT\nTOTAL 89.00', 'U-Haul');
check('trucks: U-Haul SELF STORAGE stays on line 20b, not 20a',
  storage.name === 'Rent & Lease', storage.name);

const dealer = C.classify('PENSKE CHEVROLET\nOIL CHANGE\nTOTAL 79.00', 'Penske Chevrolet');
check('trucks: a Penske DEALERSHIP is not a truck rental',
  dealer.name !== 'Equipment Rental', dealer.name);

// The collision this could easily have caused: Budget is two businesses.
// Travel & Lodging owns "budget rent"; Equipment Rental owns "budget truck".
const budgetCar = C.classify('BUDGET RENT A CAR\nLIHUE AIRPORT\nCOMPACT 3 DAYS\nTOTAL 187.44',
  'Budget Rent A Car');
check('trucks: a Budget CAR rental is still Travel (line 24a)',
  budgetCar.name === 'Travel & Lodging', budgetCar.name);

const budgetTruck = C.classify('BUDGET TRUCK RENTAL\n16FT TRUCK\nONE WAY\nTOTAL 232.10',
  'Budget Truck Rental');
check('trucks: a Budget TRUCK rental is Equipment Rental (line 20a)',
  budgetTruck.name === 'Equipment Rental', budgetTruck.name);

// Passenger-car rentals must not have been dragged along by the change.
const hertz = C.classify('HERTZ\nRENTAL CAR\nMIDSIZE 2 DAYS\nTOTAL 143.88', 'Hertz');
check('trucks: Hertz is untouched and still Travel',
  hertz.name === 'Travel & Lodging', hertz.name);

// And the line label the export depends on.
check('trucks: the 20a label is what the exporter writes',
  uhaul.scheduleC.indexOf('20a') !== -1, uhaul.scheduleC);

// ---- Free-scan meter (capture screen, free tier only) ----

check('meter: Pro sees no meter at all, by design',
  G.freeScanMeter({ isPro: true, scansThisMonth: 3, limit: 10 }) === null, 'not null');

const fresh = G.freeScanMeter({ isPro: false, scansThisMonth: 0, limit: 10 });
check('meter: a fresh month is an empty bar and full headroom',
  fresh.remaining === 10 && fresh.fill === 0 && !fresh.exhausted, JSON.stringify(fresh));

const mid = G.freeScanMeter({ isPro: false, scansThisMonth: 3, limit: 10 });
check('meter: counts what is LEFT, not what is spent',
  mid.remaining === 7 && mid.label === '7 of 10 free scans left this month', mid.label);

// The bar fills as the month is spent, so the warning colour at the limit has
// a bar to be drawn on. Filling it with the fraction REMAINING made the
// exhausted bar 0% wide — the one state the colour existed for.
check('meter: the bar tracks what is used, so it is full when exhausted',
  mid.fill === 0.3, String(mid.fill));

const one = G.freeScanMeter({ isPro: false, scansThisMonth: 9, limit: 10 });
check('meter: the last scan reads singular, not "1 of 10 free scans"',
  one.label === '1 free scan left this month', one.label);

const spent = G.freeScanMeter({ isPro: false, scansThisMonth: 10, limit: 10 });
check('meter: at the limit it is exhausted, with a full bar',
  spent.remaining === 0 && spent.exhausted && spent.fill === 1, JSON.stringify(spent));

// The case that produces "-2 left" if nobody clamps: a restored archive or a
// month boundary can put the count past the limit.
const over = G.freeScanMeter({ isPro: false, scansThisMonth: 14, limit: 10 });
check('meter: scanning past the limit still reads 0 left, never negative',
  over.remaining === 0 && over.used === 10 && over.fill === 1, JSON.stringify(over));

// `exhausted` delegates to isOverFreeLimit rather than restating it, so this
// cannot drift. Asserted on both sides of the boundary anyway, because the
// delegation is the thing worth pinning.
check('meter: exhausted IS the gate, on both sides of the boundary',
  G.freeScanMeter({ isPro: false, scansThisMonth: 9, limit: 10 }).exhausted ===
    G.isOverFreeLimit({ isPro: false, scansThisMonth: 9, limit: 10 }) &&
  G.freeScanMeter({ isPro: false, scansThisMonth: 10, limit: 10 }).exhausted ===
    G.isOverFreeLimit({ isPro: false, scansThisMonth: 10, limit: 10 }) &&
  G.freeScanMeter({ isPro: false, scansThisMonth: 10, limit: 10 }).exhausted === true,
  'disagree');

// ---------------------------------------------------------------------------
// paths.js — receipt photographs survive the container path changing.
//
// The bug these pin: iOS moved the app's Data container between build 5 and
// build 6, every row still held a path under the old container UUID, and the
// Receipts tab showed receipts with no photographs. The files had not moved
// relative to the container; the stored string had gone stale.
const P = require('../src/lib/paths.js');

const OLD = 'file:///var/mobile/Containers/Data/Application/AAAA-1111/Documents/receipts/2026-01-02.jpg';
const NEW_DIR = 'file:///var/mobile/Containers/Data/Application/BBBB-2222/Documents/';

check('paths: an absolute URI stores as a relative one',
  P.storedPath(OLD) === 'receipts/2026-01-02.jpg', P.storedPath(OLD));

check('paths: an already-stored path is left alone',
  P.storedPath('receipts/x.jpg') === 'receipts/x.jpg', P.storedPath('receipts/x.jpg'));

check('paths: a bare file name is refused too, for the same reason',
  P.storedPath('x.jpg') === null, P.storedPath('x.jpg'));

// Guessing here would be worse than refusing: relocating a path from some
// other directory names a file that does not exist, and whatever deletes it
// then reports success while the real photograph stays on the device.
check('paths: a path outside the receipts directory is refused, not relocated',
  P.storedPath('file:///var/tmp/ImageManipulator/ABC.jpg') === null,
  P.storedPath('file:///var/tmp/ImageManipulator/ABC.jpg'));

check('paths: no documentDirectory means no path, never a relative one',
  P.absolutePath('receipts/x.jpg', null) === null, P.absolutePath('receipts/x.jpg', null));

check('paths: the write directory and the read path are joined the same way',
  P.dirPath('file:///docs') === 'file:///docs/receipts/'
    && P.dirPath('file:///docs/') === 'file:///docs/receipts/'
    && P.dirPath(null) === null,
  P.dirPath('file:///docs'));

check('paths: null in, null out', P.storedPath(null) === null && P.absolutePath(null, NEW_DIR) === null, 'not null');

// The whole point: a row written under the OLD container resolves against the
// NEW one without any migration having run.
check('paths: a stale absolute row still resolves to today\'s container',
  P.absolutePath(OLD, NEW_DIR) === NEW_DIR + 'receipts/2026-01-02.jpg', P.absolutePath(OLD, NEW_DIR));

check('paths: a stored path resolves to today\'s container',
  P.absolutePath('receipts/x.jpg', NEW_DIR) === NEW_DIR + 'receipts/x.jpg',
  P.absolutePath('receipts/x.jpg', NEW_DIR));

check('paths: a documentDirectory without a trailing slash still joins cleanly',
  P.absolutePath('receipts/x.jpg', 'file:///docs') === 'file:///docs/receipts/x.jpg',
  P.absolutePath('receipts/x.jpg', 'file:///docs'));

// `receipts` appearing in the container path must not fool the split.
const TRICKY = 'file:///var/receipts/Data/AAAA/Documents/receipts/y.jpg';
check('paths: the LAST /receipts/ wins, not the first',
  P.storedPath(TRICKY) === 'receipts/y.jpg', P.storedPath(TRICKY));

// ---------------------------------------------------------------------------
// appLock.js — when the Face ID gate closes (D-079).
const AL = require('../src/lib/appLock.js');

check('applock: off means off, even with hardware',
  AL.shouldLock({ enabled: false, available: true, backgroundedAt: null, now: 1000 }) === false);

// The one that matters most: a phone with nothing enrolled must never lock,
// or the owner is shut out of their own receipts with no way back.
check('applock: a phone that cannot unlock is never locked',
  AL.shouldLock({ enabled: true, available: false, backgroundedAt: null, now: 1000 }) === false);

check('applock: a cold start locks',
  AL.shouldLock({ enabled: true, available: true, backgroundedAt: null, now: 1000 }) === true);

// A quick trip to the share sheet or the camera must not demand a face scan on
// the way back. Both sides of the grace period are pinned.
check('applock: a short trip away does not re-lock',
  AL.shouldLock({ enabled: true, available: true, backgroundedAt: 1000, now: 1000 + AL.GRACE_MS - 1 }) === false);

check('applock: a long trip away re-locks',
  AL.shouldLock({ enabled: true, available: true, backgroundedAt: 1000, now: 1000 + AL.GRACE_MS }) === true);

// A clock change can make "time away" negative. Asking again is the safe answer.
check('applock: a backwards clock locks rather than unlocking',
  AL.shouldLock({ enabled: true, available: true, backgroundedAt: 5000, now: 1000 }) === true);

check('applock: no options does not throw', AL.shouldLock() === false);

// The state machine, not only the predicate. The bug that review caught before
// r31 shipped lived entirely here: `active` judged against a mark no unlock
// cleared, so the Face ID prompt's own dismissal re-locked the app.
const ON = { enabled: true, available: true };
const OFF = { enabled: false, available: true };

let L = AL.reduce(null, { type: 'start', now: 0 }, ON);
check('lock machine: a cold start locks and asks once',
  L.locked === true && L.prompts === 1, JSON.stringify(L));

// THE LOOP. iOS fires inactive then active around the Face ID sheet. Neither
// may be read as time away.
L = AL.reduce(L, { type: 'inactive', now: 10 }, ON);
L = AL.reduce(L, { type: 'unlocked', now: 20 }, ON);
const afterPrompt = AL.reduce(L, { type: 'active', now: 30 }, ON);
check('lock machine: the prompt dismissal does not re-lock',
  afterPrompt.locked === false && afterPrompt.covered === false, JSON.stringify(afterPrompt));

// A notification banner covers, so the snapshot cannot carry the receipt list,
// and uncovers on the way back without asking for anything.
let banner = AL.reduce({ ...AL.INITIAL }, { type: 'inactive', now: 100 }, ON);
check('lock machine: resigning active covers without asking',
  banner.covered === true && banner.locked === false, JSON.stringify(banner));
banner = AL.reduce(banner, { type: 'active', now: 200 }, ON);
check('lock machine: coming back uncovers', banner.covered === false && banner.locked === false);

// A real trip away, inside the grace period.
let quick = AL.reduce({ ...AL.INITIAL }, { type: 'background', now: 1000 }, ON);
check('lock machine: backgrounding covers', quick.covered === true);
quick = AL.reduce(quick, { type: 'active', now: 1000 + AL.GRACE_MS - 1 }, ON);
check('lock machine: a short trip does not lock',
  quick.locked === false && quick.covered === false && quick.backgroundedAt === null, JSON.stringify(quick));

// The same trip, past the grace period.
let long = AL.reduce({ ...AL.INITIAL }, { type: 'background', now: 1000 }, ON);
long = AL.reduce(long, { type: 'active', now: 1000 + AL.GRACE_MS }, ON);
check('lock machine: a long trip locks and asks',
  long.locked === true && long.prompts === 1, JSON.stringify(long));

// A cancelled prompt leaves `locked` true, so a boolean cannot re-arm the ask.
let cancelled = AL.reduce({ ...AL.INITIAL }, { type: 'start', now: 0 }, ON);
cancelled = AL.reduce(cancelled, { type: 'background', now: 1000 }, ON);
const reasked = AL.reduce(cancelled, { type: 'active', now: 1000 + AL.GRACE_MS }, ON);
check('lock machine: a still-locked app asks again after another trip away',
  reasked.locked === true && reasked.prompts === cancelled.prompts + 1,
  reasked.prompts + ' vs ' + cancelled.prompts);

// Lock off: no cover, no lock, nothing.
let off = AL.reduce({ ...AL.INITIAL }, { type: 'start', now: 0 }, OFF);
off = AL.reduce(off, { type: 'inactive', now: 10 }, OFF);
check('lock machine: with the lock off nothing covers and nothing locks',
  off.locked === false && off.covered === false, JSON.stringify(off));

check('lock machine: an unknown event changes nothing',
  AL.reduce(AL.INITIAL, { type: 'nonsense', now: 1 }, ON) === AL.INITIAL);

/* ---------------------------------------------------------------------------
 * Merchant memory (D-091, D-092)
 *
 * The bug these cover cost more than any parser bug: a learned name beats the
 * parser, so one wrong name made a store permanently unreadable and every
 * later parser fix invisible on exactly the receipts already scanned.
 * ------------------------------------------------------------------------- */
const MM = require('../src/lib/merchantMemory.js');

const HELE_OCR = [
  'HELE 61176',
  '1234 KAMEHAMEHA HIGHWAY',
  'PEARL CITY, HI 96782',
  'PUMP 04  REGULAR',
  'GALLONS 11.204',
  'THANK YOU FOR YOUR BUSINESS',
].join('\n');

// Same store, a later visit: the header repeats, the pump line does not.
const HELE_AGAIN = [
  'HELE 61176',
  '1234 KAMEHAMEHA HIGHWAY',
  'PEARL CITY, HI 96782',
  'PUMP 02  REGULAR',
  'GALLONS 9.881',
  'THANK YOU FOR YOUR BUSINESS',
].join('\n');

const OTHER_OCR = [
  'ISLAND TIRE AND SERVICE',
  '98765 FARRINGTON HIGHWAY',
  'WAIPAHU, HI 96797',
  'MOUNT AND BALANCE FOUR',
  'SHOP SUPPLIES CHARGE',
].join('\n');

let mem = [];
mem = MM.learn(mem, HELE_OCR, 'Best Gas Prices On Oahu');
check('memory: a name is stored', MM.lookup(mem, HELE_AGAIN) === 'Best Gas Prices On Oahu');

// The correction. This is the case that was broken: the old code dropped only
// entries sharing the NEW name, so the wrong one stayed and could win again.
mem = MM.learn(mem, HELE_AGAIN, 'Hele');
check('memory: a correction replaces rather than stacks', mem.length === 1, JSON.stringify(mem));
check('memory: the corrected name is what comes back', MM.lookup(mem, HELE_OCR) === 'Hele');

// Forgetting is the only way out when the parser is right and memory is not.
const dropped = MM.forget(mem, HELE_AGAIN);
check('memory: forget reports what it dropped', dropped.name === 'Hele', String(dropped.name));
check('memory: a forgotten store is not remembered', MM.lookup(dropped.entries, HELE_OCR) === null);

// Forgetting one store must not touch another.
let two = MM.learn([], HELE_OCR, 'Hele');
two = MM.learn(two, OTHER_OCR, 'Island Tire');
check('memory: two stores are two entries', two.length === 2);
const afterForget = MM.forget(two, HELE_OCR);
check('memory: forgetting one store leaves the other',
  afterForget.entries.length === 1 && MM.lookup(afterForget.entries, OTHER_OCR) === 'Island Tire');

// Re-learning the same name is not a change, so it must not rewrite storage.
check('memory: learning the same name again is a no-op',
  MM.learn(two, HELE_OCR, 'Hele') === null);

// Forgetting something never stored says so rather than dropping a neighbour.
check('memory: forgetting an unknown receipt drops nothing',
  MM.forget(two, 'ACME WIDGETS\n555 NOWHERE ROAD\nFARGO, ND 58102').name === null);

// A placeholder is not a name worth keeping.
check('memory: "Unknown merchant" is never learned',
  MM.learn([], HELE_OCR, 'Unknown merchant') === null);

// Different stores must not collide even though both are Hawaii gas receipts.
check('memory: one store does not answer for another',
  MM.lookup(MM.learn([], HELE_OCR, 'Hele'), OTHER_OCR) === null);

/* ---------------------------------------------------------------------------
 * D-093: two defects found by rescanning receipts already in the corpus
 *
 * A rescan is a different OCR of the same physical slip, so it is independent
 * evidence. Both of these were invisible until Tyler scanned the same receipts
 * a second time and the app disagreed with itself.
 * ------------------------------------------------------------------------- */
const totalOf = (txt) => C.parseReceipt(txt).total;
const merchantOf = (txt) => C.parseReceipt(txt).merchant;

// A savings-block "Total" is not the grand total. Safeway prints the coupon
// savings under YOUR SAVINGS in the same column shape as a real total, and a
// bare "total" is the strongest hint tier, so $0.50 of savings outranked the
// $48.42 actually charged.
check('savings-block Total does not win',
  totalOf(['SAFEWAY', 'TAX', '**** BALANCE', '2.18', '48.42',
           'YOUR SAVINGS', 'Member Savings', 'Total', '0.50', '0.50',
           'PAYMENT AMOUNT', '48.42'].join('\n')) === 48.42,
  String(totalOf(['SAFEWAY', 'TAX', '**** BALANCE', '2.18', '48.42',
           'YOUR SAVINGS', 'Member Savings', 'Total', '0.50', '0.50',
           'PAYMENT AMOUNT', '48.42'].join('\n'))));

// The veto must NOT reach an ordinary receipt that happens to print its savings
// on the line above the total. A probe caught this: the first version of the
// rule threw the real total away here and fell back to the subtotal.
check('savings directly above an INLINE total is untouched',
  totalOf(['KROGER', 'SUBTOTAL 50.00', 'MEMBER SAVINGS 5.00', 'TOTAL 47.00'].join('\n')) === 47.00);

check('savings two lines above the total is untouched',
  totalOf(['SAFEWAY', 'SUBTOTAL 50.00', 'YOUR SAVINGS 5.00', 'TAX 2.00', 'TOTAL 47.00'].join('\n')) === 47.00);

/*
 * The veto looks at ONE row and at the word "savings" only, and both of those
 * limits are load-bearing. An adversarial review of wider variants proved it
 * (D-094).
 *
 * Requiring two consecutive savings rows breaks when OCR drops one, which it
 * demonstrably does: the other scan of this same physical receipt lost both
 * value lines from inside the block. Widening the vocabulary to saved/rewards
 * destroys pay-at-pump fuel receipts and store-rewards footers, where those
 * words sit directly above a real total.
 */
const SAFE_HEAD = ['SAFEWAY', 'TAX', '**** BALANCE', '2.18', '48.42'];
const SAFE_TAIL = ['0.50', '0.50', 'PAYMENT AMOUNT', '48.42'];
check('veto survives OCR dropping "Member Savings"',
  totalOf(SAFE_HEAD.concat(['YOUR SAVINGS', 'Total'], SAFE_TAIL).join('\n')) === 48.42);
check('veto survives OCR dropping "YOUR SAVINGS"',
  totalOf(SAFE_HEAD.concat(['Member Savings', 'Total'], SAFE_TAIL).join('\n')) === 48.42);

// Fuel and rewards wording must NOT trigger it. On a pay-at-pump slip the
// loyalty discount is part of the price math and prints right above the total,
// so a veto here reads the pump pre-authorization hold as the purchase.
check('pay-at-pump fuel receipt keeps its total',
  totalOf(['KROGER FUEL CENTER #402', 'PUMP 05  REGULAR UNLEADED', 'PRE-AUTH AMT     $125.00',
           'GALLONS          12.345', 'PRICE/GAL        $3.199', 'FUEL REWARDS SAVED   $0.30/GAL',
           'YOU SAVED            $3.70', 'TOTAL', '$39.48'].join('\n')) === 39.48);
check('a rewards balance above the total does not veto it',
  totalOf(['AUTOZONE', 'WIPER BLADE', '50.00', 'Rewards Account 910100XXXX8804',
           'Rewards Balance', 'TOTAL', '47.00'].join('\n')) === 47.00);
check('"You Saved / Total Saved" above the total does not veto it',
  totalOf(['STORE', 'ITEM', '50.00', 'You Saved', 'Total Saved', 'TOTAL DUE', '47.00'].join('\n')) === 47.00);

/*
 * D-094: the accolade filter must not eat real merchant names.
 *
 * r38 widened the award-banner year gate to `best\\s+\\d{4}` to catch a banner OCR
 * had dated "HAWAII'S BEST 2920". The comment justifying it claimed no retailer
 * is called "Best" followed by a bare number. That is false, and it cost the
 * merchant name on an entire class of real receipts. Reverted in r39.
 *
 * "Best" FIRST was probed and passed; "Best" LAST, right before a store number,
 * was never tried and is the shape that breaks. Both are pinned here so the next
 * attempt has to answer them.
 */
[['BEST BUY 1234', 'Best Buy'],
 ['BEST WESTERN 2044', 'Best Western'],
 ['BEST BUY MOBILE 0421', 'Best Buy Mobile'],
 ['NATURES BEST', 'Natures Best'],
 // The shapes r38 broke. America's Best is a national chain.
 ["NATURE'S BEST 1234", "Nature's Best"],
 ['AMERICAS BEST 4412', 'Americas Best'],
 ["BAKER'S BEST 0119", "Baker's Best"],
 ['MOMS BEST 8842', 'Moms Best'],
].forEach(([header, want]) => {
  const got = merchantOf([header, '123 MAIN STREET', 'AUSTIN', ', TX', '78701', 'TOTAL 10.80'].join('\n'));
  check(`"${want}" survives the accolade filter`, (got || '').toLowerCase().includes(want.toLowerCase()), JSON.stringify(got));
});

// A banner whose year OCR scanned intact is still skipped. Read from the real
// fixture rather than hand-built: a synthetic body thin enough to type is not a
// receipt, and the first attempt at this test failed on its own scaffolding
// rather than on the rule it was checking.
const HELE_CLEAN = require('fs').readFileSync(
  require('path').join(__dirname, 'corpus', 'hele-61176-2026-08-14-8.txt'), 'utf8');
check('an award banner with a readable year is still skipped',
  merchantOf(HELE_CLEAN) === 'Hele', JSON.stringify(merchantOf(HELE_CLEAN)));

/* ---------------------------------------------------------------------------
 * D-095: three money defects from the 2026-10-08 batch, and the two tax-rate
 * poisonings that came with them.
 *
 * Restaurants and bars were absent from the corpus until that batch, and every
 * one of these defects needed one.
 * ------------------------------------------------------------------------- */
const fxRec = (n) => C.parseReceipt(
  require('fs').readFileSync(require('path').join(__dirname, 'corpus', n + '.txt'), 'utf8'));

// An $11.00 tip in a column block: "Amount / + Tip: / = Total:" then the three
// values. The tip label carries no amount and nor does the line after it.
const toms = fxRec('toms-watch-bar-2026-09-21-31');
check('a tip in a column block is added to the total', toms.total === 72.61, String(toms.total));
check('that receipt still reports its real sales tax', toms.taxTotal === 4.96, String(toms.taxTotal));

// A subtotal read as the total, because the column's own total line OCR'd as
// 132.41 while 126.41 + 5.82 = 132.23 is printed twice lower down.
const costco29 = fxRec('costco-2026-09-16-29');
check('an OCR-damaged total is repaired from the arithmetic', costco29.total === 132.23, String(costco29.total));

// Subtotal / Tax / Tip / Total, where the Total already includes the tip so
// subtotal + tax can never equal it. The parser reported the Tip as the tax.
const coin32 = fxRec('coin-op-2026-09-22-32');
const coin33 = fxRec('coin-op-2026-09-22-33');
check('a tip row does not become the sales tax (1)',
  coin32.taxTotal === 0.35 && coin32.total === 5.22, coin32.taxTotal + '/' + coin32.total);
check('a tip row does not become the sales tax (2)',
  coin33.taxTotal === 0.87 && coin33.total === 13.04, coin33.taxTotal + '/' + coin33.total);

// A service fee and a suggested-tip percentage were being stored as the city's
// sales-tax rate, which poisons every later receipt in that city.
check('a service-fee percentage is not a tax rate', toms.taxRatePrinted == null, String(toms.taxRatePrinted));
check('a suggested-tip percentage is not a tax rate', coin32.taxRatePrinted == null, String(coin32.taxRatePrinted));

// The rate test has to be ONE-SIDED. tax/subtotal can only understate the true
// rate, because untaxed items sit inside the subtotal. A symmetric test was
// written first and threw away the correct rate on any food-exempt grocery
// bill, which is a regression this pins against.
const grocery = C.parseReceipt(['SUPERMART', 'MILK 2 GAL', '3.49', 'BREAD', '2.50',
  'CANDY BAR', '2.00', 'SUBTOTAL', 'TAX', 'TOTAL', '7.99', '0.17', '8.16',
  '8.700% SALES TAX'].join('\n'));
check('a printed rate above the derived one survives (untaxed food)',
  Math.abs((grocery.taxRatePrinted || 0) - 0.087) < 1e-9, String(grocery.taxRatePrinted));

// A receipt whose total already includes the tip must not have it added twice.
check('a tip already inside the total is not added again',
  coin32.total === 5.22 && coin33.total === 13.04);

// And a plain receipt with no tip anywhere is untouched.
const plain = C.parseReceipt(['ACME HARDWARE', '123 MAIN ST', 'AUSTIN', ', TX', '78701',
  'SUBTOTAL', 'TAX', 'TOTAL', '10.00', '0.80', '10.80'].join('\n'));
check('a receipt with no tip is untouched', plain.total === 10.80 && plain.taxTotal === 0.80,
  plain.total + '/' + plain.taxTotal);

/* ---------------------------------------------------------------------------
 * The three regressions the adversarial review found in the D-096 fixes, before
 * they merged. Every one is pinned by its own reproduction.
 * ------------------------------------------------------------------------- */

// The loose three-term match used to return before the loop reached the exact
// two-term one. "The item prices sum to the subtotal" is true on every itemised
// receipt, so a three-item check matched at offset 0 and reported the first item
// as the subtotal and the second as the sales tax.
const check3 = C.parseReceipt(['BURGER BARN', '1200 J St', 'Sacramento, CA 95814',
  '1 BACON BURGER', '1 FRIES', '1 FOUNTAIN SODA',
  'Subtotal', 'Tax', 'Tip', 'Total',
  '18.00', '2.50', '3.50', '24.00', '2.10', '0.00', '26.10', 'AMOUNT: $26.10'].join('\n'));
check('an exact subtotal+tax match beats a loose one at any offset',
  check3.total === 26.10 && check3.taxTotal === 2.10, check3.total + '/' + check3.taxTotal);

// Card networks require a surcharge slip to print "Amount / Surcharge / Total",
// where Amount IS subtotal + tax. A tip-specific test left that gap unexplained,
// so the OCR repair deleted the surcharge and under-reported the purchase.
const surcharge = C.parseReceipt(['MIDTOWN CYCLE WORKS', '2131 J STREET',
  'Sacramento, CA 95816', 'TUBE 700X25C', 'CHAIN LUBE', 'LABOR',
  'Subtotal', 'Tax', 'Amount:', 'Surcharge:', 'Total:',
  '91.95', '8.05', '100.00', '2.00', '102.00'].join('\n'));
check('a card surcharge is not deleted by the OCR repair',
  surcharge.total === 102.00 && surcharge.taxTotal === 8.05,
  surcharge.total + '/' + surcharge.taxTotal);

const procFee = C.parseReceipt(['HALEKULANI PLUMBING LLC', '1240 KALANI STREET',
  'Honolulu, HI 96817', 'Subtotal', 'Tax', 'Amount:', 'Processing Fee:', 'Total:',
  '1240.00', '102.30', '1342.30', '25.00', '1367.30'].join('\n'));
check('a $25 processing fee survives on a $1367 invoice', procFee.total === 1367.30,
  String(procFee.total));

// `tax / subtotal` is only a tax rate when the block actually read a tax row.
// Mamaya's rate prints on its own line, which shifted the alignment so the TIP
// became the tax; the derived 14.3% then vetoed the correct printed 4.712% and
// poisoned Honolulu with a rate worse than the ones the veto exists to stop.
const mamaya = fxRec('mamaya-2026-10-05-35');
check('a bare percentage line does not shift the alignment',
  mamaya.taxTotal === 0.72 && mamaya.total === 18.29, mamaya.taxTotal + '/' + mamaya.total);
check('that receipt keeps its printed GET rate',
  Math.abs((mamaya.taxRatePrinted || 0) - 0.04712) < 1e-9, String(mamaya.taxRatePrinted));

// An implausible derived rate is evidence the block misread a row, not evidence
// against the printed rate. No US jurisdiction reaches 11.5%.
const tip12 = C.parseReceipt(['CAFE', 'Sacramento, CA 95814', '1 PLATE',
  'Subtotal', 'SALES TAX', '8.750%', 'Total', 'Tip',
  '40.00', '3.50', '43.50', '5.22', '48.72'].join('\n'));
check('a 12% tip does not veto a printed rate',
  Math.abs((tip12.taxRatePrinted || 0) - 0.0875) < 1e-9, String(tip12.taxRatePrinted));

// The slop has to scale: tax prints to the cent, so on a sub-dollar subtotal
// rounding alone moves the ratio by whole points.
const tiny = C.parseReceipt(['SHOP', 'BAG FEE 0.50', 'SUBTOTAL', 'SALES TAX 8.750%',
  'TOTAL', '0.50', '0.05', '0.55'].join('\n'));
check('cent rounding on a tiny subtotal does not veto the rate',
  Math.abs((tiny.taxRatePrinted || 0) - 0.0875) < 1e-9, String(tiny.taxRatePrinted));

/* ---------------------------------------------------------------------------
 * Round two of the review: the bare-percentage rule had to earn its result.
 * ------------------------------------------------------------------------- */

// Dropping the rate line unconditionally closed the gap between the tax and
// total labels, so the exact test started matching on (item, item, subtotal),
// which is the universal identity. City Mill really prints this layout.
const cmRate = C.parseReceipt(['Sale Receipt', 'CITY MILL', 'Jul 25, 2026 02:48 PM',
  '1 A @ $39.95/Each', '1 B @ $2.47/Each', 'Subtotal', 'Tax', '4.712%', 'Total',
  '39.95T', '2.47T', 'Auth# Stripe', '42.42', '2.00', '$44.42', '$44.42'].join('\n'));
check('a dropped rate line must corroborate the triple',
  cmRate.total === 44.42 && cmRate.taxTotal === 2.00,
  cmRate.total + '/' + cmRate.taxTotal);
check('and the receipt keeps its printed rate',
  Math.abs((cmRate.taxRatePrinted || 0) - 0.04712) < 1e-9, String(cmRate.taxRatePrinted));

// An intermediate row labelled only by its rate: the ungated second pass finds
// it, so the gratuity is not booked as sales tax.
const autoGrat = C.parseReceipt(['MAMAYA HONOLULU', '725 BISHOP ST',
  'HONOLULU, HI 968134431', 'PARTY OF 8', 'CATERING TRAY', 'PLATTER',
  '$60.00', '$60.00', 'Subtotal', 'GET', '18%', 'Total', 'CREDIT CARD SALE',
  '$120.00', '$5.65', '$21.60', '$147.25'].join('\n'));
check('an auto-gratuity row is not the sales tax',
  autoGrat.total === 147.25 && autoGrat.taxTotal === 5.65, autoGrat.total + '/' + autoGrat.taxTotal);

// 18% is not a US sales-tax rate. The old 25% bound let a autoGratuity be stored
// as a city rate, which is the same poisoning in another costume.
check('a rate above 12% is never taken as the tax rate', autoGrat.taxRatePrinted == null,
  String(autoGrat.taxRatePrinted));

/* ---------------------------------------------------------------------------
 * D-097: what the user's receipts are protected by.
 *
 * This drives the only copy in the app that tells somebody what survives losing
 * their phone, so being wrong here is worse than being silent.
 * ------------------------------------------------------------------------- */
const BS = require('../src/lib/backupState.js');

const BK_NOW = '2026-10-19T12:00:00.000Z';
const bkAt = (d) => `2026-10-${String(d).padStart(2, '0')}T09:00:00.000Z`;

check('no receipts means nothing to warn about',
  BS.backupAdvice({ createdAts: [], now: BK_NOW }).level === 'empty');
check('and the empty case says nothing at all',
  BS.backupSummary(BS.backupAdvice({ createdAts: [], now: BK_NOW })) === null);

const never = BS.backupAdvice({ createdAts: [bkAt(1), bkAt(2)], lastExportAt: null, now: BK_NOW });
check('receipts with no archive ever made', never.level === 'never' && never.unexported === 2,
  JSON.stringify(never));

// Counted by timestamp, not set size. Delete one and add one and the count is
// unchanged while a receipt no archive holds now exists.
const behind = BS.backupAdvice({
  createdAts: [bkAt(1), bkAt(2), bkAt(9)],
  lastExportAt: bkAt(5), lastExportNewest: bkAt(2), now: BK_NOW,
});
check('a receipt created after the last archive counts as unarchived',
  behind.level === 'behind' && behind.unexported === 1, JSON.stringify(behind));

const deletedAndAdded = BS.backupAdvice({
  createdAts: [bkAt(1), bkAt(9)],                      // same COUNT as the archive held
  lastExportAt: bkAt(5), lastExportNewest: bkAt(2), now: BK_NOW,
});
check('a delete plus an add is still caught, which a count could not do',
  deletedAndAdded.level === 'behind' && deletedAndAdded.unexported === 1,
  JSON.stringify(deletedAndAdded));

const current = BS.backupAdvice({
  createdAts: [bkAt(1), bkAt(2)],
  lastExportAt: bkAt(5), lastExportNewest: bkAt(2), now: BK_NOW,
});
check('everything archived reports current', current.level === 'current' && current.unexported === 0,
  JSON.stringify(current));
check('and it reports how long ago, not a warning',
  BS.backupSummary(current) === 'Every receipt here is in the archive made 14 days ago.',
  BS.backupSummary(current));

// The summary must never claim a BACKUP. iOS does not tell us where the share
// sheet put the file, or whether the user cancelled out of it.
['never', 'behind', 'current'].forEach((lvl) => {
  const line = BS.backupSummary({ level: lvl, unexported: 2, daysSince: 3 }) || '';
  check(`the "${lvl}" line never claims the data is backed up`,
    !/backed up|safe|secure/i.test(line), line);
});

check('one receipt is singular',
  (BS.backupSummary({ level: 'never', unexported: 1, daysSince: null }) || '').includes('1 receipt here'),
  BS.backupSummary({ level: 'never', unexported: 1, daysSince: null }));
check('today reads as today',
  (BS.backupSummary({ level: 'behind', unexported: 3, daysSince: 0 }) || '').includes('made today'));

// An unparseable stored timestamp must not crash or invent a number.
check('a corrupt stored date degrades to no day count',
  BS.backupAdvice({ createdAts: [bkAt(1)], lastExportAt: 'not-a-date', lastExportNewest: bkAt(1), now: BK_NOW }).daysSince === null);


/* ------------------------------------------------------------------ r42
 * Four defects from Tyler's October archive, and the shapes each fix
 * must not break.
 */
const dateOf = (txt) => C.parseReceipt(txt).date;
const taxOf = (txt) => C.parseReceipt(txt).taxTotal;
const subOf = (txt) => C.parseReceipt(txt).subtotal;

// A receipt body thin enough to type is not a receipt, so the merchant cases
// below carry a real header and a real totals block. The first attempt at
// these tests asserted against "Total", because a four-line scaffold put the
// totals block inside the eight-line header window the scorer reads.
const HDR_TAIL = ['Server: Nate E', 'Check #80', '9/21/26 8:34 PM', '1 Cripsy Chicken',
                  '$21.49', 'Subtotal', 'Tax', 'Total', '$56.65', '$4.96', '$61.61'];
const HDR_ADDR = ['123 MAIN ST', 'HONOLULU', ', HI', '96825'];
const headed = (header) => header.concat(HDR_ADDR, HDR_TAIL).join('\n');

/*
 * A hyphenated day-month-year. Clover prints "05-Oct-2026 11:26:52A" and it is
 * the only date on a Mamaya slip, so the receipt reached the export undated.
 */
[['05-Oct-2026 11:26:52A', '2026-10-05'],
 ['05/Oct/2026', '2026-10-05'],
 ['5OCT2026', '2026-10-05'],
 ['5 Oct 2026', '2026-10-05'],
 // Spelled out in full, and the abbreviation with the "t" Vision often keeps.
 ['January 5, 2026', '2026-01-05'],
 ['Sept 5, 2026', '2026-09-05'],
 ['5 September 2026', '2026-09-05'],
 ['Dec 31, 2026', '2026-12-31'],
].forEach(([printed, want]) => {
  const got = dateOf(['ACME', printed, 'Subtotal', 'Tax', 'Total', '10.00', '0.80', '10.80'].join('\n'));
  check(`"${printed}" reads as ${want}`, got === want, got);
});

/*
 * The month has to end where it ends, in EVERY branch.
 *
 * "REG 5 JUNIOR 2026" dating a receipt 5 June 2026 is recorded as fixed, and
 * it was -- in the compact branch only. The two spelled-out branches still
 * carried `[a-z]*` after the month and still produced 2026-06-05, which is
 * what they are reached for: when no numeric date parsed.
 */
check('an ordinary word is not swallowed as a month',
  dateOf(['ACME', 'REG 5 JUNIOR 2026', 'Subtotal', 'Tax', 'Total', '10.00', '0.80', '10.80'].join('\n')) === null,
  dateOf(['ACME', 'REG 5 JUNIOR 2026', 'Subtotal', 'Tax', 'Total', '10.00', '0.80', '10.80'].join('\n')));

// A deadline is not a purchase date, hyphenated or not.
check('a hyphenated return-policy date does not win',
  dateOf(['HOME DEPOT', 'RETURN POLICY EXPIRES ON 15-NOV-2026', 'Date: 07-25-2026',
          'Subtotal', 'Tax', 'Total', '10.00', '0.80', '10.80'].join('\n')) === '2026-07-25');

/*
 * "BRAND - LOCATION" is a brand and a location. Carrying the branch city also
 * wrecked the repeat-printing bonus, so "Coin Op - Sacramento" scored under
 * the "STREET" of the logo above it.
 */
check('a spaced-hyphen location is dropped',
  merchantOf(headed(['Coin Op - Sacramento'])) === 'Coin Op', merchantOf(headed(['Coin Op - Sacramento'])));
check("an ampersand name keeps its whole brand",
  merchantOf(headed(["Dave & Buster's - Sacramento"])) === "Dave & Buster's",
  merchantOf(headed(["Dave & Buster's - Sacramento"])));
// A hyphen inside a name carries no spaces, so this cannot eat one.
check('an unspaced hyphen survives',
  /coin-op/i.test(merchantOf(headed(['COIN-OP GAME ROOM'])) || ''), merchantOf(headed(['COIN-OP GAME ROOM'])));
// Too little left in front, so "7 - ELEVEN" is not cut down to "7".
check('a one-character head is not a brand',
  merchantOf(headed(['7 - ELEVEN'])) === '7 - Eleven', merchantOf(headed(['7 - ELEVEN'])));
// The tail is capped at three words, so a longer second half is kept.
check('a four-word tail is left alone',
  merchantOf(headed(['Kona Hut - Open Seven Days Weekly'])) === 'Kona Hut - Open Seven Days Weekly',
  merchantOf(headed(['Kona Hut - Open Seven Days Weekly'])));

/*
 * A logo sets the name over two lines and the receipt prints it intact below.
 * "Watch Bar" scored as well as the whole name, and earliest-line handed the
 * tie to the fragment.
 */
check('the intact name beats the logo that split it',
  merchantOf(headed(["TOM'S", 'WATCH BAR', "Tom's Watch Bar - SACRAMENTO"])) === "Tom's Watch Bar",
  merchantOf(headed(["TOM'S", 'WATCH BAR', "Tom's Watch Bar - SACRAMENTO"])));

/*
 * What that bonus must NOT do. It is a bonus and not a veto on the fragments
 * precisely so that these keep working: a banner above the name, a slogan
 * below it, and a receipt that prints its own header twice (where every
 * adjacent pair occurs twice, so a pair-counting veto eats correct names).
 */
[[['*** WELCOME TO ***', 'KONA HUT'], 'Kona Hut'],
 [['ISLAND TIRE', 'QUALITY SERVICE SINCE 1985'], 'Island Tire'],
 [['MAHALO CAFE', 'HAVE A NICE DAY'], 'Mahalo Cafe'],
 [['KONA HUT', 'KONA HUT WELCOMES YOU'], 'Kona Hut'],
].forEach(([header, want]) => {
  check(`"${want}" survives the intact-name bonus`, merchantOf(headed(header)) === want, merchantOf(headed(header)));
});
check('a header printed twice still names the store',
  merchantOf(['*** WELCOME TO ***', 'KONA HUT'].concat(HDR_ADDR, HDR_TAIL,
    ['*** WELCOME TO ***', 'KONA HUT']).join('\n')) === 'Kona Hut');

/*
 * A bracket inside a word is OCR damage. Vision read the Star-Advertiser
 * banner as "STAR-A)VERTISER HAWAII'S BEST 2920", and because the year came
 * out 2920 the accolade veto did not recognise it, so the award line scored
 * above the gas station's own name. Widening the accolade year gate instead is
 * settled and refused (D-094), so this reads the damage rather than the year.
 */
const HELE_BRACKET = fx(path.join('corpus', 'hele-2026-08-14-25.txt'));
check('a bracket inside a word is not a merchant name',
  merchantOf(HELE_BRACKET) === 'Hele', merchantOf(HELE_BRACKET));
// At a word edge it is punctuation, not damage.
check('parentheses at a word edge are kept',
  merchantOf(headed(['SHELL (DOWNTOWN)'])) === 'Shell (Downtown)', merchantOf(headed(['SHELL (DOWNTOWN)'])));

// A logo set entirely in lower case is a rendering, not a spelling.
const MAMAYA = fx(path.join('corpus', 'mamaya-2026-10-05-35.txt'));
check('a lower-case logo is title-cased', merchantOf(MAMAYA) === 'Mamaya', merchantOf(MAMAYA));
check('internal capitals are left as printed',
  merchantOf(headed(['iPhone Repair Shop'])) === 'iPhone Repair Shop', merchantOf(headed(['iPhone Repair Shop'])));

/*
 * A totals block that never prints the word "Total".
 *
 * The Starbucks at Honolulu airport labels its block
 *     Subtotal / Other / Tax / Payment / Change Due
 * over a value column holding the item prices first. There was no TOT label,
 * so the alignment was discarded before it ran and the receipt recorded no
 * subtotal and no sales tax at all. The charged tip is the "Other" row, which
 * sits between the subtotal and the tax -- above the tax, where the rescue for
 * an unexplained row had never looked.
 */
const SBUX = fx(path.join('corpus', 'starbucks-2026-09-21-30.txt'));
check('a tender row stands in for a missing Total', taxOf(SBUX) === 0.86, taxOf(SBUX));
check('its subtotal is the printed one', subOf(SBUX) === 18.20, subOf(SBUX));
check('its total is still the printed one', totalOf(SBUX) === 22.06, totalOf(SBUX));

const taxInfoOf = (arr) => C.extractTaxInfo(arr);
// A real Total is never pre-empted by a tender row.
check('a printed Total outranks a Payment row',
  taxInfoOf(['CAFE', 'Subtotal', 'Tax', 'Total', 'Payment', 'Change',
             '10.00', '0.80', '10.80', '20.00', '9.20']).columnTotal === 10.80);
// The label has to BE the word: card slips print "Payment ID" and "Payment
// Method" lower down, and those are not amounts.
check('"Payment ID" is not a totals row',
  taxInfoOf(['SHOP', 'Subtotal', 'Tax', 'Payment ID', '10.00', '0.80', '10.80']).columnTotal === null);
// A cash tender larger than the bill cannot close the equation, so it is
// refused rather than reported as the purchase.
check('a cash tender over the bill is refused',
  taxInfoOf(['DINER', 'Subtotal', 'Tax', 'Payment', 'Change Due',
             '20.00', '1.60', '25.00', '3.40']).columnTotal === null);

/*
 * The widened rescue must not re-open the universal identity. Scanning the
 * whole block for the row that explains the gap adds offsets to try, and
 * "the item prices sum to the subtotal" is true on every itemised receipt.
 */
const fee = taxInfoOf(['CAFE', '1 A', '1 B', 'Subtotal', 'Fee', 'Tax', 'Total',
                       '10.00', '5.00', '15.00', '1.00', '1.24', '17.24']);
check('a fee row above the tax is found', fee.tax === 1.24 && fee.subtotal === 15.00, JSON.stringify(fee));
const threeItem = taxInfoOf(['BISTRO', '1 SOUP', '1 SALAD', '1 TEA', 'Subtotal', 'Tax', 'Total',
                         '8.00', '6.00', '3.00', '17.00', '1.49', '18.49']);
check('a three-item check still matches exactly', threeItem.tax === 1.49 && threeItem.subtotal === 17.00, JSON.stringify(threeItem));
// Coin Op's tip row sits BELOW the tax, which is where the rescue used to
// look. Both directions have to keep working.
const COINOP = fx(path.join('corpus', 'coin-op-2026-09-22-32.txt'));
check('a tip row below the tax is still found', taxOf(COINOP) === 0.35, taxOf(COINOP));



/* ------------------------------------------------------------------ r43
 * The receipt edit fields, reported from the phone.
 */
const DIN = require('../src/lib/dateInput.js');
const MIN = require('../src/lib/moneyInput.js');

/*
 * A date typed in any sensible order has to end up as ISO.
 *
 * The field was freeform and stored whatever was typed, and every consumer
 * assumes ISO: `yearsPresent` does date.slice(0, 4) and wants four digits, so
 * "7-25-2026" yields "7-25" and the receipt drops out of EVERY per-year export;
 * `inRange` matches no year; and `ORDER BY date DESC` is a string sort, so it
 * also jumps to the top of the list. None of that shows a symptom (D-100).
 */
[['2026-07-25', '2026-07-25'],   // already ISO
 ['7-25-2026', '2026-07-25'],    // what Tyler typed
 ['07/25/2026', '2026-07-25'],
 ['7/25/26', '2026-07-25'],      // two-digit year
 ['2026/7/25', '2026-07-25'],    // year first, slashes
 ['7.25.2026', '2026-07-25'],
 ['7 25 2026', '2026-07-25'],
 ['20260725', '2026-07-25'],     // eight digits need no separator
 ['  2026-07-25  ', '2026-07-25'],
 // A first part over 12 cannot be a month, so it is unambiguously the day.
 // Reading it beats refusing it: month-day-year would be invalid anyway.
 ['25/07/2026', '2026-07-25'],
 ['25-12-2026', '2026-12-25'],
].forEach(([typed, want]) => {
  const got = DIN.normalizeDateInput(typed);
  check(`"${typed}" stores as ${want}`, got === want, got);
});

// US month-day-year is the default where both parts could be a month, because
// this is a US tax product and that is what a US receipt prints.
check('an ambiguous date reads as US month-day-year',
  DIN.normalizeDateInput('7/8/2026') === '2026-07-08', DIN.normalizeDateInput('7/8/2026'));

/*
 * What must NOT be accepted. Storing a plausible-looking wrong date is how a
 * tax record goes bad with nobody noticing, so these return null and the
 * screens refuse to save rather than guessing.
 */
['13/25/2026', '2/30/2026', '2/29/2027', '0/5/2026', '7/0/2026',
 '7-25', '1-2-3-4', 'abc', '', '   ', null, undefined,
].forEach((typed) => {
  check(`${JSON.stringify(typed)} is refused`, DIN.normalizeDateInput(typed) === null,
    DIN.normalizeDateInput(typed));
});

// Leap years are real days and must survive. 2028 is one, 2027 is not.
check('29 February in a leap year is a date', DIN.normalizeDateInput('2/29/2028') === '2028-02-29');
check('29 February in a common year is not', DIN.normalizeDateInput('2/29/2027') === null);
check('a century non-leap year is not', DIN.normalizeDateInput('2/29/2100') === null);
check('a 400-year leap year is', DIN.normalizeDateInput('2/29/2000') === '2000-02-29');

// isIsoDay is what the screens use to mark a field wrong, so it must agree.
[['2026-07-25', true], ['7-25-2026', false], ['2026-7-25', false],
 ['2026-02-30', false], ['', false], [null, false],
].forEach(([v, want]) => {
  check(`isIsoDay(${JSON.stringify(v)}) is ${want}`, DIN.isIsoDay(v) === want, DIN.isIsoDay(v));
});

/*
 * The money field's RESTING display. Typing "13.60" always stored 13.6
 * correctly, but `String(13.6)` is "13.6", so the field redrew without the last
 * digit the moment it lost focus and read as though it had refused the cents.
 */
[[13.6, '13.60'], [13.65, '13.65'], [0, '0.00'], [-130.87, '-130.87'],
 [1234.5, '1234.50'], [null, ''], [undefined, ''], [NaN, ''],
].forEach(([v, want]) => {
  check(`moneyDisplay(${JSON.stringify(v)}) is "${want}"`, MIN.moneyDisplay(v) === want, MIN.moneyDisplay(v));
});

// Typing two digits of cents was never the broken part, and must stay working.
check('two digits of cents survive sanitizing', MIN.sanitizeMoneyText('13.60') === '13.60');
check('and parse to the right number', MIN.moneyValue('13.60') === 13.6);
check('a third digit is still truncated', MIN.sanitizeMoneyText('13.605') === '13.60');



/* ------------------------------------------------------------------ r45
 * A keyword has to be a WORD, not a run of letters inside one.
 *
 * Tyler scanned a Starbucks app receipt headed "Mobile order" and it was
 * filed as a VEHICLE EXPENSE, because "mobil" is inside "mobile" and a
 * keyword found in the merchant name scores triple. Matching was a plain
 * indexOf. The Car & Truck list, which is the most audited line on a
 * Schedule C, carries several short brand names that live inside ordinary
 * words (D-101).
 */
const catOf = (txt) => C.classify(txt, txt.split('\n')[0]).name;
const body = (head, ...rest) => [head, ...rest, 'Subtotal', 'Tax', 'Total'].join('\n');

// Each of these was read as fuel.
[['Mobile order', body('Mobile order', 'Caramel Macchiato', 'Bacon Gouda Egg Sandwich'), 'Car & Truck / Fuel'],
 ["Marco's Pizza", body("MARCO'S PIZZA", 'PEPPERONI SLICE'), 'Car & Truck / Fuel'],
 ['an "entire order" discount', body('CORNER DELI', 'SANDWICH', 'ENTIRE ORDER 10% OFF'), 'Car & Truck / Fuel'],
 ['T-Mobile', body('T-MOBILE', 'PHONE CASE'), 'Car & Truck / Fuel'],
].forEach(([label, txt, wrong]) => {
  check(`${label} is not filed as a vehicle expense`, catOf(txt) !== wrong, catOf(txt));
});

// And what they should be instead, where the receipt says enough to tell.
check("Marco's Pizza is a meal", catOf(body("MARCO'S PIZZA", 'PEPPERONI SLICE')) === 'Business Meals');
check('T-Mobile is a phone bill', catOf(body('T-MOBILE', 'PHONE CASE')) === 'Utilities & Phone');
/*
 * "Mobile order" alone says nothing about what was bought, so Uncategorized
 * is the honest answer and not a failure. It is also what makes the merchant
 * memory work: CaptureScreen re-classifies with a remembered name ONLY when
 * the category came back Uncategorized, so the old confident-but-wrong "Car &
 * Truck" would have stuck on every future Starbucks app receipt even after
 * the merchant was corrected.
 */
check('a bare "Mobile order" header is left for review',
  catOf(body('Mobile order', 'Caramel Macchiato')) === 'Uncategorized',
  catOf(body('Mobile order', 'Caramel Macchiato')));
check('and naming the merchant then categorizes it',
  C.classify(body('Mobile order', 'Caramel Macchiato'), 'Starbucks').name === 'Business Meals');

/*
 * The other half of the rule, and the half that would make it a regression:
 * every one of these words IS the keyword, and must still match. A trailing
 * plural or possessive counts, because "TIRES" and "DOMINO'S" are the forms
 * receipts actually print.
 */
[['MOBIL', body('MOBIL', 'UNLEADED', 'GALLONS 12.3'), 'Car & Truck / Fuel'],
 ['ARCO', body('ARCO', 'REGULAR UNLEADED', 'GALLONS 9.1'), 'Car & Truck / Fuel'],
 ['a tire shop, plural', body('ISLAND TIRE', 'TIRES 4 @ 120.00'), 'Car & Truck / Fuel'],
 ['a toll', body('HARBOR BRIDGE', 'TOLL'), 'Car & Truck / Fuel'],
 ['Pilot Travel Center', body('PILOT TRAVEL CENTER', 'DIESEL', 'GALLONS 40'), 'Car & Truck / Fuel'],
 ["Domino's, possessive", body("DOMINO'S PIZZA", 'LARGE PEPPERONI'), 'Business Meals'],
 ['Starbucks', body('STARBUCKS', 'GRANDE LATTE'), 'Business Meals'],
 ['AutoZone', body('AUTOZONE', 'WIPER BLADE'), 'Car & Truck / Fuel'],
].forEach(([label, txt, want]) => {
  check(`${label} still reads as ${want}`, catOf(txt) === want, catOf(txt));
});

// The matcher itself, directly. A word boundary at both ends, plural and
// possessive allowed, and a keyword ending in punctuation carries its own.
[['mobil', 'mobile order', false],
 ['mobil', 'mobil unleaded', true],
 ['mobil', 'exxon mobil', true],
 ['tire', 'entire order', false],
 ['tire', 'tires 4 pack', true],
 ['tire', 'island tire', true],
 ['arco', "marco's pizza", false],
 ['arco', 'arco am/pm', true],
 ['domino', "domino's pizza", true],
 ['pump #', 'pump #4 regular', true],
].forEach(([kw, hay, want]) => {
  const got = C.hasKeyword(hay, kw);
  check(`"${kw}" in "${hay}" is ${want}`, got === want, got);
});



/* ------------------------------------------------------------------ r46
 * Category and confidence have to come from the SAME classification.
 *
 * The second pass that uses a remembered merchant took the category from the
 * new classification and left the confidence behind from the old one, which
 * by definition had just returned Uncategorized and so was always "low". The
 * app read: Auto-categorized as "Business Meals" (low confidence), on a match
 * that actually scored 27 and was high (D-102).
 */
const RCAT = require('../src/lib/recategorize.js');
const hi = () => ({ name: 'Business Meals', confidence: 'high' });

/*
 * r47. Tyler asked the right question about r46: should a field say "high
 * confidence" when the USER is the one who worked it out? No. The confidence
 * stored on a receipt is a claim about the parser, and here the parser
 * produced nothing; the answer came from a name the user taught. Reporting
 * the second classification's "high" credits the parser with an answer it did
 * not produce, which is what the parsed-snapshot comment already refuses to do
 * (D-103).
 */
check('a category from a remembered name says where it came from',
  JSON.stringify(RCAT.resolveCategory({ category: 'Uncategorized', confidence: 'low' }, 'Starbucks', hi))
  === JSON.stringify({ category: 'Business Meals', confidence: 'remembered' }),
  JSON.stringify(RCAT.resolveCategory({ category: 'Uncategorized', confidence: 'low' }, 'Starbucks', hi)));

// It is a SOURCE, not a point on the scale, so it must never be one of them.
check('"remembered" is not a confidence level',
  ['high', 'medium', 'low'].indexOf(RCAT.REMEMBERED) === -1);
/*
 * This value is stored on the row and travels into the diagnostics export,
 * where parser accuracy is measured. Recording a row the parser could not
 * categorize as a high-confidence success would inflate that number, which is
 * the failure D-056 exists to prevent.
 */
check('so it can never be counted as a parser success',
  RCAT.resolveCategory({ category: 'Uncategorized', confidence: 'low' }, 'Starbucks', hi).confidence !== 'high');

// A category the parser DID find came from the receipt's own words, so it
// outranks a guess made from the merchant name alone and is left untouched.
check('a category the receipt supplied is not second-guessed',
  RCAT.resolveCategory({ category: 'Office Supplies', confidence: 'medium' }, 'Starbucks', hi).category
  === 'Office Supplies');
check('and keeps its own confidence',
  RCAT.resolveCategory({ category: 'Office Supplies', confidence: 'medium' }, 'Starbucks', hi).confidence
  === 'medium');

// Nothing remembered, or a second pass that also fails, changes nothing.
check('no remembered name changes nothing',
  RCAT.resolveCategory({ category: 'Uncategorized', confidence: 'low' }, null, hi).category === 'Uncategorized');
check('a second pass that also fails changes nothing',
  RCAT.resolveCategory({ category: 'Uncategorized', confidence: 'low' }, 'Nowhere',
    () => ({ name: 'Uncategorized', confidence: 'low' })).category === 'Uncategorized');
// Defensive: the screen passes real objects, but a missing one must not throw.
check('a missing parse degrades rather than throwing',
  RCAT.resolveCategory(null, null, hi).category === 'Uncategorized');

// End to end on the real receipt text, which is what the screen actually does.
const SBUX_TEXT = ['Receipt', 'Mobile order', 'Nov 4, 2026, 06:47',
  'Bacon, Gouda & Egg Sandwich', 'Caramel Macchiato',
  'Subtotal', 'Tax', 'Total'].join('\n');
const sbuxParsed = C.classify(SBUX_TEXT, 'Mobile order');
const sbuxShown = RCAT.resolveCategory(
  { category: sbuxParsed.name, confidence: sbuxParsed.confidence },
  'Starbucks',
  (n) => C.classify(SBUX_TEXT, n));
check('the Starbucks app receipt reads as a meal, credited to the saved name',
  sbuxShown.category === 'Business Meals' && sbuxShown.confidence === RCAT.REMEMBERED,
  JSON.stringify(sbuxShown));



/* ------------------------------------------------------------------ r48
 * A category the USER picked is not an auto-categorization.
 *
 * This is what Tyler reported, and r47 fixed the wrong half of it. Picking a
 * category from the list set `category` and left `confidence` alone, so the
 * banner read: Auto-categorized as "Business Meals" (low confidence), about a
 * category the app had not chosen at all. On that receipt the parser scored
 * ZERO, so it claimed credit for work it did not do and then undersold it
 * (D-104).
 */
check('"chosen" is its own source, not a confidence level',
  ['high', 'medium', 'low'].indexOf(RCAT.CHOSEN) === -1);
check('and is distinct from a remembered name',
  RCAT.CHOSEN !== RCAT.REMEMBERED);

/*
 * The receipt that started it. A Starbucks app receipt has no merchant the
 * parser can read and nothing else that classifies, so this text is the real
 * zero case: whatever category it ends up with came from a person.
 */
const SBUX_APP = [
  '06:47', 'Receipt', 'Mobile order', 'Total $18.29 - 17.5 earned',
  'Nov 4, 2026, 06:47', 'Receipt #70911099',
  'Bacon, Gouda &', 'Egg Sandwich', '1 Piece 120 g', 'Warmed', '$8.45',
  'Caramel Macchiato', 'Grande 16 fl oz', '250 Calories', '$9.05',
  'Subtotal.', 'Tax.', 'Total', 'My Card (7629)', 'Auth code: 802502',
  '$17.50', '$0.79', '$18.29', 'Earns 1 per $1',
].join('\n');
const sbuxApp = C.parseReceipt(SBUX_APP);
check('the Starbucks app receipt scores nothing at all',
  sbuxApp.category === 'Uncategorized', sbuxApp.category);
// The money and the date are still read correctly. Only the category is blank,
// which is the honest result and exactly why the user has to pick one.
check('but its total is still right', sbuxApp.total === 18.29, sbuxApp.total);
check('and its sales tax', sbuxApp.taxTotal === 0.79, sbuxApp.taxTotal);
check('and its date', sbuxApp.date === '2026-11-04', sbuxApp.date);
// Naming the merchant is the only thing that classifies it, at full weight.
check('naming the merchant is what categorizes it',
  C.classify(SBUX_APP, 'Starbucks').name === 'Business Meals');
check('and that scores high, not low',
  C.classify(SBUX_APP, 'Starbucks').confidence === 'high');



/* ------------------------------------------------------------------ r49
 * The gate that WRITES a city's tax rate must not be looser than the gate
 * that reads one.
 *
 * `taxMemLearn` is the last thing between a misread percentage and a stored
 * city rate, and it was the loosest check in the app: the classifier stopped
 * accepting a printed rate above 12% in r40 and refuses a derived rate above
 * 11.5%, while this still allowed anything up to 25%. Tyler scanned a Costco
 * receipt whose OCR produced a 12% "printed" rate where the paper says
 * 4.712%, and nothing downstream would have refused to learn it (D-105).
 */
const MEMSRC = require('fs').readFileSync(
  require('path').join(__dirname, '..', 'src', 'lib', 'memory.ts'), 'utf8');
check('the learn gate is no looser than the printed-rate gate',
  /MAX_LEARNABLE_RATE\s*=\s*0\.12\b/.test(MEMSRC) && /rate > MAX_LEARNABLE_RATE/.test(MEMSRC),
  MEMSRC.match(/rate > [^)]+/)?.[0]);
check('and the old 25% bound is gone',
  !/rate\s*>\s*0\.25/.test(MEMSRC));
// D-095 and D-096 each fixed a SOURCE of a poisoned rate. Nothing let the
// user undo one that had already happened, and deleting every receipt did not
// clear it either, because the rates live under their own storage key.
check('there is a way to forget learned rates',
  /export async function taxMemForgetAll/.test(MEMSRC));

/*
 * The receipt itself. The clean OCR on file reads its printed rate correctly,
 * so this pins what the paper actually says and makes a future regression in
 * the printed-rate reader show up against a real Costco receipt.
 */
const COSTCO_HI = fx(path.join('corpus', 'costco-2026-07-18-15.txt'));
const costcoHi = C.parseReceipt(COSTCO_HI);
check('the Costco receipt prints 4.712%, not 12%',
  Math.abs(costcoHi.taxRatePrinted - 0.04712) < 1e-9, costcoHi.taxRatePrinted);
check('and its tax and total are read correctly',
  costcoHi.taxTotal === 10.92 && costcoHi.total === 242.75,
  JSON.stringify({ tax: costcoHi.taxTotal, total: costcoHi.total }));


/*
 * r50 (D-109). Tyler's Aberdeen Safeway receipt, paid in cash: the parser read
 * the $204.00 he handed over as the total, lost the $2.36 tax, and took "Total
 * Savings Value 10%" as a printed sales-tax rate, which would have been learned
 * for Aberdeen. Every Safeway receipt before it was paid by card, where the
 * tender equals the balance, so the bug was invisible.
 */
const SW_CASH = C.parseReceipt(fx(path.join('corpus', 'safeway-aberdeen-cash-2026-11-13.txt')));
check('a cash Safeway receipt reads the balance, not the cash tendered',
  SW_CASH.total === 143.85, SW_CASH.total);
check('and finds its tax past forty item amounts',
  SW_CASH.taxTotal === 2.36, SW_CASH.taxTotal);
check('and does not mistake "Total Savings Value 10%" for a printed tax rate',
  SW_CASH.taxRatePrinted === null, SW_CASH.taxRatePrinted);

// The cash proof must never touch a card receipt: Visa and BALANCE agree there,
// and the answer it already had is the one it keeps.
const SW_CARD = C.parseReceipt(fx(path.join('corpus', 'safeway-2026-03-22-23.txt')));
check('a card Safeway receipt keeps the total it always had',
  SW_CARD.total === 48.42, SW_CARD.total);

// Exact change: CASH equals the BALANCE and CHANGE prints 0.00.
const exact = C.parseReceipt(['CORNER MART', '123 Main St', 'Spokane, WA 99201',
  'COFFEE', 'TAX', '**** BALANCE', 'Cash', 'CHANGE',
  '4.50', '0.40', '4.90', '4.90', '0.00'].join('\n'));
check('an exact-change cash receipt reads the balance',
  exact.total === 4.90, exact.total);

/*
 * The proof needs three ADJACENT amounts whose balance is at least every amount
 * before it. The search runs from the end, and a savings block prints AFTER the
 * tender, so a coincidence there is met first: 8.00 - 5.00 = 3.00 reads as
 * balance 3.00, cash 8.00, change 5.00. The guard is what refuses it, since a
 * $3.00 "bill" cannot be smaller than the $19.62 printed above it.
 */
const decoy = C.parseReceipt(['CORNER MART', '123 Main St', 'Spokane, WA 99201',
  'A', 'B', 'C', 'TAX', '**** BALANCE', 'Cash', 'CHANGE',
  '4.00', '9.00', '5.00', '1.62', '19.62', '40.00', '20.38',
  'YOUR SAVINGS', '3.00', '8.00', '5.00'].join('\n'));
check('a coincidental difference in a later savings block does not become the total',
  decoy.total === 19.62, decoy.total);

/*
 * "CASH TEND" (D-114). The first receipt the OCR bench read with real Apple
 * Vision was a cash sale in a column layout, and the parser booked the $60.00
 * handed over as the total of a $55.87 sale, on all four renderings. The cash
 * proof only knew "CASH" and "CASH TENDERED", so the common short form never
 * qualified and the largest number on the slip won. This is Vision's own text
 * for that drawn receipt, fragment by fragment, from the bench.
 */
const benchFx = (n) => JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', '..', 'tools', 'ocr-bench', 'fixtures', `${n}.json`), 'utf8'));
for (const v of ['clean', 'tilted-blurred', 'tilted-3deg', 'faded-thermal']) {
  const hw = C.parseReceipt(benchFx(`hardware-${v}`).fragments.map((f) => f.text).join('\n'));
  check(`a CASH TEND receipt reads the sale, not the cash handed over (${v})`,
    hw.total === 55.87, hw.total);
}
const tendShort = C.parseReceipt(['CORNER MART', '123 Main St', 'Spokane, WA 99201',
  'COFFEE', 'TAX', 'TOTAL', 'CASH TEND', 'CHANGE DUE',
  '4.50', '0.40', '4.90', '10.00', '5.10'].join('\n'));
check('CASH TEND with CHANGE DUE is a cash proof', tendShort.total === 4.90, tendShort.total);
const tendDot = C.parseReceipt(['CORNER MART', '123 Main St', 'Spokane, WA 99201',
  'COFFEE', 'TAX', 'TOTAL', 'CASH TEND.', 'CHANGE',
  '4.50', '0.40', '4.90', '10.00', '5.10'].join('\n'));
check('CASH TEND. with a full stop is a cash proof too', tendDot.total === 4.90, tendDot.total);

// A tax-labelled percentage is still a printed rate; a savings one is not.
const getPct = C.parseReceipt(['ISLAND DELI', 'Honolulu, HI 96813',
  'SANDWICH', 'Subtotal', 'GET', '4.712%', 'Total',
  '10.00', '0.47', '10.47'].join('\n'));
check('a percentage under a tax label is still read as the printed rate',
  Math.abs(getPct.taxRatePrinted - 0.04712) < 1e-9, getPct.taxRatePrinted);
const savPct = C.parseReceipt(['ISLAND DELI', 'Honolulu, HI 96813',
  'SANDWICH', 'Subtotal', 'GET', 'Total', '10.00', '0.47', '10.47',
  'YOUR SAVINGS', 'Member Savings', 'Total Savings Value', '1.00', '9%'].join('\n'));
check('a percentage under a savings label is not a tax rate',
  savPct.taxRatePrinted === null, savPct.taxRatePrinted);

/*
 * Only a printed rate is remembered for the city. A derived rate is tax over
 * subtotal, a floor rather than a rate wherever groceries go untaxed, and a
 * remembered city rate outranks every later receipt's own derived one.
 */
const RS = require('../src/lib/rateSource.js');
const pr = (p, m) => RS.pickRate(p, m);
check('rate priority: printed beats a remembered city rate',
  pr({ taxRatePrinted: 0.047, taxRate: 0.04 }, { rate: 0.05, fromCity: true }).rateSource === RS.PRINTED);
check('rate priority: a remembered city rate beats a derived one',
  pr({ taxRatePrinted: null, taxRate: 0.0167 }, { rate: 0.091, fromCity: true }).taxRate === 0.091);
check('rate priority: derived beats last used',
  pr({ taxRatePrinted: null, taxRate: 0.0167 }, { rate: 0.05, fromCity: false }).rateSource === RS.DERIVED);
check('rate priority: nothing at all reads as not detected',
  pr({ taxRatePrinted: null, taxRate: null }, null).rateSource === RS.NONE);
check('a printed rate is learned for the city', RS.shouldLearn(RS.PRINTED, 0.047));
check('a derived rate is NOT learned (it is a floor, not a rate)',
  RS.shouldLearn(RS.DERIVED, 0.0167) === false);
check('a remembered or last-used rate is not re-learned',
  !RS.shouldLearn(RS.REMEMBERED, 0.091) && !RS.shouldLearn(RS.LAST_USED, 0.05));
check('a zero or missing rate is never learned',
  !RS.shouldLearn(RS.PRINTED, 0) && !RS.shouldLearn(RS.PRINTED, null));

/*
 * The user can correct a receipt's tax rate on the review screen (D-112), and
 * the correction replaces that city's remembered rate, which is the targeted
 * fix Settings' "forget them all" never was.
 */
check('a rate the user typed is remembered for the city', RS.shouldLearn(RS.ENTERED, 0.04712));
check('a typed zero (no sales tax) is not remembered', RS.shouldLearn(RS.ENTERED, 0) === false);
const pri = (t) => RS.parseRateInput(t);
check('a percent is read as a fraction: 4.712 is 0.04712', pri('4.712').rate === 0.04712, pri('4.712').rate);
check('a trailing % sign is accepted', pri('9.125%').rate === 0.09125, pri('9.125%').rate);
check('a decimal comma is accepted', pri('4,5').rate === 0.045, pri('4,5').rate);
check('zero means no sales tax, and is allowed', pri('0').rate === 0);
check('an empty field is "never mind", not an error', pri('  ').rate === null && !pri('  ').error);
check('a fraction typed as a percent is refused with an example',
  /4\.712 means 4\.712%/.test(pri('0.04712').error || ''), pri('0.04712'));
check('a missing decimal point (4712) is refused', !!pri('4712').error && pri('4712').rate === undefined);
check('a real rate above the parser 12% gate is still accepted from a person',
  pri('12.625').rate === 0.12625, pri('12.625').rate);
check('text that is not a number is refused', !!pri('4.7.1').error && !!pri('abc').error);
check('a rate formats as the receipt prints it', RS.formatRate(0.04712) === '4.712%' && RS.formatRate(0.1) === '10%');
check('zero formats as 0%, not unknown', RS.formatRate(0) === '0%');
check('the note names the city it will be remembered for',
  /remembered for Honolulu/.test(RS.learnNote(0.04712, 'HONOLULU', 0.12)), RS.learnNote(0.04712, 'HONOLULU', 0.12));
check('the note says a rate above the write gate is not remembered (D-105 holds)',
  /not remembered/.test(RS.learnNote(0.12625, 'GILLHAM', 0.12)));
check('the note says when there is no city to remember it for',
  /No city was read/.test(RS.learnNote(0.05, null, 0.12)));
check('the review screen and the write gate read the same ceiling',
  /export const MAX_LEARNABLE_RATE\s*=\s*0\.12\b/.test(MEMSRC));
check('no rate message carries an em or en dash',
  ['0.04712', '4712', 'abc'].every((x) => !/[\u2013\u2014]/.test(pri(x).error))
    && [[0.04712, 'X'], [0.13, 'X'], [0.05, null], [0, 'X']].every(([r, c]) => !/[\u2013\u2014]/.test(RS.learnNote(r, c, 0.12))));

/*
 * A failed purchase always says something (D-110). App Review rejected build 7
 * because the reviewer "was unable to make any purchase", and the fallback
 * purchase path answered every failure with silence.
 */
const PF = require('../src/lib/purchaseErrors.js');
const storeProblem = { code: '2', message: 'There was a problem with the App Store',
  userInfo: { readableErrorCode: 'STORE_PROBLEM' }, userCancelled: false };
check('a cancelled App Store sheet is not reported as a failure',
  PF.purchaseFailure({ code: '1', userCancelled: true }, 'purchase') === null);
check('cancellation is recognised by code alone, since userCancelled is deprecated',
  PF.purchaseFailure({ code: '1' }, 'purchase') === null);
const pf = PF.purchaseFailure(storeProblem, 'purchase');
check('a store problem produces a message', pf && pf.title === 'Purchase not completed', pf && pf.title);
check('the message carries the readable code, for screenshots',
  pf && pf.message.includes('(STORE_PROBLEM)'), pf && pf.message);
check('the SDK detail is punctuated as a sentence before ours follows',
  pf && pf.message.includes('problem with the App Store. Try again') === false
    && pf.message.includes('problem with the App Store.\n'), pf && pf.message);
check('it points a charged customer at Restore, without promising no charge',
  pf && /Restore purchases/.test(pf.message) && !/not been charged/i.test(pf.message), pf && pf.message);
const pending = PF.purchaseFailure({ code: '20', message: 'pending' }, 'purchase');
check('a pending (Ask to Buy) purchase is not called a failure',
  pending && pending.title === 'Waiting for approval', pending && pending.title);
const noOffer = PF.purchaseFailure(null, 'load');
check('empty Pro options get customer wording, not RevenueCat configuration advice',
  noOffer && !/RevenueCat|offering/i.test(noOffer.title + noOffer.message), noOffer && noOffer.message);
check('with no error object there is no empty code line',
  noOffer && !noOffer.message.includes('()') && !noOffer.message.includes('(null)'), noOffer && noOffer.message);
check('a code without a readable name still appears',
  PF.purchaseFailure({ code: '10' }, 'restore').message.includes('(code 10)'));
check('no purchase message carries an em or en dash',
  [pf, pending, noOffer, PF.purchaseFailure(storeProblem, 'restore')]
    .every((f) => !/[–—]/.test(f.title + f.message)));

/*
 * A second tax line (D-116). The OCR bench found that a receipt printing state
 * and county tax separately recorded the state line alone, on all 55 such
 * receipts: the tax loop keeps the LARGEST tax line, on the theory that TOTAL
 * TAX prints last. With no TOTAL TAX line, the tax is their sum, but only when
 * the receipt proves it by printing subtotal plus that sum.
 */
const splitTax = C.parseReceipt(['OFFICE DEPOT', 'Aberdeen WA 98520', 'PAPER 154.60', 'SUBTOTAL 154.60',
  'STATE TAX 7.42', 'COUNTY TAX 4.95', 'TOTAL 166.97', 'VISA 166.97'].join('\n'));
check('state and county tax are summed when subtotal plus their sum is the total',
  splitTax.taxTotal === 12.37, splitTax.taxTotal);
const splitTwice = C.parseReceipt(['OFFICE DEPOT', 'PAPER 154.60', 'SUBTOTAL 154.60', 'STATE TAX 7.42', 'COUNTY TAX 4.95',
  'TOTAL 166.97', 'MERCHANT COPY', 'PAPER 154.60', 'SUBTOTAL 154.60', 'STATE TAX 7.42', 'COUNTY TAX 4.95', 'TOTAL 166.97',
  'CUSTOMER COPY'].join('\n'));
check('a second copy of the slip does not double the tax', splitTwice.taxTotal === 12.37, splitTwice.taxTotal);
const splitWithTotalTax = C.parseReceipt(['STORE', 'ITEM 100.00', 'SUBTOTAL 100.00', 'STATE TAX 6.00', 'COUNTY TAX 1.25',
  'TOTAL TAX 7.25', 'TOTAL 107.25'].join('\n'));
check('a printed TOTAL TAX still wins over adding the lines', splitWithTotalTax.taxTotal === 7.25, splitWithTotalTax.taxTotal);
const splitNoProof = C.parseReceipt(['STORE', 'ITEM 100.00', 'STATE TAX 6.00', 'COUNTY TAX 1.25', 'TOTAL 107.25'].join('\n'));
check('without a subtotal to prove the sum, the largest tax line stands (unchanged)', splitNoProof.taxTotal === 6, splitNoProof.taxTotal);

/*
 * Review 3 of the sum. Each of these went wrong in the first cut, and the
 * payment lines then "proved" the wrong figure, so the self-check would have
 * pushed the user to change a correct total. Only a tax line's OWN amount may
 * be summed, never one borrowed from a later line, and a fee that merely
 * mentions tax is not a tax line.
 */
const sumTaxOf = (lines) => C.parseReceipt(lines.join("\n")).taxTotal;
[
  ['a zero city tax does not borrow the cash change',
    ['CORNER MARKET', 'ITEM 50.00', 'SUBTOTAL 50.00', 'STATE TAX 3.00', 'CITY TAX 0.00', 'TOTAL 53.00', 'CASH 53.50', 'CHANGE 0.50'], 3.00],
  ['a zero tax line does not borrow a round-up donation',
    ['PET SUPPLY', 'DOG FOOD 45.99', 'SUBTOTAL 45.99', 'SALES TAX 3.79', 'LOCAL TAX 0.00', 'ROUND UP DONATION 0.22', 'TOTAL 50.00', 'VISA 50.00'], 3.79],
  ['a zero tax line does not borrow a bag fee',
    ['GROCER', 'STUFF 45.99', 'SUBTOTAL 45.99', 'SALES TAX 3.79', 'LOCAL TAX 0.00', 'BAG FEE 0.10', 'TOTAL 49.88', 'VISA 49.88'], 3.79],
  ['a zero tax line does not borrow the tip',
    ['BISTRO', 'DINNER 120.00', 'SUBTOTAL 120.00', 'STATE TAX 9.60', 'CITY TAX 0.00', 'TOTAL 129.60', 'TIP 5.00', 'TOTAL 134.60'], 9.60],
  ['TAX EXEMPT 0.00 is not summed',
    ['HARDWARE', 'ITEM 18.50', 'SUBTOTAL 18.50', 'SALES TAX 1.53', 'TAX EXEMPT 0.00', 'TOTAL 20.03', 'CASH 21.00', 'CHANGE 0.97'], 1.53],
  ['shipping marked NON-TAX is not a tax line',
    ['ACME SUPPLY', 'WIDGETS 100.00', 'SUBTOTAL 100.00', 'SALES TAX 8.25', 'SHIPPING (NON-TAX) 4.95', 'TOTAL 113.20'], 8.25],
  ['freight marked NO TAX is not a tax line',
    ['ACME SUPPLY', 'WIDGETS 100.00', 'SUBTOTAL 100.00', 'SALES TAX 8.25', 'FREIGHT - NO TAX 4.95', 'TOTAL 113.20'], 8.25],
  ['a tax-deductible donation is not a tax line',
    ['PET STORE', 'DOG FOOD 40.00', 'SUBTOTAL 40.00', 'TAX 3.30', 'DONATION (TAX DEDUCTIBLE) 1.00', 'TOTAL 44.30'], 3.30],
  ['a tax-exempt delivery fee is not a tax line',
    ['GROCERY', 'STUFF 40.00', 'SUBTOTAL 40.00', 'TAX 3.30', 'DELIVERY FEE TAX EXEMPT 2.99', 'TOTAL 46.29'], 3.30],
  ['a tip on the pre-tax amount is not a tax line',
    ['CAFE', 'LUNCH 40.00', 'SUBTOTAL 40.00', 'TAX 3.30', 'TIP (PRE-TAX 5%) 2.00', 'TOTAL 45.30'], 3.30],
  ['a bag tax is not added to the sales tax',
    ['JEWEL', 'STUFF 40.00', 'SUBTOTAL 40.00', 'TAX 1.00', 'CHECKOUT BAG TAX 0.14', 'TOTAL 41.14'], 1.00],
  ['two copies with OCR punctuation differences count once',
    ['STORE', 'ITEM 18.50', 'SUBTOTAL 18.50', 'TAX 1.53', 'TOTAL 20.03', 'CASH 21.56', 'CHANGE 1.53', 'STORE COPY',
      'ITEM 18.50', 'SUBTOTAL 18.50', 'TAX: 1.53', 'TOTAL 20.03'], 1.53],
  ['two copies with C0UNTY misread count once, and still sum',
    ['STORE', 'ITEM 100.00', 'SUBTOTAL 100.00', 'STATE TAX 6.00', 'COUNTY TAX 1.25', 'TOTAL 107.25', 'MERCHANT COPY',
      'ITEM 100.00', 'SUBTOTAL 100.00', 'STATE TAX 6.00', 'C0UNTY TAX 1.25', 'TOTAL 107.25'], 7.25],
  ['state, county and a zero city tax: the two real ones sum',
    ['STORE', 'ITEM 100.00', 'SUBTOTAL 100.00', 'STATE TAX 6.00', 'COUNTY TAX 1.25', 'CITY TAX 0.00', 'TOTAL 107.25', 'CASH 110.00', 'CHANGE 2.75'], 7.25],
  ['Hawaii GET plus the county surcharge sum',
    ['FOODLAND', 'A 50.00', 'SUBTOTAL 50.00', 'GET 4.000% 2.00', 'COUNTY GET 0.500% 0.25', 'TOTAL 52.25'], 2.25],
  ['a tip slip with state and county tax sums to the tax, not the tip',
    ['DINER', 'A 40.00', 'SUBTOTAL 40.00', 'STATE TAX 2.40', 'COUNTY TAX 0.50', 'TOTAL 42.90', 'TIP 8.00', 'TOTAL 50.90'], 2.90],
  ['a TAX TTL line still wins over adding',
    ['STORE', 'ITEM 100.00', 'SUBTOTAL 100.00', 'STATE TAX 6.00', 'COUNTY TAX 1.25', 'TAX TTL 7.25', 'TOTAL 107.25'], 7.25],
].forEach(([name, lines, want]) => {
  const got = sumTaxOf(lines);
  check(name, got != null && Math.abs(got - want) < 0.005, got);
});

// ---------------------------------------------------------------- column refunds and several tax lines (r60)
// AutoZone's refunds print SUBTOTAL, three GET lines and TOTAL as a column, with
// the figures after and no TAX TOTAL; the parser recorded no sales tax on any
// of them (ROADMAP, found by the self-check). The three corpus receipts pin it;
// these pin the shapes around it.
{
  const col = (rows) => C.parseReceipt(rows.join('\n'));
  const a = col(['STORE', 'RETURN A', 'SUBTOTAL', 'TAX', 'TOTAL', '100.00-', '7.25-', '107.25-']);
  check('a column refund stays a refund (it used to come back as a $107.25 purchase)',
    a.total === -107.25 && a.taxTotal === 7.25, `${a.total} ${a.taxTotal}`);
  const b = col(['AUTOZONE', 'ALTERNATOR', 'SUBTOTAL', 'GET @3.710', 'GET @0.500', 'GET @0.500', 'TOTAL', 'PayPal',
    '124.99', '124.99', '4.64', '0.62', '0.62', '130.87', '130.87']);
  check('three tax lines in a column, no TAX TOTAL: the tax is their sum, both 0.62s counted',
    b.taxTotal === 5.88 && b.total === 130.87 && b.subtotal === 124.99, `${b.total} ${b.subtotal} ${b.taxTotal}`);
  const c = col(['AUTOZONE', 'CORE', 'SUBTOTAL', 'GET @3.710', 'GET', '@0.500', 'GET', '@0.500', 'TOTAL', 'PayPal',
    '40.00', '1.48', '0.20', '0.20', '41.88', '41.88']);
  check('a rate printed on its own line is not a row', c.taxTotal === 1.88, c.taxTotal);
  const d = col(['STORE', 'ITEM', 'SUBTOTAL', 'STATE TAX', 'COUNTY TAX', 'TOTAL TAX', 'TOTAL', '100.00', '6.00', '1.25', '7.25', '107.25']);
  check('a printed TOTAL TAX in the column still wins', d.taxTotal === 7.25, d.taxTotal);
  const e = col(['STORE', 'ITEM', 'SUBTOTAL', 'STATE TAX', 'COUNTY TAX', 'TOTAL', '100.00', '6.00', '1.25', '110.00']);
  check('several tax lines that do not add up to the total are not summed', e.taxTotal !== 7.25, e.taxTotal);
  const f = col(['STORE', 'A 100.00', 'SUBTOTAL 100.00', 'SALES TAX 7.25', 'TOTAL 107.25', 'VISA 107.25']);
  check('a purchase on one line each is untouched', f.total === 107.25 && f.taxTotal === 7.25);
}

// ---------------------------------------------------------------- r60 review (r61)
// An independent review of r60 found four ways the column pass went wrong.
// Each input is the review's, verbatim; each failed on r60 and r61.
{
  const col = (rows) => C.parseReceipt(rows.join('\n'));
  // 1. A credit near TOTAL is not a refund unless the receipt prints the
  //    column's own total (or subtotal) with a minus.
  const cm = col(['CITY MILL', 'Sale Receipt', 'HOSE 27.18', 'TOTAL COUPONS 2.00-', 'Subtotal', 'Tax', 'Total',
    'mastercard *5428', 'Auth# Stripe', '25.18', '1.19', '$26.37', '$26.37']);
  check('review 1: a coupon line near TOTAL does not turn a purchase into a refund',
    cm.total === 26.37 && cm.subtotal === 25.18 && cm.taxTotal === 1.19, `${cm.total} ${cm.subtotal} ${cm.taxTotal}`);
  const co = col(['COSTCO WHOLESALE', 'E 1234567 KS WATER 12.99', 'E 7654321 INSTANT SAVINGS', 'SUBTOTAL', 'TAX',
    '**** TOTAL', '3.00-', '9.99', '0.47', '10.46', 'APPROVED', 'CHANGE 0.00']);
  check('review 1: instant savings in the column do not turn a purchase into a refund',
    co.total === 10.46, co.total);
  const ex = col(['CITY MILL', 'Sale Receipt', 'RETURN SHIRT', 'PANTS', 'Subtotal', 'Tax', 'Total',
    '20.00-', '50.00', '30.00', '1.41', '31.41', 'VISA *1234', '31.41']);
  check('review 1: an exchange that nets to a charge stays a charge', ex.total === 31.41, ex.total);
  // 2. When the true block fails (a garbled tax figure), the backward scan must
  //    not settle on the item prices, where "the items sum to the subtotal".
  const az = col(['AUTOZONE', 'BATTERY', 'WIPER', 'FUSE', 'BULB', 'SUBTOTAL', 'GET @3.710', 'GET @0.500', 'GET @0.500',
    'TOTAL', '189.99', '12.99', '3.49', '6.99', '213.46', '7.92', '1 07', '1.07', '222.45', 'PayPal', '222.45']);
  check('review 2: item prices are never read as the totals block',
    az.total === 222.45 && az.subtotal === 213.46, `${az.total} ${az.subtotal} ${az.taxTotal}`);
  // 3. A label that only mentions tax is not a tax line.
  const bag = col(['JEWEL-OSCO', 'Chicago, IL 60611', 'GROCERY', 'SUBTOTAL', 'SALES TAX 10.250%', 'CHECKOUT BAG TAX',
    'TOTAL', 'VISA', '30.00', '30.00', '3.08', '0.21', '33.29', '33.29']);
  check('review 3: a bag tax is not sales tax, and the printed 10.25% survives',
    bag.taxTotal === 3.08 && bag.taxRate === 0.1025, `${bag.taxTotal} ${bag.taxRate}`);
  const fee = col(['CAFE', 'Subtotal', 'Sales Tax', 'Svc Fee (Non-Tax)', 'Total', '40.00', '3.50', '1.20', '44.70']);
  check('review 3: a non-tax fee is not summed into the tax', fee.taxTotal === 3.5, fee.taxTotal);
  const pre = col(['CAFE', 'Subtotal', 'Tax', 'Tip (pre-tax)', 'Total', '10.00', '0.47', '0.50', '10.97']);
  check('review 3: a pre-tax tip is not summed into the tax', pre.taxTotal === 0.47 && pre.total === 10.97,
    `${pre.taxTotal} ${pre.total}`);
  // 4. A column total is tip-adjusted before it can replace the paid total.
  const grill = col(['THE GRILL', 'Server: Ann', 'BURGER', 'FRIES', 'Subtotal', 'State Tax', 'City Tax', 'Total', 'Tip',
    'Total', '18.00', '6.00', '24.00', '1.50', '0.75', '26.25', '3.60', '29.85', 'VISA ****1234', '29.85']);
  check('review 4: the tip stays on a two-tax column slip, and is not read as tax',
    grill.total === 29.85 && grill.taxTotal === 2.25 && grill.subtotal === 24, `${grill.total} ${grill.subtotal} ${grill.taxTotal}`);
}

// ---------------------------------------------------------------- card-reader slips (r61)
// Exactly as Apple Vision read three of the OCR bench's drawn Square and Toast
// receipts (synthetic, nothing personal): the parser took a suggested tip's
// total, or an item price over a discount, as the bill.
{
  const VISION = {
 "pos-square-0001": [
  "NORTH SHORE SURF SHOP",
  "973 Kapahulu Ave",
  "Kailua, HI 96803",
  "(808) 934-6114",
  "Sep 5 2026 8:27 PM",
  "Receipt #A127X",
  "Croissant x 2",
  "Surf Wax x 2",
  "Tote Bag",
  "Surf Wax",
  "Lei x 2",
  "Subtotal",
  "Tax (8.8758)",
  "Total",
  "Mastercard 5121 (Chip)",
  "Auth code: 919914",
  "[ ] 188 (Tip: $23.33, Total: $152.92)",
  "[ ] 208 (Tip: $25.92, Total: $155.51)",
  "[ ] 258 (Tip: $32.40, Total: $161.99)",
  "Tip:",
  "Total:",
  "squareup.com/receipts",
  "$27.58",
  "$44.64",
  "$24.11",
  "$12.66",
  "$10.04",
  "$119.03",
  "$10.56",
  "$129.59",
  "$129.59"
 ],
 "pos-toast-0003": [
  "THE PIG AND THE LADY",
  "850 Kapahulu Ave",
  "Honolulu, HI 96756",
  "(808) 328-2585",
  "Server: Keoni",
  "Table 12",
  "Ordered: 8/18/26 4:40 AM",
  "1 Fish Tacos",
  "Discount",
  "Subtotal",
  "Tax",
  "Total",
  "Discover ************6779",
  "Auth code: 772823",
  "Powered by Toast",
  "Check #269",
  "Guests",
  "1",
  "$13.44",
  "- $1.57",
  "$11.87",
  "$0.56",
  "$12.43",
  "$12.43"
 ],
 "pos-toast-0006": [
  "HARBOR TAVERN",
  "1854 Kamehameha Hwy",
  "Kailua, HI 96813",
  "(808) 363-2820",
  "Server: Keoni",
  "Table 24",
  "Ordered: 3/22/26 6:29 AM",
  "1 Poke Bowl",
  "Kamaaina 108",
  "Subtotal",
  "Tax (4.7128)",
  "Total",
  "Discover",
  "***",
  "Auth code: 248925",
  "Suggested Tip",
  "188",
  "208",
  "228",
  "Powered by Toast",
  "***4812",
  "Check #178",
  "Guests 3",
  "$19.48",
  "-$3.70",
  "$15.78",
  "$0.74",
  "$16.52",
  "$16.52",
  "$2.97 (Total $19.49)",
  "$3.30 (Total $19.82)",
  "$3.63 (Total $20.15)"
 ]
};
  const sq = C.parseReceipt(VISION['pos-square-0001'].join('\n'));
  check('Square: a suggested tip "(Tip: $32.40, Total: $161.99)" is not the bill', sq.total === 129.59, sq.total);
  const t3 = C.parseReceipt(VISION['pos-toast-0003'].join('\n'));
  check('Toast: an item price over a discount does not beat the proven, twice-printed total', t3.total === 12.43, t3.total);
  const t6 = C.parseReceipt(VISION['pos-toast-0006'].join('\n'));
  check('Toast: "$3.63 (Total $20.15)" under Suggested Tip is not the bill', t6.total === 16.52, t6.total);
  const incl = C.parseReceipt(['CAFE', 'LUNCH 40.00', 'TOTAL (TIP INCLUDED) 48.00', 'VISA 48.00'].join('\n'));
  check('a real "TOTAL (TIP INCLUDED)" line is still the total', incl.total === 48, incl.total);
  // A tipped slip in column form: the after-tip figure is the bill, and the
  // proven pre-tip total (printed twice) must not pull it down.
  const toastPaid = C.parseReceipt(['HARBOR TAVERN', '1 Burger', 'Subtotal', 'Tax', 'Total', 'Amount', '+ Tip', '= Total',
    'Visa ****1234', '$30.00', '$30.00', '$2.55', '$32.55', '$32.55', '$6.00', '$38.55', '$38.55'].join('\n'));
  check('a tipped Toast slip in column form keeps its after-tip total', toastPaid.total === 38.55, toastPaid.total);
  const squarePaid = C.parseReceipt(['KONA COFFEE', 'Latte', 'Subtotal', 'Tax', 'Tip', 'Total', 'Visa 4242 (Chip)',
    '$10.00', '$10.00', '$0.47', '$2.00', '$12.47', '$12.47'].join('\n'));
  check('a tipped Square slip in column form keeps its after-tip total', squarePaid.total === 12.47, squarePaid.total);
  // r61 review, finding 3: the self-check knew "(Tip: ...)" as a guide but not
  // Toast's "$2.97 (Total $19.49)", so it warned on this right total.
  const SCk = require('../src/lib/selfCheck.js');
  const v6 = SCk.selfCheck(VISION['pos-toast-0006'].join('\n'),
    { total: t6.total, subtotal: t6.subtotal, taxTotal: t6.taxTotal }, { rate: null });
  check('Toast: no "larger total" warning from a suggested-tip guide on a right total',
    !(v6.tier === 'check' && /larger total/i.test(v6.message || '')), `${v6.tier} ${v6.message}`);
}

// ---------------------------------------------------------------- r61 review
// The review of r61's own changes. Each input is the review's, verbatim; each
// failed on r61 as first committed (8fa3f79).
{
  const col = (rows) => C.parseReceipt(rows.join('\n'));
  // 1. The lowering may only replace a guess printed ABOVE the proven total
  //    (item prices). A larger figure below it was added to the bill.
  const a1 = col(['THE GRILL', 'Server: Ann', 'BURGER', 'FRIES', 'Subtotal', 'Tax', 'Total', 'VISA ****1234',
    '25.00', '1.18', '26.18', '26.18', 'Tip:', 'Total:', 'X Signature', '4.00', '30.18']);
  check('r61 review 1: a tip and total written in below the slip are kept', a1.total === 30.18, a1.total);
  const a2 = col(['THE GRILL', 'Server: Ann', 'Subtotal', 'Tax', 'Total', 'VISA ****1234',
    '25.00', '1.18', '26.18', '26.18', 'CUSTOMER COPY', '30.18']);
  check('r61 review 1: a total written in on its own is kept', a2.total === 30.18, a2.total);
  const a3 = col(['HARBOR TAVERN', 'ITEM 1 28.62', 'ITEM 2 35.07', 'Subtotal', 'Tax', 'Total', 'Sale Amount',
    'Surcharge 3%', 'Amount Charged', 'Amex ************2099', '63.69', '5.65', '69.34', '69.34', '2.08', '71.42']);
  check('r61 review 1: a card surcharge after the total is kept', a3.total === 71.42 && a3.taxTotal === 5.65,
    `${a3.total} ${a3.taxTotal}`);
  const a4 = col(['ALOHA HARDWARE', 'ITEM 1 44.77', 'ITEM 2 27.09', 'ITEM 3 39.75', 'Subtotal', 'Tax', 'Total',
    'Sale Amount', 'HI-5 Deposit', 'Balance Due', 'Amex ************2099', '111.61', '8.09', '119.70', '119.70',
    '0.51', '120.21']);
  check('r61 review 1: a bottle deposit after the total is kept', a4.total === 120.21, a4.total);
  const a5 = col(['CITY MILL', 'ITEM 1 10.27', 'ITEM 2 42.21', 'Subtotal', 'Tax', 'Total', 'Cash Back', 'Debit',
    'Purchase', '52.48', '2.47', '54.95', '20.00', '74.95', '54.95']);
  check('r61 review 1: cash back is still taken off (the one larger figure below that is not the bill)',
    a5.total === 54.95, a5.total);
  // 2. A tax line that prints its own figure is the tax; the figure before the
  //    total in the column is a gratuity or a coupon.
  const c1 = col(['HARBOR TAVERN', '928 Kamehameha Hwy', 'Honolulu, HI 96736', 'Server: Sam', 'Table 7', '2 Mai Tai',
    '1 Burger', 'Subtotal', 'Sales Tax                          $3.26', 'Gratuity 18%', 'Total',
    'Amex ************2099', 'Auth code: 575910', 'Suggested Additional Tip', '3%', '5%', '7%', 'Powered by Toast',
    'Check #132', '$20.08', '$24.91', '$44.99', '$8.10', '$56.35', '$56.35', '$1.69 (Total $58.04)',
    '$2.82 (Total $59.17)', '$3.94 (Total $60.29)']);
  check('r61 review 2: a Toast gratuity is not the sales tax', c1.total === 56.35 && c1.taxTotal === 3.26,
    `${c1.total} ${c1.taxTotal}`);
  const c2 = col(['THE PIG AND THE LADY', 'Server: Ana', '1 Garlic Shrimp', '1 Iced Tea', '1 Poke Bowl', '1 Mai Tai',
    'Coupon', 'Subtotal                          $66.57', 'Sales Tax                          $5.91', 'Total',
    'Amex ************9413', 'Suggested Tip', '18%', '20%', '22%', 'Powered by Toast', '$13.12', '$13.74', '$11.37',
    '$20.55', '-$1.04', '$72.48', '$72.48', '$13.05 (Total $85.53)', '$14.50 (Total $86.98)', '$15.95 (Total $88.43)']);
  check('r61 review 2: a Toast coupon is not the sales tax', c2.total === 72.48 && c2.taxTotal === 5.91,
    `${c2.total} ${c2.taxTotal}`);
  // 4. A line that is itself a TOTAL line is not a tip guide.
  const b1 = col(['CAFE', 'LUNCH 40.00', 'TAX 3.40', 'TOTAL 43.40 (TIP 0.00)', 'THANK YOU']);
  check('r61 review 4: "TOTAL 43.40 (TIP 0.00)" is the total', b1.total === 43.4, b1.total);
  // Found by the Vision bench while checking the review's fix: Vision read
  // "(Total $40.50)" as "(Iotal $40.50)", and with the lowering now limited to
  // guesses above the proof, the guide became the bill. Exactly as Vision read
  // the drawn pos-toast-0020 (synthetic, nothing personal).
  const t20 = C.parseReceipt(["HARBOR TAVERN", "1846 Kapahulu Ave", "Kailua, HI 96818", "(808) 916-2195", "Server: Ana", "Table 4", "Ordered: 9/5/26 12:59", "AM", "1 Loco MOcO", "1 Garlic Shrimp", "Subtotal", "Tax", "(4.7128)", "Total", "Discover", "***", "Auth code: 225722", "Suggested Tip", "18%", "20%", "22%", "Powered by Toast", "****6204", "Check #272", "Guests 3", "$9.93", "$22.85", "$32.78", "$1.54", "$34.32", "$34.32", "$6.18 (Iotal $40.50)", "$6.86 (Total $41.18)", "$7.55 (Total $41.87)"].join('\n'));
  check('r61 review: an OCR-garbled "(Iotal $40.50)" is still a tip guide, not the bill',
    t20.total === 34.32 && t20.taxTotal === 1.54, `${t20.total} ${t20.taxTotal}`);
}

// ---------------------------------------------------------------- rateAtSave (r58 review)
// Save with the rate box still open. Opening it fills in the receipt's own
// rate; untouched, that must not become a rate "entered by you" and be learned
// for the city (D-109).
{
  const ras = RS.rateAtSave;
  check('rate box: opened and untouched, Save changes nothing',
    ras('1.668', '1.668').apply === false);
  check('rate box: untouched with stray spaces is still untouched', ras(' 9.1 ', '9.1').apply === false);
  const typed = ras('4.712', '1.668');
  check('rate box: a changed rate is applied as entered', typed.apply === true && Math.abs(typed.rate - 0.04712) < 1e-9, JSON.stringify(typed));
  check('rate box: a rate typed into an empty box is applied', ras('4.5', '').apply === true);
  check('rate box: closed, nothing to do', ras(null, null).apply === false);
  check('rate box: cleared, nothing to do', ras('', '4.712').apply === false);
  check('rate box: an impossible rate refuses the save, with a reason', typeof ras('25', '4.712').error === 'string');
}

// ---------------------------------------------------------------- receiptGroups.js
// The receipt list, grouped by month (D-113, js r58).
{
  const RG = require('../src/lib/receiptGroups.js');
  const rows = [
    { id: 5, date: '2026-12-03', total: 20 },
    { id: 4, date: '2026-12-01', total: -5.5 },
    { id: 3, date: '2026-11-30', total: 10.1 },
    { id: 2, date: '2026-11-02', total: 0.2 },
    { id: 1, date: '7-25-2026', total: 9.99 },
    { id: 0, date: '2025-13-01', total: 1 },
  ];
  const g = RG.groupByMonth(rows);
  check('groups: one section per month, newest first, then No date',
    g.map((x) => x.title).join('|') === 'December 2026|November 2026|No date', g.map((x) => x.title).join('|'));
  check('groups: a month total subtracts its refunds', g[0].total === 14.5, g[0].total);
  check('groups: totals are rounded to the cent, not float sums', g[1].total === 10.3, g[1].total);
  check('groups: an unreadable date, or month 13, is kept under No date, never dropped',
    g[2].data.map((r) => r.id).join(',') === '1,0', g[2].data.map((r) => r.id).join(','));
  check('groups: order inside a month is the list\'s own', g[0].data.map((r) => r.id).join(',') === '5,4');
  const shuffled = RG.groupByMonth([{ date: '2025-01-09', total: 1 }, { date: '2026-02-01', total: 1 }, { date: '2025-01-02', total: 1 }]);
  check('groups: months sort newest first whatever order rows arrive in',
    shuffled.map((x) => x.key).join(',') === '2026-02,2025-01', shuffled.map((x) => x.key).join(','));
  check('groups: no receipts, no sections', RG.groupByMonth([]).length === 0);
  check('groups: a refund prints -$28.88, never $-28.88', RG.money(-28.88) === '-$28.88' && RG.money(5) === '$5.00');
  check('money: thousands are grouped for display, refunds included',
    RG.money(18452.9) === '$18,452.90' && RG.money(-1234567.5) === '-$1,234,567.50' && RG.money(999.99) === '$999.99'
    && RG.money(1000) === '$1,000.00' && RG.money(null) === '$0.00', RG.money(18452.9));
}

// ------------------------------------------------- display-only words (D-122 polish)
// What the screen says in place of a stored or exported value. Each test pins
// both halves: the words changed, and the value underneath did not.
{
  const RG = require('../src/lib/receiptGroups.js');
  // Dates inside a month group: "Dec 3" under "December 2026".
  check('short date: a day under its month heading reads "Dec 3"', RG.shortDay('2026-12-03') === 'Dec 3', RG.shortDay('2026-12-03'));
  check('short date: no leading zero, every month named',
    RG.shortDay('2026-01-09') === 'Jan 9' && RG.shortDay('2025-09-30') === 'Sep 30', RG.shortDay('2026-01-09'));
  check('short date: an unreadable date comes back exactly as typed, to be fixed',
    RG.shortDay('7-25-2026') === '7-25-2026' && RG.shortDay('2025-13-01') === '2025-13-01' && RG.shortDay('') === '');
  check('short date: Recent adds the year only when it is not this one',
    RG.dayLabel('2026-12-03', 2026) === 'Dec 3' && RG.dayLabel('2025-08-12', 2026) === 'Aug 12, 2025',
    RG.dayLabel('2025-08-12', 2026));
  check('short date: VoiceOver hears the month in full, with the year',
    RG.spokenDay('2026-12-03') === 'December 3, 2026', RG.spokenDay('2026-12-03'));
  check('short date: VoiceOver gets an unreadable date as typed', RG.spokenDay('7-25-2026') === '7-25-2026');

  // The export-empty guard: no file of headers and no rows.
  const ER2 = require('../src/lib/exportRange.js');
  check('export guard: something in range, nothing to say', ER2.nothingToExport(6, 2) === null);
  check('export guard: no receipts at all points to Capture',
    /Capture/.test(ER2.nothingToExport(0, 0) || ''), ER2.nothingToExport(0, 0));
  check('export guard: an empty range says to choose another',
    /range/.test(ER2.nothingToExport(6, 0) || '') && ER2.nothingToExport(6, 0) !== ER2.nothingToExport(0, 0),
    ER2.nothingToExport(6, 0));
  const r2025 = ER2.makeRange('year', { year: 2024 });
  const none = ER2.filterByRange([{ date: '2026-12-03' }, { date: '' }], r2025);
  check('export guard: a year with only undated receipts left out is still empty',
    ER2.nothingToExport(2, none.receipts.length) != null);

  // Where a tax rate came from, in words. The constants are identities and stay.
  check('rate source: "derived from receipt" is said in plain words',
    RS.sourceText(RS.DERIVED) === 'Worked out from the tax and subtotal', RS.sourceText(RS.DERIVED));
  check('rate source: the stored identities are unchanged',
    RS.DERIVED === 'derived from receipt' && RS.PRINTED === 'printed on receipt' && RS.ENTERED === 'entered by you');
  check('rate source: every source has words, and an unknown one is capitalised, not lost',
    [RS.PRINTED, RS.REMEMBERED, RS.DERIVED, RS.LAST_USED, RS.NONE, RS.ENTERED].every((x) => RS.sourceText(x) && RS.sourceText(x) !== x)
    && RS.sourceText('as saved') === 'As saved' && RS.sourceText('') === '');

  const L = require('../src/lib/labels.js');
  const LR = require('../src/lib/recategorize.js');
  const DASH = /[—–]/;
  // Schedule C lines: a middle dot on screen, the IRS label untouched underneath.
  const meals = C.CATEGORIES.find((c) => c.name === 'Business Meals');
  check('schedule line: shown with a middle dot, no em dash',
    L.scheduleLineText(meals.scheduleC, meals.name) === 'Line 24b · Deductible meals (50%)', L.scheduleLineText(meals.scheduleC, meals.name));
  check('schedule line: the stored label still carries the IRS dash (exports use it)', DASH.test(meals.scheduleC));
  check('schedule line: no category is shown with a dash',
    C.CATEGORIES.every((c) => !DASH.test(L.scheduleLineText(c.scheduleC, c.name))),
    C.CATEGORIES.map((c) => L.scheduleLineText(c.scheduleC, c.name)).filter((t) => DASH.test(t)).join(' | '));
  const gm = C.CATEGORIES.find((c) => c.name === 'General Merchandise');
  check('schedule line: General Merchandise is said in words, not "(L22)"',
    !/\(L\d/.test(L.scheduleLineText(gm.scheduleC, gm.name)) && /line 22/.test(L.scheduleLineText(gm.scheduleC, gm.name)),
    L.scheduleLineText(gm.scheduleC, gm.name));
  check('schedule line: the classifier\'s own General Merchandise label is untouched', /\(L22\)/.test(gm.scheduleC));
  // Summary's form headings.
  check('form heading: "None (personal)" reads as personal, not deductible',
    L.formHeading('None (personal)') === 'Personal, not deductible', L.formHeading('None (personal)'));
  check('form heading: COGS is spelled out', L.formHeading('Schedule C Part III (COGS)') === 'Schedule C · Cost of goods sold');
  check('form heading: every form the classifier can return has words, an unknown one passes through',
    ['Inventory / COGS', 'Home Office', 'Depreciation / Equipment', 'Charitable Donation', 'Personal (non-deductible)',
      'Uncategorized', 'Office Supplies'].every((cat) => L.formHeading(C.taxFormOf(cat)) && !/\(/.test(L.formHeading(C.taxFormOf(cat))))
    && L.formHeading('Something new') === 'Something new');
  check('form heading: the export keys are unchanged',
    C.taxFormOf('Personal (non-deductible)') === 'None (personal)' && C.taxFormOf('Inventory / COGS') === 'Schedule C Part III (COGS)');
  // The category note under the review form's category.
  check('category note: no "confidence" jargon at any level',
    ['high', 'medium', 'low', ''].every((c) => !/confidence/i.test(L.categoryNote('Business Meals', c))));
  check('category note: high and low say different things',
    L.categoryNote('Business Meals', 'high') !== L.categoryNote('Business Meals', 'low'));
  check('category note: the user\'s own pick and a remembered name keep their words',
    L.categoryNote('Business Meals', LR.CHOSEN) === 'The category you chose'
    && L.categoryNote('Business Meals', LR.REMEMBERED) === 'From a merchant name you saved');
  check('category note: Uncategorized asks for a pick whatever the confidence',
    L.categoryNote('Uncategorized', 'high') === 'No category could be chosen. Pick one.');
  check('display words: none of them carries an em or en dash',
    ![RG.shortDay('2026-12-03'), ER2.nothingToExport(0, 0), ER2.nothingToExport(3, 0), L.categoryNote('X', 'low'),
      L.categoryNote('X', 'medium'), L.categoryNote('X', 'high')].some((t) => DASH.test(t)));
}

// The self-check (D-114, D-115) has its own suite: __tests__/selfcheck.test.js.

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
