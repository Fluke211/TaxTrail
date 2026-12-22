// The rating prompt and "Tell a friend" (src/lib/growth.js, D-128).
// Run with `npm run test:unit`.
//
// iOS shows the rating dialog at most three times a YEAR, so an ask spent at
// the wrong moment is not recoverable for months. Every rule here is a rule
// about the user's goodwill, which is why it is pinned rather than trusted.
'use strict';
const W = require('../src/lib/growth.js');
const E = require('../src/lib/edited.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ← got: ' + extra}`);
}

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2027-01-10T15:00:00.000Z');
const at = (days) => T0 + days * DAY;
const iso = (ms) => new Date(ms).toISOString();

/** A state after `n` clean saves from fresh. */
function clean(n, from) {
  let s = from || W.freshReviewState();
  for (let i = 0; i < n; i++) s = W.afterSave(s, { rough: false });
  return s;
}
const ask = (state, extra) => W.shouldAskForReview(Object.assign({
  state, now: at(5), firstUsedAt: iso(at(0)), version: '1.0.1',
}, extra || {}));

// ---- When to ask ----

check('review: never on a fresh install', ask(W.freshReviewState()) === false);
check('review: not before the 3rd clean save', ask(clean(2)) === false);
check('review: on the 3rd clean save', ask(clean(3)) === true);
// D-043's second defect: `=== 3` skipped the prompt forever if the count moved
// past 3 before the check ran. A run of 7 must still ask.
check('review: a run that jumped past 3 still asks', ask(clean(7)) === true);

// A misread ends the run, so the ask always follows a stretch where the app
// simply worked, never the save straight after one it got wrong.
const broken = W.afterSave(clean(2), { rough: true });
check('review: a misread resets the run', broken.streak === 0, broken.streak);
check('review: clean, clean, misread, clean does not ask', ask(clean(1, broken)) === false);
check('review: three clean after a misread does ask', ask(clean(3, broken)) === true);

// Never in the first session: nothing within a day of the first receipt.
check('review: not two hours after the first receipt',
  ask(clean(5), { now: at(0) + 2 * 3600 * 1000 }) === false);
check('review: not 23 hours after the first receipt',
  ask(clean(5), { now: at(0) + 23 * 3600 * 1000 }) === false);
check('review: a day after the first receipt, yes', ask(clean(5), { now: at(1) }) === true);
// The very first save has no earlier receipt to date from.
check('review: no first receipt means no ask', ask(clean(5), { firstUsedAt: null }) === false);
check('review: an unreadable first date means no ask', ask(clean(5), { firstUsedAt: 'yesterday' }) === false);
check('review: a first receipt in the future means no ask', ask(clean(5), { firstUsedAt: iso(at(30)) }) === false);

// ---- Once per version, and far apart ----

const asked = W.afterAsk(clean(3), { now: at(5), version: '1.0.1' });
check('review: asking records the version and time',
  asked.lastAskedVersion === '1.0.1' && asked.lastAskedAt === iso(at(5)) && asked.asks === 1,
  JSON.stringify(asked));
check('review: asking starts the run again', asked.streak === 0, asked.streak);
// D-043's first defect: the old monthly count re-fired every month. Same
// version, however long and however many clean saves: never again.
check('review: never twice on one version, a year and 500 clean saves later',
  ask(clean(500, asked), { now: at(400) }) === false);
check('review: a new version 30 days on is too soon',
  ask(clean(3, asked), { now: at(35), version: '1.0.2' }) === false);
check('review: a new version 121 days on is still too soon',
  ask(clean(3, asked), { now: at(5 + 121), version: '1.0.2' }) === false);
check('review: a new version 122 days on, after three more clean saves, asks',
  ask(clean(3, asked), { now: at(5 + 122), version: '1.0.2' }) === true);
check('review: a new version 122 days on, without fresh clean saves, does not',
  ask(clean(2, asked), { now: at(5 + 122), version: '1.0.2' }) === false);
check('review: no version, no ask', ask(clean(3), { version: '' }) === false);

// Three years of the eagerest possible user: a clean save every day and a new
// app version every week. iOS shows at most three a year; we must never ask
// more often than that, or an ask is spent on a dialog iOS then suppresses.
{
  let s = W.freshReviewState();
  const asks = [];
  for (let d = 0; d < 3 * 365; d++) {
    s = W.afterSave(s, { rough: false });
    const version = '1.' + Math.floor(d / 7) + '.0';
    if (W.shouldAskForReview({ state: s, now: at(d), firstUsedAt: iso(at(0)), version })) {
      asks.push(d);
      s = W.afterAsk(s, { now: at(d), version });
    }
  }
  const worst = Math.max(...asks.map((a) => asks.filter((b) => b >= a && b < a + 365).length));
  check('review: never more than 3 asks in any 365 days, even with weekly versions', worst <= 3,
    `${worst} (asks on days ${asks.join(', ')})`);
  check('review: but it does ask again in that time', asks.length >= 3, asks.join(', '));
}

// ---- What counts as a misread ----

check('misread: "Check this" was shown', W.isRoughScan({ checkShown: true, changed: [] }) === true);
check('misread: the total was corrected', W.isRoughScan({ changed: ['total'] }) === true);
check('misread: two fields corrected', W.isRoughScan({ changed: ['merchant', 'category'] }) === true);
check('misread: a tidied name alone is not one', W.isRoughScan({ changed: ['merchant'] }) === false);
check('misread: a re-picked category alone is not one', W.isRoughScan({ changed: ['category'] }) === false);
check('misread: nothing changed is clean', W.isRoughScan({ changed: [] }) === false);
// No first reading to compare with: the self-check alone decides.
check('misread: unknown corrections, no warning, is clean', W.isRoughScan({ changed: null }) === false);
check('misread: unknown corrections, warning shown, is a misread',
  W.isRoughScan({ checkShown: true, changed: null }) === true);

// The same comparison CaptureScreen makes: its first-shown figures against
// the row it saves, through edited.js.
{
  const shown = { merchant: 'Costco', date: '2026-12-01', total: 40.5, salesTax: 3.2, category: 'Supplies' };
  const same = { merchant: 'costco ', date: '2026-12-01', total: 40.50, salesTax: 3.2, category: 'Supplies' };
  const newTotal = Object.assign({}, same, { total: 45 });
  const cat = Object.assign({}, same, { category: 'Office Expense' });
  check('misread via edited.js: accepted as offered is clean',
    W.isRoughScan({ changed: E.changedFields(shown, same) }) === false, JSON.stringify(E.changedFields(shown, same)));
  check('misread via edited.js: a new total is a misread',
    W.isRoughScan({ changed: E.changedFields(shown, newTotal) }) === true);
  check('misread via edited.js: a new category alone is clean',
    W.isRoughScan({ changed: E.changedFields(shown, cat) }) === false);
  check('misread via edited.js: no first reading is not a misread',
    W.isRoughScan({ changed: E.changedFields(null, same) }) === false);
}

// ---- Reading what is stored ----

check('state: nothing stored is fresh', JSON.stringify(W.readReviewState(null, false, at(0))) ===
  JSON.stringify(W.freshReviewState()));
const round = W.readReviewState(JSON.stringify(asked), false, at(9));
check('state: survives a round trip', JSON.stringify(round) === JSON.stringify(asked), JSON.stringify(round));
// A phone 1.0.0 already asked under the once-ever rule. Recorded as asked on
// 1.0.0 when 1.0.1 first reads it, so it is not asked again for four months.
const legacy = W.readReviewState(null, true, at(0));
check('state: the 1.0.0 flag reads as asked on 1.0.0, now',
  legacy.lastAskedVersion === '1.0.0' && legacy.lastAskedAt === iso(at(0)), JSON.stringify(legacy));
check('state: a 1.0.0 phone is not asked again on 1.0.1 a week later',
  W.shouldAskForReview({ state: clean(3, legacy), now: at(7), firstUsedAt: iso(at(-60)), version: '1.0.1' }) === false);
check('state: a 1.0.0 phone may be asked on 1.0.1 after 122 days',
  W.shouldAskForReview({ state: clean(3, legacy), now: at(122), firstUsedAt: iso(at(-60)), version: '1.0.1' }) === true);
// A corrupt value must not nag. It reads as "asked just now".
const corrupt = W.readReviewState('{not json', false, at(0));
check('state: corrupt JSON does not ask', ask(clean(3, corrupt), { now: at(1), version: '9.9.9' }) === false,
  JSON.stringify(corrupt));
check('state: a stored version without a time waits the full gap',
  W.readReviewState(JSON.stringify({ streak: 3, lastAskedVersion: '1.0.0' }), false, at(0)).lastAskedAt === iso(at(0)));
check('state: a garbage streak reads as 0',
  W.readReviewState(JSON.stringify({ streak: 'lots', asks: -4 }), false, at(0)).streak === 0);

// ---- The first receipt ----

check('first use: the earliest createdAt',
  W.firstUsedAt(['2026-12-20T10:00:00.000Z', '2026-12-11T09:00:00.000Z', 'garbage', null]) === '2026-12-11T09:00:00.000Z');
check('first use: none', W.firstUsedAt([]) === null && W.firstUsedAt(undefined) === null);

// ---- Tell a friend ----

const DASH = /[\u2014\u2013]/;
const msg = W.shareMessage();
check('share: the App Store link is the plain one',
  W.APP_STORE_URL === 'https://apps.apple.com/us/app/taxtrail-receipt-scanner/id6797163508', W.APP_STORE_URL);
check('share: no query string at all, so no referral code or campaign token', !/\?/.test(W.APP_STORE_URL));
check('share: the message ends with the link', msg.endsWith(' ' + W.APP_STORE_URL), msg);
check('share: one line', !/\n/.test(msg), JSON.stringify(msg));
check('share: no em or en dash (D-076)', !DASH.test(msg) && !DASH.test(W.SHARE_LINE));
check('share: a line, not a paragraph', W.SHARE_LINE.length <= 120, W.SHARE_LINE.length);
check('share: the review link is Apple\'s write-review deep link and nothing else',
  W.WRITE_REVIEW_URL === 'https://apps.apple.com/app/id6797163508?action=write-review', W.WRITE_REVIEW_URL);

check('share nudge: after a CSV export', W.shouldOfferShare({ exportKey: 'csv', succeeded: true }) === true);
check('share nudge: after each tax export',
  ['csv', 'xlsx', 'txf', 'qbo'].every((k) => W.shouldOfferShare({ exportKey: k, succeeded: true })));
check('share nudge: once only', W.shouldOfferShare({ exportKey: 'csv', succeeded: true, offered: true }) === false);
check('share nudge: not after a failed export', W.shouldOfferShare({ exportKey: 'csv', succeeded: false }) === false);
check('share nudge: not after an archive, which is a backup',
  W.shouldOfferShare({ exportKey: 'archive', succeeded: true }) === false);
check('share nudge: not for an unknown export', W.shouldOfferShare({ exportKey: 'json', succeeded: true }) === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
