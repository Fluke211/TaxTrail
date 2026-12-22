/*
 * TaxTrail: the two growth asks, as pure functions (D-128).
 *
 *   1. When to show Apple's rating prompt after a save.
 *   2. What "Tell a friend" sends, and when the one-time nudge after an export
 *      may appear.
 *
 * Both are decisions about the user's goodwill, which is the one thing this
 * app cannot buy back, so they are pure and unit-tested rather than inline in
 * a screen (the reasoning of D-043, which first moved the review rule out of
 * CaptureScreen into gates.js; it lives here now).
 *
 * Nothing here reads a clock, a database or AsyncStorage. The caller passes
 * `now` and the stored state, and stores what comes back. Nothing here talks
 * to a server either, because nothing in the app does: the share is one line
 * of text and a plain App Store link, with no referral code and no tracking
 * parameter, and the review prompt is Apple's own.
 *
 * Plain CommonJS so the Node test harness can require it directly, matching
 * gates.js / classifier.js / selfCheck.js.
 */
'use strict';

var DAY_MS = 24 * 60 * 60 * 1000;

/*
 * The rating prompt's rules. Apple's guidance, verified 2026-12-22 (links in
 * D-128):
 *
 *  - iOS shows the prompt at most three times in 365 days, and to someone who
 *    already rated only on a new version a year after their review. So a call
 *    is not a dialog, and a call spent at the wrong moment is gone for months.
 *  - HIG: ask "only after people have demonstrated engagement", never "on first
 *    launch or during onboarding", at "natural breaks or stopping points", and
 *    "prompting again after people demonstrate additional engagement".
 *  - Apple's own sample asks once per app version, after the task has been
 *    completed several times, and only once the person has paused on the
 *    completion screen for a few seconds.
 *  - Never "in response to a button tap or other user action", and never a
 *    custom "do you like it?" screen in front of it (Guideline 5.6.1).
 */
var REVIEW = {
  /* Clean saves in a row before asking. A misread resets the run, so the ask
   * always follows a stretch where the app simply worked. */
  STREAK: 3,
  /* Never within a day of the first saved receipt: no session lasts a day, so
   * this is "never in the first session" without having to define a session. */
  FIRST_USE_DAYS: 1,
  /* 365 / 3, rounded up. Asks this far apart can never exceed what iOS will
   * show in a year, so none of them is spent on a dialog iOS then suppresses. */
  DAYS_BETWEEN_ASKS: 122,
  /* Fields corrected before a scan counts as a misread, when the total was
   * not one of them. A corrected total is a misread on its own. */
  CORRECTIONS: 2,
  /* How long the capture screen must sit quiet after "Saved" is dismissed.
   * Apple's sample waits two seconds on its completion screen. */
  PAUSE_MS: 2000,
  /* What a phone that answered the old once-ever prompt is recorded as having
   * been asked on. Only 1.0.0 ever shipped that code. */
  LEGACY_VERSION: '1.0.0',
};

function toMs(v) {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  var t = Date.parse(v);
  return isFinite(t) ? t : NaN;
}

function toIso(ms) {
  return new Date(ms).toISOString();
}

/** The empty state: never asked, no run of clean saves. */
function freshReviewState() {
  return { streak: 0, lastAskedAt: null, lastAskedVersion: null, asks: 0 };
}

/**
 * Parse what is stored, without letting a corrupt value either nag or stall.
 *
 * `raw` is the stored JSON (or null). `legacyAsked` is the old
 * `rs.reviewAsked.v1` flag: a phone that was asked under 1.0.0's once-ever rule
 * has no new state yet, and is recorded as asked on 1.0.0 at `now`, the first
 * moment we can know about it. That delays its next chance by the full gap
 * rather than guessing when the first ask happened.
 *
 * A corrupt value reads as "asked just now", not "never asked": the safe
 * mistake is to wait, never to ask twice.
 */
function readReviewState(raw, legacyAsked, now) {
  var nowMs = toMs(now);
  var asIfAskedNow = {
    streak: 0,
    lastAskedAt: isFinite(nowMs) ? toIso(nowMs) : null,
    lastAskedVersion: REVIEW.LEGACY_VERSION,
    asks: 1,
  };
  if (raw == null || raw === '') {
    return legacyAsked ? asIfAskedNow : freshReviewState();
  }
  var v = raw;
  if (typeof raw === 'string') {
    try { v = JSON.parse(raw); } catch (e) { return asIfAskedNow; }
  }
  if (!v || typeof v !== 'object') return asIfAskedNow;
  var streak = Number(v.streak);
  var asks = Number(v.asks);
  var at = toMs(v.lastAskedAt);
  return {
    streak: isFinite(streak) && streak > 0 ? Math.floor(streak) : 0,
    lastAskedAt: isFinite(at) ? toIso(at) : (v.lastAskedVersion ? asIfAskedNow.lastAskedAt : null),
    lastAskedVersion: typeof v.lastAskedVersion === 'string' && v.lastAskedVersion ? v.lastAskedVersion : null,
    asks: isFinite(asks) && asks > 0 ? Math.floor(asks) : 0,
  };
}

/**
 * Was this scan a misread? Asking for a rating right after the app got a
 * receipt wrong is the worst moment there is.
 *
 *  - `checkShown`: the self-check's "Check this" line appeared while the
 *    receipt was on screen (D-114, D-115).
 *  - `changed`: the fields that differ between what the screen first offered
 *    and what was saved (edited.js's `changedFields`). The total alone is
 *    enough; otherwise two or more. One tidied name or one re-picked category
 *    is a preference, not a misread.
 *
 * `changed` of null means "not known" (no first reading to compare with), and
 * counts as no corrections: the self-check still applies.
 */
function isRoughScan(opts) {
  var o = opts || {};
  if (o.checkShown) return true;
  var changed = Array.isArray(o.changed) ? o.changed : [];
  if (changed.indexOf('total') !== -1) return true;
  return changed.length >= REVIEW.CORRECTIONS;
}

/** The state after a save: a clean save extends the run, a misread ends it. */
function afterSave(state, opts) {
  var s = state || freshReviewState();
  var rough = !!(opts && opts.rough);
  return {
    streak: rough ? 0 : (Number(s.streak) || 0) + 1,
    lastAskedAt: s.lastAskedAt || null,
    lastAskedVersion: s.lastAskedVersion || null,
    asks: Number(s.asks) || 0,
  };
}

/**
 * Should the rating prompt be requested now?
 *
 *  - `state`: from readReviewState / afterSave.
 *  - `now`: ms or ISO.
 *  - `firstUsedAt`: when the oldest saved receipt was saved (ms or ISO). Missing
 *    means there is no earlier receipt, so this is the first: not yet.
 *  - `version`: the marketing version of the binary that is running
 *    (version.ts runningVersion), not the JS revision and not APP_VERSION:
 *    an over-the-air update is never a new version, and one prepared for
 *    1.0.1 also runs on 1.0.0 phones (D-129).
 *
 * True only when every one of these holds:
 *   1. the last REVIEW.STREAK saves were all clean;
 *   2. the first receipt was saved at least a day ago;
 *   3. this version has not asked before;
 *   4. the last ask, if any, was at least REVIEW.DAYS_BETWEEN_ASKS days ago.
 */
function shouldAskForReview(opts) {
  var o = opts || {};
  var s = o.state;
  if (!s || typeof s !== 'object') return false;

  var streak = Number(s.streak);
  if (!isFinite(streak) || streak < REVIEW.STREAK) return false;

  var now = toMs(o.now);
  if (!isFinite(now)) return false;

  var first = toMs(o.firstUsedAt);
  if (!isFinite(first) || now - first < REVIEW.FIRST_USE_DAYS * DAY_MS) return false;

  var version = typeof o.version === 'string' ? o.version : '';
  if (!version || s.lastAskedVersion === version) return false;

  if (s.lastAskedAt != null || s.lastAskedVersion != null) {
    var last = toMs(s.lastAskedAt);
    // Asked, but the time is unreadable: wait rather than risk asking twice.
    if (!isFinite(last)) return false;
    if (now - last < REVIEW.DAYS_BETWEEN_ASKS * DAY_MS) return false;
  }
  return true;
}

/**
 * The state after asking, recorded BEFORE the prompt is requested, so a throw
 * or a silent decline by iOS never turns into asking on every later save. The
 * run starts again: a second ask needs fresh engagement, as Apple's HIG says.
 *
 * Also used when the user opens the App Store's review page from Settings: a
 * person who went to rate on their own is not asked again on that version.
 */
function afterAsk(state, opts) {
  var s = state || freshReviewState();
  var o = opts || {};
  var now = toMs(o.now);
  return {
    streak: 0,
    lastAskedAt: isFinite(now) ? toIso(now) : (s.lastAskedAt || null),
    lastAskedVersion: typeof o.version === 'string' && o.version ? o.version : (s.lastAskedVersion || null),
    asks: (Number(s.asks) || 0) + 1,
  };
}

/** The earliest valid timestamp among the receipts' createdAt values, or null. */
function firstUsedAt(createdAts) {
  var best = NaN;
  var list = Array.isArray(createdAts) ? createdAts : [];
  for (var i = 0; i < list.length; i++) {
    var t = toMs(list[i]);
    if (isFinite(t) && (!isFinite(best) || t < best)) best = t;
  }
  return isFinite(best) ? toIso(best) : null;
}

/*
 * Tell a friend.
 *
 * The App Store link exactly as Apple prints it for this app: no `pt`, `ct` or
 * `mt` campaign parameters, no referral code. Nothing in the message is about
 * the user or their receipts, and the app learns nothing about whether, how or
 * to whom it was sent.
 */
var APP_ID = '6797163508';
var APP_STORE_URL = 'https://apps.apple.com/us/app/taxtrail-receipt-scanner/id' + APP_ID;
/* Apple's documented deep link to the "Write a Review" page, for a persistent
 * link in Settings (requestReview(in:), "Provide a persistent link"). */
var WRITE_REVIEW_URL = 'https://apps.apple.com/app/id' + APP_ID + '?action=write-review';

/* One plain line, then the link. Every claim is one the App Store listing
 * already makes. Written as a description, not in the first person: the user
 * is the one sending it, and can add their own words. */
var SHARE_LINE = 'TaxTrail scans receipts and sorts them by Schedule C line, all on your iPhone. No account, no cloud.';

function shareMessage() {
  return SHARE_LINE + ' ' + APP_STORE_URL;
}

/* The exports a person makes for their return. The archive is a backup, and
 * "know someone who does their own taxes?" is not what follows a backup. */
var TAX_EXPORTS = ['csv', 'xlsx', 'txf', 'qbo'];

/**
 * May the one-time "Know someone who does their own taxes?" line appear?
 *
 * Only after a tax export finished without an error, and only if it has never
 * been offered and the user has not already shared from Settings (`offered`
 * covers both). The caller records it as offered the moment it appears, so it
 * shows once, ever, and never as a dialog.
 */
function shouldOfferShare(opts) {
  var o = opts || {};
  if (o.offered) return false;
  if (!o.succeeded) return false;
  return TAX_EXPORTS.indexOf(o.exportKey) !== -1;
}

module.exports = {
  REVIEW: REVIEW,
  freshReviewState: freshReviewState,
  readReviewState: readReviewState,
  isRoughScan: isRoughScan,
  afterSave: afterSave,
  shouldAskForReview: shouldAskForReview,
  afterAsk: afterAsk,
  firstUsedAt: firstUsedAt,
  APP_STORE_URL: APP_STORE_URL,
  WRITE_REVIEW_URL: WRITE_REVIEW_URL,
  SHARE_LINE: SHARE_LINE,
  shareMessage: shareMessage,
  TAX_EXPORTS: TAX_EXPORTS,
  shouldOfferShare: shouldOfferShare,
};
