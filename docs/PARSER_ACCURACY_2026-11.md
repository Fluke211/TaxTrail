# Making the scanner really accurate

2026-11-30 · Analysis and measurements · Decision record: D-114

Tyler asked, while build 7 waited on Beta App Review: is there anything clever
we can do to make receipt data entry really accurate, given that his own
receipts are one drop of an ocean of receipt forms?

## The answer, short

1. **The OCR engine is not the weak link, and neither is the number of
   formats.** What we keep from the engine is. Apple Vision tells us where every
   piece of text sits on the page. The module the app uses throws that away and
   keeps only the words, so a receipt's labels and its prices arrive as two
   separate lists, twenty lines apart. The worst batch so far (D-095) was
   column layouts and percentages mistaken for tax rates, and the column
   failures are this.
2. **The ocean is smaller than it looks.** Most small-business receipts come
   from a handful of point-of-sale systems, and a receipt's arithmetic is the
   same whatever its layout.
3. **So the plan is to let each receipt prove itself**, and to ask the user only
   when it cannot. A silent wrong number is the failure that matters for a tax
   record. A question the user answers in two seconds is not a failure.
4. **All of that was measured today, not reasoned about.** Real Apple Vision
   now runs in CI, free, which lifts the objection D-041 had to image data.

## What was measured, and how to rerun it

### Real Apple Vision runs in CI, free

`.github/workflows/ocr-bench.yml` runs on a `macos-26` runner (standard macOS
runners are free on public repositories). `tools/ocr-bench/vision-probe.swift`
draws three receipts at the 1600 px width `ocr.ts` hands Vision, and reads them
with exactly the call `expo-text-extractor` makes.

What the runner reported, which is what the app gets because it sets nothing:

| Setting | Value |
|---|---|
| macOS · Xcode | 26.7.2 · 26.6 |
| `VNRecognizeTextRequest` revision | 3 (the current one) |
| Recognition level | accurate |
| Language correction | on |
| Minimum text height | 0, so small print is not dropped |
| Languages | en_US |

**It reproduces the defect we see on the phone.** On the drawn café receipt the
app's view is `Subtotal / Tax / Tip / Total`, then four lines later
`$4.00 / $0.19 / $0.80 / $4.99`. That is the same signature as the real coin-op
receipt in the corpus. The warehouse receipt does the same thing as the real
Costco ones: every item name, then every price.

**Not yet proven:** that the runner reads exactly as an iPhone does. The runner
is a virtual Mac, and its log shows it has no direct path to Apple's image
hardware. The fix is a parity test (below).

### Positions fix the column split

`tools/ocr-bench/prototype/layout.js` rebuilds printed lines from the positions
Vision already returns. It was tested on 12 images: 3 receipts, each drawn
clean, tilted 1.2° and blurred, tilted 3°, and as a faded thermal print.

| | Today's text | Rebuilt lines |
|---|---|---|
| Label and price on one line | n/a | **120 of 120** |
| Total, tax, subtotal and date right | 44 of 48 | **48 of 48** |

Two approaches failed on the way, and are recorded so nobody retries them:

- **Vision's own corner points** report a level line up to about 1°, so on a
  photo tilted 1.2° the prices sat half a line below their labels.
- **Searching for the angle that makes the fewest lines** finds a wrong angle
  as often as the right one, because tilting by one line's worth pairs every
  label with its neighbour's price and makes just as few lines.

What worked is the receipt's own margins. Labels are printed flush left and
prices flush right, so on a tilted photo each margin is a straight slanted
edge, and an edge has no "one line off" answer. The measured tilt came within
about half a degree of the drawn one every time.

### A live defect, found on the bench's first run

A cash sale in this column layout records **the cash handed over as the
total**: $60.00 for a $55.87 sale, on all four renderings. It is the same
family as the Safeway cash receipt in D-109, in a layout the corpus has never
held. With lines rebuilt, the parser gets it right.

### The self-check

`tools/ocr-bench/prototype/selfcheck.js` reads only the OCR text and the
parser's answer, and changes nothing. It treats evidence by strength:

- **Strong:** subtotal + tax = total, cash tendered minus change = total, and a
  printed rate times its base = the tax.
- **Weak:** the same figure printed twice, which a coupon can also do.
- **Contradictions:** subtotal + tax is printed and the total is below it, or a
  card line carries a bigger figure, or the tax is over 12.5% of what it was
  charged on. A contradiction beats weak evidence.

`tools/ocr-bench/prototype/retro.js` runs every parser version we shipped over
today's corpus and asks whether each money mistake would have been flagged:

| Parser version | Money wrong | Flagged | Saved silently | Right but asked |
|---|---|---|---|---|
| r26, before real receipts | 24 | 24 | 0 | 4 of 16 |
| r35 | 8 | 8 | 0 | 11 of 32 |
| r40 | 2 | 2 | 0 | 14 of 38 |
| r50, today | 0 | 0 | 0 | 16 of 40 |

Every money mistake ever shipped, 50 across the versions, would have been
asked about instead of saved. **The caveat, stated with the number:** the
self-check was written while looking at these same 40 receipts, so this is
optimistic until it meets receipts it has never seen.

**Superseded (D-115).** An independent review broke this prototype: some of
the rules behind that 50 of 50 also endorsed wrong totals (a cash sale's change
read as a tip, among others). The version that ships, `selfCheck.js`, never
reads a wrong figure as "adds up" on any of the 360 historical parses, and asks
loudly about 37 of the 50 mistakes rather than all of them.

**It asks too often today: 16 of 40 correct receipts.** Nearly all of those are
column-split receipts, where it cannot tell which figure belongs to which
label. On the bench, rebuilt lines took "verified without asking" from 4 of 12
to 8 of 12. The other 4 are the café receipt, whose tax only proves against
Honolulu's rate, which the app remembers and the prototype does not.

### Checked and ruled out

| Idea | Finding |
|---|---|
| Apple's document reader, `RecognizeDocumentsRequest` (iOS 26) | **Found no table on any receipt**, and returned lines in the same split order. It does find addresses well. |
| Turning language correction off | **Worse.** It read KAMEHAMEHA in Cyrillic, Total as Iotal, TRN as IRN. Keep it on. |
| Vision's runner-up readings | They mostly drop a letter, and confidence comes in steps of 1.0, 0.5 and 0.3. Little to gain. |
| WildReceipt, SROIE datasets | No licence could be confirmed. Not used. |
| CORD dataset | CC BY 4.0, but Indonesian, with no cents. Useful for layout only. |

## Why the ocean is smaller than it looks

- **Point of sale systems print most small-business receipts.** For small and
  independent restaurants, Baird estimates Clover at about 20%, Toast at about
  17%, Square at about 13% and Global Payments at about 11% (January 2026,
  reported by Restaurant Dive; secondhand, and it excludes the top 250
  chains). Four systems, roughly six in ten of those restaurants.
- **Three of Tyler's receipts already share one template**: the coin-op and
  Tom's Watch Bar slips print the same "Tip percentages are based on the check
  price" guide.
- **The chains print their own**, and the chains that matter number in the
  dozens, not thousands. Costco, Safeway and City Mill are already in the
  corpus.
- **The arithmetic is the same everywhere.** Subtotal + tax = total, tendered
  minus change = total, rate times base = tax. A check built on that does not
  need to have seen the format.

Sources: [Restaurant Dive on Baird's estimate](https://www.restaurantdive.com/news/toast-clover-battle-for-small-eateries/809137/),
[GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners),
[macOS 26 runners GA](https://github.blog/changelog/2026-02-26-macos-26-is-now-generally-available-for-github-hosted-runners/),
[RecognizeDocumentsRequest](https://developer.apple.com/documentation/vision/recognizedocumentsrequest),
[Humans in the Loop receipt dataset](https://humansintheloop.org/resources/datasets/free-receipt-ocr-dataset/),
[CORD v2](https://huggingface.co/datasets/naver-clova-ix/cord-v2).

## The plan, in order

| # | What | Build? | Effect |
|---|---|---|---|
| 1 | Self-check on every receipt | No, an OTA | Wrong numbers stop being saved silently |
| 2 | Keep Vision's positions | One build, shipped switched off | Fixes the column split at the source |
| 3 | Grow the bench | No, CI only | Thousands of test receipts in Vision's own output |
| 4 | Learn from corrections, per store | No, an OTA | The second receipt from a store is right |
| 5 | Apple's on-device model as a referee | A later build | Settles what the arithmetic cannot |

### 1. The self-check (JS only)

Each receipt shows either that it adds up, or which figure to check and why,
in plain words: "Subtotal and tax make $132.23. The total reads $132.41." It
is a quiet line on the receipt, not an alert, because a prompt that fires on
four receipts in ten gets ignored. It uses the city's remembered rate as
evidence, which the prototype could not. When it flags one, it offers "Report a
scanning problem" with the text attached, through the Mail composer as today,
so the privacy label is untouched (D-059).

**The measure that matters becomes the silent-error rate**: wrong money saved
without a question. Target zero. "Verified without asking" is the convenience
number, and it rises as the parser improves.

The cash-sale defect above is fixed in the same revision, with its fixture.

### 2. Keep the positions (native, one build)

A small module of our own in `mobile/modules/`, making the same Vision call
but returning each fragment's text, four corners and confidence, plus the image
size. SDK 55 finds modules there on its own (`expo-modules-autolinking` 55.0.25
searches `./modules` by default), and the Expo Modules API is New Architecture
native, so no third-party package comes in. It asks for no new permission.

The parser then reads the receipt **both ways**, today's text and rebuilt
lines, and the self-check keeps whichever one proves itself. A receipt the
current parser already handles cannot get worse, because its reading is still
there. The parser diagnostics export carries the positions too, so the real
corpus grows with them.

**It ships switched off and is switched on over the air** after a test on
Tyler's phone, and back off the same way. Native code only arrives with a
build, so the question is which build: see below.

### 3. Grow the bench (CI only, free)

- Draw the synthetic generator's receipts instead of writing them as text, and
  read them with real Vision. Its ground truth is exact, and Vision supplies
  the error modes D-041 said text could not.
- Template families: the Toast, Clover and Square layouts, grocery, warehouse,
  hardware, the gas pump, the hotel folio, parking.
- Damage: tilt, blur and faded ink (done), then curl, shadow and crumple.
- The Humans in the Loop set: 192 real US restaurant receipts, CC0, with
  totals, tax and tips labelled.
- Score it on every pull request that touches the parser, and report the
  silent-error rate.
- **Parity test:** one receipt with nothing personal on it, scanned on Tyler's
  phone. Its photo and the phone's text go in the repo, and the runner reads
  the same photo. If the two agree, the bench speaks for the phone.

### 4. Learn from corrections, per store (JS only)

When the user corrects a total and the right figure is printed on the receipt,
remember for that store which line held it ("at Costco, the AMOUNT line"). The
next receipt from that store starts there. On the phone only, next to the
merchant and rate memory that already exist.

### 5. Apple's on-device model as a referee (later)

Only for receipts the self-check cannot settle, and only allowed to choose
among figures printed on the receipt, with the arithmetic still the judge. It
never supplies a number. Expo published its own module for this, `expo-ai`,
on 2026-11-27. It is version 0.3.0, marked as a preview, and requires iOS 16.4
where the app supports 15.1. The model runs only on Apple Intelligence devices.
From iOS 27 it can look at the photo itself, which needs an Xcode 27 build.
Worth doing after 1 to 4, on whatever they leave.

### Parked

Digital receipts. A PDF or emailed receipt has exact text, so the most
accurate OCR is none at all. It needs a share extension, which is its own
native project.

## What this asks of Tyler

- **Now:** nothing. The bench and the prototypes touch neither the app nor any
  build.
- **When the self-check is ready:** a yes to publish it, as an OTA.
- **A decision on build 8:** whether the positions module rides in it, switched
  off. The recommendation: **yes if it is ready and preflighted by the time
  the iPad test passes, and do not hold build 8 for it if it is not.** Build 8
  exists to fix the App Review rejection and nothing should delay that. But a
  module nothing calls changes no behaviour, and the next build after 8 could
  be weeks away.
- **Optional:** one receipt with nothing personal on it, for the parity test.

## Files

- `.github/workflows/ocr-bench.yml` · runs the probes on a macOS runner
- `tools/ocr-bench/vision-probe.swift` · draws receipts and reads them with Vision
- `tools/ocr-bench/docs-probe.swift` · tries `RecognizeDocumentsRequest`
- `tools/ocr-bench/fixtures/` · Vision's fragments and positions for the 12 images
- `tools/ocr-bench/prototype/selfcheck.js` · the self-check
- `tools/ocr-bench/prototype/layout.js` · lines rebuilt from positions
- `tools/ocr-bench/prototype/retro.js` · `node tools/ocr-bench/prototype/retro.js`
- `tools/ocr-bench/prototype/layout-test.js` · `node tools/ocr-bench/prototype/layout-test.js`
