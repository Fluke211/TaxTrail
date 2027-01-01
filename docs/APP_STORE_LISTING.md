# App Store listing — draft copy

Everything App Store Connect asks for, drafted and ready to paste. Character
limits are Apple's; counts are given where they're tight.

App record: **TaxTrail: Receipt Scanner** — renamed 2026-08-10 (D-026). The
previous name "ReceiptSnap: Expense Organizer" was itself a fallback, because
plain "ReceiptSnap" was taken (D-013); that refusal was the signal nobody read.
Bare "TaxTrail" and "Tax Trail" were also refused. Bundle
`com.tylerthornbrue.taxtrail`.

---

## 1.0.1 package (D-126): paste these

Prepared 2026-12-22. **Nothing here has been uploaded or submitted.** The same text is in `store/1.0.1/metadata/`, one file per field, which `step: asc-version` reads; change both together. Every
field below replaces the 1.0 field of the same name further down this file,
which stays as the record of what 1.0 carried.

Where each goes, in App Store Connect, TaxTrail, the 1.0.1 version page:
subtitle, keywords, description, What's New and screenshots are fixed when the
version is submitted and change only with a version. **Promotional text** can be
changed at any time without review, so it carries the season.

The name stays **TaxTrail: Receipt Scanner** (25).

### Subtitle · 29 of 30

```
Private Tax & Expense Tracker
```

"Categorization for Schedule C" had the sharpest wording, but "schedule c" has
no search-hint presence at all (Apple's suggestions for it are calendar apps),
and it spent the subtitle on words almost nobody types. This one adds four
indexed words that people do type, and the first of them is the reason to
choose this app. Evidence below.

### Keywords · 99 of 100

```
organizer,ledger,write,off,deduction,1099,self,employed,freelance,small,report,scan,log,saver,vault
```

No word here repeats the name (taxtrail, receipt, scanner), the subtitle
(private, tax, expense, tracker) or the categories (Business, Utilities, which
Apple indexes on its own). Apple treats a plural as a duplicate, so none are
plural. No trademark and no competitor name (guideline 2.3.7 and Apple's own
keyword page). "mileage" is gone: the app has no mileage feature, and a
download that came for one would be a one-star review waiting to happen.
"keeper" was swapped for "ledger" on 2026-12-23, before upload: it is a
dictionary word ("receipt keeper" is one of Apple's own suggestions), but it
is also the start of a competitor's name (Keeper: Tax Filing & Expenses), and
a 2.3.7 metadata rejection in January would cost more than the search term
earns. "ledger" fits the same 99 characters and names the app's own look.

### Promotional text · 146 of 170 (January, tax season)

```
Tax season is here. Scan last year's receipts, see them sorted by Schedule C line, and hand your CPA one clean file. No account. Nothing uploaded.
```

Swap it as the season turns; none of these needs a review or a version:

| When | Text | Count |
|---|---|---|
| Dec 23 to Dec 31 (ran 2026) | Before the year closes, scan December's receipts while you still have them. Each one sorted to its Schedule C line, on your iPhone, with no account. | 148 |
| Jan 1 to mid-March | the block above | 146 |
| Mid-March to Apr 15 | Filing by April 15? Scan what's left in the shoebox, check the totals by tax form, and send your CPA one clean file. No account. Nothing uploaded. | 146 |
| After Apr 15 | Scan a receipt, get the right Schedule C line. Everything stays on your iPhone: no account, no cloud, nothing uploaded. 10 free scans a month. | 142 |

Promotional text does not affect search ranking (Apple says so), so it is
written to convert, not to carry keywords.

### Description · 3,262 of 4,000

```
Photograph a receipt and TaxTrail files it under the right IRS line. It all happens on your iPhone: no account, no cloud, nothing uploaded.

Made for sole proprietors, freelancers and side businesses who file Schedule C and would rather hand their accountant a clean file than a shoebox.

READ ON YOUR IPHONE
Apple's document scanner finds the receipt's edges, flattens it and sharpens the print. TaxTrail then reads the merchant, date, total and sales tax and suggests a tax category, all on the phone. Long receipts can be captured across several pages and read as one. Check every field before you save, and change anything.

29 CATEGORIES, MAPPED TO IRS LINES
Each category says where it goes: Schedule C lines such as Line 22 Supplies and Line 24b Deductible meals, plus Schedule A, Form 8829, Form 4562 and cost of goods sold. Personal purchases are kept apart from business ones.

ONE RECEIPT, SEVERAL CATEGORIES
Office supplies, materials and something for home on one receipt? Split it, and the sales tax is divided with the amounts, to the cent.

SALES TAX, TRACKED
TaxTrail reads the tax rate when the receipt prints one, works it out from the tax and subtotal when it does not, and remembers rates by city. Summary totals the sales tax you paid on business and on personal purchases separately.

YOUR YEAR AT A GLANCE
Summary adds up business and personal spending by tax form, for all your receipts, this year, or a past year.

EXPORTS YOUR ACCOUNTANT CAN OPEN
Free: a CPA spreadsheet (CSV) grouped by IRS form, and a receipt archive (.zip) with every photo and the data. TaxTrail can restore from its own archive.
Pro: an Excel workbook, TXF for TurboTax Desktop and H&R Block software, and a CSV for QuickBooks Online's bank import.

PRIVATE BY DESIGN
No account. No cloud. No ads. No trackers. Your receipts and their photos live in a database on your iPhone, and leave it only when you export or share them, or in your own iPhone backup. An optional lock asks for Face ID, Touch ID or your passcode when the app opens.
The App Store privacy label reads Data Not Linked to You. Our subscription provider keeps a record of Pro purchases under an anonymous ID, and our update service sees a random ID made for this install. Nothing from a receipt leaves your iPhone unless you export or share it.

FREE AND PRO
Free: 10 scans a month, with the CSV and archive exports.
TaxTrail Pro: unlimited scans, plus the Excel, TXF and QuickBooks Online exports.
$6.99 a month, $39.99 a year with a 7-day free trial for new subscribers, or $99.99 once for lifetime access.

NO ADS. EVER.
An app that reads your receipts should not be in the advertising business.

TaxTrail is a record-keeping tool, not tax advice. Check with your tax professional about your situation.

TaxTrail Pro is an auto-renewing subscription. Payment is charged to your Apple Account at confirmation of purchase. The subscription renews automatically unless auto-renew is turned off at least 24 hours before the end of the current period. Manage or cancel in your Apple Account settings. TaxTrail Pro Lifetime is a one-time purchase and does not renew.

Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://taxtrail.app/privacy
```

Checked claim by claim against `mobile/src` and the canon:

| Claim | Where it is true |
|---|---|
| 29 categories, Line 22 Supplies, Line 24b Deductible meals | `classifier.js` `CATEGORIES`, less Uncategorized; `npm run test:cats` |
| Reads merchant, date, total, sales tax; suggests a category | `CaptureScreen` after OCR: `parseReceipt`, `resolveCategory`, `pickRate` |
| Multi-page receipts read as one | document scanner plugin, js r3; r37 asks whether pages are one receipt |
| Split, with tax divided to the cent | `prorate.js` (largest remainder), the review form's Add split |
| Rate printed, worked out, remembered by city | `rateSource.js`, `memory.ts` |
| Sales tax paid, business and personal | Summary section 03 |
| All, this year, a past year | Summary's range (`exportRange.js`) |
| Free: CSV and archive. Pro: Excel, TXF, QuickBooks Online | `SummaryScreen` `EXPORTS`, `pro` flags |
| TXF for TurboTax Desktop and H&R Block software | D-122, the export's own row |
| Restores from its own archive | Settings, Restore from an archive |
| Leaves only by export, share or your own backup | no network code of ours; iCloud Backup carries app files (D-097) |
| Lock: Face ID, Touch ID or passcode | Settings, Require unlock to open (r61) |
| Data Not Linked to You: purchase history, a random install ID, crash data | D-022 and D-131 (Tyler's yes 2026-12-22 to the two Expo rows); the live label says Purchases until he publishes the edit |
| 10 scans a month | `FREE_SCANS_PER_MONTH = 10` |
| $6.99, $39.99 with 7-day trial, $99.99 | D-002; `ONE_WEEK` trial on annual verified 2026-08-02 (STATUS). **Not rechecked since: confirm the introductory offer is still on the annual product before pasting** |
| No ads, no trackers | D-001; no ad, analytics or attribution SDK |

Nothing on mileage. No "only", "first" or "best": the private, offline and
Schedule C positions all have other occupants now (D-126).

### What's New in 1.0.1 · 1,410 of 4,000

```
A new look, and receipts read more accurately.

• Every screen is redesigned as a clean ledger: amounts line up in columns, and the receipt list is grouped by month, with each month's total.
• Summary's year choice is at the top, and it now changes the totals as well as the exports.
• Restaurant receipts with suggested-tip lines read right: a suggested tip is no longer taken for the total.
• Receipts that print their prices in a column of their own are read more reliably: each price goes back on its item's line.
• Refunds printed as a column keep their minus sign and their sales tax.
• Fixed: opening a receipt's tax rate just to look at it could teach that rate to the app.
• A date still being typed is no longer lost when you save a new scan.
• Large amounts read $18,452.90, with the comma.
• Categories are no longer cut off in the receipt list.
• The TXF export names the software that imports it: TurboTax Desktop and H&R Block software.
• Restore Purchases tells you what it found.
• The lock switch reads “Require unlock to open”, for Face ID, Touch ID or a passcode.
• If camera or photo access was refused, TaxTrail offers a way to Settings.
• Plain words instead of jargon, and empty screens that say what to do next.
• Light mode sits on a warm off-white page, and dark mode's buttons are easier to read.
• Settings can share TaxTrail with a friend, or take you to rate it on the App Store.
```

From CHANGELOG r58 to r62 and D-125. "Read with positions" is left out: it is
a developer switch, off by default, and its default is undecided. No brand
names: the restaurant line is D-121's Square and Toast fix, the refund line
r60's AutoZone fix.

### Screenshots · six at 1179x2556, in `store/1.0.1/screenshots/`

Upload in this order to the iPhone tab (Apple: "iPhone with Dynamic Island
(medium display)", 1179x2556, no alpha channel, which these have none of):

| File | Ground | Caption |
|---|---|---|
| `1-capture.png` | light | Photograph a receipt. / Your phone reads it. |
| `2-privacy.png` | dark | No account. / Nothing uploaded. |
| `3-categories.png` | light | 29 categories, / mapped to IRS lines. |
| `4-summary.png` | light | Your year, / by tax form. |
| `5-export.png` | light | Hand your CPA / a file they can open. |
| `6-split.png` | light | One receipt, / many categories. |

Light for five, because the Ledger design was drawn on the warm page (D-113,
D-125) and no competitor's slides look like it; dark for the privacy slide, so
the pitch is the one image that breaks the row. Captions changed where the old
ones could not be backed: slide 1 dropped "in about a second", which nothing
measures; slide 2 dropped "Nothing leaves this device", which iCloud Backup and
the RevenueCat purchase record both contradict; slide 4 says "by tax form",
which is what Summary shows; slide 5 says which exports are free and which are
Pro (guideline 2.3.2 asks screenshots to make that clear).

They are renders of the real screens (`tools/web-preview`, the `store-*`
screens), not phone grabs. **What differs from iOS:** the system font is Inter,
not SF Pro; the figure font is DejaVu Sans Mono, Menlo's parent; the Refund
switch is the browser's, a thinner track than iOS draws (slides 1 and 6); the
status bar is drawn (9:41). Everything else, words, figures, layout, is the
app's own code. Apple's specification page does not require on-device
captures. If the switch or the font bothers you, retake slides 1 and 6 on the
phone and drop them into `tools/screenshots/captures/`.

### Keyword evidence (2026-12-22, US store)

Two free sources: Apple's search hints
(`search.itunes.apple.com/.../MZSearchHints.woa/wa/hints`, which answers only
with a US storefront header, `X-Apple-Store-Front: 143441-1,29`) for what
people type, and the iTunes Search API for who ranks. Hints come back without
volumes, so "presence" means the phrase is one of Apple's own suggestions.

| Word | Hint presence | Top results (ratings) | Read |
|---|---|---|---|
| tracker (subtitle) | receipt tracker, expense tracker, tax receipt tracker, 1099 tracker, tax write off tracker | SimplyWise 39,176; Smart Receipts 12,894 | strongest combiner |
| expense (subtitle) | expense tracker, expense report, business expense tracker, small business expense tracker | budget apps lead "expense tracker" | crowded alone, good in combinations |
| tax (subtitle) | tax receipt scanner, tax receipt tracker, tax receipts, tax deduction | Smart Receipts, Keeper 12,797 | kept: Apple is not known to split "TaxTrail" |
| private (subtitle) | private receipt scanner, private expense tracker | only zero-rating apps | the differentiator, and a real query |
| organizer | receipt organizer (2nd suggestion for "receipt o") | SimplyWise, then 25, 0, 0 ratings | winnable |
| keeper | receipt keeper | SimplyWise, Fetch, then small | mid |
| write, off | tax write off tracker, write off | Keeper, Stride, then zero-rating | winnable |
| deduction | tax deduction | Keeper, then 0, 4, 0 ratings | winnable |
| 1099 | 1099 expense tracker, 1099 tracker | Expensify, Hurdlr, Keeper | crowded, high intent |
| self, employed | self employed (QuickBooks), self employed tax (8 apps) | Self Employed 2,105; BossTax 36 | mid |
| freelance | freelance tax (4 apps) | job marketplaces for "freelancer" | audience word |
| small | small business expense tracker | QuickBooks, SimplyWise | combines with Business, a category |
| report | expense report | Expensify, Concur | crowded, cheap to hold |
| scan | scan receipts | rewards apps (Fetch) | cheap |
| log, saver, vault | receipt log, receipt saver, receipt vault | many small apps | cheap long tail |
| schedule c | none | Snapledgr, Airtight, both 0 ratings | dropped |
| cpa | CPA exam prep only | exam apps | dropped |
| irs | IRS2Go, the agency | IRS 22,341 | dropped |
| mileage | mileage tracker (MileIQ 117,742) | | dropped: no feature |

**TaxTrail is not in the top 50 of the Search API for any of these terms,
"receipt scanner" included**, though both words are in its name. With zero
ratings that is expected: Apple ranks on behaviour (downloads, ratings) as
well as text. Metadata decides which searches it can appear in; ratings decide
how high. The rating prompt (D-128: after three clean saves in a row, once
per version) is the other half of this push.

Competitor subtitles and labels, from each product page:

| App | Subtitle | Ratings | Label |
|---|---|---|---|
| SimplyWise: Receipts, Expenses | Business Tax Report & Tracker | 39,166 | Used to Track You |
| Smart Receipts: Expenses & Tax | Finance Tracking & Scanner | 12,893 | Used to Track You |
| Keeper: Tax Filing & Expenses | Powered by AI | 12,797 | Used to Track You |
| Foreceipt Receipt Tracker App | Expense Report, IRS Tax Tool | 6,668 | Not Linked to You |
| Receipt Scanner・Track Expenses | OCR Scanning・PDF Reports | 3,860 | Used to Track You |
| Shoeboxed: Mileage Tracker | Business Receipts & Paper | 1,839 | Not Collected |
| LedgerSnap: Offline Receipts (2026-12-16) | Expense & Tax Scanner, CSV/PDF | 1 | Not Collected |
| Airtight: Schedule C Receipts (2026-09) | Mileage & 1099 Tax Write-Offs | 0 | Not Collected |
| Snapledgr: Schedule C Taxes (2026-05) | 1099 write-offs & mileage log | 0 | Not Linked to You |
| Tally: Private Receipt Scanner (2026-07) | Warranty & Expense Tracker | 0 | Not Collected |
| Receipt Vault: Private Scanner (2026-06) | Offline Receipt OCR & Export | 0 | Not Collected |
| Private Receipt Scanner (2026-05) | Local Receipt Organizer | 0 | Not Collected |

The big names all link data or track; that contrast holds. But at least seven
apps launched in 2026 on the same private, offline or Schedule C ground, and
five show "Data Not Collected", which TaxTrail cannot (D-022). So nothing here
claims the position is TaxTrail's alone.

### Before pasting

- [ ] Confirm the annual product still has its 7-day introductory offer
      (Subscriptions, Pro Annual). If not, take "with a 7-day free trial for
      new subscribers" out of the description.
- [ ] Answer the two new age-rating questions, both **No** (RELEASED note
      below).
- [ ] The description ends with the EULA and privacy links, which the 3.1.2
      rejection made mandatory (D-108). Keep them.
- [ ] Publish the two App Privacy rows (D-131): Identifiers, Device ID and
      Diagnostics, Crash Data, both not linked and not for tracking. Since
      2026-12-28 the description says only "Data Not Linked to You", so it is
      true before and after, and submission no longer waits on this.

---

## Name (30 max)

```
TaxTrail: Receipt Scanner
```
25 characters, five to spare. Set in App Store Connect 2026-08-10.

## Subtitle (30 max)

```
Categorization for Schedule C
```
29 characters. Tyler's choice, and the right one: the name now carries "tax", so
the subtitle should carry what nothing else in the category does. Alternates
worth A/B testing, both within the limit — "Private, on-device tax scans" (28)
and "Tax-ready by April 15" (21).

## Promotional text (170 max, editable without review)

```
Scan a receipt, get the right IRS Schedule C line. No account, no cloud.
Your receipts never leave your phone.
```

Because this field updates without a review cycle, use it for seasonal pushes:
January "Tax season is here", April "Deadline in two weeks".

## Description

```
TaxTrail turns a photo of a receipt into a categorized, tax-ready expense,
without sending it anywhere.

Everything happens on your iPhone. The text recognition, the categorization, the
math. There is no account to create, no cloud to sync with, and no server that
receives your receipts. Your financial records stay yours.

SORTED FOR YOUR TAX RETURN
Every receipt is filed to one of 29 categories mapped to real IRS lines:
Schedule C, plus Schedule A, Form 8829, Form 4562, and cost of goods sold.
When a purchase is partly personal, split it: the sales tax splits with it.

BUILT FOR REAL RECEIPTS
Apple's document scanner finds the receipt's edges, flattens it, and sharpens
the print before anything is read, so faded thermal paper and crumpled corners
still work. Long receipts are captured across multiple pages and read as one.

EXPORTS YOUR ACCOUNTANT WILL ACCEPT
CSV organized by IRS form. Excel workbooks. TXF for tax software. A
three-column CSV for QuickBooks Online. Plus a full archive containing every
receipt image alongside the data, so you have the copies the IRS expects you
to be able to produce.

SALES TAX, TRACKED PROPERLY
TaxTrail reads the printed tax rate when there is one, remembers rates by
city, and derives them when it must. Sales tax is separated from the amount,
because your deduction depends on it.

FREE TO START
10 scans a month with full parsing, categorization, and CSV export. TaxTrail
Pro unlocks unlimited scans and every export format.

NO ADS. EVER.
Not now, not later. An app that reads your receipts should not be in the
advertising business.

TaxTrail is a record-keeping tool, not tax advice. Check with your tax
professional about your situation.

TaxTrail Pro is an auto-renewing subscription. Payment is charged to your Apple
Account at confirmation of purchase. The subscription renews automatically
unless auto-renew is turned off at least 24 hours before the end of the current
period. Manage or cancel in your Apple Account settings. TaxTrail Pro Lifetime
is a one-time purchase and does not renew.

Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy Policy: https://taxtrail.app/privacy
```

## Keywords (100 max, comma-separated, no spaces)

```
receipt,scanner,expense,tracker,tax,schedulec,1099,selfemployed,mileage,irs,deduction,cpa,offline
```
97 characters. Dropped "bookkeeping" (the original draft was 105, over the limit) and added "cpa". Don't repeat words already in the name or subtitle — Apple indexes
those separately, so spending keyword characters on them is waste.

## What's New

**Version 1.0 has no such field.** App Store Connect shows "What's New in This
Version" only on an update, so there is nothing to paste for the first
submission. Keep the text below for 1.0.1.

```
First release. Scan receipts, get them filed to the right IRS line, export for
your accountant, all on your device.
```

## URLs

| Field | Value |
|---|---|
| Support URL | `https://taxtrail.app/support` |
| Privacy Policy URL | `https://taxtrail.app/privacy` |
| Marketing URL | optional — leave blank until there's a real site |
| Copyright | `2026 Tyler Thornbrue` — year and holder, no `(c)`; Apple renders the symbol |

**Use the extensionless forms above.** Verified 2026-08-29: the `.html` URLs
return a 308 to these, which Apple follows fine, but there is no reason to
hand a reviewer a redirect. Both final URLs return 200 with real content, and
both pages carry `support@taxtrail.app` as the contact (it is behind
Cloudflare's email obfuscation in the HTML, so a naive grep shows
`[email protected]` — the address is really there).

`support@taxtrail.app` is **confirmed working end to end** (2026-08-29): Tyler
sent a test message and it arrived in his Gmail via the Cloudflare Email
Routing forward. Nothing further to check here.

---

## App Review notes

Paste into "Notes" on the submission. This pre-empts the most likely reason for
rejection or a delay: a reviewer distrusting the privacy claim.

```
TaxTrail performs all receipt processing on-device.

- Text recognition uses Apple's Vision framework (via expo-text-extractor).
  No image or recognized text is transmitted anywhere.
- There is no account system, no backend, and no analytics or advertising SDK.
- Receipt data is stored in a local SQLite database; images are stored in the
  app container.
- Exports are handed to the system share sheet; the user chooses the
  destination. The app has no network destination of its own.
- The only network activity is subscription validation via RevenueCat, and
  over-the-air JS updates via Expo. Neither receives receipt data.
- The paywall links to Apple's standard EULA and to the privacy policy. Those
  open in Safari when tapped; the app itself issues no HTTP requests.

Permissions the app requests:
- Camera — photographing receipts.
- Photo library — importing an existing receipt picture chosen by the user.
- Face ID — an optional app lock, off by default and turned on in Settings. It
  unlocks the app on this device only and authenticates against nothing.

The app requests no microphone and no location access. If you inspect the
Info.plist you will find no microphone key and no location key: the camera and
photo-picker integrations are configured with microphone access disabled, and
the local-network key that development tooling adds is stripped from any
non-Debug build.

TaxTrail Pro is sold through the three in-app purchases submitted with this
version. The purchase screen opens from Settings, Upgrade to Pro, and from the
Upgrade to TaxTrail Pro button on the Summary tab. The free tier permits 10
scans per month with full parsing and CSV export.
```

**How the permission list was verified, 2026-11-07** (ours, not Apple's. Do not
paste the decision IDs to a reviewer, which is why they live out here):

- `expo-image-picker` and `expo-camera` both set `microphonePermission: false`,
  so no microphone key is generated (D-007).
- The local-network key `expo-dev-launcher` adds in development is stripped by
  a build phase in any non-Debug configuration (D-044).
- `expo-local-authentication` is a dependency and is used by
  `src/lib/appLockNative.ts`, so the Face ID line describes a real feature.
- `expo-location` is absent from `package.json` and unreferenced in `src/`, so
  no location key ships. The list is exactly three permissions.

> **Resolved: the block above is now correct for build 7.** This warning used
> to say that Face ID and Location must stay out of the notes until D-066 was
> decided, because build 4 carried purpose strings for both while no code
> imported either module. Describing features a reviewer cannot find is the
> fastest way to lose the benefit of everything else in these notes.
>
> D-066 was decided both ways, and the notes follow the outcome. **Face ID
> arrived**: `expo-local-authentication` is a real dependency, the lock is a
> Settings toggle gated in `App.tsx`, and Tyler confirmed it working on device
> on 2026-09-03, so it is disclosed above. **Location left**: build 7 dropped
> `expo-location`, which is what unblocked submission (D-085), so there is no
> location permission to disclose.
>
> The original mistake was checking `app.json` rather than the code: the plist
> and the notes agreed with each other and neither was compared with what the
> app does. The verification line above is written against `package.json`,
> `app.json` and `src/` together for that reason.

## App Privacy questionnaire

Resolved — see D-022. Answer exactly this:

**Data collected: Purchases → Purchase History**

| Question | Answer |
|---|---|
| Purposes | **Analytics** and **App Functionality** (RevenueCat requires both) |
| Linked to the user's identity? | **No** — anonymous app user IDs, no server of ours |
| Used for tracking? | **No** — no advertising or attribution SDKs |

**Everything else: not collected.** No contact info, health, financial info,
location, sensitive info, contacts, browsing or search history, identifiers, or
diagnostics. Identifiers is *not* required — RevenueCat needs it only if purchase
history is linked to identity or an ad identifier is used, and neither applies.

Resulting label:

> **Data Not Linked to You** — Purchases

Nothing about receipts is collected: no photos, no recognized text, no merchants,
amounts, or categories. That is the claim to defend, and it is true.

## Screenshots

Six slots. **Read the accepted pixel sizes off the tab in App Store Connect
rather than from any guide, this file included.** Apple organises screenshots
by device class and states the sizes each tab takes, and it changed under us:
the 6.9-inch sizes are refused now and the iPhone tab asks for 1179x2556 or
1206x2622. Six uploads failed at once on the old size. The order matters more than the polish:

1. **Capture → parsed result.** The core loop in one image.
2. **The privacy claim, over the app.** This is the pitch; put it where people
   actually still swipe. **It no longer names competitors** (D-086) — see below.
3. **Category list**, showing real IRS line numbers. Proves depth.
4. **Summary by Schedule C line**, with a year total.
5. **Export sheet** — CSV, Excel, TXF, QuickBooks Online, archive.
6. **Receipt split**, showing tax-aware division.

Caption every one. Screenshots are read as a slideshow, not studied.

`tools/screenshots/` composes all six at the output size set by `OUT_W`/`OUT_H`
in `build.js` (1179x2556 today) from raw phone captures, so
this needs neither a Mac nor the simulator. Its README has the workflow.

### Slot 2 stopped being a competitor comparison (D-086)

It read "TaxTrail beside Keeper, QuickBooks, and Wave" for weeks. Two guidelines
say not to, both read rather than remembered:

- **2.3.3** "Screenshots should show the app in use, and not merely the title
  art, login page, or splash screen. They may also include text and image
  overlays." A slot that is only a comparison table is not the app in use.
- **2.3.7** "don't try to pack any of your metadata with trademarked terms,
  popular app names ..." Three competitors' marks in a screenshot is a
  reviewer's discretion at best, and it invites a complaint from the mark
  holders that has nothing to do with Apple.

And one reason that is not about rules: a claim about someone else's privacy
label is true only until they change it, which they can do without telling
anyone. The contrast survives. Every line in slot 2 is now a claim about **this**
app, which is verifiable, which Apple's own label already backs, and which stays
true.

## Copy accuracy — checked against the code 2026-08-29

Tyler's standing rule is to verify claims rather than inherit them. Every
number in the copy above was checked against what the app actually does:

| Claim | Reality | Verdict |
|---|---|---|
| "29 categories" | `CATEGORIES` holds 30; 29 of them are categories and the 30th is "Uncategorized", the absence of one | **Was "29", corrected to "28" in the 2026-08-29 pass, and back to "29" on 2026-10-20.** Not a reversal: the rule that pass set (Uncategorized is not a category) is the one applied here, and a category was added after it. `npm run test:cats` derives the number from the code now, so this cannot drift a third time |
| "10 scans a month" | `FREE_SCANS_PER_MONTH = 10` in `src/lib/config.ts`, and the boundary is unit-tested (D-043) | Accurate |
| "mapped to real IRS lines" | Schedule C, Schedule A, Form 8829, Form 4562, Part III COGS, all present. **27 of the 29 name a specific line, part or form**; the other two are "General Merchandise" (which says "Review — could be Supplies (L22) or Office (L18)") and "Personal (non-deductible)" | Accurate as written, since the claim is about the set. If you want it airtight, say "29 categories, 27 of them tied to a specific IRS line". Your call on the pitch, flagged rather than changed |
| "your receipts never leave your phone" | No analytics or ad dependency; the only URLs in `src/` are two `Linking.openURL` targets on the paywall | Accurate |
| "QuickBooks three-column CSV" | The format is QuickBooks **Online** only; Desktop cannot import bank CSV | **Corrected** — the old wording promised Desktop users something that cannot work |
| "Apple's document scanner ... multiple pages" | `react-native-document-scanner-plugin`, multi-page capture shipped in js r3 | Accurate |

### Settled: "Meals & Entertainment" was renamed (D-050)

This section used to ask Tyler to decide. The decision was made and shipped, so
it is recorded here rather than left looking open.

The label was a misnomer: entertainment has been nondeductible since the TCJA,
and the Schedule C instructions say twice "Do not include entertainment
expenses on this line", so the old name invited a user to file an entertainment
receipt into a 50%-deductible bucket. The category is **"Business Meals"** now,
and because the name is stored as a string on every saved receipt and inside
every allocation, the rename shipped with a migration map rather than as an
edit (`classifier.js`, `'Meals & Entertainment': 'Business Meals'`).

Nothing in the listing copy above names the category, so no listing text
changed with it.
## Creative assets (header and search results) are OPTIONAL

Tyler noticed the asset library offers a "header and search results" slot that
nothing had been uploaded to, and asked whether it was missing. It is not
required to submit.

Checked against Apple's own documentation on 2026-11-07, not a blog, because
the screenshot-size failure came from trusting an inherited number:

> Creative assets are optional and separate from your app's screenshots, app
> previews, In-App Purchase and Subscription images, and any promotional
> artwork requested by editorial teams.

The same page says they appear only on "iOS 27 or iPadOS 27 or later", so they
reach none of the installed base that matters at launch. **Screenshots remain
the required asset, and all six exist.**

Specifications, for whenever we do make them:

| Placement | Image | Video |
|---|---|---|
| Product page header | 21:9, 3840x1646, `.jpeg` `.jpg` `.png`, no alpha channel or transparency | 21:9, 3840x1646, 30 or 60 fps, 5 to 30 s, `.mov` `.m4v` `.mp4` |
| Search results | 3:2, min 1920x1280, max 3840x2560, `.jpeg` `.jpg` `.png` | same ratio and sizes, 30 or 60 fps, 5 to 30 s |

A 16:9 `.png` at 5244x2950 is listed under both placements. Apple's page does
not say it serves both, and the primary ratios differ, so do not assume one
file covers them until that is confirmed in App Store Connect itself.

Sources: Apple's [creative assets specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/)
and [manage your App Store assets](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-your-app-store-assets).

---

## In-app purchase naming: what is locked and what is not

The products were created under the old name and read **RS Pro Monthly** and
**RS Pro Annual**. Three separate fields are involved and only one is
customer-facing. Apple's own wording, checked 2026-11-07:

| Field | Customer sees it | Editable |
|---|---|---|
| Product ID | No. StoreKit only | **Never.** "The product ID isn't editable after you save the In-App Purchase", and it "can't be reused for another In-App Purchase within the same app, even if you delete the original" |
| Reference Name | No. "not visible to customers, but used in App Store Connect and Sales and Trends reports" | Yes, "can be edited at any time without review". Up to 64 characters |
| Display Name | **Yes, on the store and in the purchase sheet** | Yes, but "changes to the localized information require review". 2 to 30 characters |

**The locked `RS` product IDs are harmless.** Verified against the code: `src/`
contains no product IDs at all, because `presentPaywall` renders
`offerings.current.availablePackages` from RevenueCat, which matches on product
ID internally. So a rename cannot break the offering and no user ever sees the
identifier.

**A stale Display Name is worth fixing before submitting, not after**, since the
change needs review either way: done now it rides along with this submission,
done later it costs a separate review round. "TaxTrail Pro Monthly" is 20
characters and "TaxTrail Pro Annual" is 19, both inside the limit.

Check both fields, because they are usually set to the same string at creation.

### The display names are already correct

"Pro Monthly" and "Pro Annual" need no change. The **subscription group**
display name was set to **"TaxTrail Pro"** on 2026-08-29, to fix a blocker where
the group had no localization and the products would not fetch. So a customer
reads "TaxTrail Pro" and then "Pro Annual" beneath it, which carries the brand
once rather than twice.

The group's reference name is still "ReceiptSnap Pro" and the product IDs are
still `receiptsnap_pro_*`. Both are internal, neither is editable in the case of
the IDs, and no customer sees either. Tyler changed the product reference names
from RS to TT on 2026-11-07, which needs no review.

## The third tier: lifetime EXISTS, and D-002 says it ships

Tyler asked whether lifetime had been dropped, remembering a decision to keep
to monthly and annual. **It was not dropped, and nothing supersedes D-002**,
which settled "Pro at $6.99/mo, $39.99/yr (7-day trial, highlighted default),
$99.99 lifetime" on 2026-08-01. Its reasoning: "Lifetime at ~2.5x annual limits
cannibalization and monetizes ad-averse privacy buyers."

**It already exists and is wired up.** `receiptsnap_pro_lifetime` ($99.99
non-consumable) was created 2026-08-02, is attached to the RevenueCat `pro`
entitlement, sits in the `default` offering as `$rc_lifetime`, and all three
products were verified fetchable and `READY_TO_SUBMIT` on 2026-08-29.

The reason it looks absent is structural: a non-consumable lives under **In-App
Purchases**, not **Subscriptions**, and this one is deliberately **outside** the
subscription group. Looking at the Subscriptions section shows two products, and
that is correct.

**What it has never had is a sandbox test.** The ROADMAP item covering monthly,
annual and the lifetime unlock is still open, and only monthly and annual are
confirmed working. That is the one real argument for deferring it, and it is
cheap to remove rather than live with, because a non-consumable grant is
permanent and cannot be undone per customer.

If it were ever pulled, nothing would break: the paywall renders whatever the
offering returns, and `DISPLAY_PRICES`, which carries the $99.99 string, has
exactly one reference in the whole app, its own definition. It is dead code and
displays nowhere.

**One real inaccuracy only if lifetime is pulled.**
`src/components/FallbackPaywall.tsx` ends its auto-renew disclosure with "The
lifetime option is a one-time purchase and does not renew." That line is inside
`{anyAutoRenewing && (...)}`, so it renders whenever any auto-renewing package
exists, whether or not a lifetime package does. Launching without lifetime
means that screen describes an option that is not there. It only appears when
RevenueCat's remote template fails, but the file's own comment is right that
"if it renders for a reviewer, it is the paywall", so the sentence should
become conditional on a non-renewing package being present.

---

## The RevenueCat paywall template must be fixed before review (D-107)

A screenshot of the live paywall, taken 2026-11-07, shows an app icon, the word
TaxTrail, three priced rows, Purchase and Restore. **Guideline 3.1.2 requires
more than that on the screen that offers a subscription**, and the template is
missing all of it:

| Required on the offer screen | Present? |
|---|---|
| Title of each subscription | Yes |
| Price | Yes |
| **Length of the period** | **No.** Rows read "$6.99", not "$6.99 per month" |
| **Auto-renewal disclosure** | **No** |
| **Link to Terms of Use / EULA** | **No** |
| **Link to a privacy policy** | **No** |

`FallbackPaywall.tsx` has every one of them, but it renders only when the
remote template throws, so it is not what a reviewer sees.

**The same edit should fix the selling, which is weak against D-002:**

- **Preselect annual, not monthly.** D-002 made annual the "highlighted
  default"; the template preselects Pro Monthly.
- **Say the trial exists.** D-002 specifies a 7-day trial on annual and the
  screen never mentions it.
- **Show the saving.** $39.99 a year against $6.99 a month is **52% off**, and
  the screen does not say so.
- **Say what Pro is.** The template gives no reason to buy. The unused fallback
  manages it in one line: "Unlimited scans, plus Excel, TXF and QuickBooks
  exports. Everything still stays on your device."

All of this is **dashboard configuration**: no build, no OTA, live immediately.
Which is the trap, because it also means it can be done after submitting, and it
must not be: the reviewer sees the template as configured at review time.

---

## The v2 paywall is PUBLISHED at revision 12. Done.

Built through the v2 API on 2026-11-07, after Tyler chose migration over
patching the legacy paywall. **Paywall `pw582c296e2dea4c0b`, revision 2,
`published_at: null`.**

| What | State |
|---|---|
| Packages | `$rc_annual` (selected by default), `$rc_monthly`, `$rc_lifetime` |
| Terms of Use | `https://www.apple.com/legal/internet-services/itunes/dev/stdeula/` |
| Privacy Policy | `https://taxtrail.app/privacy` |
| Auto-renewal disclosure | present, in the sticky footer, ending "Pro Lifetime is a one-time purchase and does not renew" |
| Restore Purchases | present (the template ships it) |
| Price with period | `{{ product.price_per_period_abbreviated }}`, plus `{{ product.relative_discount }} OFF` on annual |
| Title | TaxTrail Pro |

**Three things the generated template got wrong and that had to be fixed**, none
of which would have been obvious without reading the JSON:

1. **Its Terms and Privacy buttons pointed at `revenuecat.com/terms` and
   `revenuecat.com/privacy`.** Shipping that is worse than having no links.
2. **It carried only two packages.** `$rc_lifetime` was absent, so publishing
   it unaltered would have silently dropped the tier D-002 settled and Tyler
   had just reconfirmed. Added by cloning the monthly package component, with
   fresh component ids and its own localizations.
3. **It was full of "Cat.io" placeholder copy and a stock cat photograph**
   (`assets.pawwalls.com`). The image was item 0 of an `[image, text, text]`
   hero block and was removed outright rather than replaced.

The template did get two things right that the legacy paywall had wrong:
`$rc_annual` already carried `is_selected_by_default: true`, matching D-002,
and it uses period-bearing price variables.

### Round two, after RevenueCat's AI audit (revision 3)

The audit passed every App Store compliance row, including Auto-Renewal
Disclosed and Terms & Privacy Accessible, which is the thing D-107 was raised
about. Its remaining findings were layout and conversion, and these are fixed:

| Audit finding | Fix |
|---|---|
| "The Lifetime card is cut off. Three cards side by side don't fit on a 402px phone" | The plan container was `horizontal`. It is `vertical` now, so each plan is a full-width row |
| "Two near-identical purples" and "the button doesn't stand out" | 20 colour values swapped to the app's own accent, `#2f5ae0` from `theme.ts`, so there is ONE accent and the filled button is the only solid element |
| "Too many font sizes. There are seven" (eight, in fact) | 34 / 15 / 12 / 16 only. 20 and 17 collapsed to 16, 13 and 11 to 12 |
| "The subtitle is too loud... and repeats the benefits listed right below it" | One line at 16pt, "For the receipts your tax return depends on.", which says something the feature list does not |
| "Weak intro-offer subtitle... Our most advanced features, for our most dedicated users" | A leftover Cat.io string missed on the first pass. Now matches the default subtitle |
| "Repeated price on Monthly. Billed at $9.99/mo. repeats the price shown right above it" | Reads "Cancel anytime." |
| "The footer hides your benefits" | The legal block is 205 characters, down from 320, still stating auto-renewal, how to cancel and the lifetime exception |
| "App name mismatch... the screen is named ReceiptSnap" | The paywall's `name` is "TaxTrail Pro" now |

**Two audit findings were NOT acted on, deliberately:**

- **"Apple-only wording. The legal text says Apple ID. That's wrong if this
  paywall also runs on Android."** It does not. TaxTrail is an iOS app, min iOS
  15.1, with no Android target, so "Apple ID" is correct and the generic advice
  does not apply.
- **iPad and landscape adaptation.** Real, but out of scope for a submission
  that is about compliance. Worth revisiting if the app is ever promoted for
  iPad.

**The preview's prices are placeholders.** It rendered $69.99, $9.99 and
$119.99 with "19% OFF", against the real $39.99, $6.99 and $99.99. RevenueCat's
documentation says the editor substitutes real prices "as soon as pricing data
is available", so this is preview behaviour rather than misconfiguration.
Confirm on device all the same, because the alternative explanation, products
not fetching, would be serious.

**Attaching an unpublished paywall does not disturb the live one.** Tyler
confirmed on device that the app still renders the legacy paywall after the
offering's `paywall_id` was set. That answers the question the previous section
left open: the legacy paywall keeps serving until the v2 one is published.

The offering's `display_name` is still "ReceiptSnap Default". A PATCH to the
offerings endpoint returns **405**, so it cannot be renamed through the API. It
is internal and no customer sees it.

### Round three: the footer was eating the screen (revision 4)

Compliance passed again, on every row. The audit's remaining complaint, which
Tyler had already spotted himself ("It's covering up the benefits of
subscribing... those subscribe boxes could probably be shrank"), was that the
sticky footer took about 60% of the screen and hid two of the five benefits,
including "Still 100% on device", which is the strongest thing the app has to
say.

| Change | From | To |
|---|---|---|
| Plan card vertical padding | 12 | 8 |
| Plan card inner spacing | 8 | 3 |
| Gap between plans | 8 | 6 |
| Footer spacing | 12 | 8 |
| Footer top padding | 16 | 10 |
| Annual resting background | `#f2f2f7ff`, same as the others | `#2f5ae026`, so it reads as recommended BEFORE it is selected |
| Badge | "{{ product.relative_discount }} OFF" | "SAVE {{ product.relative_discount }}" |
| Per-month line | 12pt grey, identical to "Cancel anytime" | 12pt semibold in the accent blue |
| Call to action | "Continue" | "Unlock unlimited scans" |

**The legal block was deliberately NOT moved into the scrolling area**, which
is what the audit recommended for space. Guideline 3.1.2 wants the disclosure
on the screen that offers the subscription, and a reviewer who does not scroll
is exactly the case the rule exists for. Trading a certain compliance position
for a probable conversion gain is the wrong way round on a submission that is
already blocked on compliance. The space came out of the cards instead, which
is where the audit itself said most of it was. If more room is needed later,
moving it is a conversion decision to take after approval, not before.

**The audit's "the paywall itself is named ReceiptSnap" is stale.** The API
reports `name: "TaxTrail Pro"` as of revision 3. What is still called
ReceiptSnap is the OFFERING's `display_name`, which no customer sees and which
the API will not rename (PATCH returns 405).

Not acted on, again: tablet and foldable layouts, and the free-trial text
variants that repeat the default wording. Both are real and neither blocks
submission.

### Round four: reorder beats shrink (revision 5)

Revision 4 surfaced three benefits instead of two. Tyler: "Almost. Still
blocking some." Benefits four and five were still under the fold.

About 84 more vertical pixels came out: the close-button row's top margin 16 to
8, the headline 34 to 30, the benefits card's margins 16 to 8 and padding 12 to
10, each of the five benefit rows 8 to 4, and the plan cards 8 to 6.

**But the change that actually matters is the reorder.** Squeezing pixels to
reveal a fifth row is a losing race on a small phone; putting the right row
third is not. "Still 100% on device" was written fifth and is the strongest
thing this product can say, so it is third now:

1. Unlimited receipt scans
2. Every export format
3. **Still 100% on device**
4. Full archive, images included
5. 29 categories, real IRS lines

The two that can still fall below the fold are the two that cost least when
they do. The ordering question had been sitting underneath the layout question
for three rounds, and no amount of padding would have answered it.

### Round five, and where the tuning stops (revision 6)

All five benefit titles were visible; only the fifth description wrapped below
the fold. Tyler asked for the white space above the title to be used: "Just
shift everything up, right?"

Not quite, and the reason is worth recording. That gap is **the close-button
row's own height**, not padding. The row is a vertical stack aligned trailing,
so the X sits right while the rest of the row stays empty, and a vertical stack
cannot put the headline alongside it. Only the 8px margin above the row was
actually free.

So: close-row top margin 8 to 0, benefits card top margin 8 to 6, and the fifth
description from 63 characters to 44, "Schedule C, Schedule A, 8829, 4562 and
COGS.", which is one line instead of two.

**The close button was deliberately NOT shrunk.** Its icon is 28px with 4px of
padding, about a 36px tap target, already under Apple's 44pt guidance. Buying a
line of text by making an undersized control smaller is the wrong trade. It is
worth ENLARGING after launch, which costs vertical space, so it is a post-
approval item rather than a pre-submission one.

**This is where the tuning should stop.** Five rounds in, every compliance row
passes, all five benefit titles are visible and the ordering puts the privacy
line third. Further rounds trade real time against diminishing returns on a
screen that is already approvable.

### The final copy (revision 7)

Tyler shortened the fourth description himself, from "Every receipt photo
beside the data, the copies the IRS expects." to "Every receipt photo the IRS
expects.", 64 characters to 36. Nothing is lost: "beside the data" was already
carried by the title above it, "Full archive, images included".

The five benefits as they now stand, every description on one line:

| | Title | Description |
|---|---|---|
| 1 | Unlimited receipt scans | No monthly cap. Scan every receipt you get. |
| 2 | Every export format | Excel, TXF for tax software, and QuickBooks Online. |
| 3 | **Still 100% on device** | No account, no cloud, no trackers. Ever. |
| 4 | Full archive, images included | Every receipt photo the IRS expects. |
| 5 | 29 categories, real IRS lines | Schedule C, Schedule A, 8829, 4562 and COGS. |

Compliance re-verified after seven rounds of edits: the disclosure is present,
Terms points at Apple's standard EULA, Privacy at `taxtrail.app/privacy`, and
all three packages are attached.

### The plan cards: two rows, not three (revision 8)

Tyler asked whether the blank middle of each plan card could be used, or
whether that is "a pretty standard look we shouldn't mess with". Both, as it
turned out.

The card was already a horizontal row: a text column on the left and the radio
on the right, with `space_between` pushing them apart, so the gap in the middle
is inherent to that arrangement rather than wasted padding. But the PRICE did
not have to sit under the title. Moving it into that gap, right-aligned beside
the radio, is a standard plan-picker pattern and turns each card from three
rows into two.

Before and after, per card:

    Annual                        Annual                  $69.99/yr  (o)
    $69.99/yr          ->         Only $5.83/mo
    Only $5.83/mo

That is roughly 18px a card, 54px over the three, which is where the whitespace
under the benefits box comes from: the sticky footer shrinks, so the scrolling
area above it grows.

Checked afterwards, because a restructure can silently drop things a text diff
would not show: the annual badge survives on annual and does not appear on the
other two, all three prices are still bound to their variables, and the
disclosure and all three packages are intact.

### Revisions 9 and 10: two goes at one layout rule

Moving the price beside the radio in revision 8 introduced a defect and
overshot the space it was meant to free. Both are fixed.

**The prices did not line up.** Each price was `width: fit` and sat as the
MIDDLE child of a `space_between` row, so its position was decided by its own
text width and the width of the title column beside it. Three different
titles and three different prices therefore produced three different
positions, visibly ragged. The price is `width: fill` now, with
`horizontal_alignment: trailing`, so each one expands into the leftover space
and renders hard against the same right edge, just inside the radio. Identical
on all three cards, checked rather than assumed.

That is the risk of a restructure that cannot be previewed: the markup was
correct, the layout rule was not, and only looking at it showed the difference.

**And it freed more room than was wanted.** The gap under the benefits box went
from too little to too much. About 30 of the 54 reclaimed pixels are given back
(benefit rows 4 to 6, benefits card padding 10 to 12, plan cards 6 to 7), which
leaves a deliberate gap rather than closing it: a little whitespace under that
box is what was asked for in the first place.

### Revision 10: the fix that broke the other column

Revision 9 aligned the prices by giving each one `width: fill`. It worked, and
it introduced the opposite defect: a `fill` child claims all the slack in the
row, so the title column was squeezed to its minimum and its second line
wrapped. "Only $5.83/mo" became "Only / $5.83/mo", "Cancel anytime." became
"Cancel / anytime.", and the lifetime line took two lines as well. The cards
grew instead of shrinking.

**Only one child of that row can take the slack**, and it should be the column
with the long text, not the price. So it is inverted: the LEFT column is `fill`
and the price is back to `fit` with trailing alignment. The column absorbs the
variance, the price keeps its natural width, and because the column always
ends at the same place the price still lands hard against the radio on every
card. Both properties at once, where revision 9 traded one for the other.

Three attempts at one row (8, 9, 10), each correct about the thing it was
aiming at and wrong about what it displaced. That is the cost of editing a
layout that cannot be previewed from here, and it is the practical shape of
what D-107 states as a principle.

### Published, and what the live screen proved (revision 10)

Tyler published it on 2026-11-07 and sent a device screenshot. Three things
that had been recorded as unverified are now settled, by looking at the real
app rather than the editor:

- **The prices are real.** $39.99/yr, $6.99/mo, $99.99. The editor's $69.99 /
  $9.99 / $119.99 were placeholders exactly as documented, so products fetch
  correctly.
- **SAVE 52%** renders, which is the arithmetic this file recorded
  ($39.99 against 12 x $6.99 = $83.88). `{{ product.relative_discount }}`
  computes it rather than anyone hardcoding it.
- **The 7-day trial exists.** The card reads "Only $3.33/mo after free trial."
  and the button reads "Get started for free", so the intro-offer variants are
  live and eligible. This file had warned not to advertise the trial until it
  was confirmed configured. It is.

### Revisions 11 and 12: meeting the guidance is not the same as looking right

Flagged at revision 6 and deliberately deferred then, because buying a line of
text by shrinking an already undersized control was the wrong trade. With the
layout settled there is room, and Tyler asked for it.

The icon is 28x28 with 4px of padding, a **36x36pt** tap target against
Apple's **44x44pt** minimum. The padding goes to 8, which makes the tap target
exactly 44 **while the icon stays 28x28**, so the X does not look bigger: the
extra area is invisible padding, which is the standard way to meet the
guidance without redesigning a control.

**Publishing cleared the draft**, so this was built from the PUBLISHED config
rather than a stale draft. Revision 11 is a draft and the live paywall is still
revision 10, so **this needs publishing again to reach anyone**.

### Revision 12: the fix that was invisible on purpose

Revision 11 shipped and Tyler said "X still small". He was right, and the
reason is worth recording, because the change had done exactly what it was
designed to do.

Apple's 44pt rule is about the **tap target**, not the glyph, and the standard
way to satisfy it is invisible padding: leave the artwork alone and grow the
hit area around it. That is what revision 11 did, 28pt glyph inside a 44pt
circle, and it is a correct reading of the guidance.

**It was the wrong reading of the request.** "The X does look too small" is a
complaint about appearance, and "we should meet the Apple guidance on that
size" was the justification for fixing it, not the specification. Satisfying
the rule while deliberately changing nothing visible answered the citation and
not the person.

Revision 12 enlarges the glyph itself, 28pt to 36pt, and drops the padding back
to 4 so the circle stays exactly 44pt. The control still meets the minimum, and
now it also looks like it does.

### Settled at revision 12

Published 2026-11-07. The close button is a 36pt glyph in a 44pt circle, which
meets Apple's minimum and reads as a real control. The App Review screenshot
was taken from this build and converted to 1179x2556 with
`tools/screenshots/review-shot.js`.

Twelve revisions, and the honest summary of why: three of them (8, 9, 10) were
one row's layout rule being got right by elimination, and two (11, 12) were a
tap target. Both are the same cost, paid twice. This paywall is remote
configuration, so nothing in this repository can render it, and every judgement
about how it LOOKS had to come back from a person with a screenshot. That is
what D-107 means in practice, and it is the argument for the snapshot at
`tools/paywall-v2-draft.json`: the configuration is at least reviewable here,
even though it cannot be tested here.

What the published screen is worth, against where it started: the original
template had no period on its prices, no auto-renewal disclosure, no legal
links, Terms and Privacy pointing at `revenuecat.com`, two of the three
packages, placeholder copy about cats, and monthly preselected against D-002.

### Creating it attached it to the offering

`POST /paywalls` requires `offering_id`, and the offering's `paywall_id` went
from `null` to `pw582c296e2dea4c0b` immediately, while `published_at` stayed
null. **What the app serves in that state was not verified from here** and has
to be checked on the device. If the paywall fails to load, `FallbackPaywall`
renders, and that one is compliant, so the downside is cosmetic rather than a
rejection risk.

### What was NOT done, deliberately

**It is not published.** Publishing is outward-facing and the whole lesson of
D-107 is that a remote-configured screen has to be judged by looking at the
artifact. This draft was assembled from JSON by something that cannot see it
render, so it must be previewed in the dashboard, run through RevenueCat's AI
audit, and published by a person. The screenshot for App Review has to be
retaken afterwards, because the current one shows the legacy paywall.

---

## RevenueCat paywall: what to put in the editor (D-107)

**This paywall is a LEGACY (v1) paywall.** Established against the API on
2026-11-07, not inferred:

    GET /v2/projects/proj63a7fa32/paywalls            -> 0 items
    GET /v2/projects/proj63a7fa32/offerings/ofrng6092a617e4
                                                      -> paywall_id: null

and yet the app renders a RevenueCat paywall, which is not `FallbackPaywall`
(that one has a subtitle, legal text, Terms and Privacy links and a "Not now"
button, and renders no app icon). So a paywall exists and the v2 API cannot see
it, which is what a legacy paywall looks like from v2.

**Consequences, both of which bite:**

1. **The v2 variable names do not work here.** v2 writes
   `{{ product.price_per_period }}`; v1 writes `{{ price_per_period }}` with no
   prefix. A v2 name on a v1 paywall renders as literal text on a live screen.
2. **A legacy paywall has no Footer component.** v2 has a `sticky_footer`,
   which is exactly where the auto-renewal disclosure and the Terms and Privacy
   links belong. On v1 the configurable fields are Title, Subtitle, Package
   details, Package details for an introductory offer, Call to action, and Call
   to action for an introductory offer. The disclosure has to be squeezed into
   one of those.

The offering is `ofrng6092a617e4` (`default`, display name still "ReceiptSnap
Default", internal only) and it carries all three packages: `$rc_annual`,
`$rc_monthly`, `$rc_lifetime`. So lifetime is live in the offering, which the
paywall screenshot confirms.

### Legacy (v1) variable names, if the legacy paywall is kept

| Need | v1 variable |
|---|---|
| Price with its period | `{{ price_per_period }}` or `{{ price_per_period_full }}` |
| Full billed amount plus monthly equivalent | `{{ total_price_and_per_month }}` |
| Saving against the monthly plan | `{{ sub_relative_discount }}`, which computes it rather than hardcoding 52% |
| Trial length | `{{ sub_offer_duration }}` |
| Trial price | `{{ sub_offer_price }}` |

Terms and Privacy on a legacy paywall: the documentation says components such
as "Terms of Service" and "Privacy Policy" are localized automatically, and the
only documented way to put a link in a string is Markdown,
`[Terms of Use](https://...)`. It does not confirm Markdown is the right
mechanism for the legal links, so that needs checking in the editor.

### The v2 content below is kept for a migration

Everything from here down assumes v2 and does NOT apply to the paywall as it
stands today.

### Title and subtitle

    TaxTrail Pro

    Unlimited scans, plus Excel, TXF and QuickBooks exports.
    Everything still stays on your device.

That subtitle is lifted from `FallbackPaywall.tsx`, which has always had a
reason to buy where the live template has none. The second sentence is the
differentiator and should not be cut.

### Feature list (a v2 component)

    Unlimited receipt scans
    Excel, TXF and QuickBooks Online exports
    Full archive, every receipt image included
    Still 100% on device. No account, no cloud

### Package rows: use a variable, not a typed price

The rows currently read "$6.99", which states no period and is the 3.1.2
failure. RevenueCat's own App Review guidance says to use
`{{ product.price_per_period }}` or `{{ product.price_per_period_abbreviated }}`,
and warns that `product.price_per_month` or `product.price` alone "may not
satisfy this requirement".

| Row | Price field |
|---|---|
| Pro Monthly | `{{ product.price_per_period }}` renders `$6.99/month` |
| Pro Annual | `{{ product.price_per_period }}` renders `$39.99/year` |
| Pro Lifetime | `{{ product.price }}`. Period variables return "lifetime" for a non-consumable, so a period reads oddly here |

### Preselect ANNUAL, and badge it

D-002 made annual the "highlighted default" and the template preselects
monthly, which steers buyers to the lower-value plan. Set annual as the
selected package in the Package component.

Badge it **Save 52%**, which is arithmetic, not marketing: $39.99 against
12 x $6.99 = $83.88 is a 52.3% saving. A "$3.33 a month, billed annually" line
is also true and reads well, but the **full billed amount must still appear**,
because RevenueCat's guidance is explicit that a normalized monthly price alone
is not enough.

### The free trial: VERIFY IT EXISTS BEFORE ADVERTISING IT

D-002 specifies a 7-day trial on annual, and the ROADMAP records
`receiptsnap_pro_annual` as having one. The live paywall never mentions it.
**Confirm the introductory offer is actually configured on the annual product
in App Store Connect before putting it on the paywall**: offer variables fall
back to ordinary pricing when there is no offer or the customer is not
eligible, so a trial advertised but not configured is a false claim on the
offer screen, which is worse than not mentioning it.

If it is configured, use `{{ product.offer_price }}` and
`{{ product.offer_period }}`, and a call to action of "Start 7 days free".

### The Footer: this is the part that fixes the rejection

Add a **Footer** component, "a configurable portion at the bottom of the screen
whose position can be fixed", holding the disclosure text and the links.

Disclosure text, adapted from `FallbackPaywall.tsx` and keeping "Cancel
anytime", which RevenueCat's App Review page names specifically:

    Subscriptions renew automatically unless auto-renew is turned off at least
    24 hours before the end of the current period. Your account is charged for
    renewal within 24 hours of the end of the current period. Cancel anytime in
    your Apple ID settings. Pro Lifetime is a one-time purchase and does not
    renew.

Links, using **Button** components. The documentation describes a Button as
used for "a link to your Privacy Policy" but gives no setup steps, so the exact
control has to be found in the editor. These are the project's canonical URLs,
already in `FallbackPaywall.tsx`:

| Link | URL |
|---|---|
| Terms of Use | `https://www.apple.com/legal/internet-services/itunes/dev/stdeula/` |
| Privacy Policy | `https://taxtrail.app/privacy` |

A **Restore Purchases** control must also be present. The live paywall already
shows one, so this is only a matter of keeping it.

### Then run RevenueCat's own audit

The editor has an AI audit that checks a paywall for problems including "a
missing restore purchases link". Run it after editing: it is free and it checks
the artifact rather than the intention, which is the whole lesson of D-107.

### Not verified here

Apple's required elements and the variable names above come from RevenueCat's
documentation. **How to set the preselected package, and the exact control for
a Restore button, are not in the documentation** and have to be found in the
editor UI. Do not take the steps above as a click path.

---

## The three fields that block "Add for Review"

App Store Connect refused the submission on 2026-11-08 with "Unable to Add for
Review" and three required items. The answers, each checked against the repo
rather than guessed:

| Required | Answer | Why |
|---|---|---|
| **Content Rights Information** (App Information) | **No**, it does not contain, show or access third-party content | The app processes the user's own receipts on-device and displays nothing from anyone else. A user supplying their own documents is not third-party content in Apple's sense |
| **Choose a build** | **1.0 (7)** | `APP_BUILD = 7` in `version.ts`, VALID in App Store Connect, confirmed launching on device 2026-09-07, and the build that dropped `expo-location`, which is what unblocked submission (D-085) |
| **Price tier** (Pricing) | **Free** | The app downloads free with a 10-scan monthly tier (`FREE_SCANS_PER_MONTH = 10`) and monetizes entirely through the Pro IAPs. A paid tier here would charge for the download AND the subscription |

The chevron beside "Add for Review" is also where in-app purchases are attached
to the same submission, which is how the three products leave "Prepare for
Submission" without a separate pass.

---

## RELEASED 2026-12-11

Tyler pressed Release This Version; version 1.0 reads READY_FOR_DISTRIBUTION.
Before he did, App Store Connect showed four banners, none of them blocking:

- **Age rating, Shared Location and Dating and Relationships**: new questions,
  required by 2027-01-15 or with the next submission. Both answers are **No**.
  They could not be answered yet: the age rating has no Edit while a version is
  pending developer release. Answer them when 1.0.1 is prepared.
- **China mainland: Security Assessment, and an AIGC services declaration**:
  only for apps sold there. TaxTrail is a US tax app, so **Tyler set
  availability to the United States only** (Pricing and Availability,
  2026-12-11), which also keeps it from users abroad it cannot help. Changing
  it needs no review.
- **New ways to market apps**: the optional custom header, iOS 27 and later.
  Already parked.

## APPROVED 2026-12-11 (D-110)

Version 1.0 (build 8) reads PENDING_DEVELOPER_RELEASE: approved, and on sale
only when Tyler presses **Release** in App Store Connect (TaxTrail, version
1.0). The submission is COMPLETE with all five items APPROVED, including the
three Pro products. Found by the daily watcher, through the API.

## RESUBMITTED 2026-12-10 with build 8 (D-110)

Done through the API at Tyler's request (`step: asc-resubmit`, RUNBOOK): build
8 attached, the review notes replaced with `docs/app-review-notes.txt`, which
is the notes block below plus the reply to the 2.1(b) rejection, and the same
submission resubmitted with all three Pro products. WAITING_FOR_REVIEW from
07:53 UTC. Release is still MANUAL. **`docs/app-review-notes.txt` is now the
source of the notes**: edit it, not the block below, before any resubmission.

## REJECTED 2026-11-27 under 2.1(b): the reviewer could not buy (D-110)

Rejected on **2.1(b) Performance: App Completeness**: "we were unable to make
any purchase", on an iPad Air 11-inch (M3), iPadOS 27.2.1, which runs TaxTrail
in iPhone compatibility mode. Only the app version bounced; the three products
and the group are Ready for Review and ride along with the next submission.

Every configuration cause on record is ruled out (table in D-110). The open
question is whether a purchase through the live v2 paywall works at all, which
has never been tried. **Do not resubmit until it has been.**

**Before resubmitting, replace the review notes' last paragraph** with the
corrected one in the notes block above. The old one pointed the reviewer at "the
sandbox account provided", and none ever was.

**It does not reproduce** on Tyler's iPhone (2026-11-28) or on a family iPad in
compatibility mode (2026-12-01), both buying Pro Monthly through the live
paywall in TestFlight build 7. So the resubmission is **build 8** with this
reply, pasted into the reply box on the rejection in App Store Connect. Select
build 8 on the version before pressing Submit for Review.

```
Thank you for the review. We could not reproduce the purchase failure, and
we have made any recurrence visible.

What we tested, in TestFlight with sandbox accounts:
- iPhone: Pro Monthly purchased through the in-app purchase screen. The
  purchase completed and Pro unlocked.
- iPad, running the app in iPhone compatibility mode as on your review
  device: Pro Monthly purchased. The purchase completed and Pro unlocked.

Our subscription records show that the review session on November 27 opened
the app once and that no purchase request reached our subscription service.
The failure happened on the device before a purchase was started.

Changes in build 8:
- The app's built-in code is current. On a fresh install, build 7's first
  launch ran older code.
- If a purchase, a restore, or loading the products fails, the app now shows
  a message ending in the store's own error code instead of closing
  silently. If a purchase fails again, that message names the cause, and we
  would be grateful for a screenshot of it.

All three in-app purchases (Pro Monthly, Pro Annual, Pro Lifetime) are
included in this submission. The purchase screen opens from Settings, Upgrade
to Pro, and from the Upgrade to TaxTrail Pro button on the Summary tab.
```

## RESUBMITTED 2026-11-11, after a metadata-only rejection (D-108)

Rejected under **3.1.2 Business: Payments - Subscriptions**: "does not include a
functional link to the Terms of Use (EULA) in the app metadata that appears on
the app's App Store product page". The in-app paywall was not the problem; the
App Store **description** was. Fixed above: the description now ends with the
subscription terms, a Terms of Use link to Apple's standard EULA, and a privacy
policy link. Pasted into App Store Connect and resubmitted the same day,
with no new build. The three IAPs and the subscription group were accepted
and are unaffected.

## SUBMITTED 2026-11-08

TaxTrail 1.0 (build 7) went to App Review on 2026-11-08, with the three Pro
products in the same submission. Release is MANUAL, so approval does not put it
on sale.

What to expect, and what each outcome costs:

- **Approved.** Nothing happens until Tyler presses Release. The date is his.
- **Metadata Rejected.** The usual causes are the description, the screenshots
  or the subscription review screenshot. All of them are fixed in App Store
  Connect and resubmitted **without a new build**.
- **Rejected on the binary.** Would need a new build, which is the expensive
  case, and the work in D-066, D-085 and D-107 was aimed squarely at not
  landing here: no unused permissions, no undisclosed Face ID, a paywall that
  states its periods and carries its legal links.

Parked until the outcome is known: the Settings reorganization with collapsible
sections, enlarging nothing else, and the further receipt-scanning improvements
Tyler expects to want.

---

## Pre-submission checklist

- [x] D-022 resolved; App Privacy answers match reality — **re-verified
      2026-08-29 against the code**: no analytics or advertising dependency in
      `package.json`, and the only URLs anywhere in `src/` are the two
      `Linking.openURL` targets on the paywall. The app makes no HTTP request
      of its own, so "nothing about receipts is collected" is defensible as
      written
- [x] Contact email filled into `privacy.html` and `support.html` —
      `support@taxtrail.app` on both, and **delivery confirmed end to end**
      (test message arrived in Gmail via the Cloudflare forward, 2026-08-29)
- [x] Both URLs load — 200 after a 308 to the extensionless form. Use the
      extensionless URLs in App Store Connect
- [x] Production build (`channel: production`) — the dev-only update button
      disappears automatically (D-019). Build 7 is the newest live binary,
      `test:publishable` agrees, and Tyler has run r43 through r49 over the air
      on build 7, so the OTA chain is proved on the exact binary under review
- [x] Screenshots at required sizes — **six built at 1179x2556** (D-106), and
      **uploaded 2026-11-07**. The 6.9-inch sizes this repo recorded were
      refused; read the size off the iPhone tab
- [x] App Review notes pasted 2026-11-07, with Face ID disclosed. Verified
      against commit `88a5061` (build 7): `expo-local-authentication` is a
      dependency there, `appLockNative.ts` ships, the purpose string is in
      `app.json` and Settings references it, and `expo-location` is absent.
      The notes describe the binary a reviewer actually runs
- [x] **Age rating completed 2026-11-06** (Tyler) — the TestFlight purchase sheet renders the app
      as "UNRATED" until this is done, and Apple will not accept a submission
      without it. App Store → the app → Age Rating → Edit; every answer is
      "None" for this app
- [x] Export compliance — `ITSAppUsesNonExemptEncryption: false` is set in
      `app.json`, confirmed 2026-11-07, so App Store Connect should not ask at
      all. If it ever does, the answer is No
- [x] **App Store Small Business Program enrolled** — Tyler confirmed acceptance
      2026-11-06. 15% instead of 30%. It is not retroactive, which is why it
      had to land before the first sale; it has, so this is closed
- [x] **Paid Applications agreement active.** Tyler checked 2026-11-07 and it
      had **lapsed**, showing out of date that morning; he reactivated it. Worth
      the check: `src/lib/purchases.ts` falls back to
      `Alert.alert('Purchases not configured', 'TaxTrail Pro is unavailable in
      this build.')` when RevenueCat has no products, so a reviewer who tapped
      Upgrade would have read exactly that, which is Guideline 2.1
- [ ] **"Add for Review" on each Pro product.** THE STOP-SHIP ITEM. The three
      products sat at **Prepare for Submission** on 2026-11-07, which Apple
      defines as: "Your In-App Purchase has been created, but you haven't yet
      submitted it for review. Use Add for Review to add it to a submission."
      So the status does NOT mean metadata is missing, it means the products are
      attached to no submission. **Submitting the version while they sit there
      ships an app whose paywall cannot work.** Each must reach **Ready for
      Review**, which Apple defines as "added to a submission, but you haven't
      sent the submission to App Review yet"
- [ ] **A real App Review screenshot on each subscription.** It was a black
      placeholder on 2026-11-07. Apple requires "a screenshot of the In-App
      Purchase that clearly shows the item or service being offered", so a black
      image fails the requirement as written. Two things make this easy to get
      wrong:
      - The size. Apple says "upload a screenshot that meets any of the
        screenshot specifications your app supports", and a raw iPhone 14 grab
        is 1170x2532, which App Store Connect refuses, exactly as it refused the
        marketing slides. Run the capture through
        `node tools/screenshots/review-shot.js <grab.png>`, which resizes to
        1179x2556 by scaling to width and padding, so no pixel a reviewer reads
        is stretched. Do NOT use `build.js`, which adds a marketing caption.
      - It cannot be undone. "Once you've uploaded a screenshot, you can update
        it but not remove it." Replacing the placeholder is fine; deleting it is
        not possible
- [x] **Retention messages and the 1024x1024 promotional image are NOT needed.**
      Apple: an image "is required if you want to promote your In-App Purchase
      on your App Store product page or set up win-back offers." We want
      neither, so both are skipped deliberately rather than left undone
- [ ] **Review notes on each subscription** (optional, 4000 character limit).
      Apple describes them as "additional information about the In-App Purchase
      that might help Apple review the submission". Worth one line telling the
      reviewer where the paywall is, since it sits behind a scan limit
- [x] **Manual release selected** 2026-11-07, so the listing can be checked
      before it is public
