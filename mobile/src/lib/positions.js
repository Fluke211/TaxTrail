/*
 * Reading a receipt with Vision's positions as well (D-114 step 2, D-124).
 *
 * Today the app reads each page with expo-text-extractor, which keeps the words
 * Vision found and drops where they sit, so a receipt's labels and its prices
 * arrive as two lists. The receipt-ocr module in build 8 makes the same Vision
 * request and keeps each fragment's corners, and layout.js puts the lines back
 * together from them.
 *
 * With the switch on, a scan is read BOTH ways, and readings.js decides, as
 * D-114 laid out: the rebuilt reading replaces today's only when the receipt
 * contradicts today's figures and does not contradict the rebuilt ones. A
 * receipt the parser already reads without a contradiction keeps today's text,
 * byte for byte, whatever the rebuilt lines say. "Adds up" is never a reason to
 * switch (D-115).
 *
 * Two guards on top of readings.pick, both from the store memory (D-117), and
 * both only ever keep today's text:
 *   - the rebuilt reading must itself be free of a contradiction. That is the
 *     rule as readings.js states it; pick's code skips a reading with no
 *     total, so without the guard a disputed rebuilt total could fill one.
 *   - a rebuilt reading that MOVES today's total, without proving itself
 *     ("adds up"), must print its total on two lines at least. The self-check
 *     never disputes a total below the subtotal (a coupon) or above it (a
 *     tip), so lines paired one row off at the foot read "unconfirmed": the
 *     tax figure becomes the total, printed once, and would replace a right
 *     total the receipt only disputed for its missing tax (review of D-124).
 *
 * The store memory's other rule, that a refund is never touched, is NOT
 * carried over. It exists because the memory learns from purchases only. The
 * rebuilt reading is the parser's own reading of the same receipt, sign and
 * all, and the self-check already disputes a refund read as a purchase, which
 * is exactly the case the rebuilt lines can fix (accuracy.test.js).
 *
 * Today's text is always made exactly as before, by the same call, before the
 * module is asked anything. Every failure of the module (missing from this
 * build, an error, a timeout, nothing found, a shape this code does not know)
 * leaves today's text in place and is only recorded, never thrown.
 *
 * Pure apart from the functions handed in, so node can test all of it
 * (__tests__/accuracy.test.js); ocr.ts wires the real ones.
 */
'use strict';

var C = require('./classifier.js');
var SC = require('./selfCheck.js');
var R = require('./readings.js');
var L = require('./layout.js');

/*
 * Whether scans read positions when nobody has set the switch. On from build 9
 * (D-133), after Tyler's phone test on 2026-12-23: both receipts read right, no
 * slowdown on an iPhone 14. Developer options can still switch it off.
 */
var READ_WITH_POSITIONS_DEFAULT = true;

// AsyncStorage key for the developer switch: '1' on, '0' off, absent = default.
var SETTING_KEY = 'rs.readPositions.v1';

// The shape of recognize() this code understands (ReceiptOcrModule.swift).
var MODULE_VERSION = 1;

/*
 * How long one page may take before today's text is kept without it. Vision
 * has already read the same page once by then, so this is generous; the
 * diagnostics record how long it really took.
 *
 * On build 8 this bounds nothing the user feels: Expo runs every native async
 * call on one shared serial queue there, so a slow read still holds up the
 * next resize and read, and `ms` stops counting at the timeout. Build 9 gives
 * recognize() a queue of its own (ReceiptOcrModule.swift).
 */
var PAGE_TIMEOUT_MS = 8000;

// r61's working copy for Vision: 1600 px wide (detail against speed), JPEG 0.92.
var OCR_WIDTH = 1600;
var OCR_QUALITY = 0.92;

/** The switch's effective value from what is stored. */
function settingFrom(stored) {
  if (stored === '1') return true;
  if (stored === '0') return false;
  return READ_WITH_POSITIONS_DEFAULT;
}

/** The module, if this binary has one this code can use; otherwise null. */
function usableModule(m) {
  return m && m.version === MODULE_VERSION && typeof m.recognize === 'function' ? m : null;
}

function isPoint(p) {
  return Array.isArray(p) && p.length === 2 && isFinite(p[0]) && isFinite(p[1])
    && typeof p[0] === 'number' && typeof p[1] === 'number';
}

/** What recognize() returned is something layout.js can be trusted with. */
function usableResult(res) {
  if (!res || typeof res !== 'object') return false;
  if (!(res.width > 0) || !(res.height > 0) || !Array.isArray(res.fragments) || !res.fragments.length) return false;
  return res.fragments.every(function (f) {
    return f && typeof f.text === 'string' && Array.isArray(f.quad) && f.quad.length === 4 && f.quad.every(isPoint);
  });
}

var TIMEOUT = 'timeout';

/*
 * The module's answer for one page, or a rejection: its own error, or TIMEOUT.
 * A throw inside recognize() itself becomes a rejection too. A late answer
 * after the timeout is dropped; the race has already handled its rejection.
 */
function recognizePage(mod, uri, ms) {
  var timer = null;
  var late = new Promise(function (_, reject) {
    timer = setTimeout(function () { reject(new Error(TIMEOUT)); }, ms);
  });
  var call = Promise.resolve().then(function () { return mod.recognize(uri); });
  return Promise.race([call, late]).then(
    function (v) { clearTimeout(timer); return v; },
    function (e) { clearTimeout(timer); throw e; }
  );
}

/**
 * Today's text for one page: r61's steps exactly, which every scan takes
 * first, switch on or off. ocr.ts hands in its resizeTo and the extractor.
 * @returns { ocrUri, text }
 */
async function readTodayPage(uri, resizeTo, extract) {
  var ocrUri = await resizeTo(uri, OCR_WIDTH, OCR_QUALITY);
  // Apple Vision returns recognized strings in reading order.
  var lines = await extract(ocrUri);
  return { ocrUri: ocrUri, text: (lines || []).join('\n') };
}

/** One page's lines rebuilt from its fragments, and the tilt that was used. */
function rebuildPage(res) {
  var out = L.rebuildLines(res.fragments, res.width, res.height);
  return { text: out.lines.join('\n'), tilt: out.tilt };
}

function readingOf(source, text) {
  var p = C.parseReceipt(text);
  return { source: source, text: text, total: p.total, subtotal: p.subtotal, taxTotal: p.taxTotal };
}

function tierOf(r) {
  return SC.selfCheck(r.text, { total: r.total, subtotal: r.subtotal, taxTotal: r.taxTotal }).tier;
}

/**
 * Which text the receipt keeps: today's, or the lines rebuilt from positions.
 *
 * `opts` goes to selfCheck as it does for the store memory. A remembered rate
 * only ever counts toward "adds up", never toward a contradiction, so it cannot
 * change this choice, which turns on contradictions alone.
 *
 * @returns { path: 'text' | 'positions', text, tiers: { text, positions } }
 */
function choose(todayText, rebuiltText, opts) {
  var today = readingOf('text', todayText);
  if (rebuiltText == null) return { path: 'text', text: todayText, tiers: null };
  var rebuilt = readingOf('positions', rebuiltText);
  var tiers = { text: tierOf(today), positions: tierOf(rebuilt) };
  var keep = { path: 'text', text: todayText, tiers: tiers };
  var win = R.pick([today, rebuilt], opts);
  if (!win || win.reading.source !== 'positions' || win.verdict.tier === SC.CHECK) return keep;
  if (today.total != null && !near(today.total, rebuilt.total) && win.verdict.tier !== SC.ADDS_UP) {
    var times = SC.amountsIn(rebuiltText).filter(function (a) {
      return !a.negative && near(Math.abs(a.v), Math.abs(rebuilt.total));
    }).length;
    if (times < 2) return keep;
  }
  return { path: 'positions', text: rebuiltText, tiers: tiers };
}

function near(a, b) { return Math.abs(a - b) < 0.005; }

/** The snapshot to store: unchanged with the switch off, `reading` added with it on. */
function withReading(snapshot, reading) {
  if (!reading) return snapshot;
  var out = {};
  for (var k in snapshot) if (Object.prototype.hasOwnProperty.call(snapshot, k)) out[k] = snapshot[k];
  out.reading = reading;
  return out;
}

function round(v, places) {
  var k = Math.pow(10, places);
  return Math.round(v * k) / k;
}

/* The fragments as recognize() gave them, rounded: a hundred-thousandth of
 * the page is under a fiftieth of a pixel at 1600 wide. The same
 * { width, height, fragments } shape as one entry of the bench's read.json,
 * which is what rebuildLines takes; scoring an export still needs the truth
 * for each receipt, which the export does not carry. */
function compactPage(res) {
  return {
    width: res.width,
    height: res.height,
    fragments: res.fragments.map(function (f) {
      return {
        text: f.text,
        confidence: round(Number(f.confidence) || 0, 3),
        quad: f.quad.map(function (p) { return [round(p[0], 5), round(p[1], 5)]; }),
      };
    }),
  };
}

/**
 * Read every page, today's way, and with positions too when the switch is on.
 *
 * @param uris  the scanned pages, in order
 * @param deps  {
 *   resizeTo(uri, width, quality) -> Promise<uri>   ocr.ts's, for the working copy
 *   extract(uri) -> Promise<string[]> expo-text-extractor
 *   positions: boolean               the switch
 *   module: receipt-ocr or null      only looked at when the switch is on
 *   keepPositions: boolean           store the fragments in the record
 *   timeoutMs, now                   for tests
 * }
 * @returns { text, reading } where `reading` is undefined with the switch off,
 *          so nothing about such a scan differs from r61, and otherwise
 *          records what happened, for the diagnostics export.
 */
async function readPages(uris, deps) {
  var on = !!deps.positions;
  var mod = on ? usableModule(deps.module) : null;
  var now = deps.now || Date.now;
  var timeoutMs = deps.timeoutMs || PAGE_TIMEOUT_MS;
  // Why positions were not used; null while they still can be.
  var failed = on && !mod ? (deps.module ? 'unknown module version' : 'not in this build') : null;
  var error = null;
  var ms = 0;

  var pages = [];
  var results = [];
  for (var i = 0; i < uris.length; i++) {
    // Exactly r61's steps for today's text, first and unconditionally.
    var page = await readTodayPage(uris[i], deps.resizeTo, deps.extract);
    var ocrUri = page.ocrUri;
    pages.push(page.text);
    // One page without positions means none: a receipt is read one way or
    // the other, never half and half. Later pages are not asked.
    if (!mod || failed) continue;
    var started = now();
    try {
      var res = await recognizePage(mod, ocrUri, timeoutMs);
      var none = !res || !Array.isArray(res.fragments) || !res.fragments.length;
      // A blank page is blank both ways, not a failure.
      if (none && res && Array.isArray(res.fragments) && page.text === '') {
        results.push({ width: res.width || 0, height: res.height || 0, fragments: [] });
      } else if (none) failed = 'empty';
      else if (!usableResult(res)) failed = 'unreadable';
      else results.push(res);
    } catch (e) {
      var msg = String((e && e.message) || e);
      failed = msg === TIMEOUT ? 'timeout' : 'error';
      if (failed === 'error') error = msg.slice(0, 200);
    }
    ms += now() - started;
  }
  var text = pages.join('\n');
  if (!on) return { text: text, reading: undefined };

  var reading = { v: 1, path: 'text', positions: failed };
  if (error) reading.error = error;
  if (mod) reading.ms = Math.round(ms);
  if (failed) return { text: text, reading: reading };

  var rebuilt, rebuiltText, chosen;
  try {
    rebuilt = results.map(rebuildPage);
    rebuiltText = rebuilt.map(function (p) { return p.text; }).join('\n');
    chosen = choose(text, rebuiltText);
  } catch (e) {
    reading.positions = 'error';
    reading.error = String((e && e.message) || e).slice(0, 200);
    return { text: text, reading: reading };
  }
  reading.path = chosen.path;
  reading.positions = chosen.path === 'positions' ? 'chosen' : 'not chosen';
  reading.tiers = chosen.tiers;
  reading.tilt = rebuilt.map(function (p) { return round(p.tilt, 2); });
  // Does the module read exactly what expo-text-extractor read? It makes the
  // same request; if this holds on the phone, one Vision pass could do both.
  reading.same = results.every(function (res, k) {
    return res.fragments.map(function (f) { return f.text; }).join('\n') === pages[k];
  });
  // When the rebuilt lines are kept, the raw Vision text rides along for
  // everyone, so a user's diagnostics can still become a corpus receipt. It is
  // small: under 2.3 KB on every real receipt in the corpus (D-124, D-133).
  // The fragments, and the rebuilt text of a receipt that kept today's
  // reading, stay with developer options.
  if (chosen.path === 'positions') reading.otherText = text;
  if (deps.keepPositions) {
    reading.pages = results.map(compactPage);
    if (chosen.path !== 'positions') reading.otherText = rebuiltText;
  }
  return { text: chosen.text, reading: reading };
}

module.exports = {
  READ_WITH_POSITIONS_DEFAULT: READ_WITH_POSITIONS_DEFAULT,
  SETTING_KEY: SETTING_KEY,
  MODULE_VERSION: MODULE_VERSION,
  PAGE_TIMEOUT_MS: PAGE_TIMEOUT_MS,
  OCR_WIDTH: OCR_WIDTH,
  OCR_QUALITY: OCR_QUALITY,
  settingFrom: settingFrom,
  usableModule: usableModule,
  usableResult: usableResult,
  readTodayPage: readTodayPage,
  choose: choose,
  withReading: withReading,
  readPages: readPages,
};
