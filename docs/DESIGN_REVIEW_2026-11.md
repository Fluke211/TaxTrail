# Design review, 2026-11-29

Tyler, on r52: Settings "does look better" but "still feels a bit clunky and
not intuitively organized", and he asked for the whole app to be looked at. He
also named the problem with most AI-made layouts: the same rounded squares and
rectangles every time.

The design canvas (private to Tyler's account):
https://claude.ai/artifact/AmorDApSzWh88VqFjBd1sc

## What the inventory found

A full read of every screen (`App.tsx`, the four screens, the modals and
`theme.ts`). The ones that matter most:

1. **The privacy claim is said about ten times**: header badge, its alert,
   three places on Capture (one a whole card for one sentence), Summary,
   Settings twice, the feedback composer, the paywall, the lock screen.
2. **Boxes in boxes.** Settings puts bordered rows inside bordered cards;
   Capture puts a bordered split box inside a bordered card; Summary puts five
   bordered export rows inside a card, each with a detached info button.
3. **Every action looks the same.** "Restore purchases" carries the same weight
   as "Upgrade"; five export rows are identical; Pro-only formats differ only by
   the text "· PRO".
4. **The archive is made on Summary**, while Settings is where the backup
   status lives and tells the user to go to Summary to fix it.
5. **Primary buttons come in four styles** (radius 10, 12 with glow, 12 without,
   14), and capitalisation varies (Save Receipt / Save Changes, Restore
   Purchases / Restore purchases).
6. **ALL-CAPS links look like field labels**: SPLIT THIS RECEIPT, SHOW RAW
   SCANNED TEXT, COPY RAW TEXT, REPORT A PROBLEM.
7. **Text glyphs stand in for controls**: checkbox characters for Refund and
   "+ tax", caret characters, an emoji receipt as a missing thumbnail, warning
   and star emoji in the confidence line.
8. **In light mode inputs vanish** on the Capture review card: `bg2` and `card`
   are both white, so only a hairline shows.
9. **Capture's review and a saved receipt's editor disagree**: Refund vs Refund
   (negative amount), TOTAL relabelled REFUND on one only, splits editable on
   one only, raw text viewable on one and copyable on the other.
10. **Refunds print as "$-130.87"**, which `CaptureScreen.tsx` itself says never
    to do, and look identical to purchases in the list.
11. **Summary's totals ignore the year chips**, which sit lower down inside
    Export, so a range appears to apply that does not.
12. **Jargon**: Schedule C, MAIN TAX CATEGORY, COGS, TXF, OCR, "derived from
    receipt", "low confidence", js r##.
13. **Notch spacing is hard-coded** (paddingTop 54 to 64) in five modals rather
    than read from the safe area.

## Settings, reorganised (shared by all three directions)

Grouped by what the person is trying to do, top to bottom:

1. **Plan**: TaxTrail Pro and its state, Manage, Restore.
2. **Your receipts**: how many are on the phone, when the last archive was
   made, **Make an archive** (here now, not only on Summary), Restore.
3. **Lock**: Face ID as a real switch.
4. **Appearance**: System, Light, Dark.
5. **Sales tax rates**: how many cities are learned, forget them, and the note
   that one city is fixed by changing a rate on any of its receipts (r52/r53).
6. **Help**: feedback, email, privacy policy.
7. **Delete all receipts**, last, with its warning in view.

Long explanations become one-line footnotes with a "learn more"; the four
backup paragraphs move behind it.

## Three directions, the same structure

| | A · Ledger | B · Native | C · Receipt tape |
|---|---|---|---|
| Look | ruled bookkeeping page: hairlines and double rules, no boxes, numbered sections, figures in a mono face | Apple's own grouped lists, switches, footers | each section a printed receipt strip: mono type, dotted leaders, torn edges, stamped status |
| Strength | distinctive and calm; numbers line up like a ledger, which is what tax records are | instantly familiar, least to learn, matches iOS | unmistakable; the app looks like its subject |
| Cost | custom rows and switch in RN, modest | lowest; mostly restyling | highest; torn edges need SVG, mono text is slower to read in long passages |
| Risk | can feel austere | looks like every well-made iPhone app | novelty can wear; harder to keep accessible |

Each direction is drawn for Settings and for the saved receipt Tyler
screenshotted (Bell St. Landing, $28.88).

## Decided

**Tyler picked A, Ledger, with native-style switches** (2026-11-29, D-113).
Settings and the saved-receipt editor are done in r54; Capture, Summary and
Receipts in r58 (D-119), after Tyler said Settings no longer matched the rest.

## Next

Tyler picks a direction (or a mix). Then: Settings and the receipt editor in
that direction first, one JS revision, OTA, his reaction; then Capture, Summary
and Receipts in the same language, fixing the list above as each screen is
touched. All JS, no build, except that it should land before build 8 is cut so
the reviewed binary carries it.
