// Prototype: an independent self-check over a parse, using only the OCR text.
// It never changes a value. It reports whether the receipt's own arithmetic
// backs the total and the tax up ("proved"), says nothing either way
// ("unproved"), or contradicts them ("contradicted").
//
// Evidence has two strengths. STRONG is arithmetic the receipt prints:
// subtotal + tax = total, tendered - change = total, a printed rate times its
// base = the tax. WEAK is repetition: the same figure printed twice, which a
// coupon or an item price can also do. A contradiction beats weak evidence.
'use strict';

// Vision reads a decimal point as . , { } [ ] | and sometimes as a space.
const AMT = /\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)[.,{}\[\]|]\s?\d{2})(?!\d)/g;
const RATE = /(\d{1,2}(?:\.\d{1,4})?)\s?%/g;
const SUGGESTED = /suggest|%|\bif you\b|guide/i;

function amountsIn(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    let m;
    AMT.lastIndex = 0;
    while ((m = AMT.exec(line))) {
      const after = line.slice(m.index + m[0].length).trimStart()[0];
      if (after === '%') continue;
      let s = m[1].replace(/\s/g, '');
      s = s.replace(/[{}\[\]|]/, '.');
      if (/,\d{3}[.,]\d{2}$/.test(s)) s = s.replace(/,(?=\d{3})/g, '');
      s = s.replace(/,(\d{2})$/, '.$1');
      const v = parseFloat(s);
      if (isFinite(v)) out.push({ v, line: i, text: line });
    }
  });
  return out;
}

// Rates from tax-ish lines only: a suggested-tip guide prints "+ 5%" too.
function ratesIn(text) {
  const out = [];
  let m;
  const taxy = text.split('\n').filter((l) => !/suggest|tip|gratuity|off\b|save|discount|fee/i.test(l)).join('\n');
  RATE.lastIndex = 0;
  while ((m = RATE.exec(taxy))) {
    const r = parseFloat(m[1]) / 100;
    if (r >= 0.0025 && r <= 0.125) out.push(r);
  }
  return out;
}

const near = (a, b, eps = 0.005) => Math.abs(a - b) < eps;
const r2 = (x) => Math.round(x * 100) / 100;

function selfCheck(text, p) {
  const am = amountsIn(text);
  const printed = (v, filter) => am.filter((a) => near(a.v, Math.abs(v)) && (!filter || filter(a))).length;
  const T = p.total, S = p.subtotal, X = p.taxTotal;
  const res = { total: 'unproved', tax: X == null ? 'absent' : 'unproved', why: [] };
  const strongT = [], weakT = [], badT = [];

  if (T == null) {
    res.total = 'missing';
    return finish(res);
  }
  const absT = Math.abs(T);

  // ---------- the total
  if (S != null && X != null && near(r2(S + X), absT)) strongT.push('subtotal + tax = total');
  for (const c of am.filter((a) => /change/i.test(a.text) || /change/i.test(lineAbove(text, a.line)))) {
    if (c.v > 0 && am.some((a) => a.v > absT && near(r2(a.v - c.v), absT))) { strongT.push('tendered - change = total'); break; }
  }
  if (S != null && X != null && absT > S + X + 0.005) {
    const gap = r2(absT - S - X);
    if (printed(gap, (a) => !SUGGESTED.test(a.text)) && /\b(tip|gratuity|fee|service)\b/i.test(text)) {
      strongT.push(`subtotal + tax + ${gap} (tip or fee, printed) = total`);
    }
  }
  if (printed(absT) >= 2) weakT.push('total printed twice');

  // Contradictions.
  if (S != null && X != null && X > 0) {
    const sum = r2(S + X);
    if (!near(sum, absT) && absT < sum && printed(sum)) badT.push(`${sum} (subtotal + tax) is printed and the total is below it`);
    if (near(absT, S) && printed(sum)) badT.push('the total equals the subtotal, and subtotal + tax is printed');
  }
  // A payment line carries a larger figure than the total.
  const pay = am.filter((a) => /(visa|master|amex|discover|debit|credit|amount:|approved|purchase|charge|paid|tender)/i.test(a.text) && !SUGGESTED.test(a.text));
  const payMax = pay.reduce((m, a) => Math.max(m, a.v), 0);
  if (T > 0 && payMax > absT + 0.005) badT.push(`a payment line shows ${payMax}`);
  // The receipt prints a real tip and the post-tip total, and the total is pre-tip (D-042).
  if (S != null && X != null && near(r2(S + X), absT) && /^\W*(\+\s*)?tip\b(?!.*%)/im.test(text)) {
    const tips = am.filter((a) => a.v > 0 && a.v < absT && !SUGGESTED.test(a.text));
    for (const g of tips) {
      if (printed(r2(absT + g.v), (a) => !SUGGESTED.test(a.text))) { badT.push(`a tip of ${g.v} and the post-tip ${r2(absT + g.v)} are printed`); break; }
    }
  }

  if (badT.length && !strongT.length) res.total = 'contradicted';
  else if (badT.length && strongT.length) res.total = badT.some((b) => /tip/.test(b)) ? 'contradicted' : 'proved';
  else if (strongT.length) res.total = 'proved';
  else if (weakT.length) res.total = 'weak';
  res.why.push(...strongT, ...weakT.map((w) => `(weak) ${w}`), ...badT.map((b) => `CONTRADICTS: ${b}`));

  // ---------- the tax
  if (X != null) {
    const strongX = [];
    if (S != null && near(r2(S + X), absT)) strongX.push('subtotal + tax = total');
    for (const r of ratesIn(text)) {
      const bases = [S, r2(absT - X)].filter((b) => b != null && b > 0);
      if (bases.some((b) => Math.abs(b * r - X) <= 0.011)) { strongX.push(`tax = ${(r * 100).toFixed(3)}% printed rate x base`); break; }
    }
    const base = S != null && S > 0 ? S : absT - X;
    if (X > 0 && base > 0 && X / base > 0.125) res.why.push(`CONTRADICTS: tax is ${(100 * X / base).toFixed(1)}% of what it was charged on`), res.tax = 'contradicted';
    else if (X > absT) res.why.push('CONTRADICTS: tax above the total'), res.tax = 'contradicted';
    else if (strongX.length) res.tax = 'proved', res.why.push(...strongX.map((s) => `tax: ${s}`));
    else if (printed(X) >= 2) res.tax = 'weak', res.why.push('(weak) tax printed twice');
  } else if (text.split('\n').some((l) => /^\W*(sales\s+|state\s+|total\s+)?(tax|get|hst|gst)\b(?!\s*(id|invoice|exempt|#))/i.test(l))) {
    res.tax = 'suspect';
    res.why.push('the receipt has a tax line and no tax was recorded');
  }
  return finish(res);
}

function lineAbove(text, i) { return i > 0 ? text.split('\n')[i - 1] : ''; }

// policy: what goes through without asking.
//   strict  : total and tax both strongly proved (or tax legitimately absent)
//   lenient : weak counts as proof when nothing contradicts it
function finish(res) {
  const t = res.total, x = res.tax;
  const bad = t === 'contradicted' || x === 'contradicted' || t === 'missing' || x === 'suspect';
  res.strict = !bad && t === 'proved' && (x === 'proved' || x === 'absent') ? 'verified' : 'check';
  res.lenient = !bad && (t === 'proved' || t === 'weak') && (x === 'proved' || x === 'weak' || x === 'absent') ? 'verified' : 'check';
  res.status = res.lenient;
  return res;
}

module.exports = { selfCheck, amountsIn };
