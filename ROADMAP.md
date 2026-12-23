# Roadmap

Ordered by the constraint that actually governs this product: **tax season**.
Installs run ~5x in late January and collapse ~98% after April 15. Everything
before January is preparation for that window.

Full reasoning: `MARKET_AND_GTM_STRATEGY.md` §5.3.

---

## Pre-launch checklist — agreed 2026-08-26

> **The live version of this is [issue #110](https://github.com/Fluke211/TaxTrail/issues/110)**,
> opened 2026-09-06 at Tyler's request. What follows is the historical record of
> the whole pre-launch effort, most of it done; #110 is the short list of what
> is actually left, in a form he can tick from his phone. When they disagree,
> #110 is current.

Everything that stands between build 3 and an App Store submission. Ordered by
what blocks what, not by size.

### Blocked on Apple (start these first — they are pure waiting)

- [x] **Paid Applications agreement — ACTIVE** (confirmed 2026-08-27). This was
      the gate on the whole purchase flow; testing the paywall is now possible
      for the first time.
- [x] **All three products verified fetchable** (2026-08-29). The blocker was
      the subscription group having no localization, not anything on the
      products; fixed by setting the group display name to "TaxTrail Pro".
      `step: asc-iap` re-run confirms `READY_TO_SUBMIT` across the board.
- [ ] **Test a sandbox purchase end to end** — monthly, annual and the lifetime
      unlock, plus Restore Purchases
      **No longer blocking: 1.0 was APPROVED 2026-12-11 (D-110).** App Review
      had rejected it under 2.1(b) because it could not buy. Monthly on iPhone
      **passed 2026-11-28**, Pro unlocked, and on a family iPad in
      compatibility mode **2026-12-01**. Annual, lifetime and Restore are
      still untried by us.
- [x] Confirm **App Store Small Business Program** acceptance: accepted,
      confirmed 2026-11-06 (STATUS). The 15% rate applies 15 days after the
      end of the fiscal month of approval

### Correctness — the highest-risk item

- [x] **Audit every export format aimed at a specific tax package** (D-046).
      Tyler's call, and the right one: it found five real defects.
      - [x] **TXF sign convention — already correct.** Negative is what the
            v042 spec requires for expense codes. Verified against four
            independent copies including a capture of Intuit's own page. Do
            not "fix" this later.
      - [x] TXF record structure — header date now zero-padded (`D08/01/2026`,
            was `D8/1/2026`), `A` record carries the version, and the `X` line
            is gone from summary records: `X` is a detail-record field whose
            layout is columnar, so a bare category name sat where an importer
            expects a date
      - [x] **Refnum 302 is Record Format 3**, not 1. Each "other" category now
            gets its own record with a `P` description and an incrementing `L`,
            which is how Part V itemization is meant to survive. The old output
            merged five categories into one record and lost it
      - [x] `TXF_CODES` -> Schedule C mapping — two were wrong. Postage moved
            to 313 (line 18) and Employee Benefits to 308 (line 14); the
            latter had the export contradicting the app's own UI
      - [x] **Schedule C line 27a is 27b for TY2025** — the IRS swapped the
            sub-lines. Four labels were correct for TY2024 and wrong for the
            returns being filed now
      - [x] QuickBooks: BOM dropped from that file only, renamed "QuickBooks
            Online" (Desktop cannot import bank CSV at all), and the export
            screen now warns to set the date format at the mapping step —
            day-first silently files anything before the 13th in the wrong
            month
      - [x] **Sales-tax split was losing and inventing cents** (D-048).
            Each part was rounded independently, so $1.00 across three
            categories exported as $0.99 and $0.01 across two exported as
            $0.02. Now largest-remainder in whole cents, and the Summary
            screen uses the same split so the app and the file agree
      - [x] CPA CSV and XLSX: headers, form grouping and money formatting.
            The workbook was built and read back rather than eyeballed — the
            two files share one header row, the form grouping and within-form
            ordering are correct, and the business sales-tax figure now comes
            out at exactly $1.00 on the split-receipt case that used to give
            $0.99. Money columns are now written with a number format, so a
            CPA reads 10.00 rather than 10
      - [ ] End-to-end import into at least one real package. **This is the
            part no amount of spec-reading substitutes for** — it needs Tyler
            or a trial licence.
      - [x] Removed the dead ExcelJS `buildWorkbook` path in `exporters.js`
            (144 lines) — never reachable from the app; the real .xlsx is built
            by `xlsxExport.ts` with SheetJS

### Parser quality

- [x] **Synthetic corpus** (D-041) — `npm run test:synth` scores the parser over
      thousands of generated receipts with exact ground truth. Found and fixed
      two real bugs on its first run, including amounts over $999 losing their
      leading digits.
- [x] **Tips count toward the total** (D-042) — Tyler's call. Added only when
      the receipt prints the post-tip figure, so a total that already includes
      the tip is never double-counted and a deduction is never inflated.
- [x] **Grow the real corpus** — 9 receipts to **30**, 2026-09-13, from one
      scanning session of Tyler's. It immediately found four real defects that
      thousands of synthetic receipts had not: sales tax missed on 12 of 18
      (D-087), refunds unreadable (D-088), and the merchant wrong on 4 (D-089).
      That is the case for real data in one line. Keep growing it; the dump is
      Settings -> *Parser diagnostics*, behind seven taps on the version stamp
- [x] **Made the synthetic corpus adversarial again** (D-045). It had reached
      100% on every axis, which measures the generator rather than the parser.
      Two new axes taken from artifacts in the real corpus: a decimal point
      scanned as a space (`1. 49`) and a smudge fused to the label
      (`wx TOTAL`). The first was a real defect — the total was recovered on
      only 12.6% of receipts carrying it — and is fixed; the second was
      already handled and is now pinned
- [x] **Rescans found two live parser defects** (D-093). A coupon-savings block
      read as the grand total ($0.50 on a $48.42 Safeway receipt, which is the
      "totals are wrong" report), and an award banner read as the merchant after
      OCR dated it 2920. Corpus grown 30 to 37 real receipts, four of them
      rescans, with both defects pinned as failures before being fixed
- [x] **The three money defects from the 2026-10-08 batch** (D-096). An $11.00
      tip dropped from a business meal, a Costco subtotal read as the whole
      purchase, and a restaurant tip reported as sales tax on two receipts. Both
      tax-rate poisonings fixed with them: a service fee and a suggested-tip
      percentage were being stored as Sacramento's rate for every later receipt
- [x] **The rest of that batch, none of it money** (D-098). An airport Starbucks
      tax missed because its block never prints the word "Total", Mamaya undated
      because it prints `05-Oct-2026` and no month-name pattern accepted hyphens,
      "Tom's Watch Bar" read as "Watch Bar" off a two-line logo, Coin Op read as
      "Street" off vertical signage, the Hele award banner read as the merchant
      after OCR put a bracket mid-word, and Mamaya filed as "mamaya" off a
      lower-case logo. **The corpus is at zero expectation mismatches**, which it
      has not been since real receipts started arriving
- [x] **A fee row between the SUBTOTAL and the TAX** (D-098), which is the
      mirror of the open item below and turned out to be the real shape: the
      airport Starbucks books its charged tip as "Other" one row above the tax,
      where r40's rescue never looked
- [ ] **A fee row between the subtotal and the total** reads the subtotal as the
      total (`SUBTOTAL / TAX / BAG FEE / TOTAL`) when the block carries no
      aligned value for it. Found by probing D-096 and confirmed
      **pre-existing**, so not a regression. The aligned case is handled, in both
      directions as of D-098; this is the unaligned one, which still has no real
      receipt behind it
- [x] **Say what survives losing the phone** (D-097). The `KEEPING YOUR
      RECEIPTS` panel, plus a count of receipts no archive holds. Most of the
      capability already existed: iCloud Backup already carries the data and the
      share sheet already reaches Dropbox and Drive. What was missing was saying so
- [x] **The receipt edit screen, reported from the phone** (D-100). A freeform
      date field stored whatever order was typed, which removed the receipt from
      every per-year export without a symptom; the total looked like it refused
      two digits of cents, which was its resting display and never the stored
      number; and the Save button scrolled off the bottom of the form. Fixed
      with a normalizer that refuses to guess, a migration for rows already
      saved, and a pinned action bar rather than fewer pixels of padding
- [ ] **A per-receipt "this reading was wrong" button** (D-097), sending scrubbed
      OCR text and never the image, fired by a correction because that is where
      the signal is. The honest version of Tyler's data-sharing idea: his own name
      is in the OCR text of 7 of 39 receipts, so a blanket upload toggle would
      ship cardholder names. Needs an endpoint, and nothing should block launch
- [ ] **The expiry-date veto guards only one of four date branches.**
      `EXPIRY_CONTEXT` is applied in the compact `15NOV2026` loop
      (`classifier.js:594`) and nowhere else: the numeric loop, the
      `YYYY-MM-DD` branch and both month-name branches have no guard. Latent,
      not live. It is harmless today only because those branches return the
      FIRST date in document order and real receipts print the transaction date
      above the policy expiry. Three of the 39 corpus receipts already carry a
      qualifying date that is only ordered out of the way: Home Depot's
      "POLICY EXPIRES ON 11/15/2026" and Safeway's "Points expiring 03/31/26",
      twice. Found by the D-094 agent review while refuting a different
      proposal. **Deliberately not fixed the same night it was found** — that
      is the mistake D-094 records, and no real receipt is currently wrong
- [ ] **The Hele award banner is unfixed again** (D-094). The banner line
      "STAR-A)VERTISER HAWAII'S BEST 2920" cannot be told from a real name like
      "Nature's Best 1234" by the line alone, and r38's attempt cost the merchant
      on every America's Best receipt. Pinned as a failing expectation so it
      stays visible. A real fix probably has to come from the candidate scoring
      rather than from the banner filter
- [ ] **Single-line "CITY ST ZIP" can still beat a store name.** Found while
      probing D-093 and confirmed pre-existing: it happens with no award banner
      present at all. None of the 37 real receipts hit it, because they print the
      address across separate lines. Left alone rather than reopening D-089 on a
      synthetic case
- [x] **A wrong remembered merchant name can be undone** (D-092). Memory beats
      the parser by design, so one bad name made a store permanently unreadable
      and every later parser fix invisible on it. The merchant field now offers
      *"Not this store? Use the scanned name ..."* when the name came from
      memory. A correction also replaces the old entry instead of stacking
      beside it, which it had never done
- [x] **Refunds can be entered by hand** (D-092) — a "Refund" checkbox on the
      capture form and the receipt editor. iOS gives a `decimal-pad` no minus
      key, so a credit could be parsed but never typed or corrected. It carries
      the sales tax back out with the total, and saving one offers to link it
      to the original purchase
- [x] **Multi-page scans ask what they are** (D-092). `maxNumDocuments` is
      Android only, so Apple's scanner cannot be capped to one page. The damage
      was never the extra tap: it was two receipts silently concatenated into
      one purchase
- [x] **The keyboard covered the notes field** (D-092) — a
      `KeyboardAvoidingView` wrapped around a ScrollView pads the container
      while the content scrolls under the keyboard regardless
- [x] **Receipt splitting could exceed the receipt** (D-049) — found while
      hardening something the export audit called unreachable. It was
      reachable: the negative came from subtraction, not from typing a minus
- [ ] Fix whatever the score run flags, with a fixture per bug. Standing at
      **6 clean of 9**; the three flagged are Bass Pro and Cabela's, whose
      merchants are right and whose *category* is a judgment call, not a bug
      (D-065)
- [x] **Costco receipts land Uncategorized / low-confidence** (D-065). The
      "worth a look" turned out to be worth it, but not where either previous
      attempt looked: a Costco receipt never prints the word Costco, so the
      merchant was never in the header to recover. It is now read from the
      receipt's own vocabulary (`whse:`, "TOTAL NUMBER OF ITEMS SOLD",
      "INSTANT SAVINGS"), two markers required — Safeway prints one of them,
      and that guard is a test. Naming the merchant settled the category too.
      Real corpus: 4 clean of 9 -> 6
- [x] **Apple Vision in CI** (D-114). `ocr-bench.yml` reads drawn receipts
      with real Vision on a free macOS runner and reproduces the phone's column
      split. Prototypes and fixtures in `tools/ocr-bench/`; the analysis is
      `docs/PARSER_ACCURACY_2026-11.md`
- [x] **Self-check on every receipt** (D-115, js r55). Shows only "Check
      this", naming the figure and why; never "adds up", after two reviews
      broke that claim. Every case they built is a test
- [ ] **Measure the self-check's positive tiers on the OCR bench** (D-115)
      before any "adds up" reaches the screen or drives `readings.js` further
      than resolving a contradiction
- [x] **Cash sale in a column layout reads the cash tendered as the total**
      ($60.00 for $55.87). Registers printing "CASH TEND" never reached the cash
      proof. Fixed in js r55 with the bench's own Vision text as the fixture
- [x] **AutoZone refunds lose their sales tax** (D-120, js r60): the column of
      GET lines is summed when it proves itself, and a column refund keeps its
      minus. Pinned: $1.88 and $5.88 on the three returns
- [ ] **Keep Vision's positions** (D-114, D-124): `mobile/modules/receipt-ocr`,
      in build 8. Wired into the scan behind the developer switch **Read with
      positions**, off by default, on branch `positions-switch` (unmerged). The
      parser reads both ways and `readings.pick` keeps the rebuilt lines only
      where the receipt disputes the usual reading and not theirs; the
      diagnostics export carries the positions. Bench: total and tax right
      264 to 314 of 390, nothing made wrong. Left:
      - [x] A phone test with the switch on: two receipts on build 8, totals
            right, no slowdown (2026-12-23, D-133)
      - [x] Keep the raw text for everyone when the rebuilt lines win (D-133)
      - [x] Fragments stay with developer options only (D-133)
      - [x] Build 9: `recognize()` on its own queue, in `ReceiptOcrModule.swift`
            since #172 and compiled green by `ios-compile.yml`
      - [x] On for everyone: `READ_WITH_POSITIONS_DEFAULT = true`, in build 9's
            bundle (D-133)
      - [ ] If the module's text matches expo-text-extractor's on the phone
            (`same` in the diagnostics), read each page once instead of twice
- [ ] **Rebuilt lines first?** (D-124) The switch fixes only what the
      self-check disputes; 74 of 390 bench receipts stay wrong without a
      warning. Putting the rebuilt reading first measures 373 right and 15
      silent, but it is a change to readings.js's rule (D-115), so it waits for
      the phone test and the parity test, and Tyler's call
- [x] **The OCR bench at scale** (D-116): 300 synthetic receipts drawn with
      damage and read by real Vision on every parser change, in about six
      minutes. Rebuilt lines take the tax from 161 to 243 of 245
- [x] **A second tax line is dropped** (D-116, js r56): summed when no TOTAL TAX
      prints and the receipt prints subtotal plus the sum. Bench: 0 to 47 of 55
      on rebuilt lines; on today's text the labels print apart from their
      figures, which the positions path fixes
- [x] **Card-reader shapes in the bench** (D-121): Square, Toast and Clover,
      in `test:pos` and drawn by Vision; their two misreads fixed in js r61
- [ ] **Grow the bench further**: curl and shadow, and the 192 CC0 receipts from Humans in
      the Loop
- [ ] **A ticked tip option is the bill** (D-121): when the customer ticks a
      Square box or circles a Toast option, the amount paid is printed only
      inside that line's parentheses, so the pre-tip total is saved. Needs a
      ticked box (`[X]`, a circled line) recognised first
- [ ] **Parity test**: one receipt with nothing personal on it, phone text
      against the runner's reading of the same photo
- [x] **Learn from corrections, per store** (D-117, js r57): remembers which
      printed line held a corrected total, and offers it only where the
      receipt disputes the scanned total. Over 101 same-store pairs of real
      receipts: 637 misread totals fixed, no right total changed
- [ ] **Apple's on-device model as a referee** (D-114), Tyler's yes
      2026-11-30. `mobile/modules/receipt-referee`, built (r55, not yet called):
      answers only with marks on printed amounts, never a figure, and the
      arithmetic still judges. Our own module rather than `expo-ai`, which is a
      preview and would raise the app's minimum iOS to 16.4. Needs iOS 26 and an
      Apple Intelligence device; everything else carries on without it

### Polish

- [x] **Tab bar icons: Ionicons, outline/filled by state** (js r13) — the emoji
      set read as placeholder art
- [x] `SKStoreReviewController` prompt — was already implemented, but keyed on
      `countThisMonth() === 3`, so it re-fired on the third scan of every month
      and could be skipped entirely. Now a lifetime count with a persisted
      "asked" flag (D-043)
- [x] **Rating prompt made gentle** (D-128, rides in 1.0.1): three clean
      saves in a row, never after a misread or in the first session, once per
      app version, and never on top of the "Saved" alert
- [x] **Tell a friend** (D-128, rides in 1.0.1): a Settings row that shares
      one line and the plain App Store link, a "Rate on the App Store" row, and
      one quiet line after the first tax export. No referral code, no tracking
- [x] Free-tier gate covered by tests at the boundary — the decision moved to
      `src/lib/gates.js`, where "what happens on the 11th scan" is a unit test
      rather than eleven scans on a phone
- [x] **Pre-launch review fixes** (D-122, js r61): TXF claims narrowed to what
      is verified, receipt categories no longer cut off, a restore that says
      what it found, the paywall footer, thousands separators, a lock label true
      on every phone, and a way back after a refused camera permission
- [x] **Left from the pre-launch review** (D-122). The JS polish is done
      (D-123, in js r62), and the App Store screenshots are redone (D-126):
      - [x] Dark-mode button text: a darker solid fill, 5.74:1 (Tyler, D-125)
      - [x] The App Store screenshots predate Ledger: redone for 1.0.1 (D-126)
      - [x] Words set in the figure font: `LedgerRow` takes `mono={false}`
      - [x] Jargon: "high/low confidence", "Derived from receipt", "NONE
        (PERSONAL)", "SCHEDULE C PART III (COGS)", "(L22)", "parsing bug"
      - [x] The archive reminder is ink, not tappable blue
      - [x] Dates inside a month group read "Dec 3"
      - [x] The empty states: Summary's exports are off with the reason in
        view; the empty receipt list points to Capture
      - [x] "Forget learned rates" is off when there are none
      - [x] The fallback paywall's close is at the top, visible on an SE
      - [x] Capture's Recent list draws a receipt as the Receipts list does
      - [x] The saved-receipt editor's top bar is the other sheets' header
      - [x] Schedule C lines show " · " rather than an em dash
      - [x] The feedback sheet hides "0 photos" and drops the repeat
- [ ] **1.0.1: build 9 with r61 embedded** (D-122): a fresh install's first
      launch runs the embedded bundle, and build 8 carries r57, the card-style
      screens. Also, in the same build, a short wait on the launch screen for
      the newest update (`updates.fallbackToCacheTimeout`), so later updates
      reach a fresh install's first launch too. Ship with the new screenshots and
      the two new age-rating answers (both No). Needs Tyler's go for one build.
      Also carries the gentler rating prompt and Tell a friend (D-128)
- [x] **New App Store screenshots** in the Ledger look (D-126): six slides at
      1179x2556 in `store/1.0.1/screenshots/`, rendered from the real screens
      by `tools/web-preview`'s `store-*` screens, five light and the privacy
      slide dark, captions corrected where the old ones overclaimed
- [ ] **Upload the 1.0.1 listing with build 9** (D-126): subtitle, keywords,
      description, What's New and the six screenshots, from "1.0.1 package" in
      `docs/APP_STORE_LISTING.md`. First confirm the annual product still has
      its 7-day introductory offer, which the description names. Promotional
      text can go up now, without a version: the December line, then January's
      on Jan 1. `step: asc-version` does it: PREPARE, then SUBMIT once build 9 is
      checked (RUNBOOK, "Put 1.0.1 on the App Store through the API")
- [ ] **Import a `.txf` into TurboTax Desktop once** (STATUS item 8): still
      the only way to know the export works, and now the only TXF claim the
      app makes

### Store submission

- [x] **Cut build 4 before submitting** — done 2026-08-30, and it then crashed
      on launch (D-062), which turned this item into the one below
- [x] **Build 5 cut** (2026-08-31) — and it crashed too, which falsified the
      whole build-4 diagnosis (D-070). The real cause was found only after the
      app was made to report its own startup error (D-071): `expo-font` 57.0.1
      was autolinked against expo-modules-core 55, so `ExpoFontLoader` never
      registered (D-072)
- [x] **Build 6 cut, and it launches** (2026-09-02) — confirmed on Tyler's
      phone with real Ionicons, which is the `overrides` pin on expo-font
      working as D-072 predicted. First binary whose embedded bundle runs
      unaided, so the first that is submittable (D-074). Its first attempt died
      on a CocoaPods CDN 400, not the diff (D-073)
- [x] Screenshots (uploaded 2026-11-07 with 1.0; redone for 1.0.1, D-126).
      Slot 2 is the privacy claim, and it **no longer names
      competitors** (D-086): 2.3.3 wants the app in use rather than a poster,
      and 2.3.7 does not want trademarks in metadata. The contrast survives as
      claims about this app. `tools/screenshots/` composes all six at 1290x2796
      from raw phone captures, so no Mac is needed
- [ ] App Privacy questionnaire answers (drafted in `docs/APP_STORE_LISTING.md`)
- [x] App Review notes explaining on-device OCR, so the privacy claim is not
      challenged — drafted, and then **checked against the code**, which found
      that two of the four permissions they described have no feature behind
      them (D-066). Face ID and Location are out of the notes
- [x] **D-066 is closed** (2026-09-06, D-085). It emptied from both ends, which
      is exactly the choice D-069 framed. `expo-camera` went in build 5 as dead
      native weight; `expo-local-authentication` closed by **shipping** the Face
      ID app lock (r31, D-079); `expo-location` closes by **dropping** the
      plugin in build 7, because GPS mileage is ruled out so the optionality was
      never going to be spent. `BASELINE` in `check-permissions.js` is empty
      now, so every permission has code behind it and a new one fails CI
- [x] **Final listing copy pass** — every number checked against the code.
      "29 categories" was wrong (28 are selectable; the 29th is
      "Uncategorized"), and the QuickBooks wording promised Desktop users a
      format Desktop cannot import. Both corrected; the rest verified accurate
- [x] **That category count went stale again and is checked in CI now** (D-099).
      A category was added after the pass above, so its corrected "28" was wrong
      by its own rule, in copy about to be submitted to Apple and printed on a
      screenshot. `npm run test:cats` derives the number from `CATEGORIES`, so
      adding a category fails CI until the copy carries it. **Correcting the
      number is what happened last time; the check is the fix**
- [x] **Renamed "Meals & Entertainment" to "Business Meals"** (D-050), with a
      real migration: a `PRAGMA user_version` runner (there was none before),
      plus alias mapping on archive restore so old backups still import
- [x] **Schedule C line coverage audited against the 2025 form** (D-050). One
      real gap — line 20a — now covered by a new **Equipment Rental** category
      (TXF 299). Four lines stay uncovered on purpose because they are not
      receipt-shaped: 12 depletion, 16a mortgage interest (Form 1098), 19
      pension plans, 27a Form 7205
- [x] **Decided: moving trucks are line 20a** (D-068). Not a coin flip — the
      IRS draws the line by what the rental is FOR, so a car hired while away
      from home is 24a and a truck hired to move inventory is 20a. "Left where
      they land" was also wrong about where they landed: U-Haul was filing as
      **Insurance** and Penske as **Office Supplies**. Every brand keyword is
      scoped to the rental arm, because U-Haul self-storage is 20b and Penske
      Automotive is a dealership

### Engineering hygiene

- [x] **CI on pull requests** — `.github/workflows/ci.yml`: unit tests, `tsc`,
      a version-stamp check that would have caught the D-039 drift, and four
      ratcheted guards that each replaced a rule someone had to remember —
      Expo pins, OTA import safety (D-062), palette contrast, and permissions
      having features behind them (D-066)
- [x] **Android audited and explicitly parked** (D-047). The audit overturned
      the standing assumption: OCR is *not* the blocker —
      `expo-text-extractor` has an Android build, every other dependency does
      too, `app.json` already has the package name and adaptive icon, and the
      only `Platform.OS` branches in the app are a keyboard behaviour and a
      font name. It is parked because the parser is tuned on Apple Vision and
      Android uses ML Kit (a different engine, accuracy unknown, and the
      *unbundled* variant that pulls its model through Play Services — which
      needs a careful answer for the privacy label), plus a second store is a
      second everything, and tax season governs. Revisit after iOS ships, and
      start by collecting an ML Kit corpus

### Deferred, with reasons

- Native Control Center control (D-024) — needs a WidgetKit `ControlWidget`,
  which is SDK 56 / `@bacons/apple-targets` territory. The user-made Shortcut
  on `taxtrail://capture` covers it for now.
- Store every page of a multi-page receipt (schema migration)

---

## Now — get the dev client onto the phone

- [x] EAS project created and OTA-configured
- [x] Apple signing credentials
- [x] Native dependency set locked in before the one build
- [ ] Install the dev client on Tyler's iPhone
- [ ] Confirm the app runs, scans, and parses on-device
- [ ] Verify the version stamp reads `v1.0.0 (build 1) · js r1`

## Next — OCR quality, on device

The native modules are compiled in; the work is now all JS and ships over the
air.

- [x] Wire the **document scanner** into the capture flow, replacing the raw
      `expo-image-picker` photo path (js r3)
- [x] Multi-page capture for long receipts a single frame can't hold (js r3)
- [x] Receipt archive export — images can leave the device (js r3, D-016)
- [x] Restore from an archive — done, staged for the next build (D-040)
- [ ] Store every page of a multi-page receipt, not just the first (schema
      migration: one image per receipt today)
- [x] Parser diagnostics export — raw OCR text + what the parser made of it
      (js r4)
- [x] Classifier scoring harness, `npm run test:score` (js r4)
- [x] Pinch-zoom on receipt photos in review and detail (js r4)
- [ ] Add a regression fixture for every parser bug Tyler hits in real use

## Personal receipts — the returns use case (all JS, no build)

Tyler's idea: keep personal receipts separately from tax receipts, and find one
by searching an item or **scanning the product's barcode**, to get the original
image back for a return.

**Verified: no native work needed.** `expo-camera@55.0.21` is already compiled
into build 1 and exposes `onBarcodeScanned` / `scanFromURLAsync` for `upc_a`,
`upc_e`, `ean13`, `ean8`, `code128`, `code39`, `itf14`, `pdf417`, `qr`, `aztec`
and `datamatrix`. The whole feature ships over the air.

- [ ] Segmentation: a `kind` column (`business` | `personal`) with a tab or
      filter, so personal receipts never reach a Schedule C export
- [ ] Store OCR line items so an item search has something to match
- [ ] Barcode lookup: scan a UPC → match against stored line items → show the
      receipt image and the purchase date
- [ ] Return-window surfacing (a competitor already ships expiry alerts — see
      `docs/MARKET_REASSESSMENT_2026-08.md` §1)

## Then — monetization (all JS, no build required)

Decided in `DECISIONS.md` D-002. Nothing here needs a native build; RevenueCat
products are fetched at runtime. Dashboard/store config is being driven from
Atlas via the RevenueCat MCP (2026-08-02, checkpointed session — see STATUS.md);
the MCP's store-state tools proved able to create ASC products directly,
including the `ONE_WEEK` trial, so most of the console work below is API work.

- [x] RevenueCat project `proj63a7fa32` + restore behavior
      "Transfer if there are no active subscriptions" (D-012)
- [x] App Store Connect app record — **"ReceiptSnap: Expense Organizer"**
      (name "ReceiptSnap" was taken; D-013)
- [x] RevenueCat dashboard: iOS app `appc76b61980d`, entitlement `pro` (all
      three products attached, incl. the non-consumable), offering `default`
      with `$rc_monthly` / `$rc_annual` / `$rc_lifetime`; public SDK key
      issued (see STATUS.md)
- [x] App Store Connect: subscription group **ReceiptSnap Pro** with
      `receiptsnap_pro_monthly` ($6.99), `receiptsnap_pro_annual` ($39.99,
      7-day trial), `receiptsnap_pro_lifetime` ($99.99 non-consumable,
      **outside** the group) — created via MCP 2026-08-02; submission-time
      metadata (screenshots, privacy URL) still pending (STATUS.md)
- [x] Public RevenueCat Apple key wired into `src/lib/config.ts` (js r2)
- [x] Free tier enforced — `CaptureScreen` gates on `FREE_SCANS_PER_MONTH`
- [x] **Paywall at the 10-scan wall** — verified in code 2026-09-05, not just
      ticked: `CaptureScreen` gates on `gates.js`'s `isOverFreeLimit` and calls
      `presentPaywall()` at the wall, with `FallbackPaywall` behind it for the
      case where RevenueCat's own sheet cannot be shown. This checkbox was
      still open while the feature had shipped
- [~] Enrol in the App Store Small Business Program (15%) — **applied**, and
      Apple quotes over a month. Pure waiting; the 15% rate applies 15 days
      after the end of the fiscal month of approval, and it is not retroactive

## Before the production build — batch these, they each need a binary

The rename forces a new bundle identifier, which forces a build. Anything else
that touches `Info.plist` or entitlements should ride along in the same one.

- [x] **Clear a name and rename everywhere** — now **TaxTrail** (D-026).
      Bundle identifier changed, so a new provisioning profile is required
      before this build
- [x] **URL scheme + `capture` deep link** (D-024) — `taxtrail://capture`.
      Unlocks a Control Center / Lock Screen / Action Button button via a
      one-action user shortcut, plus Android launcher shortcuts. Staged
- [x] `expo-document-picker`, for restore-from-archive — staged
- [x] **App header reads TaxTrail** (D-040) — staged; build 2 still says
      ReceiptSnap
- [ ] Store every page of a multi-page receipt (schema migration)

## Sep–Oct 2026 — soft launch

- [x] Production build — build 2, `8fdd9bd0…`, 2026-08-21
- [x] Upload to App Store Connect / TestFlight — 2026-08-21
- [ ] Install from TestFlight and use it on a real receipt run
- [ ] App Store review submission (listing metadata, screenshots, privacy answers)
- [ ] Listing: subtitle "Private, on-device tax scans"; slot 2 carries the
      privacy claim, as claims about this app rather than a named comparison
      (D-086)
- [ ] App Review notes explaining on-device OCR, so the "no data" claim isn't
      challenged
- [x] `SKStoreReviewController` prompt after the 3rd successful scan (D-043;
      gentler in D-128, rides in 1.0.1)
- [ ] Targets: crash-free ≥ 99.5%, 50+ ratings at 4.7+ before January

## Nov–Dec 2026 — stage the season

- [ ] Mileage log. **Manual odometer entry ships via OTA; GPS tracking needs
      `expo-location`**, which is already compiled in — see D-006
- [ ] Quarterly estimated-tax reminders via local notifications (the off-season
      reason to keep the app installed)
- [ ] Year-end summary polish
- [ ] Tax-season metadata and screenshots submitted by mid-December
- [x] taxtrail.app for launch: **site v2 live 2026-12-23** (D-127), moved
      from `site-next/` over `site/` after Tyler's yes
- [ ] Creator campaign booked; Product Hunt scheduled for January
- [ ] Social Reels: the poster is built, dry run (D-134). Left: Tyler's
      one-time Meta setup (RUNBOOK, "Social auto-posting"), the five launch
      videos into `site/media/reels/`, queue entries, and his yes per post

## After 1.0.1 — one receipt, one tap (Tyler, 2026-12-23)

Apple's document scanner (VisionKit, `VNDocumentCameraViewController`) is
multi-page by design: after each capture it stays open for the next page, and
its Auto shutter can capture the same receipt again at once. Apple gives no
way to limit it to one page on iPhone; the plugin's `maxNumDocuments` is
Android-only. When it captures twice, our own "how many receipts" question
(`askPages`, D-092) then adds a second step. Tyler: about 99% of receipts are
one page.

- [ ] Code-only update, after 1.0.1 is released: a second capture whose text
      matches the first is dropped without asking; a one-line hint on the
      scan screen, "One receipt? Tap Save once it is captured"
- [ ] Build 10: our own one-shot camera that keeps what VisionKit gives the
      reader (edges found, perspective flattened, contrast raised: Vision's
      document segmentation plus a perspective correction), finishing on one
      capture, with "Add page" for a long receipt. Needs a build and a phone
      test; not before 1.0.1, so it cannot move the January 19 date

## Jan 1 – Apr 15 2027 — the revenue window

- [ ] Apple Search Ads, exact-match high-intent terms only, $10–20/day, kill
      anything above $60 CAC
- [ ] January intro offer: first year $29.99
- [ ] A/B the paywall via RevenueCat (remote-configurable, no build)

## After April 2027

- [ ] Retention features so the app has an off-season purpose
- [ ] Android evaluation. Note the Android config was never audited — the
      `RECORD_AUDIO` permission was removed, but the whole Android surface needs
      a pass before it's taken seriously
- [ ] Renew Apple credentials — **they expire 31 May 2027** and renewal requires
      an interactive Codespace trip (D-004)

---

## Build 7 — the batch that needs a binary

Each of these is inert until a native build reaches a device. Batch them; one
build, one credit, one TestFlight round.

- [ ] **Drop `expo-location` from `app.json`.** GPS mileage is ruled out, so the
      permission can never be justified. Last open half of D-066, and the one
      thing still blocking submission on its own.
- [ ] **`userInterfaceStyle: "automatic"`** — already committed, and it is what
      makes the appearance switch's "System" option follow the phone (D-077).
      Light and Dark already work over the air.
Not in the batch, though it is easy to think it is: **writing receipt image
paths relative** unblocks *after* build 7 ships, not inside it. It needs a
binary that already embeds r30 or later, which is what build 7 will be. It stays
under "Parked, deliberately" below until then.

## Parked, deliberately

**Read per-item tax flags to recover the true rate from grocery receipts.**
Safeway marks taxable lines "T" and the rest "S"; on the Aberdeen receipt $2.36
over the $25.96 marked "T" is 9.09%, the real rate, where tax over the whole
subtotal gives 1.67% (D-109). Parked because the letters are store-specific
(Honolulu Safeway prints "B" on everything), and a wrong guess yields a confident
wrong rate rather than an absent one. Worth doing per store, with fixtures,
once there are receipts from more than one chain that flag items.


~~**Settings screen reorganization, with collapsible sections.**~~ **Done in
r51** (D-111), riding in build 8 after the 2.1(b) rejection (D-110). Tyler
called it cluttered and badly organized on 2026-11-07 and asked for each
section's text and detail to collapse.

~~**Redesign, in the direction Tyler picks**~~ (`docs/DESIGN_REVIEW_2026-11.md`).
**Screens done**: Settings and the receipt editor in r54 (D-113), Capture,
Summary and Receipts in r58, the pop-ups in r59 (D-119), and the light page
moved to the canvas's warm off-white at Tyler's pick (D-125).

~~**Per-receipt tax-rate override.**~~ **Done in r52** (D-112). The review
screen's tax rate has a Change link; a typed rate is used for the receipt and
replaces the city's remembered rate, so one wrong city no longer means forgetting
them all.


**App Store creative assets (product page header, search results image).**
Apple's asset library offers these and we have uploaded none. Verified against
Apple's docs 2026-11-07 that they are **optional**, separate from screenshots,
and displayed only on iOS 27 / iPadOS 27 or later, so they reach almost nobody
at launch. Sizes are recorded in `docs/APP_STORE_LISTING.md`. Worth making once
there is a reason to design a 21:9 banner; not worth delaying submission.


- **Store receipt image paths relative, and migrate the existing rows.** r30
  reads both forms, and repairs a stale absolute path at the moment of use, but
  it still WRITES the absolute one on purpose: expo-updates can drop a phone
  back onto build 6's embedded js r28, which cannot read a relative path and
  would delete nothing while reporting success (D-075). **Unblocks when a
  binary embeds r30 or later** — then switch `processReceiptPages` and
  `saveRestoredImage` to `storeImage()` and add the migration that rewrites
  existing rows. Small, and entirely JS.

- **Siri / App Intents / a native Control Center control** — "Hey Siri, scan a
  receipt", and a control with our own icon that needs no user setup. Verified
  possible on our SDK via `@bacons/apple-targets@5.0.0` (`widget` / `app-intent`
  targets, built against `expo ^55`), but it means hand-written SwiftUI and an
  App Group entitlement — and an entitlement invalidates the provisioning
  profile (D-011), so it costs a credentials trip on top of a build. Expo's own
  `expo-widgets` is SDK 56+. Revisit at the SDK 56 upgrade. See D-024.
- **Android Quick Settings tile** — the true Control Center analogue. Needs a
  `TileService`; no Expo wrapper exists. Waits for the Android audit.
- **Live Text / VisionKit DataScanner** — real-time recognition in the camera
  preview. No maintained Expo wrapper; would need a custom native module.
- **A navigation library** — see D-009.
