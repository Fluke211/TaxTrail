// What to tell someone when a purchase, a restore or the Pro options fail.
//
// Pure, so the wording is a unit test rather than something checked by making
// a sandbox purchase fail on a phone. purchases.ts turns the result into an
// Alert.
//
// The failure that started this (D-110): App Review rejected build 7 because
// the reviewer "was unable to make any purchase", and the fallback purchase
// path answered every failed purchase with silence. A button that does nothing
// is exactly what Apple described. Whatever the reviewer hit, the next one
// must at least see a message, and the code in it tells us what happened.

// RevenueCat's PURCHASES_ERROR_CODE values. Strings, because that is how the
// SDK reports them.
var CANCELLED = '1';
var PAYMENT_PENDING = '20';

function isCancelled(e) {
  if (!e) return false;
  return e.userCancelled === true || String(e.code) === CANCELLED;
}

function readableCode(e) {
  if (!e) return null;
  var c = (e.userInfo && e.userInfo.readableErrorCode) || e.readableErrorCode || null;
  if (c) return String(c);
  return e.code != null ? 'code ' + String(e.code) : null;
}

function detailOf(e) {
  if (!e) return '';
  var m = String(e.message || e.underlyingErrorMessage || '').trim();
  // It sits between two sentences of ours, so it has to end like one.
  return m && !/[.!?]$/.test(m) ? m + '.' : m;
}

// The one line of evidence worth having in a screenshot.
function withCode(text, e) {
  var code = readableCode(e);
  return code ? text + '\n\n(' + code + ')' : text;
}

/**
 * kind: 'purchase' | 'restore' | 'load'
 * Returns { title, message }, or null when there is nothing to say (the user
 * cancelled the App Store sheet themselves).
 */
function purchaseFailure(e, kind) {
  if (isCancelled(e)) return null;
  var detail = detailOf(e);

  if (kind === 'purchase') {
    if (e && String(e.code) === PAYMENT_PENDING) {
      return {
        title: 'Waiting for approval',
        message: 'The App Store is holding this purchase for approval. TaxTrail '
          + 'Pro unlocks as soon as it goes through.',
      };
    }
    return {
      title: 'Purchase not completed',
      message: withCode(
        'The App Store did not complete the purchase.'
          + (detail ? ' ' + detail : '')
          + '\n\nTry again in a moment. If you were charged, Restore purchases '
          + 'in Settings unlocks Pro.',
        e),
    };
  }

  if (kind === 'restore') {
    return {
      title: 'Could not restore',
      message: withCode(
        'The App Store did not answer.' + (detail ? ' ' + detail : '')
          + ' Check your connection and try again.',
        e),
    };
  }

  return {
    title: 'TaxTrail Pro is unavailable right now',
    message: withCode(
      'The App Store did not return the Pro options.' + (detail ? ' ' + detail : '')
        + ' Check your connection and try again.',
      e),
  };
}

module.exports = { purchaseFailure: purchaseFailure, isCancelled: isCancelled };
