/*
 * The receipt list, grouped by month like the pages of a ledger (D-113, js r58).
 *
 * Each month is a section headed by its name and its total, so "what did I
 * spend in March" is read off the heading rather than added up by eye. The list
 * arrives sorted by date, newest first (db.ts), and keeps that order inside each
 * month. A date the app cannot read (D-100 repairs most, but a hand-typed one
 * can still slip through) is never dropped: those receipts go in a last
 * section, "No date", where they are easy to find and fix.
 *
 * Plain JS, so the grouping is a unit test rather than a scroll on a phone.
 */
'use strict';

var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

var ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12" for a readable date, or null. */
function monthKey(date) {
  var m = ISO_DAY.exec(String(date || ''));
  if (!m) return null;
  var mm = Number(m[2]);
  return mm >= 1 && mm <= 12 ? m[1] + '-' + m[2] : null;
}

/** "December 2026" for "2026-12". */
function monthTitle(key) {
  var parts = key.split('-');
  return MONTHS[Number(parts[1]) - 1] + ' ' + parts[0];
}

function cents(n) { return Math.round(Number(n || 0) * 100); }

/**
 * @param receipts  in the order to show, newest first
 * @returns         [{ key, title, total, data }], months newest first, then
 *                  "No date" if any. `total` is the month's net, refunds
 *                  subtracted, in dollars rounded to the cent.
 */
function groupByMonth(receipts) {
  var byKey = {};
  var order = [];
  var undated = [];
  (receipts || []).forEach(function (r) {
    var key = monthKey(r.date);
    if (!key) { undated.push(r); return; }
    if (!byKey[key]) { byKey[key] = []; order.push(key); }
    byKey[key].push(r);
  });
  // Newest month first, whatever order the rows arrived in.
  order.sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });
  var groups = order.map(function (key) {
    var data = byKey[key];
    return {
      key: key,
      title: monthTitle(key),
      total: data.reduce(function (s, r) { return s + cents(r.total); }, 0) / 100,
      data: data,
    };
  });
  if (undated.length) {
    groups.push({
      key: 'undated',
      title: 'No date',
      total: undated.reduce(function (s, r) { return s + cents(r.total); }, 0) / 100,
      data: undated,
    });
  }
  return groups;
}

/** Money as people write it: "-$28.88", never "$-28.88". */
// For display only, never for an export: "$18,452.90", and "-$28.88" for a
// refund. The one copy every screen uses (pre-launch review).
function money(n) {
  var v = Number(n || 0);
  var s = Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (v < 0 ? '-' : '') + '$' + s;
}

module.exports = { groupByMonth: groupByMonth, monthKey: monthKey, monthTitle: monthTitle, money: money };
