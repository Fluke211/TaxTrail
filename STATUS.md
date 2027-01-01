# Status

**Last updated:** 2027-01-01 · Update this file at the end of every working session.

**Launch checklist: [issue #110](https://github.com/Fluke211/TaxTrail/issues/110).**
That is the live list of what stands between here and the App Store, kept
current as things land. It is an issue rather than a file so Tyler can tick a
box from his phone and so checking one off does not need a pull request. This
file still holds the situation; #110 holds the remaining work.

| Artifact | Version | State |
|---|---|---|
| PWA (`index.html`) | **v5.5** | **RETIRED** (D-021) — proof of concept. Do not modify: Tyler's unexported receipts live in its browser storage. |
| iOS app (`mobile/`) | **v1.0.0 (build 8) · js r62 live · RELEASED on the App Store 2026-12-11** | Build 6 opens on Tyler's phone with real icons, which confirms the expo-font pin (D-072). It is the first binary whose **embedded** bundle runs, so the first that is submittable. Build 6 is in `LIVE_BUILDS` (D-074). r30 (live 2026-09-02, group `859ae2fc`) fixed receipt photographs, which stopped rendering because iOS moved the app's Data container (D-075). **r31 confirmed on device 2026-09-03** (live, group `c4c3357e`): the Face ID lock works, and the app's own palette switches to Light over the air on build 6. Whether the window override reaches the SYSTEM surfaces is still unverified (D-081). **r33 published 2026-09-05** (live, group `27cf5272`), carrying r32 and r33 together: the type scale raised twice (D-080, then D-082, to "readable without young eyes"), and light mode's surfaces rebuilt after they measured 1.07:1 between a card and the page under it (D-083). **Confirmed on device 2026-09-05:** the type sizes and the light palette both read well, and the capture screen fits an iPhone 14, though barely. **r34** (live 2026-09-06, group `a7f13686`) gives it another 24 points by moving the privacy elaboration into the ON-DEVICE badge, which is tappable now (D-084). **Build 7 built and submitted to TestFlight 2026-09-06** (EAS `853275f8`, from `88a5061`): it drops `expo-location`, which closes D-066 and was the last thing blocking submission on its own (D-085). It is in `LIVE_BUILDS`, which cleared the publish guard, so OTA updates work again. Apple finished processing it the same day: **build 7 reads VALID and installable** in App Store Connect. **Build 7 confirmed launching on device 2026-09-07.** Monthly and annual sandbox purchases both work. **r35 is the first fix round driven by real receipts**: Tyler scanned 24 and sent the diagnostics, which found sales tax wrong or missing on 12 of 18, the total wrong on 3, and the merchant wrong on 4 (D-087, D-088, D-089). All but one are fixed, and that one was photographed upside down. The corpus tripled to 30 real receipts at zero expectation mismatches. **r35 published 2026-09-14** (live, group `5723d853`). Device feedback on it found that the app learned every parser guess as though it were a correction, so no parser improvement could reach a store already scanned; **r36** fixes that, adds duplicate detection and keeps the user on Capture after a save (D-091). **r36 published 2026-09-14.** **r37** closes the gap D-091 named: a remembered name can now be forgotten from the merchant field, and a correction replaces the old entry instead of stacking beside it. It also asks what a multi-page scan is rather than fusing two receipts, lets a refund be entered by hand (iOS decimal-pad has no minus key), stops dropping a refund's sales tax, keeps the keyboard off the notes field and levels the TOTAL and SALES TAX boxes (D-092). **r37 published 2026-09-14** (group `6e3b8676`). Tyler then sent the full 28-receipt archive with images and OCR, including **four rescans of slips already in the corpus**, which is what exposed the Safeway totals report he could not describe: a coupon-savings block was being read as the grand total ($0.50 for a $48.42 receipt), and an award banner whose year OCR mangled was being read as the merchant. Both fixed in **r38**; corpus grown with the two defects pinned as failures first (D-093). **r38 shipped one of those fixes wrong.** Widening the award-banner filter to "best" plus any four digits also swallowed real names like "America's Best 4412", a national chain, losing the merchant on every one of its receipts; the probes only ever put "best" first, never last before the number. A parallel agent review caught it after r38 was already published. Reverted in **r39**, which also corrects the corpus from a claimed 37 receipts to 31 distinct ones (six were duplicate texts) and adds a gating `test:corpus` so that cannot recur (D-094). The Hele rescan merchant is a known failure again, pinned as one and red in every score run. **2026-10-08: Tyler sent 36 receipts, eight new, and they are the worst batch yet.** Three get money wrong, including an $11.00 tip dropped off a business meal and a Costco subtotal read as the total, and two teach the app a wrong sales-tax rate for a whole city (a service fee read as 4%, a suggested-tip percentage read as 2%). Every one is a column-layout failure or a percentage mistaken for a tax rate. Corpus 31 to 39 with all ten defects pinned red (D-095). **The three money defects and both rate poisonings are fixed in r40** (D-096), each proved by arithmetic the receipt prints itself: a tip read out of a column block, a tip row inside the totals block so the tax can no longer be mistaken for it, an OCR-damaged total repaired from a sum the receipt prints twice, and a scanned percentage overruled by the proved ratio. Probing the rate rule found the first version of it was a regression on food-exempt grocery bills, so it is one-sided now. **The adversarial review finished before the merge this time, which is the point of D-094, and it broke three of the four changes** plus found a fourth money defect: Mamaya's sales tax was the tip ($2.29 where the receipt charged $0.72), and the first corpus pin had copied Tyler's stored value as ground truth. All fixed and pinned by their own reproductions. **r40 published 2026-10-08** (live, group `364a11c5`), after **r38** (group recorded in the r38 run) and **r39** (group `b4274e5d`). A second round then broke the one change the first reviewers had not seen, on a layout City Mill really prints, and surfaced a poisoning the 25% rate bound had always allowed (an 18% gratuity stored as a city rate; the bound is 12% now). Seven reds remain, all non-money: two merchant names, a date, the Hele banner and an airport Starbucks tax. **r41 answers the backup question that was holding launch up** (D-097). It turned out most of the answer already shipped and nobody was told: nothing excludes the app's files from backup, so iCloud Backup already carries the receipts, and the archive export already goes through the iOS share sheet, so iCloud Drive, Dropbox and Google Drive were always destinations. r41 states that plainly in Settings and counts how many receipts no archive holds, while refusing to claim anything is "backed up", which iOS does not let us know. CloudKit, third-party SDKs and an R2 bucket of our own were all rejected, with reasons. **r41 published 2026-10-19** (live, group `957b315a`). **r42 clears the last seven reds** (D-098): a hyphenated Clover date that left a receipt undated, a branch city carried into the merchant name, a two-line logo beating the whole name printed below it, an OCR-damaged award banner read as a bracket rather than by widening the accolade year gate that r39 reverted, a lower-case logo title-cased, and an airport Starbucks totals block that never prints the word "Total" and so recorded no subtotal and no sales tax. Probing the date fix found a worse defect underneath: the "REG 5 JUNIOR 2026" bug is recorded as fixed and was, in one branch of three. **The corpus is at 39 receipts with zero expectation mismatches for the first time**, and unit tests are 331. The parser work driven by Tyler's archive is done. **r42 published 2026-10-20** (live, group `89ccaf3d`). Checking what was actually left for Tyler then found a listing defect: the copy said 28 tax categories and it is 29, a number already corrected once that went stale when a category was added, in copy one paste away from Apple. `npm run test:cats` derives it from the code now, so adding a category fails CI until the copy carries it (D-099). **Screenshot slots 3, 4 and 6 are built and ready to upload**; slot 5 needs a retake because the year filter showed 2028 and 2009 from stale stored dates, and slot 1 waits on a new receipt. **Shooting them is what found D-100.** Tyler corrected a batch of receipts by hand and reported three things about the edit screen: the date field stored whatever order he typed, so a receipt dated `7-25-2026` was in **no per-year export**, matched no year filter and sorted above everything, with no symptom anywhere; the total appeared to refuse two digits of cents, which was the resting display and never the stored value; and Delete and Save Changes scrolled off the bottom. All three fixed in **r43**, with a migration that repairs rows already saved. **r43 published 2026-10-28** (live, group `01f9c78f`), and Tyler confirmed on device that the dates repaired themselves and the pinned footer reads well. **r44** pins the merchant name and the close control the same way, after he pointed out they scrolled off a long receipt, and right-justifies the second link (live, group `af2ce280`). **Shooting slot 1 then found D-101**: a Starbucks app receipt headed `Mobile order` was filed as a **vehicle expense**, because category keywords were matched as plain substrings and `mobil` is inside `mobile`. The same bug read `MARCO'S PIZZA` and `ENTIRE ORDER 10% OFF` as fuel. Keywords are whole words in **r45**. **r45 published 2026-11-05** (live, group `e85adf41`). **All six screenshot slots are now built** at 1290x2796 from dark-mode captures, after a round where the phone was in light mode and slot 2's dark-on-dark design broke. Reading the finished hero slide then found **D-102**: the category came from the remembered-merchant classification and the confidence from the earlier one that returned Uncategorized, so a match scoring 27 was labelled low confidence. Fixed in **r46** (live, group `ecc977e6`), and Tyler then asked the better question: should a field report a confidence score at all once the user has had to correct it? **r47** says no (D-103). A category reached through a saved merchant name records its source rather than borrowing the parser's scale, which matters because that field is stored and feeds the diagnostics export, where r46's "high" would have inflated measured parser accuracy. The same question exposed a second defect: forgetting a remembered name kept the category that name had produced, so the app credited itself with high confidence using a name it had just been told was wrong. **r47 published 2026-11-05** (live, group `33ebb23a`), and it fixed the wrong half: the real defect was that picking a category from the list left the parser's confidence behind, so the app called the user's own choice "auto-categorized" on a receipt it had scored zero. Fixed in **r48** (D-104), which also records why it took three revisions: the first report said "manually altered" and the category picker is the only place a category is manually altered. **r48 published 2026-11-06** (live, group `311f87ac`). A rescan of a Costco receipt then reported "12% printed on receipt" where the paper says 4.712%, and exposed **D-105**: `taxMemLearn` still refused only rates above 25%, so the write gate was looser than the 12% read gate r40 established, and nothing anywhere could clear a city rate already poisoned, not even deleting every receipt. Both fixed in **r49**, which adds a `WHAT TAXTRAIL REMEMBERS` card. Why that scan read 12% is still open and needs the bad scan's OCR text. **Tyler completed the age rating and published App Privacy on 2026-11-06.** The label reads "Data Not Linked to You - Purchases", used for App Functionality and Analytics, which is exactly what D-022 says it has to be: RevenueCat forces the Purchase History row, so "Data Not Collected" was never available. **The six screenshots then failed to upload, all at once**, because the size this repo had recorded in three places was stale: App Store Connect organises screenshots by device class now and the iPhone tab refuses 1290x2796. They are rebuilt at **1179x2556** by scaling the 1290-wide design, and checking them found three caption line-break defects that no one could see in a PNG, one of which had been shipping since the slide was written (D-106). **Tyler is enrolled in the App Store Small Business Program** (accepted, confirmed 2026-11-06), so the 15% rate is secured before the first sale, which is the one thing about it that could not be fixed later. **The "header and search results" creative assets are optional** and reach only iOS 27 or later, verified against Apple's own docs, so they are parked rather than missing. **Screenshots uploaded, product page fields and App Review notes saved 2026-11-07.** Export compliance needs no answer, since `ITSAppUsesNonExemptEncryption: false` is set. **What stands between here and Submit is the purchase configuration, not metadata**: the Paid Applications agreement must read Active, the Pro products must be attached to this version and Ready to Submit, and each subscription needs a review screenshot and localized name. If products do not load, `purchases.ts` shows "Purchases not configured - TaxTrail Pro is unavailable in this build", which is what a reviewer would see, so this is a Guideline 2.1 risk rather than a cosmetic one. Checking that on 2026-11-07 found the agreement had **lapsed**, and Tyler reactivated it. **Submission is now blocked on one thing only: the three Pro products sit at "Prepare for Submission", which Apple defines as created but added to no submission.** Each needs "Add for Review" to reach "Ready for Review", or the version ships with a paywall that cannot work. The subscription App Review screenshot is also still a black placeholder, where Apple requires one that "clearly shows the item or service being offered"; `tools/screenshots/review-shot.js` resizes a raw phone grab to an accepted 1179x2556 for it. Retention messages and the 1024x1024 promotional image are deliberately skipped, being required only for product-page promotion or win-back offers. Manual release is set. **Lifetime stays** (Tyler, 2026-11-07), matching D-002, and all three display names now read Pro Monthly, Pro Annual and Pro Lifetime under the group name TaxTrail Pro. **The live RevenueCat paywall template fails Guideline 3.1.2** (D-107): no period on the prices, no auto-renewal disclosure, no Terms or Privacy links, and it preselects monthly against D-002. It must be fixed before review, not after, even though it is dashboard configuration that needs no build. **A v2 paywall was built through the API instead and is PUBLISHED at revision 10:** all three packages, annual preselected and tinted, the auto-renewal disclosure in the sticky footer, Terms and Privacy pointing where they should, the app palette rather than the template purple, and all five benefits visible with the privacy line third. RevenueCat's AI audit passes every App Store compliance row. Published 2026-11-07, and the live screen proved three things the editor could not: the prices are real ($39.99 / $6.99 / $99.99, not the editor's placeholders), SAVE 52% computes correctly, and the 7-day trial is genuinely configured, which this project had warned not to advertise until confirmed. **Settled at revision 12, published**, with the close button a 36pt glyph in a 44pt circle. **TaxTrail 1.0 (build 7) was SUBMITTED to App Review on 2026-11-08.** Content Rights answered No, build 1.0 (7) selected, price tier Free, the App Review screenshot retaken from the live paywall at 1179x2556, and the three Pro products added to the submission. Release is set to MANUAL, so approval does not put it on sale: Tyler chooses the moment. **REJECTED 2026-11-11 under 3.1.2**, and not for the paywall: the App Store **description** carried no Terms of Use link, which 3.1.2 requires on the product page separately from the in-app offer screen that D-107 fixed (D-108). **Metadata only, no new build.** The three IAPs and the subscription group were accepted and read "Ready for Review"; only the app version bounced. The corrected description, 2188 characters of 4000, was pasted into App Store Connect and **TaxTrail 1.0 (7) was RESUBMITTED on 2026-11-11.** Release is still MANUAL. **js r50 is built and merged but NOT published**: a cash Safeway receipt from Aberdeen read the cash tendered as its total, lost its tax, and took a savings percentage for a printed tax rate, and fixing that exposed that derived rates were being learned for cities (D-109). It is held off the `production` channel while App Review runs, so the reviewer sees the submitted bundle. **Publish r50 after approval and before pressing Release.** **Checked through the App Store Connect API on 2026-11-23** (new `step: asc-review`): version 1.0 and submission `27869d0f` are both `WAITING_FOR_REVIEW`, resubmitted 2026-11-11 02:32 UTC, all five items queued. Twelve days, against Apple's stated 90% within 48 hours, but nothing is waiting on us: the resubmit went through. Multi-week queues were reported publicly from October 2026, and Apple's statement did not address them. **Re-checked 2026-11-26, day 15: unchanged.** A daily watcher now runs it: scheduled task `trig_011VZpnEmdcvWkmVzf8JnmCe`, 7:32 AM Hawaii time, firing into the session that created it. It dispatches `step: asc-review` and pings Tyler only when the state changes, by Claude app push and a Slack DM to his own account (which Slack does not buzz for, so the push is the ping and Slack is the record). On approval or rejection it pings and then disables itself. It is told never to publish r50 or release anything. **REJECTED 2026-11-27 under 2.1(b) App Completeness**, found by that watcher the next morning, which then disabled itself as designed: "we were unable to make any purchase", on an iPad Air 11-inch (M3) running iPadOS 27.2.1, so in iPhone compatibility mode. Only the app version bounced. **Every configuration cause on record for this rejection is ruled out through the APIs** (D-110): agreement active, all three products fetchable, RevenueCat holding both Apple keys, the offering carrying only App Store products, the app shipping the right SDK key. **What has never been tested is a purchase through the paywall that shipped**: the September sandbox purchases went through the v1 template, the v2 paywall has only been looked at, lifetime has never been bought, and no iPad has ever run the app. So the next step is a reproduction on Tyler's phone, not a code change. **On his iPhone it does not reproduce** (2026-11-28): Monthly bought through the live paywall, and Pro switched on. **RevenueCat's record of the review session shows no purchase ever reached it**: one app open at 21:54 UTC on 2026-11-27, one minute before Apple's message, and nothing else. The failure happened inside StoreKit on the review device. It also showed that the reviewer ran build 7's embedded **js r34**, not r49, because a fresh install's first launch always runs the embedded bundle; every new user's first session will too, until a build embeds a newer one. Next is an iPad test, then a reply to App Review and a resubmission. **Tyler decided 2026-11-28: iPad test first, then build 8, carrying everything held for approval.** That is **js r51** (built, held): r50's receipt fixes, a message for every failed purchase in place of silence (D-110), and the Settings reorganization he asked for on 2026-11-07, its explanations folded under Details (D-111). Build 8 also replaces build 7's embedded r34, so the reviewer and every new user start on current code. **For the iPad test, Mya joins TaxTrail's TestFlight with her own account** (she is already an external VaultVision tester, through its public link). TaxTrail had no external group, so `step: asc-testflight` created "Family and friends" with a public link and **submitted build 7 to Beta App Review on 2026-11-28**. Once approved, Tyler copies the link from App Store Connect and sends it to her. Build 7 expires 2026-12-04. Details and the full revision history are in `docs/APP_STORE_LISTING.md`; the configuration itself is snapshotted at `tools/paywall-v2-draft.json`. The review notes were stale until 2026-11-07: they omitted Face ID, which build 7 really ships and really prompts for, and still carried a warning not to mention it. **Both open tax-rate questions are answered (2026-11-28, D-112).** The 12% gates stay where they are: a few US towns now charge more than 12% combined (Gillham, Arkansas, 12.625%), so lowering them would refuse real rates. The per-receipt override he asked for after saying the Settings forget felt like nuking data he wants to keep is **built in js r52**: on the review screen the tax rate has a Change link, and a rate typed there is used for that receipt and replaces that city's remembered rate. **r51 published 2026-11-28** (live, group `a74b7b56`) at Tyler's go-ahead, since nothing is in review. **r52 published 2026-11-28** (live, group `dfeb7687`) at his yes. **r53 built, held**: the rate line on saved receipts too, because that is where Tyler looked for it. **A redesign is under way at his request** (2026-11-29): Settings still felt clunky and not intuitively organised, and he asked for the whole app to be looked at without the look every AI-made layout shares. `docs/DESIGN_REVIEW_2026-11.md` holds the inventory's findings, one reorganised Settings structure, and three directions drawn on a design canvas (Ledger, Native, Receipt tape). **He picked Ledger, with native switches** (D-113). **r53 published 2026-11-29** (live, group `123f6e94`). **r54 published 2026-11-29** (live, group `a282d34f`): Settings and the saved-receipt editor redone in Ledger, the first two screens; Capture, Summary and the receipt list follow. **Accuracy analysis (2026-11-30, D-114)**: real Apple Vision now runs in CI on a free macOS runner and reproduces the phone's column split; rebuilding lines from the positions Vision already returns fixed it on all 12 drawn images, and a self-check would have flagged all 50 money mistakes ever shipped. Nothing in the app has changed yet; the proposals and the build 8 question are in `docs/PARSER_ACCURACY_2026-11.md`. **Tyler approved all five steps the same day, and a build when ready.** **js r55 published 2026-11-30** (live, group `909f2a0a`, PR #156): a "Check this" line when a receipt contradicts a figure, and never an "adds up", after two independent reviews broke that claim (D-115); the CASH TEND fix; and the two receipt modules for build 8, switched off, proven on a free macOS runner to compile in Release with FoundationModels weak-linked, so iOS 15 to 25 still launch. **js r56 built, not published**: state and county tax are added together when the receipt proves it (D-116), and a third review closed two ways the sum could swallow a fee or the cash change. It rides in build 8; publishing it to phones before then needs Tyler's yes. **js r57 built, not published**: the app learns which line held a store's total from corrections the receipt backs, and offers it only where the receipt disputes the scanned total (D-117). **Build 7 passed Beta App Review on 2026-11-30**, so Mya can install it from the Family and friends link: her iPad test comes first, then build 8, so a purchase fix can ride in it if one is needed. **The iPad test passed on 2026-12-01**: Tyler bought Pro Monthly on a family iPad in compatibility mode with no problem (D-110). Nothing reproduces, so no purchase fix is needed and no SDK upgrade rides along; **Build 8 built and uploaded to TestFlight on 2026-12-01** (EAS `950701fa`, from `8eac10d`, embedding js r57), and added to `LIVE_BUILDS`, which re-enables OTA updates. Next: Tyler buys Pro Monthly once on build 8, then pastes the reply drafted in `docs/APP_STORE_LISTING.md`, selects build 8 and resubmits. Build 7 expired from TestFlight on 2026-12-04. **2026-12-08: Tyler is on build 8** (Pro still active from the earlier sandbox purchase, so no repurchase; Restore purchases is the check). **RESUBMITTED 2026-12-10 with build 8**, through the API at his request (`step: asc-resubmit`): WAITING_FOR_REVIEW, the reply to the rejection in the review notes, the daily watcher re-armed (D-110). Release stays MANUAL. **js r58 published 2026-12-10** (live, group `ffd8f572`): Capture, Summary and Receipts redone in the Ledger look after he said Settings did not match them (D-119), seen first in the new browser preview (`tools/web-preview`). **js r59 built, not published**: the pop-ups in the same look (category picker grouped, feedback, fallback paywall, lock screen), and every sheet's top edge read from the phone. **js r60 and r61 built, not published**: AutoZone refunds keep their sales tax and a column refund keeps its minus (D-120), after an independent review broke four parts of r60 and they were fixed before merge; Square and Toast suggested tips are no longer read as the bill, and a proven total beats the largest-figure guess (D-121), found by the new card-reader shapes in the bench; its review found that the lowering dropped a written-in tip, a surcharge or a deposit, fixed before merge. Tyler's iPhone 14 cannot run Apple's on-device model; an iPhone 15 Pro or later, or an M1 iPad, can. **APPROVED by App Review 2026-12-11** (D-110), about 34 hours after the resubmission; release is MANUAL, so it goes on sale when Tyler presses Release. He asked for a final pre-launch review before r61 is published: two independent reviews and a follow-up found no blocker in r61, and their findings were fixed in it (D-122). **js r61 published 2026-12-11** (live, group `ba06cc69`), carrying r59, r60 and r61 together. A new install's first launch still runs build 8's embedded r57; r61 arrives from the second cold launch. **Tyler pressed Release on 2026-12-11**: version 1.0 reads READY_FOR_DISTRIBUTION, sold in the **United States only** (his setting, so the China mainland filings do not apply). **js r62 published 2026-12-12** (live, group `183770e7`) after a release-safety review found nothing: the pre-launch polish (D-123), and Read with positions behind a developer switch that is off by default (D-124), for Tyler's phone test before it is switched on for everyone and built into build 9 with the warm light page and darker dark-mode button (D-125). Nothing in build 8 can make a fresh install's first launch run r61 (r57 has no automatic fetch and reload, only the crash screen's button), so the fix is build 9 with r61 embedded, shipped as 1.0.1 with the new screenshots; Tyler's plan is not to announce until then. The age-rating questions Apple added (Shared Location, Dating and Relationships; both No for TaxTrail) were locked while 1.0 was pending release and are due by 2027-01-15, so they go in with 1.0.1. **2026-12-22, a growth push before 1.0.1** (Tyler, $0 budget, nothing public or priced without his yes): the version stamp now names the running binary so builds 8 and 9 can share one update stream (D-129, merged); build 9's native settings are prepared and held for his build approval; the keys already in the repo were tested read-only (D-130): the App Store Connect key is an Admin key and may read reviews, App Analytics and sales reports (sales need only the vendor number, as secret `ASC_VENDOR_NUMBER`), while the RevenueCat key is refused every metrics read, so a read-only metrics key is needed for trials and revenue. Figures read in CI are encrypted in the public logs. Results and Tyler's three steps are in his private baseline brief. **`main` now carries 1.0.1-only features** (D-128: a gentler rating prompt, Tell a friend in Settings, one quiet share line after an export): customer-visible, so they reach phones with 1.0.1, and any OTA published from `main` before then would ship them early. **The 1.0.1 listing package is ready** (D-126): subtitle "Private Tax & Expense Tracker", new keywords without "mileage" or name repeats, a rewritten description, What's New, seasonal promotional text, and six new screenshots in `store/1.0.1/screenshots/` rendered from the real screens. Nothing is uploaded; it goes up with build 9. **Phone test passed 2026-12-23** (build 8, js r62, switch on): a Costco and a Safeway receipt, totals right, no slowdown on an iPhone 14. Read with positions is therefore **on by default in build 9's bundle**, with the raw Vision text kept for everyone when the rebuilt lines win (D-133). **Done 2026-12-23 at Tyler's "go ahead on everything"** (D-132): site v2 live on taxtrail.app, December's promotional text on the live product page (January's "Tax season is here" line since 2027-01-01), and the featuring nomination for 1.0.1 submitted through the API (App Enhancements, 2027-01-19 to 04-15). **Build 9 approved 2026-12-23** ("proceed with build 9, period"): version 1.0.1, build 9, embedding js r63, with Read with positions on and the build-9 native settings of D-129. The 1.0.1 keywords swap "keeper" for "ledger" to avoid a 2.3.7 clash with Keeper's name. **Build 9 built and uploaded 2026-12-23** (EAS `55ce9b4f`, from `042688c`): VALID and installable on TestFlight, and in `LIVE_BUILDS`, which re-enables publishing. Any update published now reaches builds 8 and 9 alike (one runtime, D-129) and would carry 1.0.1's features to 1.0.0 phones early, so none goes out before 1.0.1 is released without Tyler's yes. **Version 1.0.1 is prepared in App Store Connect** (subtitle, keywords, description, What's New, age rating, six screenshots; `step: asc-version` PREPARE). **Tyler checked build 9 on TestFlight on 2026-12-28** (v1.0.1, build 9, js r63; a receipt scanned) and said submit. The 1.0.1 description now says only "Data Not Linked to You", like the site, so it is true before and after the two D-131 rows, which Apple offers no API for and Tyler publishes himself. The review notes are rewritten for 1.0.1. **1.0.1 SUBMITTED for review on 2026-12-28** (`step: asc-version` SUBMIT, run 52371129647, after one Apple HTTP 500 on the first try): build 9 attached, WAITING_FOR_REVIEW. Release is MANUAL, so approval does not put it on sale until Tyler presses Release. |
| Website (`site/`) | **site v2 live 2026-12-23** | taxtrail.app serves site v2 (D-127): the Ledger look, the app's real screens, Apple's badge, the launch prices, and corrected privacy and support pages, replacing the pre-launch page from 2026-08-12. Tyler approved it on 2026-12-23 ("go ahead on everything"). Its privacy row says "Data Not Linked to You" without listing the label's rows, so it stays true before and after Tyler publishes the two rows of D-131; the label still read Purchases only on 2026-12-23. The next draft site goes in `site-next/` again and `step: preview` deploys it (RUNBOOK, "Preview the website"). |

---

## Where things stand — 2026-09-02

**The launch crash is over, and there is now a submittable binary.**

Build 6 is installed on Tyler's phone and opens: footer `js r28`, real
Ionicons. That confirms D-072 end to end — the `overrides` pin makes autolinking
compile expo-font at the SDK 55 major, so `ExpoFontLoader` registers. Builds 4
and 5 needed an OTA before they were usable, which a fresh install could never
fetch in time; build 6 does not.

| | |
|---|---|
| `LIVE_BUILDS` | Build 6 added (commit `4676b73`), so D-062 rule 2 is satisfied for it |
| Startup net | Stays permanently, with a presentation fit for a stranger — plain headline, stack trace behind a toggle (D-074) |
| OTA guard | `check-ota-safety.js` had been scanning `index.ts`, renamed to `index.tsx` in D-071 — the entry point was the one file it skipped. Fixed |
| Capture screen | Recent list trimmed to 3 rows; the photo-library option is a real button now (js r29) |

**Swipe-to-delete is still blocked, and the blocker is build 3.** It needs
`react-native-gesture-handler` statically imported, and build 3 — commit
`0b00b937`, still installable from TestFlight — was compiled without it. Builds
4, 5 and 6 all have it. So the gate is no longer a missing observation: it is
build 3 being reachable at all, and it lifts when that binary expires (90 days
from its upload) or when nobody can still be running it. `npm run test:ota`
enforces this; do not add the import before then.

**Next:** submit build 6 for review, once the remaining Tyler-only items below
are done.

## Where things stand — 2026-08-30

**Pre-launch correctness work is done. Two things now block submission, and
both are below before the Tyler list, because they are new.**

Cleared 2026-08-30, after the build 4 crash was fixed over the air:

| | |
|---|---|
| Parser (D-065) | Costco receipts named "Bw Yai Grup" now name **Costco**. A Costco receipt never prints its own name, so no header work could ever have found it; it comes from the receipt's vocabulary instead. Real corpus 4 clean of 9 -> 6. **Shipped as js r25, live on `production`** |
| Permissions (D-066) | Build 4 asks for **Face ID and Location and has neither feature** — nothing imports either module. Now a CI check (`test:perms`) rather than a rule someone remembers |
| Build 5 (D-067) | Build 4 embeds js r22, the bundle that crashes. A fresh install gets five seconds to fetch r25 or it dies. **Build 5 is a submission blocker**, and its preflight already passes |
| Privacy label | `MARKET_AND_GTM_STRATEGY.md` still told you to build screenshot 2 around "Data Not Collected". It has not been that since D-022, and screenshot 2 is the pitch |

Cleared in the earlier overnight session:

| | |
|---|---|
| Export audit (D-046) | Five real defects fixed. The TXF sign convention — the one with the most at stake — turned out to be **already correct**; it is recorded emphatically so nobody "fixes" it later |
| Parser (D-045) | Amounts printed `1. 49` matched nothing at all. Fixed; the synthetic corpus went from 12.6% to 100% on that artifact |
| Gates (D-043) | Free-tier limit and the review prompt are pure functions with tests. The review prompt was genuinely broken |
| Android (D-047) | Audited and **explicitly parked**. OCR was never the blocker — that assumption was wrong |
| CI | Runs unit tests, `tsc`, the synthetic corpus, and a version-stamp check on every PR |
| Store listing | Privacy answers re-verified against the code; both URLs and the contact address confirmed live |

**Shipped as js r17.** Everything above is JS-only and went out over the air;
no native build was needed. The Summary footer should read
`TaxTrail v1.0.0 (build 3) · js r17` once the app has restarted twice.

### Build 5 is built and submitted — waiting on one install *(superseded 2026-09-02: build 5 launched, then build 6 replaced it)*

Cut 2026-08-31 with Tyler's explicit go, one EAS credit. Verified end to end
rather than assumed:

| | |
|---|---|
| Build | EAS `eb6ad3c5`, `✔ Build finished` with a real `.ipa` — it waited for completion, it did not just queue |
| Preflight | expo-doctor and prebuild passed; the build-number guard confirmed 5 was free |
| `Info.plist` | Inspected from a local prebuild (D-007's rule, since a config plugin was removed). Camera and photo-library strings present, **microphone and always-on location still absent**, `CFBundleVersion` 5 |
| Bundle | js r26, 752 modules — the bundle that crashed was 1178 |
| Channel | r26 published to `production` (group `4c48a54a`), so the channel head and the embedded bundle are the same JS |

**Apple has finished processing it — `step: asc-builds` reads build 5 as
`VALID` / installable (2026-08-31). It is ready to install now.**

**The one thing left is Tyler installing it from TestFlight and confirming the
Summary footer reads `v1.0.0 (build 5) · js r26`.**

Until he does:

- This is **built**, not shipped. Build 4 was called shipped before a device had
  run it, and that is how a crash reached him (D-062 rule 2).
- **Build 5 is deliberately NOT in `LIVE_BUILDS`** in
  `mobile/scripts/check-ota-safety.js`. It goes in only once observed to launch.
- So swipe-to-delete still cannot come back yet: it needs gesture-handler
  statically imported, and the OTA check holds that until the manifest is
  updated.

### Do not submit to the App Store before this is answered

**Build 4 asks for Face ID and Location, and the app has neither feature**
(D-066). Both modules are compiled in with hand-written purpose strings; no file
imports either one, so neither prompt can ever appear. `expo-camera` is a third
unused module, though the camera permission itself is justified by the document
scanner. The App Review notes described an app lock and a mileage log as
shipping features — that text is now removed, and the notes carry an instruction
not to paste it back.

It survived two prior checks because both compared documents with documents. A
new CI check, `npm run test:perms`, compares `app.json` against the code and
baselines the three that already shipped, so a fourth cannot be added quietly.

Two ways out, and it is a product question rather than a cleanup:

- **Drop the plugins in build 5** — smallest permission surface, which is the
  whole argument. Build 5 is already planned, so it costs nothing extra.
- **Ship the features instead** — and note this corrects D-006: because both
  modules are already in build 4, the Face ID app lock and **GPS mileage are
  OTA-shippable today**, with no build and no credit.

### Blocked on Tyler, updated 2026-09-02

Cleared since this list was written: the app launches (build 6), the capture
screen is concept A with the recent list (js r26 and r29), and moving trucks are
line 20a (D-068).

What is left, and none of it is code:

1. **The permission question is half closed (D-066).** The Face ID app lock
   shipped in r31 (D-079), so that permission has a feature behind it. **Location
   does not, and cannot**: GPS mileage is ruled out, so `expo-location` has to
   come out of `app.json`, which needs a native build. That is what build 7 is
   for, and it is the last thing blocking submission on its own.
2. **Sandbox purchase test** — monthly, annual, lifetime, and Restore. All
   three products read `READY_TO_SUBMIT`; the Paid Applications agreement is
   active, so nothing is in the way but the testing.
3. **Screenshots**, six of them. Needs a Mac; see `docs/MAC_SETUP.md`. Slot 2 is
   the privacy-label comparison, which is the entire pitch.
4. **App Privacy questionnaire answers** in App Store Connect. Drafted in
   `docs/APP_STORE_LISTING.md`; they need entering.
5. **Decide the four dark-theme contrast ratios** that sit below the WCAG
   target and have shipped for months. White-on-accent is 3.71:1 on the primary
   button. Baselined rather than changed unilaterally (D-061). Was five; the
   grey brightening cleared one outright (D-078).
6. **Real receipts for the corpus.** Scan, then Summary -> *Parser diagnostics*.
   Still the only on-distribution data there is (D-064). The parser sits at 6
   clean of 9 on the real corpus.
7. **Small Business Program acceptance** — applied, and Apple quotes over a
   month. Pure waiting.
8. **Import a `.txf` into real tax software** to close the loop on the export
   audit.
8. **Import one export into real tax software.** The whole audit is
   spec-reading; nobody has fed a `.txf` to TurboTax. Still the largest
   remaining unknown in the product.
9. **Real receipts** for the corpus, via Settings → Parser diagnostics (moved
   there, behind seven taps on the version stamp). The corpus is nine receipts
   and it has now found two merchant bugs (D-063, D-065) — it is the highest
   return per unit of Tyler's time of anything on this list.
10. **Small Business Program** acceptance (applied; Apple quotes over a month).

### Build 5 is a submission blocker (D-067)

**Not optional, and not "when it happens".** Build 4's embedded bundle is js
r22 — the bundle that crashed — and `launchWaitMs` defaults to 0, so a new
install runs that bundle *before* any OTA is applied. When it throws, the
recovery pipeline gets **five seconds** (`RemoteLoadTimeoutMs = 5000`) to fetch
r25; win the race and the user sees a long first launch, lose it and there is
nothing cached to fall back to and the app crashes.

So a fresh install is a coin flip decided by network speed, and it will not
reproduce reliably — fine on fast Wi-Fi, dead on cellular. Verified against the
installed `expo-updates` source and build 4's own commit, not inferred.

Consequences today, before anything is submitted:

- **Every new TestFlight tester Tyler adds gets a crash on first launch.** His
  own install works only because it has been running since before the OTA.
- Build 4 cannot be the binary that goes to review.

So build 5 is the one build that has to happen, and everything else waiting on
a build should ride in it. It carries:

- **swipe-to-delete** — written, tested, and held back (D-060, D-062). The
  component was deleted from `main`; recover it from the PR #81 history.
- **Whatever D-066 decides** about `expo-local-authentication`, `expo-location`
  and `expo-camera` — either they come out of `app.json`, or the features that
  justify them go in. Dropping a plugin also means dropping it from `BASELINE`
  in `mobile/scripts/check-permissions.js`.
- Whatever the capture redesign needs, once Tyler picks one.

`buildNumber` must go to **5** in `mobile/app.json` and `APP_BUILD` to **5** in
`mobile/src/lib/version.ts`, in the same commit — Apple already has 4. And add
build 5 to `LIVE_BUILDS` in `mobile/scripts/check-ota-safety.js` **once it has
been observed to launch** (D-062 rule 2), or the OTA check will keep holding
gesture-handler back.

It costs one EAS build credit and needs Tyler's explicit go (CLAUDE.md).

**The free preflight has already been run** (2026-08-30, `step: build` with
`confirm_build` empty, profile `production`, no credit consumed):

- `expo-doctor` and `prebuild` both **pass** — the tree builds
- Apple is reachable, app ID `6797163508`, and already holds builds **2, 3, 4**
  for 1.0.0, so the guard correctly refuses: *"buildNumber 4 is not above what
  Apple already has"*

So build 5 is two numbers and a go. Nothing else stands in the way.

**Do not bump those two numbers ahead of the build.** They are what the footer
prints, and any OTA published from `main` in between would make every build-4
device report "build 5" — the D-039 drift, arrived at from the other side. The
bump belongs in the same commit that dispatches the build.

---

## Build 4 crashed on launch — diagnosed, fixed over the air (D-062)

Tyler installed build 4 on 2026-08-30 and it crashed every launch. **Resolved
without a new build.** He was away and could not reinstall, so everything below
was done over the air.

### What it was

A **JavaScript fatal error** during bundle evaluation. The crash log is
conclusive: `SIGABRT` on `expo.controller.errorRecoveryQueue`, with
`-[NSException raise]` four frames into the app binary. That is
`ErrorRecovery.crash()` in expo-updates, which builds its exception name from
`RCTFatalExceptionName` and reads `RCTJSStackTraceKey`. The `JavaScript` and
`hades` threads are both alive in the report, so Hermes started and evaluated
the bundle before it threw.

`App.tsx` imported `GestureHandlerRootView` at module scope to pre-wire
swipe-to-delete — a feature that had not shipped. That import drags Reanimated's
whole runtime in: build 4's bundle held `NativeReanimated` 87 times with nothing
importing Reanimated. Removing it took the bundle from 1178 modules to **752**.

It was terminal rather than annoying because expo-updates' recovery pipeline
needs somewhere to fall back TO, and a fresh install has only its embedded
bundle.

### The near miss

The same `main` would have destroyed **build 3**, the only working fallback.
Build 3 has neither gesture-handler nor `expo-mail-composer`; `main` statically
imported both, and every update reaches every v1.0.0 binary. One `eas update`
would have left no working install anywhere. It was one dispatch away.

### What was done

| | |
|---|---|
| 09:34 | **r21 rescue published** to `production` — the last bundle proven to run on device. Group `c18b6543-2177-4025-bd72-8c36dabe1fd6` |
| 09:43 | **r23 published** — everything from the overnight work, with gesture-handler removed and `expo-mail-composer` behind a guarded require. Group `9da02f2a-374b-4213-bd97-2161f547287a` |
| 09:50 | **r24 published** — merchant read from the shop's own domain (D-063). Group `390d233c-ce7c-4bd2-8093-e9d1b1da7a9e` |

All three verified against the live channel with `step: channels`: r24 is the head
of `production` at runtimeVersion 1.0.0, so build 4 will fetch it.
| CI | **`npm run test:ota`** now fails any static import of a module a live binary lacks (D-062) |

### If it is STILL broken when you get back

Unlikely — r23's startup path was audited line by line and its only module-scope
native touch is the one the proven r21 bundle already had — but if the app still
crashes, the rollback is one dispatch and needs no build:

```
step: update · update_branch: production · ref: rescue/r21-for-build4
```

That branch is kept at `0b00b937` for exactly this. It republishes r21, which
IS proven to run. Do not delete it until build 5 is installed and working.

Swipe-to-delete is the only feature held back. It needs build 5, and it does not
go in until a binary has been *observed to launch* with it.

### Traps recorded so they are not re-run

- **The airplane-mode test cannot distinguish JS from native.** With no network,
  recovery steps (a) and (b) are unavailable and a fresh install has nothing for
  (c), so any startup fault ends identically. It was read as evidence of a
  native cause and sent the diagnosis the wrong way for an hour.
- **"It built" is not "it shipped."** Building, signing, uploading and clearing
  Apple's processing test nothing about whether the app launches.

### Build 4 attempts

Tyler approved this build explicitly ("BUILD NOW … I pre approve"). It has taken
three submissions, and the first two failed for unrelated reasons:

| When | Build | Code | What it actually was |
|---|---|---|---|
| 23:35 | `c5adc37f` | `UNKNOWN_ERROR` | `Install pods` — `react-native-worklets` 0.8.3 arrived as reanimated's transitive peer against the SDK pin of 0.7.4. Fixed and guarded by `npm run test:pins` (D-054) |
| 23:46 | `167f871b` | `SERVER_ERROR` | "Failed to upload application archive" — Expo's own infrastructure. The worklets fix was in this attempt but never got to run |
| 01:03 | `b8ebc4af` | — | **Succeeded**, 5m34s. Same commit as the second attempt (`fba11d5`), retried because a `SERVER_ERROR` says nothing about the code |

**Submitted at 01:11, and Apple finished processing it.** Verified rather than
assumed: the free build-number preflight queries App Store Connect and now reads
`build numbers already on App Store Connect for 1.0.0: ['2', '3', '4']`.

**Build 4 is installable from TestFlight now**, at
https://appstoreconnect.apple.com/apps/6797163508/testflight/ios

Note that running `step: build` again will now fail the build-number preflight
with "buildNumber 4 is not above what Apple already has". That is the guard
working — the next native build needs `buildNumber` 5 in `mobile/app.json` and
`APP_BUILD` 5 in `mobile/src/lib/version.ts`, in the same commit.

The lesson is written up in `docs/RUNBOOK.md` under "A build errored — find out
why, without expo.dev": the error **code** is what separates "retry it" from
"the diff is broken", and until this session nothing here could read it. The
`usage` step now prints it, free.

August spend so far: **3 completed, 3 errored**, against separate 10/month
pools — see the cost model at the top of the runbook, which was wrong about
this and is now corrected.

---

## Current state

**The development client is installed and working.** Tyler scanned a real
receipt on 2026-08-06 and it parsed correctly — the capture -> OCR -> classify
pipeline is proven end to end on device.

| | |
|---|---|
| Build ID | `c0d5ebc3-8439-4333-aaa0-503feab787d2` |
| Install | https://expo.dev/accounts/tylerthornbrue/projects/taxtrail/builds/c0d5ebc3-8439-4333-aaa0-503feab787d2 |
| Version | **v1.0.0 (build 1) · js r7** |
| Profile | `development` — dev client, ad-hoc internal distribution |
| Provisioned device | iPhone `00008110-000969302ED3A01E` |

Open the link on the registered iPhone to install.

**Resolved:** the first attempt failed on code signing because `expo-notifications`
injects the `aps-environment` entitlement and the provisioning profile predated
that module (D-011). Dropping the module cleared it.

**Answered:** `react-native-document-scanner-plugin` compiles against RN 0.83.
The full Xcode build passed, so VisionKit document capture, camera, Face ID,
print, haptics, and location are all live in this client.

### EAS quota

**Superseded — see the cost model in `docs/RUNBOOK.md`.** The table that stood
here read the free plan as one pool of 30 builds a month. Tyler read the billing
page on 2026-08-29 and it is three separate pools of 10: completed builds,
failed builds, and SDK builds. A failure therefore does not consume a completed
build, which is the difference between "retry costs us a build" and "retry is
nearly free" — and this session spent an evening reasoning from the wrong one.

Measured spend for August, from the `usage` step: **3 completed, 3 errored.**
That step is the only source here that can be checked from a Claude Code
session; the pool limits come from the billing page, which cannot.

## Done

- [x] Repo established as single source of truth
- [x] Project reconstructs and verifies: **10 passed, 0 failed**, `tsc` clean
- [x] EAS project `@tylerthornbrue/receiptsnap` (`d98a6958-bf2b-43c6-8ced-6e3953f0d11f`)
- [x] OTA updates configured — `https://u.expo.dev/d98a6958-...` (must exist before
      building; the URL is baked into the binary)
- [x] Configured project committed to `mobile/` — durable across sessions
- [x] Apple credentials: distribution certificate + ad-hoc provisioning profile,
      Team `5M67JT29GJ`, valid to **31 May 2027**
- [x] iPhone `00008110-000969302ED3A01E` registered and provisioned
- [x] Bundle ID settled: `com.tylerthornbrue.taxtrail`
- [x] Native dependency set chosen and installed
- [x] Permission surface audited and minimized
- [x] CI preflight green: **expo-doctor 19/19**, `expo prebuild` succeeds
- [x] **iOS development client built successfully**

## Next

1. **Scan a batch of real receipts**, then Summary -> Parser diagnostics and
   send the file. That export is now the handoff: it turns a scanning session
   into corpus fixtures, and everything downstream is automatable
2. Grow `mobile/__tests__/corpus/` from those dumps; fix what `npm run
   test:score` flags
3. ~~Restore from archive~~ — **done**, staged for the next build
4. Store every page of a multi-page receipt (schema migration)
5. Delete both Codespaces (`curly guacamole`, `potential train`) — done with them

Full plan: [`ROADMAP.md`](ROADMAP.md).

---

## Production build 2 — the first under the new identity

| | |
|---|---|
| Build ID | `8fdd9bd0-b107-48c4-bcea-c3190f7103a3` |
| Artifact | `https://expo.dev/artifacts/eas/5eF2SUDeiJSDjjmtE8TPiaPctasYdQse2SfZCnXY5NA.ipa` |
| Version | **v1.0.0 (build 2) · js r11** |
| Profile | `production` — **App Store distribution** |
| Bundle | `com.tylerthornbrue.taxtrail` |
| Status | FINISHED |

**The footer on this build reads `build 1`, and that is wrong.** `autoIncrement`
was bumping the build number on the runner without committing it, so the repo
said 1 while the binary was 2 — corrected in D-039, and the footer will read
`build 3` from the next build onward.

**This .ipa cannot be side-loaded.** The `production` profile has no
`distribution: internal`, so it is signed for the App Store. It goes to App
Store Connect / TestFlight via `eas submit`; opening the link on the phone will
not install it, unlike build 1's ad-hoc dev client.

**EAS quota, read from `eas build:list` rather than counted by hand:** 3 builds
on record total — this one, the successful dev client, and the August 2 signing
failure. Well inside 30/month.

**The credential failure cost nothing.** The first `production` attempt failed
inside eas-cli before submitting anything, so EAS has no record of it: it
consumed neither a build nor a waiver. An earlier note in this session guessed
the waiver pool had moved to 7/10; it had not.

## Build 3 — shipped 2026-08-26

Tyler lifted the build-rationing constraint (end of the EAS billing month) and
approved the batch, so everything waiting since build 2 went out in one build.

| | |
|---|---|
| Build ID | `43156c07-a964-4a6c-b8a1-ae38d92586ea` |
| Artifact | `https://expo.dev/artifacts/eas/7Ny0dnDkS01g1r85HVZLBIGZY1BfN9FfVstaWi97XMM.ipa` |
| Version | **v1.0.0 (build 3) · js r12** |
| Profile | `production` — App Store distribution |
| Build time | ~5 minutes (07:39:35 → 07:44:50 UTC) |
| Submission | `d680e7f6-f407-4e79-a458-c46c47b35335` — uploaded successfully |

**What it carries:** the TaxTrail header (D-040), the new icon (D-038),
`taxtrail://capture` (D-024), and restore-from-archive.

**Credentials were reused, not regenerated** — distribution certificate
`500CBE8813BA0F35CB336E6F982E7BE1` and profile `23LJTJK3K7`, both unchanged.
That is the D-011 question answered empirically: `expo-document-picker` adds
iCloud entitlements only under `ios.usesIcloudStorage`, so the profile stayed
valid. Reading the plugin's source beforehand predicted this correctly.

**The build-number preflight earned itself on its first run.** It asked App
Store Connect what existed for version 1.0.0 and got back exactly one number:

```
build numbers already on App Store Connect for 1.0.0: ['2']
OK — build number 3 is free for version 1.0.0.
```

That is direct confirmation of the D-039 diagnosis rather than an inference:
with `autoIncrement` still on, this build would have been numbered **2** — the
number Apple already had — and the upload would have been rejected *after* the
build was spent.

**Non-fatal, worth knowing:** eas-cli logged *"Distribution Certificate is not
validated for non-interactive builds"* and failed to prompt for an Apple Team
ID. It skipped Apple-side *validation* and used the stored credentials; the
build signed and finished. Not an error, and not something to chase.

**Quota, read from `step: usage` rather than counted by hand:** **4 builds on
record, all in 2026-08** — 3 FINISHED (this one, build 2, the August dev
client) and 1 ERRORED (the August 2 signing failure). Against 30/month plus 10
waived, rationing was never close to binding. Worth remembering the next time a
build feels expensive: the constraint has been imagined more often than real.

## The header fix reached build 2 first, over the air

Published to the **`production`** channel before the build-number bump landed,
so the bundle still carries `APP_BUILD = 2` and build 2 reports itself honestly.

| | |
|---|---|
| Update group | `2cb556d9-e656-4109-aae9-eeeadc5066ba` |
| Branch / channel | `production` |
| Runtime version | `1.0.0` |
| From commit | `4de5450` |

On build 2 the other three changes are inert by design: no URL scheme in that
binary, and the Restore card hides itself when `expo-document-picker` is absent.

Getting there required fixing `step: update`, which hardcoded
`--branch development` and so could never reach TestFlight at all — the failure
the runbook's "which build am I updating?" section warns about, wired into the
tooling.

## TestFlight submission — done 2026-08-21

| | |
|---|---|
| Submission | `833b2322-d1e7-4395-9a72-d9ebf0c4e614` |
| Build | `8fdd9bd0…` · v1.0.0 build 2 |
| ASC App ID | `6797163508` |
| TestFlight | https://appstoreconnect.apple.com/apps/6797163508/testflight/ios |

Apple processes the binary for 5–10 minutes and emails when it finishes.

**Noted, non-fatal:** the run logged *"App Store Connect credentials are
incomplete, skipping TestFlight setup"* and still uploaded successfully. That
step only auto-configures internal testing groups, so **adding an internal
tester may be a manual step** in App Store Connect the first time.

**Getting here took three eas.json corrections**, each from reading source
rather than the error text, because eas-cli's guidance was incomplete each
time:

1. *"Set `ascAppId` in the submit profile"* — true, but not where
2. `"submit.production.ascAppId" is not allowed` — it belongs under `ios`
3. *"App Store Connect API Keys cannot be set up in --non-interactive mode"* —
   **the submit flow does not read the build's ASC env vars.** It resolves the
   key from the submit profile, so the profile now references the same variables
   through eas-json's `env-string` interpolation

That third point is the one worth remembering: build and submit resolve Apple
credentials by different routes, and D-034 only established the build half.

None of the three failures cost anything — they errored inside eas-cli before
reaching EAS's services.

## App Store Small Business Program

Applied 2026-08-21. Apple emails a confirmation that enrollment is **under
review**; approval itself is a separate, later notification, and Apple's own
wording is that review takes **over a month**. Status shows in App Store Connect
under **Business**.

**The rate change is not retroactive to the approval date.** Proceeds adjust
**15 days after the end of the fiscal month in which enrolment is approved** —
approved on 10 February means adjusted from 14 March. Nothing has sold, so
waiting costs nothing, but do not gate launch on it.

## Infrastructure

| | |
|---|---|
| EAS workflow | `.github/workflows/eas.yml` — `verify` / `configure` / `build` |
| Build gate | `build` runs preflight always; the build itself needs `confirm_build: BUILD` |
| Repo secret | `EXPO_TOKEN` (set; never printed) |
| Codespace | `.devcontainer/` + `.vscode/tasks.json` — for interactive Apple auth only |
| CI | No test workflow yet. Tests run inside the EAS workflow's `verify` step. |

## Open items and known issues

- **RESOLVED (2026-08-29) — all three products are fetchable.** Both
  subscriptions were stuck in `MISSING_METADATA` while the lifetime unlock was
  fine, so the paywall would have offered one product of three.

  The cause was one empty field, one level up: subscription group `22281099`
  had **no localization**, and a group without a display name holds every
  subscription under it in `MISSING_METADATA`. Both subscriptions were
  themselves complete the whole time — localizations, prices, review screenshot
  and territory availability all present — which is why three passes of
  per-product checks came back clean before the probe looked at the parent.

  Tyler set the group display name to **TaxTrail Pro**, and `asc-iap` now
  reports:

  ```
  group name [en-US] = 'TaxTrail Pro'
  ok receiptsnap_pro_annual   state=READY_TO_SUBMIT
  ok receiptsnap_pro_monthly  state=READY_TO_SUBMIT
  ok receiptsnap_pro_lifetime state=READY_TO_SUBMIT
  ```

  **The lesson worth keeping:** check the object that owns the object. Every
  per-product field was populated, so a check that only looked at products
  could never have found this. `step: asc-iap` now looks at both levels.

  The group's *reference name* still reads "ReceiptSnap Pro" — internal only,
  never shown to users, and left alone deliberately.

- **RESOLVED — the app is now TaxTrail (D-026).** App Store Connect record is
  **`TaxTrail: Receipt Scanner`**, subtitle *"Categorization for Schedule C"*.
  USPTO returns **zero hits** for TAXTRAIL; Google Play is clear; the only
  same-root app is [MyTaxTrail](https://apps.apple.com/us/app/mytaxtrail/id6756753200)
  (0 ratings, manual entry, no OCR). Diligence: `docs/NAMING_2026-08.md` §6.
  Bundle identifier is now `com.tylerthornbrue.taxtrail`.

  **Six identifiers still say ReceiptSnap on purpose** — reasons in D-026:
  the on-device SQLite file `receiptsnap.db` (renaming orphans Tyler's
  receipts), the three App Store Connect product IDs (permanent; recreating
  discards the annual trial and price schedules), the Expo `slug`, the two
  guardrailed files, the historical docs, and the GitHub repo name.

  **Follow-ups:** Expo project renamed to TaxTrail and the GitHub repo renamed
  to `TaxTrail` (both done 2026-08-10). The Pages URLs are now
  `https://fluke211.github.io/TaxTrail/...`. **The Expo `slug` stays
  `receiptsnap` permanently (D-028)** — renaming the project changed its display
  name only, and two controlled `usage` runs proved the flip breaks
  `eas build:list`. It is developer-facing plumbing and nothing else. The old
  `receipt-snap` Pages path returns 404, which had silently broken the paywall's
  privacy link — fixed in js r10. Remaining: **buy `taxtrail.app`** (D-027).

- **No standalone CI on pull requests.** Tests only run when the EAS workflow is
  dispatched manually. A push/PR-triggered test workflow would catch regressions
  automatically.
- **`setup-receiptsnap-mobile.sh` emits the old bundle ID** (`com.vaultvision.*`)
  and produces a project with no EAS `projectId`. Left byte-unchanged per the
  guardrail; `mobile/` is authoritative. The fallback paths warn about this.
- **Android was never audited.** The duplicated `RECORD_AUDIO` permission was
  removed, but the whole Android surface needs a pass before Android is taken
  seriously.
- **RevenueCat: dashboard side IN PROGRESS (2026-08-02, driven from Atlas via
  the RevenueCat MCP).** Done: project **`proj63a7fa32`** created; restore
  behavior set to "Transfer if there are no active subscriptions" (D-012);
  App Store Connect app record created as **"ReceiptSnap: Expense Organizer"**
  (D-013), bundle `com.tylerthornbrue.taxtrail`. RC iOS app
  **`appc76b61980d`**; products registered in RC —
  `receiptsnap_pro_monthly`=`prod1b93a74c4b`,
  `receiptsnap_pro_annual`=`prode8994cbc24`,
  `receiptsnap_pro_lifetime`=`prodce9319f158` (**non-consumable**, verified
  `type: non_consumable`); entitlement `pro`=`entl1fcff973a4` with ALL THREE
  attached (incl. the lifetime); offering `default`=`ofrng6092a617e4` with
  standard packages `$rc_monthly`/`$rc_annual`/`$rc_lifetime` (`$rc_lifetime`
  accepted as-is). **Public SDK key:
  `appl_lkFpBkvUDvsOfXJAZJluSWduCIv` — WIRED into `src/lib/config.ts`
  (js r2, this PR).** Purchases configure at app start; free tier is
  unchanged (every failure path resolves to free mode), and until the Paid
  Applications agreement is signed, product fetches degrade to "Store
  unavailable" — safe by design. **ASC push COMPLETE (2026-08-02):** Apple keys
  uploaded (same team-level keys as VaultVision, team `5M67JT29GJ`); all
  three products created in App Store Connect — group **ReceiptSnap Pro**
  holds the two subscriptions, `ONE_WEEK` free trial verified on annual only
  (start 2026-08-02), lifetime created outside the group, US-only
  availability, $6.99/$39.99/$99.99 with full territory price schedules
  (Apple equalization from US base for the subscriptions). ASC status
  `MISSING_METADATA` = expected until submission time (review screenshot per
  product, privacy-policy URL, and the two first-submission-with-binary
  requirements — Apple counts "first subscription" and "first non-consumable"
  SEPARATELY). **No webhook — no backend exists, by design** (D-012); SDK
  entitlement checks are client-side.
- **Dev clients pin their launched update (D-018).** A successful `eas update`
  does NOT mean the device is running it — the dev client does not poll the
  channel. Confirm by asking for the version stamp. From js r6, Summary has a
  "Tap to check for updates" button; before that it needs dev menu -> Go home.
- **App Privacy label RESOLVED (D-022).** Not "Data Not Collected" — RevenueCat
  requires disclosing Purchase History. But it is one row, **not linked to
  identity and not used for tracking**, because the app uses anonymous app user
  IDs, no customer attributes and no ad SDKs. Label reads **"Data Not Linked to
  You — Purchases"**. Exact questionnaire answers in
  `docs/APP_STORE_LISTING.md`. The GTM hero comparison needs rewording away from
  "Data Not Collected"; the contrast against competitors survives.
- **`taxtrail.app` is owned** (Cloudflare Registrar, $14.20, 2026-08-10),
  superseding the borrowed address in D-027. The public site is written and
  lives in `site/` — landing page, privacy policy, support page, all on
  `support@taxtrail.app` (D-030).

  **Cloudflare is now driven from CI** — `.github/workflows/cloudflare.yml`,
  steps `status` / `email` / `pages` / `verify` (D-031). There is no MCP server
  for Cloudflare DNS, Email Routing or Pages; the API is reachable, so it runs on
  the EAS pattern with a scoped token in repository secrets.

  **`taxtrail.app` is LIVE (D-033).** Cloudflare Pages serves `site/` at the
  apex; landing page, privacy policy and support page all verified returning 200
  five times consecutively. Email routing is enabled with a catch-all to
  `tylerthornbrue@gmail.com`, which was already a verified destination, so no
  verification email was needed. DNS: 3 MX, SPF, DKIM, and a proxied CNAME at
  the apex to `taxtrail-arf.pages.dev`.

  The app's `PRIVACY_URL` and both App Store URLs now point at `taxtrail.app`
  (js r11). **This was the last submission blocker on the support/privacy side.**

  Cloudflare's Email Address Obfuscation rewrites the `mailto:` links into
  `/cdn-cgi/l/email-protection`. Deliberate and left on — it is anti-harvesting
  for a public support address, and real browsers render it normally.

  **2026-12-22: the live page is stale and its replacement waits in preview
  (D-127).** `site/` has not been deployed since 2026-08-12, so taxtrail.app
  still says "Coming to the App Store", and its privacy policy still lists a
  Location permission build 7 removed. Site v2 is in `site-next/`, deployed by
  `step: preview` to `https://preview.taxtrail-arf.pages.dev`, never to the
  apex. The email capture is a `mailto:` "tell me when" to the support inbox;
  no form service and no stored list.

- **Bundle identifier chain — COMPLETE (2026-08-21).**

  | # | Link | State |
  |---|---|---|
  | 1 | Apple Developer App ID `com.tylerthornbrue.taxtrail` | **done** — created via the ASC REST API, no build spent |
  | 2 | App Store Connect record's bundle ID | **done** — Tyler switched the dropdown; confirmed from Apple's API as `TaxTrail: Receipt Scanner -> com.tylerthornbrue.taxtrail` |
  | 3 | Distribution certificate + provisioning profile | pending — created **during** a build, so it needs one build slot and Tyler's go |
  | 4 | RevenueCat iOS app bundle ID | **done and verified 2026-08-20** — `app_store` app `appc76b61980d` "TaxTrail iOS", `bundle_id=com.tylerthornbrue.taxtrail`, read back through the v2 API |

  **The app id is unchanged (`appc76b61980d`), which settles the risk raised
  before the edit:** Tyler edited the existing RevenueCat app rather than
  creating a new one, so the three products, the `pro` entitlement and the
  public SDK key in `src/lib/config.ts` all remain valid. A new app would have
  carried none of them and would have made the shipped `appl_` key wrong.

  Cosmetic only: the RevenueCat **project** is still named "ReceiptSnap". It is
  a dashboard label, not an identifier — nothing depends on it.

  **The failed build cost nothing** — `eas build:list` still shows two builds
  total, both from 2026-08-02. It failed client-side during credential setup and
  never reached the build queue, so neither the monthly quota nor the waiver pool
  moved.

  **An App Store Connect API key is wired up and verified (D-034).** Secrets
  `ASC_API_KEY_P8` / `ASC_KEY_ID` / `ASC_ISSUER_ID`; `asc-check` returned 200 on
  apps, bundleIds, certificates and profiles, so the key has Admin scope.
  **The Codespace is no longer needed for the App ID or provisioning profiles** —
  but D-034 over-reached: the **distribution certificate** still needs one
  interactive session (D-037). After that, CI builds are non-interactive.

  Two free workflow steps talk to Apple directly: `asc-check` (read-only) and
  `asc-bundle-id` (idempotent create). Neither costs a build.

  **expo.dev will keep showing the old bundle identifier** until the next build —
  server-side state from the last one, not a missed reference.

- **Do not put a custom domain on this repo's GitHub Pages (D-029).** It would
  redirect `fluke211.github.io/TaxTrail/` to the new origin, and the retired
  PWA's `localStorage` — holding Tyler's unexported receipts — is scoped to
  `https://fluke211.github.io`. Verified still serving 200 at the renamed path,
  so nothing is lost yet.

- **Category inference is weak without a merchant hint.** `npm run test:score`
  flags both Costco fixtures as `uncategorized, low-confidence` — totals and
  sales tax are correct, but the category falls through unless merchant memory
  supplies a name. Worth attacking once the corpus is bigger than three.
- **Apple credentials expire 31 May 2027** and renewal is an interactive trip.
- **Two Codespaces exist** (`curly guacamole`, `potential train`). Delete both
  once credential work is finished — idle ones consume the storage allowance.

## Session log

**2026-12-12** · **Read with positions** (D-124), on branch
`positions-switch`, unmerged and unpublished: the `receipt-ocr` module that
build 8 carries is wired into the scan behind a developer switch, off by
default. The rebuilt lines are kept only where the receipt disputes the usual
reading and not theirs; with the switch off a scan is r61's exactly. Bench:
total and tax right 264 to 314 of 390, nothing made wrong. An independent
review found no blocker; its fixes are in (D-124), including a guard against
lines paired one row off and a queue of its own for the module in build 9.
Never run on a phone: that test is next. Before the one-line change that
turns it on for everyone, keep the raw text for everyone. The stamp still
reads js r61; bump it when this is published.

**2026-12-12** · The pre-launch review's polish list (D-122) is done on branch
`polish-build9`, JS only, unmerged and unpublished (D-123): words out of the
figure font, plain words for the jargon, no em dash in Schedule C lines, empty
states for Summary's export and the receipt list, short dates in month groups,
the paywall's close at the top on an SE, Capture's Recent drawn like the list,
the editor's header like the other sheets'. Still Tyler's: the dark button
colour, the light page colour and the App Store screenshots. The stamp still
reads js r61; bump it when this is published.

**2026-08-10** — **Renamed to TaxTrail** (D-026): 84 strings across 21 files,
bundle identifier now `com.tylerthornbrue.taxtrail`, js r9. Six identifiers held
back deliberately, including the SQLite filename and the App Store Connect
product IDs. Tests 10/10, `tsc --noEmit` clean, score harness unchanged at 3/5
clean. Name settled as **TaxTrail: Receipt Scanner** after Tyler ran
the App Store Connect check, USPTO (zero hits) and the domain check; full due diligence in `docs/NAMING_2026-08.md` §6.
Corrected an error in that document: domain availability was first judged by DNS
lookup, which cannot distinguish an undelegated registered domain from a free
one — re-verified by RDAP, four `.com` candidates were in fact taken. Earlier the
same day, answered four open questions, none of which changed the code.
**Barcode scanning is already compiled in**: `expo-camera@55.0.21` (in build 1)
exposes `onBarcodeScanned` and `scanFromURLAsync` across `upc_a`, `upc_e`,
`ean13`, `ean8`, `code128`, `code39`, `itf14`, `pdf417`, `qr`, `aztec`,
`datamatrix` — so the barcode-to-receipt lookup for personal returns ships over
the air with **no build**. Name shortlist written and recommended
(`docs/NAMING_2026-08.md`). Control Center / launcher shortcuts researched and
decided (D-024): ship a URL scheme with the production build, defer the native
`ControlWidget`. Cross-surface rule placement decided (D-025) with a paste-ready
block in `docs/CROSS_SURFACE_RULES.md`.

**2026-08-06** — js r5: category picker rebuilt as a modal after Tyler hit it
overflowing over the Save button (D-017); the same bug existed in two other
call sites. Second real receipt (camera, not library) also parsed correctly.
Earlier the same day, js r3 then r4 shipped over the air. r3: VisionKit document
scanning, multi-page capture, receipt archive export (D-016), decision-ID
collision resolved. Tyler installed it and scanned a real receipt successfully.
r4: pinch-zoom on receipt photos (reviewing a parse means reading line items),
parser diagnostics export, and a classifier scoring harness with a seeded
corpus. Canon rule added to CLAUDE.md after this file was found stale.

**2026-08-02** — Established the Actions-based EAS pipeline; created and
configured the EAS project; committed the project to `mobile/`; set up Apple
credentials interactively; changed the bundle identifier; added native
dependencies and audited the resulting permissions; wrote this documentation
set. First build failed on the push entitlement; dropped `expo-notifications`
and the second build succeeded. **Dev client v1.0.0 (build 1) is installable.**
Separately (Atlas RevenueCat session): RevenueCat project `proj63a7fa32`
created, restore behavior set, ASC app record created as "TaxTrail: Expense
Organizer" — plain "TaxTrail" and several permutations were taken (D-013) —
and the full dashboard + App Store Connect configuration executed: products
(incl. the non-consumable lifetime), entitlement `pro`, offering, public SDK
key, and the ASC push with the `ONE_WEEK` annual trial. See the RevenueCat
open item above and D-012.

**2026-08-01** — Repo seeded: installer script, devcontainer, task runner, GTM
strategy, `CLAUDE.md` handoff.
