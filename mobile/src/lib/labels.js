/*
 * TaxTrail: the words the screen uses for things the data names differently.
 *
 * DISPLAY ONLY. Every value here has a stored or exported twin that must not
 * change: a receipt row carries its Schedule C label, the CPA CSV, XLSX and TXF
 * group by the form names, and the diagnostics export measures the parser by
 * its confidence values. So nothing here is written anywhere; it is applied at
 * the last moment, where a label is drawn (pre-launch review, D-122).
 *
 * Plain JS, like the rest of the rules, so it is a unit test rather than a
 * look at a phone.
 */
'use strict';

var RC = require('./recategorize.js');

/*
 * A category's Schedule C line, as the picker and the review form show it.
 *
 * The classifier's labels are the IRS's own line names in a data table,
 * "Line 24b" then an em dash then "Deductible meals", and check-prose exempts
 * them for that reason. On screen the owner's rule applies (D-076): a label
 * and its value take a middle dot.
 *
 * One label is not a line at all. General Merchandise is a store that sells
 * both, and its "Review, could be Supplies (L22) or Office (L18)" was the
 * classifier's shorthand; said in words here.
 */
var PLAIN_LINE = {
  'General Merchandise': 'Supplies (line 22) or office (line 18), depending on what you bought',
};

function scheduleLineText(sc, category) {
  if (category && Object.prototype.hasOwnProperty.call(PLAIN_LINE, category)) return PLAIN_LINE[category];
  if (!sc) return '';
  return String(sc)
    .replace(/\s+\u2014\s+/g, ' · ')
    .replace(/\(L(\d+[a-z]?)\)/g, '(line $1)');
}

/*
 * The headings over Summary's "By tax form". The keys are classifier.taxFormOf's
 * values, which the exports group by, so they stay; these are what a person
 * reads. "NONE (PERSONAL)" and "SCHEDULE C PART III (COGS)" were the two the
 * review named.
 */
var FORM_HEADING = {
  'Schedule C': 'Schedule C',
  'Schedule C Part III (COGS)': 'Schedule C · Cost of goods sold',
  'Form 8829 (Home Office)': 'Form 8829 · Home office',
  'Form 4562 (Depreciation)': 'Form 4562 · Depreciation',
  'Schedule A (Itemized)': 'Schedule A · Itemized deductions',
  'Review needed': 'No category yet',
  'None (personal)': 'Personal, not deductible',
};

function formHeading(form) {
  if (Object.prototype.hasOwnProperty.call(FORM_HEADING, form)) return FORM_HEADING[form];
  return String(form || '');
}

/*
 * The line under the category on the review form: where the category came
 * from, and how much to trust it. "Chosen automatically, low confidence" was
 * the parser describing itself; this says what the user should do about it.
 */
function categoryNote(category, confidence) {
  if (category === 'Uncategorized') return 'No category could be chosen. Pick one.';
  if (confidence === RC.CHOSEN) return 'The category you chose';
  if (confidence === RC.REMEMBERED) return 'From a merchant name you saved';
  if (confidence === 'high') return 'Chosen from what the receipt says';
  if (confidence === 'medium') return 'Chosen from the receipt. Worth a check.';
  return 'A best guess from the receipt. Check it.';
}

module.exports = {
  scheduleLineText: scheduleLineText,
  formHeading: formHeading,
  categoryNote: categoryNote,
};
