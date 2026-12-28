# Changelog

Version-stamp discipline (see `DECISIONS.md` D-008): every deliverable carries a
visible version, and it gets recorded here.

- `APP_BUILD` — bump on every native build
- `JS_REVISION` — bump on every OTA update
- Both live in `mobile/src/lib/version.ts`

---


## 1.0.1 (build 9) · js r63, built 2026-12-23

Build 9 embeds js r63, which carries everything since r62 below: Read with
positions on (D-133), the gentler rating prompt and Tell a friend (D-128), the
warm light page and darker dark-mode button (D-125), and the version stamp
that names the running binary (D-129). Native settings: version 1.0.1, build
9, runtime pinned to "1.0.0" so builds 8 and 9 share one update stream, and a
5-second launch wait for a newer update (D-129). EAS build `55ce9b4f`, from
`042688c`; uploaded to App Store Connect and VALID, installable on TestFlight,
2026-12-23. In `LIVE_BUILDS`. Submitted for App Review on 2026-12-28 (WAITING_FOR_REVIEW); release is manual.

## Unreleased (rides in 1.0.1): Read with positions on for everyone (D-133)

- Every scan is read two ways, and the lines rebuilt from Apple Vision's text
  positions are kept when the receipt disputes the usual reading and not
  theirs (D-124). On the 390-receipt bench: total and tax right 264 to 314,
  nothing made wrong. Developer options can still switch it off.
- When the rebuilt lines are kept, the raw Vision text is stored with them for
  everyone, so a user's diagnostics can still become a corpus receipt.

## Unreleased (rides in 1.0.1): a gentler rating prompt, and Tell a friend (D-128)

Embedded in build 9. JS only, no new native module, so the first update after
build 9 also brings it to 1.0.0 phones (D-129), safely.

- **The rating prompt waits for a good moment.** Apple's own prompt, after
  three clean saves in a row, where a save whose "Check this" line showed, or
  whose total (or any two fields) the user corrected, counts as a misread and
  starts the count again. Never within a day of the first receipt, at most once
  per app version, and at least 122 days apart, so never more than iOS allows
  in a year.
- **It no longer stacks on the "Saved" alert.** Closing the alert starts a
  two-second pause, and the prompt appears only if the screen is still quiet.
  Never after a refund.
- **Settings has 07 Pass it on**: "Tell a friend about TaxTrail" opens the
  share sheet with one line and the App Store link, and "Rate TaxTrail on the
  App Store" opens Apple's write-a-review page. Developer is 08.
- **After the first tax export, once**: a quiet line under the exports, "Know
  someone who does their own taxes? Tell them about TaxTrail", with a cross to
  close it.
- No referral code, no tracking parameter, nothing recorded about who shared
  what. The rating rules are unit-tested (`__tests__/growth.test.js`, in
  `npm run test:unit`).

---

## Unreleased: warm light page, darker dark-mode button (D-125)

- **Light mode reads on a warm off-white page** instead of cool grey, as the
  Ledger design was drawn. Every text colour still passes contrast.
- **Dark mode's solid buttons are a deeper blue**, so their white text is easy
  to read (5.74:1, up from 3.71:1). Save receipt, Unlock, Continue to Mail and
  the tax-rate Use button.

---

## js r62 (2026-12-12), published 2026-12-12 (group `183770e7`): Read with positions, a developer switch

The stamp reads js r62. JS only; build 8 already carries the module (D-124),
and the switch is off by default, so for customers r62 is the polish below.

- **Read with positions**, in Settings > Developer, off by default. With it
  on, each scanned page is also read by the `receipt-ocr` module, which keeps
  where Vision found each word, and the lines are rebuilt from those positions.
  The rebuilt lines are kept only when the receipt disputes the usual reading
  and not theirs (`readings.pick`, D-114, D-115), and a total they move must
  add up or be printed twice (D-117's rule); anything the module does wrong
  leaves the usual reading in place. On the bench's 390 Vision-read
  receipts: total and tax right 264 to 314, wrong figures that were warned
  about 52 to 2, none made wrong.
- On a build without the module the switch is off and disabled, with the
  reason. Turning developer options off puts it back to the default.
- With the switch off, a scan is exactly r61's.
- Parser diagnostics gain a `reading` field on receipts scanned with the
  switch on: which text was kept, why, how long the module took, and with
  developer options on, the fragments with their positions and the raw text.
  The row now reads "Parser diagnostics (scanned text)".
- The `receipt-ocr` module reads on a queue of its own, so a slow read no
  longer holds up the next page. Native: it arrives with build 9.
- `score-bench.js` prints what the app does with the switch on; the web
  preview takes `DEV=1` to open with developer options unlocked.

---

## js r62 (2026-12-12), published in r62 (group `183770e7`): the pre-launch review's polish list

Ships in js r62, over the air and embedded in build 9.
All JS; nothing stored or exported changes (D-123).

- Words on the right of a row ("10 scans a month", "None yet", the support
  email, "PRO") are in the normal face, not the figure font.
- Plain words for the jargon: the category note says "Chosen from what the
  receipt says" or "A best guess from the receipt. Check it." rather than
  "high/low confidence"; a rate with none printed is "Worked out from the tax
  and subtotal"; Summary's headings read "Personal, not deductible" and
  "Schedule C · Cost of goods sold"; General Merchandise reads "Supplies (line
  22) or office (line 18), depending on what you bought"; the feedback sheet no
  longer says "parsing bug".
- Schedule C lines show "Line 24b · Deductible meals", without the em dash.
- The archive reminder on Summary is ink, not the blue that means "tap me".
- Receipts under a month heading show "Dec 3", not "2026-12-03".
- Summary no longer exports a file of headers with no rows: with nothing in
  the range the export rows are off and say why.
- The empty receipt list says what to do and opens Capture.
- "Forget learned rates" is off when nothing has been learned.
- The fallback purchase screen's "Not now" is at the top, visible on an
  iPhone SE without scrolling.
- Capture's Recent rows are drawn like the receipt list's: photo, semibold
  name, short date.
- The saved receipt's top bar matches the other sheets' header.
- The feedback sheet hides the photo switch when there are no photos, and the
  scanning-problem sheet no longer repeats what it is for.
- "I'll remember this store as "X"" reads "TaxTrail will remember this store
  as “X”." A date that cannot be read is quoted with curly quotes too.

---

## js r61 (2026-12-10), published 2026-12-11 (group `ba06cc69`)

**Ready for launch** (D-122). A final review before publishing found, and r61
now fixes:

- The TXF export named three tax programs; only the desktop versions of
  TurboTax and H&R Block are known to import it, so that is what it says.
- Receipt categories were cut off in the list. They wrap now.
- Restore on the backup purchase screen said nothing. It says what it found.
- The purchase screen's links wrapped badly; Restore has its own line.
- Big totals read "$18452.90". They read "$18,452.90" now.
- The lock switch named Face ID on phones without it.
- Refusing camera access left no way back. Open Settings is offered.

**Square and Toast receipts read right** (D-121). The OCR bench now draws
receipts in the shapes Square, Toast and Clover print, and Apple Vision's
reading of them showed two ways the total went wrong:

- **A suggested tip was taken as the bill.** Square prints "18% (Tip: $8.82,
  Total: $62.17)" and Toast "$3.63 (Total $20.15)"; the parser took the
  biggest of those. Now they are never the total.
- **An item price was taken as the bill on a discounted check**, when no line
  labelled the total. Now the total the receipt proves (subtotal plus tax),
  printed again as the card charge, wins over that guess.

On Vision's reading: Square totals 17 to 29 of 30, Toast 18 to 30 of 30, the
standard 300 from 289 to 292, and wrong figures saved with no warning from 71
to 68, with no false alarm.

**Reviewed before merge, and four faults fixed** (D-121): a tip or total written
in below the slip, a card surcharge or a bottle deposit is no longer dropped; a
Toast gratuity or coupon is no longer read as the sales tax; the check no
longer warns on a right Toast total because of its suggested-tip lines; and
"TOTAL 43.40 (TIP 0.00)" is read as the total. A tip guide that OCR misreads
as "(Iotal $40.50)" is still recognised.

---

## js r60 (2026-12-10), published 2026-12-11 in r61 (group `ba06cc69`)

- **AutoZone refunds keep their sales tax** (D-120). A return printed as a
  column, with three GET lines and no tax total, recorded no tax at all, so
  the money given back carried none of the tax it reversed: $1.88 and $5.88
  on the three in the corpus. The tax lines are now added up, but only when
  subtotal plus their sum is exactly the total printed.
- **Fixed: a refund laid out as a column could be saved as a purchase.** The
  column's figures arrive without their minus, and a -$107.25 return came back
  as a $107.25 purchase. A refund keeps its minus now, when the receipt prints
  its total with one.
- **Reviewed before merge, and four faults fixed** (D-120): a coupon or
  instant-savings line near TOTAL no longer turns a purchase into a refund; a
  garbled tax figure no longer lets item prices pass for the totals block; a
  bag tax, a non-tax fee or a pre-tax tip is no longer added into sales tax;
  and a two-tax restaurant slip keeps its tip.

---

## js r59 (2026-12-10), published 2026-12-11 in r61 (group `ba06cc69`)

**The redesign reaches the pop-ups** (D-119). After r58 the screens matched
but the sheets that open over them did not:

- **The category picker** shows the 29 categories in their seven groups
  (Everyday Operations, Vehicle & Travel, Facilities...), each a ruled
  section, with the chosen one ticked.
- **Report a problem**: switches instead of checkboxes, the one button style,
  and the form scrolls clear of the keyboard.
- **The fallback purchase screen** (shown only if the usual one fails to
  open): each plan a ledger line with its full terms under it. The renewal
  disclosure, Terms, Privacy and Restore are unchanged.
- **The lock screen and the tax-rate box**: square controls, figures in mono.
- **The ON-DEVICE badge** is a square stamp, not a rounded pill.
- **Every sheet's top edge comes from the phone**, not a guessed 54 to 64
  points, so nothing sits under the notch or floats below it.

---

## js r58 (2026-12-08), published 2026-12-10 (group `ffd8f572`)

Published at Tyler's yes.

**The redesign's last three screens: Capture, Receipts and Summary** (D-113,
D-119). Tyler, on build 8: Settings "doesn't really match the other screens".
It was one of the two screens redone in r54; these are the other three, in the
same Ledger look, so the whole app now reads as one.

- **Receipts** is a page per month, each headed by its total, with the
  receipts as ruled lines. A refund says so and prints "-$28.88". The emoji
  that stood in for a missing photo is gone.
- **Summary** puts the year choice at the top, and it now changes the totals
  as well as the exports. Before, choosing 2025 changed the exported file but
  not the figures above it. Each export says what it is for in one line.
- **Capture**: the scan page without cards, and the form after a scan laid out
  like the one for a saved receipt, so correcting a receipt looks the same
  whenever you do it. Refund is a switch.
- **Save on a fresh scan** now keeps a date still being typed and a tax rate
  typed but not yet confirmed, as the saved-receipt editor has since r54.
- **Fixed: looking at a tax rate could teach it to the app.** Tapping the tax
  rate line opens it filled in; saving with it open recorded that rate as one
  you typed, and remembered it for the city. On both the scan form and a saved
  receipt. Now a rate you did not change is left as it was. Save also says
  when the rate box holds something it cannot use, instead of doing nothing.
- Green figures are darker in light mode, to read clearly on the page.

---

## build 8 · v1.0.0 · built and uploaded to TestFlight 2026-12-01 (EAS `950701fa`, from `8eac10d`)

**Native build, for the resubmission after the 2.1(b) rejection (D-110).**
The purchase failure reproduced on neither an iPhone nor an iPad, so the build
carries no purchase fix and no SDK upgrade. What it changes:

- **Embeds js r57.** A fresh install runs the embedded bundle on its first
  launch, and build 7's is js r34, so the App Review session and every new
  user's first session ran code 23 revisions old. With build 8 they start on
  r57: every receipt fix since r35, the failed-purchase messages (r51), the
  Ledger Settings, the self-check, the state plus county tax sum and the
  per-store memory.
- **The two receipt modules, switched off** (D-114): one keeps where Vision
  found each piece of text, one asks Apple's on-device model. Nothing calls
  them yet; proven in r55 to compile in Release with FoundationModels
  weak-linked, so iOS 15 to 25 still launch. No new permission: the
  preflight's Info.plist lists camera, Face ID, photo library and the local
  network key that non-Debug builds strip, as build 7 did.

---

## js r57 (2026-11-30), built, NOT yet published

Step 4 of the accuracy plan (D-114, D-117).

- **The app learns from your corrections, per store.** When you fix a total
  and the receipt itself backs the new figure (it adds up, or it clears a
  "Check this"), the app remembers which printed line held it at that store,
  such as Costco's AMOUNT line. On the next receipt from that store it uses
  that line, but only when the receipt contradicts the scanned total and not
  the remembered one. A line under the amounts says so: "★ Total read from
  where you corrected it at this store before". Saving the business share of
  a bill is not a correction and is never learned. Corrections made later on
  a saved receipt teach it too.
- **Measured on every same-store pair of real receipts (101):** it never
  changed a right total, fixed 637 misread totals, filled all 92 missing ones
  correctly, and never turned a wrong total into another wrong one. Over
  3,041 simulated one-digit misreads of the receipts themselves it fixed 38
  and made none worse. An independent review broke the first cut five ways
  before this; each is fixed and tested (D-117).
- **Two stores in the same ZIP code are no longer one store.** The app was
  meant to ignore the city line when recognising a store, and never did, so
  a Costco receipt could be named "Safeway" after a Safeway in the same ZIP
  code was (D-118).

---

## js r56 (2026-11-30), built, NOT yet published

- **State and county tax are added together.** A receipt printing them on
  separate lines, with no TOTAL TAX line, recorded the state tax alone. Now the
  lines are summed when the receipt proves it, by printing subtotal plus their
  sum. On the OCR bench's 55 such receipts: 0 right before, 47 with lines
  rebuilt from positions (D-116). A second copy of the slip is not counted
  twice, even when OCR reads its labels a little differently.
- **Only real tax lines are added.** A third review found the first cut could
  add the cash change, a tip or a bag fee to the tax (a zero "CITY TAX 0.00"
  line borrowed the next figure), or add a fee that only mentions tax
  ("SHIPPING (NON-TAX)", "DONATION (TAX DEDUCTIBLE)", "BAG TAX"). Neither is
  summed now, and 17 new tests hold it.

---

## js r55 (2026-11-30), published 2026-11-30 (group `909f2a0a`)

Published at Tyler's yes.

The first of the accuracy plan Tyler approved on 2026-11-30 (D-114, D-115).

- **Check this.** When a receipt contradicts a figure, or one is missing, a
  line under its amounts says which and why: "Subtotal and tax make $132.23.
  The total reads $132.41." On the review screen and on a saved receipt, and
  correcting the figure clears it. It never says a receipt adds up: two
  independent reviews showed that claim could vouch for a wrong number (D-115).
  Over every parser version ever shipped it warned on 21 of 22 wrong totals and
  never on a correct receipt.
- **A cash sale no longer records the cash handed over.** Registers that print
  "CASH TEND" read $60.00 for a $55.87 sale. Found by the OCR bench on its
  first run.
- **The two receipt modules for build 8**, which nothing calls yet: one keeps
  where Vision found each piece of text, one asks Apple's on-device model. The
  developer screen says which of them a binary carries.

---

## js r54 (2026-11-29), published 2026-11-29 (group `a282d34f`)

Published at Tyler's yes.

The first two screens of the redesign Tyler chose: Ledger, with native
switches (D-113).

- **Settings, reorganised**: Plan, Your receipts, Lock, Appearance, Sales tax
  rates, Help, then Delete all receipts. Numbered sections, hairline rows,
  figures that line up, the iOS switch for Face ID.
- **Make an archive from Settings**, beside the date of the last one. It used
  to be on Summary only, while Settings said you needed one.
- **The saved receipt opens as a ledger page**: Close and Save at the top,
  the merchant as the heading, amounts on ruled lines, Refund as a switch,
  Delete at the bottom in red instead of beside Save.
- **Refunds print as -$28.88**, not $-28.88.

---

## js r53 (2026-11-29), published 2026-11-29 (group `123f6e94`)

Published at Tyler's yes.

- **A saved receipt's tax rate can be changed too** (D-112). Tyler looked for
  the rate on a saved receipt first, where it was not. It now sits under the
  money fields on the edit screen, the same line and editor as after a scan.
  The city is not stored on a receipt, so it is read back out of the saved OCR
  text, and a corrected rate still fixes that city's memory on Save.

---

## js r52 (2026-11-28), published 2026-11-28 (group `dfeb7687`)

Published at Tyler's yes, while nothing is in review.

- **Change a receipt's tax rate before saving it** (D-112). On the review
  screen, the "Tax rate" line now ends in Change. Type the rate the receipt
  prints, as a percent, and it is used for this receipt and replaces the rate
  remembered for its city. The screen says which before you save, so fixing
  one city no longer means Settings' "Forget learned sales-tax rates", which
  clears every city. Zero means no sales tax. A fraction typed as a percent
  (0.04712) or a missing decimal point (4712) is refused with an example.
- **Rates above 12% are accepted from a person but not remembered.** A few US
  towns really charge more (Gillham, Arkansas, 12.625%), and the 12% gate that
  keeps a misread out of a city's memory stays as it is.

---

## js r51 (2026-11-28), published 2026-11-28 (group `a74b7b56`)

Published at Tyler's go-ahead while nothing is in review, so he can try it
before build 8 embeds it (D-110). Carries r50, which therefore went live with it.

- **A failed purchase always says why** (D-110). App Review rejected build 7
  because the reviewer "was unable to make any purchase", and the fallback
  purchase screen answered every failed purchase, restore and empty store with
  silence. Each now gets a message in plain words, ending with the store's own
  error code, so a reviewer's screenshot tells us what happened. Cancelling the
  App Store sheet stays quiet, and a purchase waiting on Ask to Buy says so
  instead of calling itself a failure.
- **The developer wording is gone from the customer's screen.** An empty store
  used to say "Check the RevenueCat offering configuration".
- **Settings is reorganized, and its explanations fold away** (D-111). Each card
  keeps its buttons, its status and any warning in view, and the paragraphs
  behind them sit under "Details". Cards run from the account down to the one
  destructive control: Subscription, Keeping your receipts, Privacy, Appearance,
  What TaxTrail remembers, Help and about, Danger zone.

---

## js r50 (2026-11-13), built, NOT yet published

Held back from the `production` channel while build 7 is in App Review, so the
reviewer runs exactly the bundle that was submitted. Publish after approval and
before pressing Release.

- **A cash receipt reads its balance, not the cash tendered** (D-109). Tyler's
  Aberdeen Safeway receipt read $204.00 for a $143.85 bill. Cash minus change
  now proves the balance; card receipts never reach the rule.
- **A large basket finds its tax.** Safeway's totals sit after both item
  columns, and the column reader stopped at 25 amounts. A twenty-item receipt
  has forty ahead of its tax. $2.36 is found now.
- **"Total Savings Value 10%" is not a tax rate.** It was being reported as
  "printed on receipt". A fixture already in the corpus had been doing the same
  with 5% since July.
- **A derived tax rate is no longer remembered for the city.** Tax over subtotal
  understates wherever groceries go untaxed, so Aberdeen would have learned 1.67%
  against a real rate near 9.1%. Only printed rates are learned.
- **The corpus pins gate CI.** `test:score` existed and was never run there.

If the earlier Aberdeen scan was saved, Aberdeen is stored at 10%: Settings,
Forget learned sales-tax rates, clears it.

---

## Tooling (no OTA: screenshots only)

- **The screenshot builder targets 1179x2556.** App Store Connect organises
  screenshots by device class now and states the sizes each tab accepts, and it
  changed under this script: the 6.9-inch sizes it was written for (1290x2796,
  1320x2868, 1260x2736) are refused, and the iPhone tab asks for 1179x2556 or
  1206x2622. Six uploads failed at once on the old size.
- The composition is still laid out at 1290x2796, because every pixel value in
  it is tuned for that, and the whole stage is scaled to the output canvas.
  1179x2556 is within 0.02% of the design's aspect ratio, so the scale is a
  clean resize. Changing it next time is two constants.
- **Slide 1's headline rebalanced.** "It is read on your phone" wrapped to a
  third line and left "phone." dangling on its own. It reads "Photograph a
  receipt. / Your phone reads it." now, two lines of nearly equal width.
- **Slide 6 said "two categories" and the app has no such limit.** The only cap
  on a split is the receipt total, and that slide's own screenshot shows three
  rows. It reads "One receipt, / many categories." now. An App Store screenshot
  that understates the product is still a screenshot that disagrees with itself.
- **Caption line breaks are checked by a program now**
  (`node tools/screenshots/measure-lines.js`, D-106). It renders each built
  slide, reports words-per-line and fails on a last line holding one word.
  Three defects nobody could see in a PNG showed up immediately in its output.
- **Sub-lines use `text-wrap: balance`.** Widening the shared width fixed
  slide 1's break and created one on slides 4 and 6, because that width is a
  single constant for all six slides; balance asks for even lines instead.
- **Slide 3's headline read "29 categories, / mapped to real IRS / lines."**
  and had since the slide was written. A hard `<br>` defeats balance, so this
  one had to go in the copy: "real" is the word the line directly beneath it
  already proves by naming Schedule C, Schedule A, Form 8829 and 4562.
- The stale "6.9-inch" claim is corrected in all three places that carried it:
  `build.js`, `tools/screenshots/README.md` and `docs/APP_STORE_LISTING.md`.
  Each now says to read the size off the tab rather than off a guide, because
  reading it off a guide is what failed.

---

## js r49 (2026-11-06)

- **A misread tax rate can no longer be learned for a city** (D-105). The
  classifier stopped accepting a printed rate above 12% back in r40, but the
  function that writes it against a city still allowed anything up to 25%. A
  Costco receipt that scanned as "12% printed on receipt", where the paper says
  4.712%, would have been stored for Honolulu and reused on every later receipt
  there.
- **Settings can forget learned sales-tax rates.** D-095 and D-096 each fixed a
  source of a poisoned city rate and neither gave any way to undo one already
  stored. Deleting every receipt did not clear them either, because they live
  under their own key.

Forgetting changes no saved receipt: the next receipt in each city reads its
rate off the receipt again.

Unit tests 419 to 424.

---

## js r48 (2026-11-06)

- **Picking a category yourself no longer reads as "auto-categorized"**
  (D-104). Choosing from the list changed the category and left the parser's
  confidence behind, so the banner said `Auto-categorized as "Business Meals"
  (low confidence)` about a choice the user had made, on a receipt the parser
  had scored zero. It now reads `"Business Meals", the category you chose`.
- Like a remembered name, a chosen category records its source rather than a
  confidence level, so it can never be counted as a parser success in the
  diagnostics export.

Unit tests 411 to 419, including the Starbucks app receipt pinned as the real
zero case: no readable merchant, nothing that classifies, but the total, the
sales tax and the date all still correct.

---

## js r47 (2026-11-05)

Tyler asked whether a field should still report a confidence score once the
user has had to correct it. It should not, and fixing that found a second
defect (D-103).

- **A category that came from a saved merchant name now says so**, instead of
  borrowing the high/medium/low scale. That scale is a claim about the parser,
  and the parser produced nothing here. The stored value also feeds the
  diagnostics export, so recording it as a high-confidence success would have
  inflated the measured parser accuracy.
- **Forgetting a remembered name now gives back the category too.** It used to
  keep the category that name had produced, so the app read `Auto-categorized
  as "Business Meals" (high confidence)` using the name it had just been told
  was wrong. It restores the parser's own answer now.
- The review banner says `"Business Meals", from a merchant name you saved`
  rather than a confidence word.

Unit tests 409 to 411.

---

## js r46 (2026-11-05)

- **A confident category is no longer reported as "low confidence"** (D-102).
  When a remembered merchant name supplies the category, the confidence came
  from the earlier classification that had returned Uncategorized, so the app
  said `Auto-categorized as "Business Meals" (low confidence)` about a match
  that scored 27 and was high. Both now come from the same classification.
- A category the parser did find is still left alone, because it came from the
  receipt's own words rather than from the merchant name.

Unit tests 402 to 409.

---

## js r45 (2026-11-04)

- **A coffee is no longer a vehicle expense** (D-101). A Starbucks app receipt
  headed "Mobile order" was filed under Car & Truck / Fuel, because the
  category keywords were matched as plain substrings and "mobil" is inside
  "mobile". Keywords now have to be whole words.
- The same bug read **"Marco's Pizza"** as fuel via `arco`, **"ENTIRE ORDER 10%
  OFF"** via `tire`, and **"T-Mobile"** via `mobil`. All three are fixed.
- A trailing plural or possessive still counts, so **"TIRES"** and
  **"DOMINO'S"** match as they always did, and every fuel brand in the list is
  pinned as still matching.
- A receipt whose header says only "Mobile order" now comes back
  **Uncategorized**, which is the honest answer and also the one that lets a
  remembered merchant name fix the category on the next scan.

Known and left alone: "NESTLE TOLL HOUSE" still reads as a toll. That word is
genuinely there, so it waits for a real receipt rather than a special case.

Unit tests 376 to 402.

---

## js r44 (2026-10-28)

Follow-up to r43, from Tyler seeing it on the phone. Dates and the pinned
footer both confirmed working (D-100).

- **The merchant name and the ✕ are pinned too.** On a long receipt they
  scrolled off, so which receipt you were editing and the way out of it left
  the screen together. The form scrolls between two fixed bars now.
- **"Report a problem" is right-justified**, so the two links sit at the edges
  of their row instead of bunched at the left.

---

## js r43 (2026-10-28)

Three defects in the receipt edit screen, all reported from the phone. They
looked like three annoyances and one of them was deleting receipts from a tax
year (D-100).

- **The date field stored whatever order you typed.** `7-25-2026` was saved
  exactly that way, and since every consumer assumes ISO, that receipt was in
  **no per-year export**, matched no year filter, and sorted above everything.
  None of it showed a symptom. The field normalizes now: year-first, US
  month-day-year, a two-digit year, eight bare digits, and `-`, `/`, `.` or a
  space between the parts all store as ISO.
- **A date that cannot be read is refused rather than guessed.** `13/25/2026`
  and `2/29/2027` are not dates in any order. The field is marked and the save
  is blocked, instead of storing something plausible and wrong.
- **Receipts already saved with a bad date are repaired on launch** (migration
  3). Anything still unreadable is left as typed rather than blanked, and
  flagged in the edit screen.
- **The total now keeps two digits of cents when you tap away.** It always
  stored them correctly; `String(13.6)` is "13.6", so the field redrew without
  the last digit and read as though it had refused it.
- **Delete and Save Changes no longer scroll off the bottom.** They are pinned
  below the form, so they stay put on a receipt with splits and a long note too.
- **The two links above them are one row**, shortened to "COPY RAW TEXT" and
  "REPORT A PROBLEM".
- The date keyboard is digits-and-punctuation now, instead of the alphabetic
  one that put every date behind a keyboard switch.

Unit tests 331 to 376.

---

## Unreleased (no OTA needed: docs, copy and CI only)

- **The App Store listing said 28 tax categories. It is 29** (D-099). The number
  was corrected once before, on the recorded ground that "Uncategorized" is the
  absence of a category; a category was added afterwards and the corrected
  number went stale by that same rule. Fixed in the listing copy and in the
  screenshot caption.
- **`npm run test:cats` derives the count from the code** and fails CI on any
  stale `<n> categories` claim in `docs/APP_STORE_LISTING.md` or
  `tools/screenshots/slots.json`, so adding a category now fails until the copy
  carries it. It also fails if it finds no count at all.
- Recorded, not changed: 27 of the 29 name a specific IRS line, part or form.
  The other two are "General Merchandise" (whose label says "Review") and
  "Personal (non-deductible)". Flagged for Tyler as a pitch call.

No app code changed, so `JS_REVISION` stays at 42.

---

## js r42 (2026-10-20)

Parser fixes for the last seven reds in the real corpus. All of them are
reading defects rather than money defects; the money ones were r40 (D-098).

- **A hyphenated date is a date.** Clover prints `05-Oct-2026` and it is the
  only date on a Mamaya slip, so that receipt reached the export with no date
  at all. The month-name reader takes a space, a hyphen or a slash now.
- **"January 5, 2026" and "Sept 5, 2026" read correctly**, and "REG 5 JUNIOR
  2026" no longer dates a receipt 5 June. That defect is recorded as fixed and
  was, in one of three branches; the two that read spelled-out months still
  swallowed the rest of the word, and those are the ones reached when no
  numeric date parsed.
- **A branch city is dropped from the merchant.** "Coin Op - Sacramento" files
  as Coin Op, "Tom's Watch Bar - SACRAMENTO" as Tom's Watch Bar. A hyphen
  inside a name has no spaces around it, so Coin-Op and T-Mobile are untouched.
- **A logo that sets the name over two lines no longer wins.** `TOM'S` /
  `WATCH BAR` had been filing receipts under "Watch Bar" even with the whole
  name printed intact on the line below it.
- **An OCR-damaged award banner is recognised as damage.** A bracket between
  two letters is not a name, which reads `STAR-A)VERTISER HAWAII'S BEST 2920`
  as the banner it is and gives the Hele receipt its own name back.
- **A lower-case logo is title-cased**, so Mamaya is not filed as "mamaya".
  Internal capitals are left as printed.
- **A totals block that never prints the word "Total" is read.** The airport
  Starbucks labels its block `Subtotal / Other / Tax / Payment / Change Due`
  and had been recording no subtotal and no sales tax at all. A tender row
  stands in where no total label exists, and the arithmetic still has to close,
  so a cash tender larger than the bill is refused rather than reported.
- **A fee or tip row above the tax is found too.** The rescue added in r40
  looked only below the tax, which is where Coin Op puts its tip; Starbucks
  books its charged tip one row above.

**Corpus: 39 receipts at zero expectation mismatches**, the first time since
real receipts started arriving. Unit tests 297 to 331, with every rule pinned
against the shape that would break it.

---

## js r41 (2026-10-19)

- **A new `KEEPING YOUR RECEIPTS` panel in Settings** says plainly what survives
  losing the phone: that iOS already includes the app's data in iCloud Backup if
  you have it on, that deleting the app deletes everything, and that an archive
  is the copy you control (D-097).
- **One factual line, in Settings and next to the archive button:** how many
  receipts no archive holds. It never claims anything is "backed up", because
  iOS does not tell us where the share sheet put a file or whether you cancelled.
- Counted by timestamp rather than set size, so deleting one receipt and adding
  another is still caught.
- A ranged archive does not count as a backup. It is one year's substantiation.
- 13 new unit tests, including one that enforces the copy never promises a backup.

## js r40 (2026-10-08)

- **An $11.00 tip no longer falls off a business meal.** A card slip that prints
  "Amount / + Tip: / = Total:" as a column had its tip ignored entirely (D-096).
- **A Costco subtotal is no longer recorded as the whole purchase.** $126.41 for
  a $132.23 receipt, because the column's own total line scanned one digit wrong.
- **A restaurant tip is no longer reported as sales tax.** Subtotal/Tax/Tip/Total
  was off by a row, so the tip became the tax on both Coin Op receipts.
- **A service fee and a suggested-tip percentage are no longer learned as a
  city's sales-tax rate.** One bar receipt had taught the app that Sacramento
  charges 4%, and one pizza slip that it charges 2%, for every later receipt
  there. The arithmetic the receipt proves now overrules a scanned percentage.
- **A restaurant tip was being recorded as sales tax on a fourth receipt too.**
  Mamaya charged $0.72 of GET and the app stored $2.29, the tip. A line that is
  only a percentage was being counted as a row, which shifted every alignment.
- **A gratuity percentage can no longer become a city's sales-tax rate.** The
  plausibility bound was 25%, which let an "18%" line through. The US ceiling is
  about 11.5% combined, so it is 12% now.
- Twenty-two new unit tests. Five of them pin regressions the adversarial review
  found before this merged: a three-item check whose item prices sum to the
  subtotal, a card surcharge slip the OCR repair would have deleted $2.00 from,
  and a Honolulu receipt whose correct printed rate the first version of the rate
  veto threw away in favour of a 14.3% rate read off a tip.

## js r39 (2026-09-14)

- **Reverts an r38 change that lost the merchant name on real stores.** Widening
  the award-banner filter to "best" plus any four digits also matched
  "Nature's Best 1234", "America's Best 4412" and every other "<X>'s Best" with a
  store number. America's Best is a national chain. The one Hawaii receipt it was
  meant to fix is a known failure again, and pinned as one (D-094).
- Corpus corrected from a claimed 37 receipts to **31 distinct** ones: six files
  were byte-identical copies under different names, three of them added in r38.
- **`npm run test:corpus`** is new and gating: no duplicate fixture, no fixture
  without an expectation, no orphan expectation. It found two fixtures that had
  been scored for weeks with nothing asserted about them.
- The r38 savings-block fix is unchanged. It was reviewed against pay-at-pump
  fuel receipts, where the loyalty discount sits directly above the total, and
  holds on all of them. Those cases are pinned now.

## js r38 (2026-09-14)

- **A receipt's coupon savings could be read as its total.** Safeway prints
  "YOUR SAVINGS / Member Savings / Total" in the same column shape as a real
  total, and $0.50 of savings outranked the $48.42 actually charged. The sales
  tax went with it (D-093).
- **An award banner could become the merchant name.** OCR read "HAWAII'S BEST
  2020" as "BEST 2920", which slipped past the year gate in the banner filter.
- Corpus grown 30 to **37 real receipts**, including four rescans of slips
  already covered. Both defects above were pinned as failures before being fixed.
- Eight new unit tests, four of them guarding the new rules against firing on
  ordinary receipts.

## js r37 (2026-09-14)

- **A wrong remembered merchant name can be undone.** When a name comes from
  memory the merchant field offers *"Not this store? Use the scanned name ..."*,
  which forgets it and falls back to the receipt. Before this, one bad name made
  a store permanently unreadable (D-092).
- **Correcting a name now replaces the old one** instead of storing both against
  the same receipt, where the wrong one could win again.
- **Multi-page scans ask what they are.** Apple's scanner keeps the camera open
  and cannot be capped to one page, so the app asks rather than silently fusing
  two receipts into one purchase.
- **Refunds can be entered by hand.** A "Refund" checkbox on the capture form and
  the receipt editor, because iOS gives a decimal-pad no minus key. It carries
  the sales tax back out too, and saving one offers to link it to the original
  purchase.
- A refund's sales tax is no longer silently dropped on save.
- The keyboard no longer covers the notes field.
- TOTAL and SALES TAX sit level again; the wrapped label used to push one down.
- Merchant-memory rules moved to `src/lib/merchantMemory.js` and gained 11 tests.

## iOS app

### js r36 — v1.0.0 (build 7) — 2026-09-14

**The app learned every guess, so the parser could never correct itself**
(D-091). Tyler rescanned a gas station after the merchant fix shipped and got
the old wrong name back; the parser was right this time and never got asked. A
learned name wins over the parser by design, and the app learned on every save
whether or not the name had been touched, so a guess was cached as a correction
and a store scanned once with a bad guess could never be read correctly again.
It now learns only what the user changed. That also stops the app announcing
"I'll remember this store as ..." when nothing was typed, which Tyler had
reported separately and which was the same bug seen from the front.

**Duplicate detection.** Merchant, date and total together. Two pairs in his 24
receipts were the same slip scanned twice with no warning. It asks rather than
refuses: two identical purchases in a day are possible.

**Saving stays on Capture** instead of jumping to Receipts. The receipt just
saved is already in the Recent list, and someone working through a pile wants
the scan button.

### js r35 — v1.0.0 (build 7) — 2026-09-13

**Sales tax was missed on two thirds of real receipts, and it was one bug**
(D-087). Tyler scanned 24 real receipts and sent the diagnostics. Run back
through the parser, sales tax was wrong or missing on **12 of 18**, and the
total on 3. After this: 1 and 1, and that one receipt was photographed upside
down so its OCR contains none of the figures.

Apple Vision reads a two-column layout by emitting every label first and every
value after, so the amount beside a TAX label is an item price. The parser
scanned ahead for the first plausible number, which is exactly the wrong answer,
because every amount is plausible. It now finds the three values satisfying
`subtotal + tax = total`, which a line item does not satisfy by accident, and
where a receipt prints no subtotal at all it anchors on the grand total and
takes the value before it. Both prove themselves rather than guessing, and
neither needs the total to be right first, so the block **corrects** the total
too: Costco had been reading $12.99 for a $172.37 receipt.

**The merchant name is chosen by score rather than by being first** (D-089).
Four receipts named the wrong thing: an award banner, Tyler's own handwriting,
"Mitco" for Costco, and "Food," for Food Lion. Every viable header line is a
candidate now, and the strongest signal turns out to be that **a name the
receipt prints twice is the store**: real merchants appear in the header and
again in the footer address, while handwriting and banners appear once.

Preferring longer names then made the address block competitive, and four rules
that were almost right had to be finished: `ADDRESSY` wanted "Dr." with the
period, the city outscored the store by the same printed-twice signal, Hele
breaks its address across three lines so `extractCity` could not see it, and
`ADDRESSY` treats any five-digit run as a ZIP, so "HELE 61176" was classified as
an address and never became a candidate at all.

**Two date bugs.** Ross was dated 2009 because the MM-DD-YY pattern matched
inside `Tender Detail #:1-01-5-09-001360`; a date bounded by another digit is
part of a reference number. And `8SEP2026` parses now, the compact form Safeway
and Food Lion print in the footer, often the only unambiguous date on the slip.

**The corpus tripled**, nine receipts to thirty, all real, and now at **zero
expectation mismatches**.

**A review before merge found thirteen defects in the above** (D-090), and it is
worth recording that the corpus and the synthetic generator both reported the
work as clean while it carried them. A tip was being reported as sales tax,
because `total + tip = amount paid` is as true as `subtotal + tax = total` and a
restaurant slip prints both; the rate was then learned as that city's. A stray
positive figure on a refund slip beat the labelled credit, turning a $130 return
into $1.05. `sanitizeMoneyText` stripped the minus, so the first keystroke in a
refund's total field turned a credit into an expense. The rest were new rules
cut slightly too wide: bare road words threw away Lane Bryant, an unanchored
`award` threw away Seaward Marine, a point per word let a slogan beat the store,
and a policy-expiry date beat the transaction date on every Home Depot slip. Three expectations
record what is right rather than what was saved: the two AutoZone refunds are
pinned negative, and Ross is pinned to the date printed on it.

### build 7 — v1.0.0 — 2026-09-06 · built and submitted to TestFlight the same day

**Native build. The last thing blocking App Store submission on its own.**

`expo-location` is out of `app.json` and out of `package.json` (D-085). The app
had been asking for a person's location since build 4 for a GPS mileage log that
does not exist and is now ruled out. D-069 kept the module compiled in on
purpose, so mileage could ship over the air with no build; that bet did not come
in, and an unexplained permission is the most expensive kind of dead code in an
app whose differentiator is its privacy label.

That closes D-066 completely. `BASELINE` in `check-permissions.js` is empty:
every permission the app requests has code behind it, and a new one fails CI
outright rather than being weighed.

**A publish guard came with it.** `APP_BUILD` is a JavaScript constant, so an
OTA pushes it to every live binary. Between bumping it to 7 and build 7 reaching
phones, publishing this tree would make every build-6 phone report "build 7",
which is the misdirection that cost four days in D-070.
`npm run test:publishable` compares `APP_BUILD` against the newest row in
`LIVE_BUILDS` and refuses. It runs from the `update` step in `eas.yml`, not from
CI, because preparing a build in the repository is correct and publishing it
early is not. Adding build 7 to `LIVE_BUILDS` after submission clears it.

Carries js r34. EAS build `853275f8`, from `88a5061`, five minutes end to end.
Added to `LIVE_BUILDS` on submission, which is what cleared the publish
guard: OTA updates work again.

### js r34 — v1.0.0 (build 6) — 2026-09-05 · published 2026-09-06, group `a7f13686`

**The ON-DEVICE badge is tappable** (D-084). It was a green dot and one word in
the header of every screen, asserting the whole product thesis and offering no
way to ask what it means. Tapping it now gives the claim in full: what happens
on the device, that there is no account and no ads or trackers, and that the
only way anything leaves is an export the user performs themselves.

**And that is what made the capture screen fit.** Tyler reported r33 as fitting
an iPhone 14 "but barely", with the privacy card's bottom edge under the tab
bar. Its second sentence, "No account, no ads, no tracking", was what wrapped it
to two lines; it moved into the badge popup, taking 21 points of line height
with it, plus 3 more from the card's margin and padding. The first sentence
stays on the screen, because a first-run user reads that and may never tap a
badge, and it is styled as the statement it is rather than as a footnote.

### js r33 — v1.0.0 (build 6) — 2026-09-04 · published 2026-09-05, group `27cf5272`

Tyler's third pass, on two things at once: the text is still too small, and
light mode is washed out.

**The type scale goes up again** (D-082), to a different bar than last time:
"easy to see and read for someone without young eyes". Nothing on screen is
under 13pt now, and `body` 16 / `lg` 17 put the app's reading sizes at iOS's own
default rather than below it.

| | r31 | r32 | r33 |
|---|---|---|---|
| `xs` overlines, tab labels, badges | 10, 10.5, 11 | 12 | 13 |
| `sm` notes, hints, list metadata | 11.5, 12 | 13 | 14 |
| `md` secondary body | 12.5, 13 | 14 | 15 |
| `body` rows, controls, form labels | 13.5, 14 | 15 | 16 |
| `lg` primary buttons, picker rows | 16 | 16 | 17 |

Headings moved with it, since "across the board" included them: the brand mark
20 -> 22, the capture hero and the Summary totals 22 -> 24, sheet titles 19/20,
the paywall and lock screen 28. The crash screen's hand-kept sizes went up in
step. The capture hero's padding drops 56 -> 40 to pay for the roughly 20 points
the raise costs that page, which has to fit an iPhone 14 without scrolling.

**Light mode is rebuilt around its surfaces** (D-083). `card` `#ffffff` on `bg`
`#f6f7f9` measured **1.07:1**, a card visible only because of a 10% hairline,
which is what "washed out" was describing. The ground drops to `#e9edf5`, the
inset surface to `#eaeef7`, and the hairline to 14%.

**And the accent comes back into it.** Dark mode gets brand presence for free,
because `card2` and `accentSoft` both read as blue against near-black; in light
both were near-white and the accent survived in about four places. `accentSoft`
doubles to 0.16 and `accentLine` to 0.45, so chips and selected states are blue
again; each export format gets its own accent icon; the photo-library button's
icon turns accent; and the ON-DEVICE badge is filled rather than an empty
outline. `muted2` darkens a third time, to `#5e6879`, to hold AA on the deeper
ground. Dark mode is untouched.

**The check that would have caught it now exists.** Every row in
`check-contrast.js` measured text against a ground; nothing measured ground
against ground, so 1.07:1 between the app's two most-used surfaces passed
everything and shipped. `SURFACES` measures it, the old light palette fails it,
and the floors are set where the dark palette actually sits.

### js r32 — v1.0.0 (build 6) — 2026-09-03

Tyler's second pass on r31: the small text is hard to read.

**A type scale** (D-080). The app had nine distinct sizes below 15pt, most of
them an accident rather than a decision, so "make the small text bigger" meant
editing 58 sizes across 10 files. The palette carries `T.fs` now, with `T.lh`
for leading beside it, and every step went up:

| | was | now |
|---|---|---|
| `xs` overlines, tab labels, badges | 10, 10.5, 11 | 12 |
| `sm` notes, hints, list metadata | 11.5, 12 | 13 |
| `md` secondary body | 12.5, 13 | 14 |
| `body` rows, controls, form labels | 13.5, 14 | 15 |

Line heights moved with the sizes and into the scale with them; headings and
amounts are untouched. `npm run test:type` fails on a literal `fontSize` below
17pt, so the residue cannot grow back. The capture screen's privacy card gives
back six points, which does not cover the dozen-odd the bigger text costs: that
page has to keep fitting an iPhone 14, and whether it does is for Tyler to say.

**Light mode's hint text was below AA** and is fixed in the same pass: `muted2`
measured 3.3:1 at 12 and 13 points, where the bar is 4.5. The light greys darken
(`muted` 5.5 -> 7.0, `muted2` 3.3 -> 4.8), the contrast check stops holding hint
text to the large-text tier, and it now measures the gaps BETWEEN the text tiers
too, and their direction: a symmetric ratio cannot tell a healthy gap from an
inverted hierarchy.

**One regression caught in review before it shipped.** Darkening the light greys
took the full-screen zoom hint from 5.96:1 to 4.07:1, because it sits on a
hardcoded black backdrop rather than a palette ground, so no pairing in the
check could see it. It takes a fixed grey now, and the check carries that
pairing.

**Brighter greys, second pass** (D-080): `muted` 7.9:1 -> 10.1:1 and `muted2`
5.1:1 -> 7.6:1 against the app background. The hierarchy still reads: 16.5,
10.1, 7.6.

**The appearance switch works on build 6** (D-081): tapping Light turns the app
light, over the air, on a binary whose plist still pins dark. **The window
override itself is still unverified**, and this entry first claimed otherwise:
the palette swap is pure JS and would look identical either way. The test is a
system alert while Light is selected. "System" is still dark until build 7.

### js r31 — v1.0.0 (build 6) — 2026-09-02

**A Face ID app lock, on by default** (D-079). `expo-local-authentication` has
been compiled into every build since build 3 with a purpose string describing a
feature that did not exist. This is the feature.

- Off is one tap away in Settings, under PRIVACY
- **Never locks a phone that cannot unlock**: availability is "a biometric or a
  passcode is enrolled", and the passcode fallback stays enabled. A privacy
  feature that shuts the owner out of their own receipts is not one
- 60-second grace period, so a trip to the share sheet or the camera does not
  demand a scan on the way back
- Nothing of the app renders while locked, or before the preference is read,
  and the app switcher's snapshot is covered: iOS photographs the screen when
  the app resigns active, and that photograph is visible without unlocking
- Rules in `src/lib/appLock.js`, pure and unit-tested, 7 new cases

**Appearance: System, Light or Dark** (D-077), in Settings. **System is dark
until the next native build**, because `app.json` pinned `userInterfaceStyle` to
dark and that is a plist fact no OTA can change; the value is now `automatic`,
ready for build 7, and the Settings copy says so until then. Light and Dark are
window-level overrides and are *expected* to work on build 6, which is reasoning
rather than a device observation. `Appearance.setColorScheme()` moves the system
surfaces too, so a light-mode app does not raise black alert dialogs.

**Brighter greys in dark mode** (D-078), Tyler reads in low light: `muted`
6.5:1 -> 7.9:1, `muted2` 3.3:1 -> 5.1:1 against the app background. One of the
five ratios baselined below the WCAG target now clears it outright and comes off
the baseline. Four remain.

**The developer unlock says nothing before it fires.** It used to count down
from the fourth tap, which tells someone who tapped the version stamp by
accident that there is something here to find.

### js r30 — v1.0.0 (build 6) — 2026-09-02

**Live on `production` since 2026-09-02** (group `859ae2fc`), runtime version
1.0.0. Published, not yet observed on a device (D-062 rule 2).

**Receipt photographs are back.** They were never gone: iOS relocated the app's
Data container between build 5 and build 6, and every row held an absolute path
under the old container UUID, so the Receipts tab was looking for the images at
last week's address (D-075).

- Paths are stored relative (`receipts/x.jpg`) and resolved against
  `documentDirectory` at the moment of use
- **Existing receipts render again on the first launch of r30.** `resolveImage()`
  repairs a stale path in place, so nothing has to migrate first. The row
  rewrite is deliberately held back: build 6 embeds r28, which cannot read the
  new form, and an OTA can break an older bundle through the database as easily
  as through an import
- `deleteReceiptFiles` and the feedback attachments resolve too. Deleting a
  stale path would have left the real photograph on the device while reporting
  it deleted; the feedback composer would have sent scan reports with no
  pictures while saying it attached them
- `src/lib/paths.js` is pure and unit-tested, 12 new cases. A path outside the
  receipts directory is refused rather than relocated
- `npm run test:paths` fails on a stored path handed straight to `<Image>` or
  FileSystem. Both forms are `string`, so TypeScript cannot see it

**No em or en dashes in user-facing text** (D-076), Tyler's rule. Sentences take
a full stop or a comma; a label and its value take `·`. Every user-facing
sentence in the app was swept, along with the copy blocks in
`docs/APP_STORE_LISTING.md`, which are pasted verbatim into App Store Connect. The IRS Schedule C line labels keep theirs, structurally:
they are a data table and they flow into every export. `npm run test:prose`
enforces it in CI, including the iOS permission prompts in `app.json`, which are
read aloud by the system permission alert. A list item keeps its dash, which is
the case the rule allows.

Capture screen:

- The privacy line at the bottom is two lines now, not three, so the page fits
  an iPhone 14 without scrolling. It says what the hero does not: no account,
  no ads, no tracking

### js r29 — v1.0.0 (build 6) — 2026-09-02

**Live on `production` since 2026-09-02** (group `d2679345`), runtime version
1.0.0, so every live binary receives it. **Not yet observed on a device** —
D-062 rule 2 — until the Summary footer reads `js r29`.

Capture screen, from Tyler's notes on build 6:

- **Recent list is 3 rows**, not 4 (`RECENT_ROWS` in `CaptureScreen.tsx`). This
  screen is for scanning; the Receipts tab is where a list belongs
- **"Choose from photo library" is a button now.** As plain text under a big
  dashed rectangle it did not read as tappable. Filled inset, hairline border,
  photo icon, pressed state — obviously pressable, still clearly secondary to
  the hero

Startup net (D-074) — now permanent, so rewritten for someone who is not Tyler:

- **Non-fatal errors no longer take over the screen.** The `ErrorUtils` handler
  raised the full-screen report for soft exceptions too, so any library
  reporting one could replace a healthy app — and lose an unsaved scan sitting
  in the review form. Fatals only
- Plain headline, the support address inline, and the stack trace behind **Show
  technical details**; `when` and the version stay visible, because a
  screenshot without them is the report that cost four days
- The stamp carries **no build number**: `APP_BUILD` is a JS constant that an
  OTA pushes to every binary, so it would have told a build-5 phone it was
  build 6. Read through a guarded require, like everything else in that file
- Follows the system light/dark setting, with its own two palettes — the theme
  module is app code, and app code is what just failed. `npm run test:contrast`
  reads that literal now, so its ratios are checked rather than asserted
- **"Check for an update" button.** Rendering a fatal instead of re-throwing
  gives up expo-updates' automatic rollback, so the recovery is offered as a tap
  — check, fetch, restart — rather than quietly lost (D-074)

Guards:

- Build 6 added to `LIVE_BUILDS` — observed to launch on device
- `check-ota-safety.js` had three holes. It scanned `index.ts`, renamed to
  `index.tsx` in D-071, so **the entry point was the file it skipped** — it
  walks the project and names its exclusions now. `PURE_JS` claimed `expo` and
  `@expo/vector-icons` ship no native code, which would have waved through the
  exact import that caused D-072 — both are listed per build instead, verified
  against each build's own `package.json`. And `export … from 'pkg'` was
  invisible to it
- The scanner is regex-free of the two ways that widening goes wrong: it cannot
  wander across lines (an `export type` above an import used to **swallow that
  import**) and it cannot read a comment as an import. Four probe cases run
  against the real script

Capture flow:

- **One scan at a time.** `startScan` awaits the Pro check, the paywall and the
  picker before `busy` hides the controls, so the newly prominent upload button
  could be double-tapped into two pickers or two paywalls

### v1.0.0 (build 6) — 2026-09-02

**The first binary that launches on its own.** Confirmed on Tyler's device: the
footer reads `js r28` and the icons are real Ionicons, so the `overrides` pin
did what D-072 said it would — autolinking compiles expo-font at the SDK 55
major, `ExpoFontLoader` registers, and `@expo/vector-icons` imports cleanly.

Builds 4 and 5 only became usable after fetching an OTA, which a fresh install
never got far enough to do. Build 6's **embedded** bundle (js r28) runs, so this
is the first submittable binary.

- Built from `4676b73` after the first attempt died on a CocoaPods CDN 400
  (D-073) — infrastructure, not the diff
- No module changes from build 5; the only difference is the lockfile pin

### v1.0.0 (build 5) — 2026-08-31

**The build that makes the app launch again.** Build 4's embedded bundle was
js r22, which aborts on evaluation, and an OTA cannot rescue a binary that
never gets far enough to apply one (D-067). Build 5 embeds js r26.

- `expo-camera` removed — its camera permission was already earned by
  expo-image-picker and the document scanner, so it bought nothing (D-069)
- `expo-local-authentication` and `expo-location` deliberately kept, so a Face
  ID app lock and GPS mileage can ship over the air later with no build

**Built and submitted to TestFlight 2026-08-31** — EAS build `eb6ad3c5`, real
`.ipa`, uploaded and accepted by App Store Connect. **Not yet observed to
launch**, so this is *built*, not shipped (D-062 rule 2), and build 5 is
deliberately absent from `LIVE_BUILDS` until a device has run it.

### js r28 — v1.0.0 (build 5) — 2026-08-31

**Confirmed running on device 2026-08-31.** The first JS revision since r21 that
a phone has actually executed — r22 through r27 were all published without one.
Build 5 is now in `LIVE_BUILDS` (D-062 rule 2).

Two things this does NOT mean:

- **Build 5 is not submittable.** Its embedded bundle is js r26, which still
  carries the unguarded Ionicons import and still dies on `ExpoFontLoader`. It
  only runs because it fetched r28 afterwards, so a *fresh* install still
  crashes on first launch.
- **The binary is not fixed.** It still links expo-font 57.0.1. r28 works
  around that; the `overrides` pin needs build 6.

**The launch crash, found and worked around.** r27's diagnostic reported it on
the first launch: `Cannot find native module 'ExpoFontLoader'` (D-072).

- `@expo/vector-icons` pulls in `expo-font`, and npm hoisted **57.0.1** to the
  top level while `expo` pins 55.0.8 nested. Autolinking compiles the hoisted
  copy, so builds 4 and 5 carried expo-font 57's native code built against
  expo-modules-core 55. It never registered, and the throw happened during
  module evaluation — before any screen could render
- **Icons now degrade instead of crashing.** `Icon.tsx` reaches Ionicons through
  a guarded require and falls back to text glyphs. Self-healing: real icons
  return by themselves once a binary has a working font module, with nothing to
  revert
- `overrides` pins expo-font to 55.0.8 — the real fix, and it **needs build 6**
- `check-expo-pins.js` now fails on any autolinked native package installed at
  two versions, and its allowance list is empty. That list is what hid this:
  it claimed the SDK linked the nested copy, which is backwards

### js r27 — v1.0.0 (build 5) — 2026-08-31 — DIAGNOSTIC

**Not a feature release.** Build 5 crashes on launch exactly as build 4 did, so
D-062 and D-067 are both wrong (D-070). The crash log proves a JavaScript error
was thrown and that expo-updates aborted the process — which destroys the error
text. Nobody has ever read it.

r27 is r26 plus a net that renders the error instead: a try/catch around the
App require, an error boundary, and an `ErrorUtils` global handler for the async
case the evidence actually points at. It comes out as soon as the fault is
known (D-071).

### js r26 — v1.0.0 (build 5) — 2026-08-31

**Live on `production` since 2026-08-31** (group `4c48a54a`), published after
build 5 was built rather than before, so the channel head and the binary's own
embedded bundle are the same JS. Publishing it earlier would have helped
nobody: build 4 cannot launch far enough to apply an update (D-067).

- **Capture screen rebuilt to Tyler's pick** — concept A with concept C's
  recent list (D-069). One big dashed tap target and no second "Scan Receipt"
  button, a free-tier scan meter, and a compressed Recent list under the photo
  library link. Tapping a recent row opens that receipt
- **Moving trucks now file to Schedule C line 20a** (D-068). U-Haul, Penske,
  Ryder and Budget Truck were not "landing in Travel" as the roadmap assumed —
  they were landing on **Insurance** and **Office Supplies**, on the words
  "coverage" and "box". Every brand keyword is scoped to the rental arm,
  because U-Haul self-storage is line 20b and Penske Automotive is a car
  dealership
- The scan meter is free-tier only and its bar fills as the month is spent, so
  the exhausted state has a bar to colour; `exhausted` delegates to the same
  function the paywall uses rather than restating the boundary
- Recents sort by scan time, not by the user-editable receipt date

### js r25 — v1.0.0 (build 4) — 2026-08-30

**Live on `production` since 2026-08-30**, verified at the head of the branch
rather than assumed from a green workflow. It reaches installs that already
exist; a *fresh* install still runs build 4's embedded r22 and crashes until
build 5 (D-067).

- **Costco receipts now name Costco** (D-065), which r24 recorded as
  deliberately unresolved. That call was right about the evidence available at
  the time and wrong about where to look: a Costco receipt prints the warehouse
  location ("Hawaii Kai #120"), never the word Costco, so there is no name for
  OCR to recover and no domain to fall back on. Both corpus dumps were landing
  in the receipt list as "Bw Yai Grup" and "Howat Kai 1"
- The merchant now comes from the receipt's own vocabulary when nothing else
  yields one — `whse:`/`Trm:` fields, "TOTAL NUMBER OF ITEMS SOLD", "INSTANT
  SAVINGS" — and **two** of them must match. One is not enough, and the corpus
  proves it: Safeway prints "TOTAL NUMBER OF ITEMS SOLD" as well, so a
  single-marker threshold would have renamed every Safeway receipt Costco.
  That guard is now a test
- Naming the merchant also settles the category, because "costco" was already a
  General Merchandise keyword. The real corpus goes from 4 clean receipts of 9
  to 6. The three still flagged are Bass Pro and Cabela's, whose merchants read
  correctly and whose category is genuinely the user's call

### js r24 — v1.0.0 (build 4) — 2026-08-30

- **Merchants are read from the shop's own domain** when the header does not
  yield one (D-063). Scoring the real corpus showed the merchant, not the
  categorizer, was the broken field: Cabela's parsed as "All Ammo And Firearm
  Sales Are Final", Target as its street address and phone number, Safeway as
  "Safeway €).". That string is what a CPA reads on the export, and what
  merchant memory keys off
- The **earliest** marker wins, so the second receipt appended to the Target
  scan cannot rename it Cabela's
- Costco is deliberately still unresolved — OCR mangles the name and the domain
  appears nowhere, so there is nothing to match. Correct it once and merchant
  memory recognizes the store thereafter

### js r23 — v1.0.0 (build 4) — 2026-08-30

**Fixes the build 4 launch crash.** Shipped over the air; no new build.

- **Build 4 crashed on every launch** on its embedded r22 bundle (D-062).
  `GestureHandlerRootView` was imported at module scope to pre-wire
  swipe-to-delete, and that import drags Reanimated's whole runtime in.
  Removing it takes the bundle from 1178 modules to 752
- **`expo-mail-composer` moved behind a guarded require.** It was statically
  imported, which would have crashed build 3 — the only working fallback — the
  moment an update reached it
- **Swipe-to-delete held back** until a build has been observed to launch with
  gesture-handler in it
- New `npm run test:ota` fails CI on any static import of a native module a
  live binary was not compiled with

Everything below shipped in the same update — the overnight feature work, minus
swipe-to-delete.

- **Settings tab** (D-058). Subscription, restore-from-archive, about, developer
  options and a danger zone. Manage Subscription moved out of the EXPORT card,
  where it sat between "Full JSON backup" and a note about QuickBooks date
  formats and could not be found
- **Restore Purchases** — there was none outside the fallback paywall, which
  only appears when RevenueCat's remote template fails to load. Apple requires
  one (Guideline 3.1.1)
- **Delete all data**, behind two confirmations, removing the receipt
  photographs as well as the rows
- **Export date ranges** (D-056): All / This year / any year with receipts.
  Filenames now carry both the coverage and the export date —
  `taxtrail-2025-exported-2026-08-30.csv`. Exporting twice no longer produces
  two files with the same name
- **An info control on every export format**, explaining what it is for and
  which one to send an accountant
- **`edited` in parser diagnostics** (D-057), derived from a frozen snapshot of
  the classifier's output. A correction now exports as `parserSaid` next to
  `stored`, which is a labelled fixture rather than an anecdote
- Developer-only exports (JSON backup, parser diagnostics) moved behind seven
  taps on the version stamp
- ~~Swipe a receipt left to delete it~~ (D-060) — **written but held back.** It
  needs gesture-handler, which is what crashed build 4; it ships with build 5,
  once a binary has been observed to launch with that module in it
- **Send feedback** (D-059), from Settings or from a specific receipt. Attaches
  only what you tick, and sends through the Mail app so you see your own
  address and every attachment before it goes. Checked against Apple's
  optional-disclosure criteria: this is what keeps the **Data Not Collected**
  label true, and an in-app upload would not have
- **Fixed: a custom export range would have crashed the XLSX export.** SheetJS
  throws on a worksheet name over 31 characters and `Summary <range>` exceeded it
- **Fixed: year filtering by `Date` put New Year's Day in the previous year** for
  every US timezone. Ranges compare ISO strings; the suite runs under four
  timezones
- **Light theme** (D-061), following the iOS system setting. No in-app toggle —
  iOS already has that switch and it is where people look for it
- **Fixed: the fallback paywall's title was hardcoded `#fff`**, which is
  invisible on a light background. Found by the new contrast check, not by eye
- **Fixed: two danger-red borders were hardcoded** to the dark palette's red
- New `npm run test:contrast` computes WCAG contrast from the palette itself and
  ratchets against a baseline, so a colour change cannot quietly make something
  unreadable

### Build 4 — v1.0.0 (build 4) · js r22 — 2026-08-29

**Built and submitted to TestFlight 2026-08-30** — build ID
`b8ebc4af-5092-4351-9a07-8380a829f7f5`. Took three submissions: the first died in
`Install pods` on the worklets pin (D-054), the second on an Expo-side
`SERVER_ERROR` that never reached a worker (D-055).


First native build since 26 August, cut so the submitted binary does not embed
stale JS and so the native surface for pending work is compiled in (D-053).

- Adds `react-native-gesture-handler`, `react-native-reanimated` and
  `expo-mail-composer`. All New Architecture compatible (`codegenConfig`
  present), versions taken from `expo/bundledNativeModules.json`
- `GestureHandlerRootView` wired as the outermost view, so swipe-to-delete can
  ship over the air afterwards
- No `babel.config.js` added: `babel-preset-expo` already adds the worklets
  plugin automatically when the package is installed

### OTA — v1.0.0 (build 3) · js r21 — 2026-08-29

- **Editing a receipt's total or sales tax could not accept a decimal point.**
  The fields were bound straight to a number, so each keystroke round-tripped
  through `parseFloat` and erased anything not yet a finished number — typing
  `0.40` recorded **$40.00**, a factor of 100, silently. Both fields now keep
  the raw text while focused (D-052)

### OTA — v1.0.0 (build 3) · js r20 — 2026-08-29

Three parser bugs from the first real diagnostics export. All three were
invisible to the synthetic corpus, which sat at 100% throughout (D-051).

- **A receipt that stacks labels then values had its total read as the
  subtotal.** A real Target receipt exported $1.50 light, silently. Repaired
  only when subtotal + tax appears verbatim on the receipt, so a genuinely
  tax-inclusive receipt is untouched
- **A restaurant coupon in the footer filed a fishing-bait receipt as a
  50%-deductible business meal.** A category whose entire case rests on the
  promotional footer no longer qualifies
- **A Home Depot receipt that never prints "Home Depot"** — only the slogan
  "How doers get more done." — is now recognized from the slogan
- Four real receipts added to `__tests__/corpus/`

### OTA — v1.0.0 (build 3) · js r19 — 2026-08-29

- **"Manage subscription" in the Summary export card**, shown only to
  subscribers. Opens the App Store's own sheet via
  `Purchases.showManageSubscriptions()`.

  Found while testing: Apple gives no way to cancel a subscription bought
  through TestFlight with a real Apple Account. Settings → Subscriptions does
  not list it, and App Store Connect's "Clear Purchase History" only works on
  sandbox testers — the only other exit is waiting out six accelerated
  renewals. It is also the right thing to ship: a subscriber who cannot find
  the cancel button asks for a refund instead of finding it

### OTA — v1.0.0 (build 3) · js r18 — 2026-08-29

- **"Meals & Entertainment" is now "Business Meals"** (D-050). Entertainment
  has been nondeductible since the TCJA and the Schedule C instructions say
  twice not to put it on that line, so the old name invited scanning an
  entertainment receipt into a 50%-deductible bucket. The label now matches the
  form's own wording: "Line 24b — Deductible meals (50%)"
- **Existing receipts are migrated.** There was no migration mechanism at all
  before this; added a `PRAGMA user_version` runner. The rename rewrites the
  category on every row and inside every allocation, and refreshes the stored
  Schedule C label
- **Archives exported before the rename still import correctly.** Restore maps
  old category names through the same alias table, so an old backup lands under
  the new name instead of resurrecting a category with no TXF code
- **New category: Equipment Rental → Schedule C line 20a**, TXF refnum 299.
  The line-coverage audit found it was the only uncovered Part II line that is
  actually receipt-shaped — renting a lift or a trencher produces a receipt.
  Office and storage rent stay on 20b; rental cars stay in Travel (24a)

### OTA — v1.0.0 (build 3) · js r17 — 2026-08-29

The pre-launch correctness batch. Everything below shipped in this revision.

### Exports — 2026-08-29

Audit of every package-specific export against its spec (D-046). Five real
defects; the one with the most at stake turned out to be already correct.

- **TXF sign convention was already right** — negative for expenses is what
  v042 requires. Verified against four independent copies of the spec
- **Refnum 302 is Record Format 3.** Each "other business expense" category now
  gets its own record with a `P` description and its own `L`, instead of five
  categories merged into one record with their names in an `X` line. `X` is a
  detail-record field with a columnar layout, so the old output put a category
  name where an importer expects a date — and lost the Part V itemization
- **Two categories mapped to the wrong refnum.** Postage → 313 (line 18, per
  "office supplies and postage"), Employee Benefits → 308 (line 14). The
  second meant the exported file contradicted the app's own category label
- **Schedule C "Other expenses" is line 27b, not 27a**, for tax year 2025 — the
  IRS swapped it with the Form 7205 deduction. Four labels were stale
- TXF header date is zero-padded (`D08/01/2026`), and the `A` record now
  carries the app version, as the spec's definition of that field requires
- **QuickBooks CSV no longer starts with a BOM.** It is machine-read by QBO's
  importer, where a BOM can only be read as part of the first header name; the
  CPA CSV keeps its BOM because that one gets opened in Excel
- Renamed to **QuickBooks Online** — Desktop cannot import bank transactions
  from CSV at all, so the generic name pointed Desktop users at a dead end
- The export screen now warns to set the date format at QuickBooks' mapping
  step. It defaults to day-first, which files anything before the 13th of a
  month in the wrong month **with no error at all**

### Parser — 2026-08-29

- **Amounts whose decimal point Vision read as a space are recovered.**
  `1. 49` and `$140. 35` (both verbatim from the Costco dump in the corpus)
  matched nothing at all before, so the receipt fell through to a
  largest-number guess. On the synthetic corpus the total was recovered on
  12.6% of receipts carrying this artifact; now 100%. Added as a fallback that
  runs only when the strict pattern finds nothing, so no line that already
  parsed can change meaning (D-045)
- `extractTotal` now shares the money scanner with everything else. It was
  still calling the raw regex, which meant it never picked up the
  "a printed rate is not an amount" guard added in r16
- Synthetic corpus grew two axes taken from the real corpus — the spaced
  decimal above, and a smudge fused onto the label (`wx TOTAL`). The second
  was already handled correctly; it is pinned so it stays that way
- CI now runs `test:synth` on every PR

### Receipt splitting — 2026-08-29

- **A split could exceed the receipt, and the screen hid it.** Nothing capped
  the running total, so a $50 receipt split into two $30 parts saved a **-$10**
  allocation — while the remainder hint clamped itself to "$0.00" and reported
  the split as balanced. Splits are now capped, and the hint shows the real
  remainder (D-049)
- **The TXF file could contain a malformed amount.** A negative category total
  concatenated into `$--10.00`, which an importer cannot read. The amount is
  now negated rather than prefixed, so a category netting to a credit reads as
  a positive number on the expense line — which is also what the spec's `Sgn=E`
  convention calls for

### Exports — sales tax (2026-08-29)

- **Splitting a receipt no longer loses or invents cents of sales tax.** Each
  part was rounded on its own, so $1.00 of tax across three categories
  exported as $0.99 and $0.01 across two exported as $0.02. Sales tax feeds
  Schedule A line 5a, so the invented cent was an over-claim. Now
  largest-remainder in whole cents (D-048)
- The Summary screen uses the same split, so summing the CSV's "Sales Tax
  Portion" column gives exactly the figure the app displays
- **Excel money columns are formatted as money.** Amounts were written as bare
  numbers, so a column read 10, 1, 2.5 instead of 10.00, 1.00, 2.50 — harder
  to scan in the one export built for a human to read down. The "Entries"
  count is deliberately left as an integer

### Repository — 2026-08-29

- **Workflow inputs no longer reach the shell.** `${{ inputs.* }}` was written
  inline in four steps, so GitHub substituted the text before bash parsed it: an
  update message containing `$1000` became a shell expansion and killed the r16
  publish under `set -u`. Beyond the breakage, that shape lets arbitrary input
  run commands in a job holding `EXPO_TOKEN` and an Apple signing key. All four
  now pass through `env:`

### OTA — v1.0.0 (build 3) · js r16 — 2026-08-29

Two parser fixes, both found by the new synthetic corpus (D-041), both
affecting real receipts:

- **A printed tax rate is no longer read as the tax.** `TAX 8.25%  3.71`
  returned `8.25`. US receipts print the rate on the tax line constantly
- **Amounts over $999 no longer lose their leading digits.** `1124.06` parsed
  as `124.06`, and `12345.67` as `345.67` — a $12,345 purchase recorded as
  $345, with no error anywhere. This is the more serious of the two
- **Tips now count toward the total** (D-042). A card slip prints the pre-tip
  figure as "AMOUNT CHARGED" and the real amount lower down, so every tipped
  meal was under-deducted. Added only when the receipt prints the post-tip
  figure — a total that already includes the tip is not double-counted, a
  suggested-tip guide is not a charge, and a handwritten tip leaves the total
  alone. Over-reporting a deduction is the worse failure, so the rule only
  moves in the direction the receipt confirms
- `npm run test:synth` — thousands of generated receipts with exact ground
  truth, scored per format against a committed baseline. 35 unit tests, up
  from 23

### OTA — v1.0.0 (build 3) · js r13 — 2026-08-26

- **Tab bar uses Ionicons instead of emoji**, outline when inactive and solid
  when selected — the iOS idiom, and something emoji cannot express, which was
  most of why the old bar read as placeholder art
- Ships over the air: `expo-font` is already autolinked through `expo` itself,
  so `FontLoaderModule` is compiled into build 3, and the `.ttf` is a static
  `import` that Metro treats as an asset. No build required
- `@expo/vector-icons` promoted to a direct dependency. It was only reachable
  at `expo/node_modules/@expo/vector-icons`, so importing it directly would
  have failed to resolve at runtime, not just in `tsc`

### Repository — 2026-08-27

- `step: asc-iap` in the EAS workflow — reports the App Store Connect state of
  every in-app purchase product. StoreKit only hands a product to the app once
  App Store Connect considers it complete, so an empty paywall is usually a
  product-state problem wearing the costume of a code problem. Read-only, free

### Repository — 2026-08-26

- **CI on pull requests** (`.github/workflows/ci.yml`) — unit tests, `tsc`, and
  a check that `APP_BUILD`/`APP_VERSION` agree with `app.json`. Tests previously
  ran only when someone remembered to dispatch the EAS workflow, so nothing was
  verified at the moment a PR merged. The version check is aimed squarely at the
  D-039 drift and was negative-tested in both directions
- Pre-launch checklist added to `ROADMAP.md`

### v1.0.0 (build 3) · js r12 — 2026-08-26

Everything staged since build 2, in one build. Tyler lifted the build-rationing
constraint (end of the EAS billing month), so the batch shipped as a single
production build rather than waiting further.

Build `43156c07-a964-4a6c-b8a1-ae38d92586ea`, submission
`d680e7f6-f407-4e79-a458-c46c47b35335`. Credentials reused unchanged, so
`expo-document-picker` cost no credential regeneration (D-011 does not apply).

- **App header now reads TaxTrail.** Last user-visible instance of the old name;
  it survived two rename sweeps as `Receipt<Text>Snap</Text>`, split across JSX
  nodes (D-040)
- **New app icon** — a receipt cut at both ends, shallow teeth, generated from
  `mobile/scripts/make-icons.py` (D-038)
- **`taxtrail://capture` deep link** opens straight into the scanner (D-024),
  which is what makes a Control Centre / Lock Screen / Action Button shortcut
  worth setting up. Verified in the generated `Info.plist`: `CFBundleURLTypes`
  carries `taxtrail`, permissions unchanged at five, entitlements still empty
- **Restore from a receipt archive** (`expo-document-picker`) — closes the loop
  D-016 opened. The archive export has existed since js r3 with nothing able to
  read it back, which makes it a backup in name only. Re-importing the same
  archive is a no-op: rows are fingerprinted on merchant + date + total, and
  duplicates within one archive collapse too. A row whose image is missing still
  imports — the data is the tax record, the photo is the substantiation
- Restore is **hidden** unless `expo-document-picker` is present, since JS ships
  over the air and can land on a binary compiled without the native module
- `mobile/src/lib/restorePlan.js` — the pure half, with 8 tests. 18/18 green
- **Build numbers now live in git** (D-039). `autoIncrement` is off, and a free
  App Store Connect read fails the workflow before `eas build` spends quota if
  the number is already taken. Its first run confirmed the diagnosis outright —
  Apple reported `['2']` as the only number on file for 1.0.0, which is exactly
  what `autoIncrement` would have produced again
- `step: update` can target a channel (it hardcoded `development`, so it could
  never reach TestFlight); it now prints the target binary and version stamp
  before publishing

### OTA — v1.0.0 (build 2) · js r12 — 2026-08-26

Published to the **`production`** channel, so it reached the TestFlight build
without a native build. Update group `2cb556d9-e656-4109-aae9-eeeadc5066ba`,
runtime `1.0.0`, from commit `4de5450`.

- Carries the **TaxTrail header fix** to build 2, which had been showing
  *ReceiptSnap* since 2026-08-21 (D-040)
- Deliberately published **before** the build-number bump landed, so the bundle
  still carries `APP_BUILD = 2` and build 2 reports itself correctly. The deep
  link is inert there (no URL scheme in that binary) and the Restore card stays
  hidden (`isRestoreAvailable()` finds no `expo-document-picker`)
- Required fixing `step: update`, which hardcoded `--branch development` and so
  could never reach TestFlight at all

### v1.0.0 (build 2) · js r11 — 2026-08-21

First build under the TaxTrail identity, and the first App Store distribution
build. Submitted to TestFlight (submission `833b2322…`).

- Bundle identifier `com.tylerthornbrue.taxtrail`, distribution certificate and
  provisioning profile created (D-037)
- **The footer on this build reads `build 1`** — `autoIncrement` bumped the
  number on the runner without committing it, so the repo and the binary
  disagreed. Fixed in the entry below (D-039)
- **The header on this build reads `ReceiptSnap`** — the rename missed it, and
  the PR that claimed to fix it shipped no app changes at all (D-040)

### v1.0.0 (build 1) · js r11 — 2026-08-12

- **Privacy link now points at `taxtrail.app`**, and so do both App Store URLs.
  Only made after the live site returned 200 five consecutive times per page
  (D-033) — a fresh Cloudflare Pages custom domain serves 522s for the first
  couple of minutes, and acting on the first success would have shipped a
  broken Guideline 3.1.2 link for the second time.

### v1.0.0 (build 1) · js r10 — 2026-08-10

- **Fixed a broken privacy link in the paywall.** The repo rename to `TaxTrail`
  moved the GitHub Pages path, so `FallbackPaywall`'s `PRIVACY_URL` was pointing
  at a URL that now returns 404 — verified. Guideline 3.1.2 requires a working
  privacy link on the purchase screen, so this would have failed review.
- Support and privacy pages carry a real contact address, `taxtrail@vaultvision.team`
  (D-027). Submission is no longer blocked on it.
- Expo `slug` stays `receiptsnap` (D-028). Renaming the project on expo.dev
  changed its display name only; two controlled `usage` runs showed the flip
  breaks `eas build:list`. Developer-facing plumbing, invisible to users.

### v1.0.0 (build 1) · js r9 — 2026-08-10

**Renamed from ReceiptSnap to TaxTrail** (D-026). Not yet published — ships
after PR merge.

- App name, version stamp, paywall copy and every export filename now read
  **TaxTrail**: `taxtrail-2026.csv`, `taxtrail-archive-<stamp>.zip`,
  `taxtrail-diagnostics-<date>.json`, and the `app` field in `backup.json`.
- Bundle identifier **`com.tylerthornbrue.taxtrail`** on iOS and Android.
  Permanent once shipped, and nothing has shipped — this was the window.
  **Requires a new provisioning profile and a build.**
- The on-device database filename is deliberately unchanged, so existing
  receipts survive the rename. Same for the App Store Connect product IDs.

### v1.0.0 (build 1) · js r7 — 2026-08-07

Shipped over the air; no new build.

- **Sales tax parsed correctly on two real-world layouts** (D-020). Bass Pro's
  `$13.98 @ 6.0%` was read as the tax rather than the taxable base; Safeway's
  column layout put an item price next to the `TAX` label. Adds a plausibility
  bound (tax ≤ 25% of total), computes `$X @ Y%` properly, and scans ahead when
  the adjacent amount is implausible.
- **The update-check button is hidden outside dev/preview channels** (D-019), so
  it cannot reach the App Store — a guard rather than a reminder.
- Corpus grown to five receipts from the first diagnostics export.

### v1.0.0 (build 1) · js r6 — 2026-08-06

Shipped over the air; no new build.

- **"Tap to check for updates"** under the version stamp in Summary. A dev
  client pins whichever update was launched from its launcher and does not poll
  the channel, so picking up a new JS revision otherwise means shake -> dev menu
  -> Go home -> select the newest build. This fetches and reloads in one tap.
  Harmless in a production build, where it just forces an early check.

### v1.0.0 (build 1) · js r5 — 2026-08-06

Shipped over the air; no new build.

- **Fixed the category picker overflowing the screen.** All 29 categories
  rendered inline and painted over the notes field and the Save/Discard
  buttons — `maxHeight` on a React Native `View` neither clips nor scrolls
  (D-017). Now a full-screen modal with a scrollable list, the current
  selection marked, and the Schedule C line shown per option.
- Same fix applied to the split-category and saved-receipt-edit pickers, which
  had the same bug; the receipt-edit one had no height bound at all.

### v1.0.0 (build 1) · js r4 — 2026-08-06

Shipped over the air; no new build.

- **Pinch-zoom on receipt photos**, in both the capture review and the saved
  receipt detail. Checking a parse means reading the line items, which a 170px
  thumbnail can't support. Uses iOS ScrollView's native zoom — no new native
  dependency.
- **Parser diagnostics export** — raw Apple Vision output beside what the
  classifier made of it, so a scanning session becomes fixtures in bulk.
- **Classifier scoring harness** (`npm run test:score`) over
  `__tests__/corpus/`. Triage mode needs no expected values; `.expected.json`
  files add hard assertions. Seeded with the three existing fixtures.

### v1.0.0 (build 1) · js r3 — 2026-08-06

Shipped over the air; no new build.

- **VisionKit document scanning** on the camera path. Edge detection,
  perspective correction and contrast enhancement now happen before Apple
  Vision sees the image — the image was always the bottleneck, not the
  recognizer. Falls back to the plain camera if the scanner fails.
- **Multi-page capture**, so long receipts that don't fit one frame parse as a
  single blob. The first page is stored and displayed.
- **Receipt archive export** (`.zip`: images, CSV, backup.json, README) so the
  photographs can leave the device — the prerequisite for treating the app as
  a record of receipts you've thrown away (D-016).
- Decision IDs deduplicated after two sessions collided on D-012/D-013.

### v1.0.0 (build 1) · js r1 — 2026-08-02

First development client. Built and installable.

- Build ID `c0d5ebc3-8439-4333-aaa0-503feab787d2`
- Profile `development` — dev client, ad-hoc internal distribution
- Provisioned to iPhone `00008110-000969302ED3A01E`

An earlier attempt errored at code signing: `expo-notifications` injects the
`aps-environment` entitlement and the provisioning profile predated that module
(D-011). The module was removed and the rebuild succeeded.

Contents:

- Expo SDK 55, RN 0.83, New Architecture, TypeScript, min iOS 15.1
- On-device OCR via `expo-text-extractor` (Apple Vision)
- `classifier.js` and `exporters.js` extracted from PWA v5.5, including the
  Costco FSA and OCR-decimal fixes
- Storage: expo-sqlite; images as JPEGs under documentDirectory
- Merchant and city tax-rate memory via AsyncStorage, Dice-similarity
  fingerprints with a street-number digit gate
- Exports: CSV, XLSX (SheetJS), TXF, QuickBooks CSV
- Custom 3-tab shell, no navigation library
- Bundle ID `com.tylerthornbrue.receiptsnap`
- Native modules: document scanner (VisionKit), camera, local authentication,
  print, haptics, location. `expo-notifications` deliberately excluded — it
  requires the push entitlement and is not needed until the Nov-Dec reminders
  work, which lands alongside the production build's fresh credentials.
- `react-native-document-scanner-plugin` confirmed to compile against RN 0.83
- Permissions: camera, Face ID, photo library, when-in-use location

---

## PWA

### v5.5 — live

Current deployed version, served from `index.html` via GitHub Pages. Includes
the Costco FSA fix and the OCR-decimal fix. The app's `classifier.js` and
`exporters.js` are extracted from this build and must stay in sync with it.

No changes made to the PWA in the 2026-08-01/02 sessions.

---

## Repository

### 2026-08-17

- `.github/workflows/revenuecat.yml` — RevenueCat driver (D-036), `status` and
  `set-bundle-id`. Third service on the same pattern as Cloudflare and Apple
- Records that the `appl_` key already in the repo is the **public SDK key** and
  cannot manage the project; a v2 secret key is a different credential

### 2026-08-21

- **Build 2 submitted to TestFlight** — submission
  `833b2322-d1e7-4395-9a72-d9ebf0c4e614`
- `eas.yml`: `submit` step, gated on `confirm_submit: SUBMIT` like the build
- `eas.json`: iOS submit profile carries `ascAppId` and points at the ASC key
  through `env-string` interpolation. Submit resolves Apple credentials
  differently from build — it does not read the build's env vars
- `asc-check` prints `ascAppId`, so the value comes from Apple rather than a
  dashboard URL

### 2026-08-16

- **App Store Connect API key wired into CI** (D-034). Verified against
  eas-cli 22's shipped code: the Codespace was never required for credentials —
  an ASC API key was. Supersedes D-004
- `eas.yml`: `asc-check` and `asc-bundle-id` steps talk to Apple's REST API
  directly, so the key can be validated and the App ID created **without
  spending a build**
- Apple App ID `com.tylerthornbrue.taxtrail` created; the App Store Connect
  record now carries it

### 2026-08-12

- **`taxtrail.app` is live** — Cloudflare Pages serving `site/`, email routing
  with a catch-all, full DNS. D-033 records the three non-obvious parts:
  attaching a Pages custom domain does not create the DNS record, the project's
  `pages.dev` subdomain is not its project name, and a fresh domain returns 522
  before it settles
- `cloudflare.yml` gained destination-address creation and apex DNS management

### 2026-08-11

- **`taxtrail.app` email DNS is live** — Email Routing enabled on the zone via
  `cloudflare.yml step: email`; MX, SPF and DKIM records confirmed in public DNS
- Cloudflare token preflight rewritten to verify by capability rather than
  against `/user/tokens/verify`, which is user-scoped and always 401s for an
  account-owned token (D-032). A length assertion written from memory was
  removed — it had reported a valid token as malformed
- `status` now prints each endpoint's HTTP code instead of swallowing errors,
  which is what identified the token as zone-scoped

### 2026-08-10 (later)

- `.github/workflows/cloudflare.yml` — Cloudflare driver on the EAS pattern
  (D-031): `status` / `email` / `pages` / `verify`. There is no MCP server for
  Cloudflare DNS, Email Routing or Pages, and the API is reachable, so it runs
  from Actions with a scoped token in repository secrets
- `docs/RUNBOOK.md`: rewrote the Cloudflare procedure against what the dashboard
  actually does — enabling routing on the zone is a separate step from adding a
  destination address, and it is the one that writes the DNS records

- `site/` — the public taxtrail.app site: landing page, privacy policy and
  support page, on `support@taxtrail.app` (D-030). Deployed by Cloudflare Pages
  from that subdirectory, which keeps the retired PWA at the repo root out of it
- D-029: hosting split, and why a custom domain must never go on this repo's
  GitHub Pages — it would move the origin and strand the PWA's stored receipts
- D-030: one support address, via Cloudflare Email Routing
- `docs/RUNBOOK.md`: the one-time Cloudflare procedure, with the 200-check that
  must pass before the app's privacy link is repointed

### 2026-08-10

- `docs/NAMING_2026-08.md` — name shortlist with live-verified conflicts,
  a recommendation, and the clearance procedure Tyler runs
- `docs/CROSS_SURFACE_RULES.md` — the account-wide rule block, so the
  verify-before-recommending rule reaches chat and Cowork, not just Claude Code
- D-024: Control Center / launcher shortcuts — URL scheme now, native
  `ControlWidget` deferred to SDK 56
- D-025: where standing rules live across Claude surfaces
- Barcode scanning confirmed already present in build 1 via `expo-camera`;
  the personal-receipts / returns feature added to the roadmap as JS-only

### 2026-08-02

- `expo-notifications` dropped; `usage` step added to report real build
  consumption from `eas build:list` (#14)
- Documentation set: `README.md`, `STATUS.md`, `DECISIONS.md`, `ROADMAP.md`,
  `CHANGELOG.md`, `docs/RUNBOOK.md`, PR template
- Native dependencies added and permission surface audited (#12)
- `newArchEnabled` removed — inert under SDK 55, failed schema validation (#11)
- Bundle identifier changed to `com.tylerthornbrue.receiptsnap` (#10)
- Codespace retargeted at the configured `mobile/` project (#9)
- EAS-configured project committed to `mobile/` (#8)
- EAS driver workflow for phone-only operation (#5, fixed in #6 and #7)
- `CLAUDE.md` handoff (#4)
- Installer script, devcontainer, task runner, GTM strategy (#3)
