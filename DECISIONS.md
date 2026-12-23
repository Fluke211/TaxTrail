# Decisions

Durable record of *why* things are the way they are. Read this before
re-litigating something — most of these cost real time to establish.

Each entry: what was decided, when, why, and what would change it.

> **Claiming an ID:** more than one session can be working in this repo at once.
> Before adding an entry, `git fetch origin main` and take the next unused
> number. If two sessions collide anyway, the later merge renumbers itself and
> fixes any cross-references — IDs are cited from `ROADMAP.md`, `STATUS.md`, and
> `docs/RUNBOOK.md`.

---

## D-001 · No ads, ever — especially not OCR-derived targeting

**2026-08-01 · Settled**

Receipt-keyword-targeted advertising is technically trivial
(`react-native-google-mobile-ads` accepts per-request `keywords[]`) and
commercially wrong.

- A retained free user generates **$0.25–0.70/year** from ads at realistic US
  iOS eCPMs. The subscription funnel implies **$0.68–1.70 per free user** at
  median conversion. Ads earn 2–5x less.
- Anything *derived* from on-device data and sent off-device must be declared.
  OCR keywords would flip the App Store label from **"Data Not Collected"** —
  the app's core differentiator — to a multi-category advertising disclosure.
- It would require an ATT prompt in an app whose subtitle is "your data never
  leaves your phone."
- The FTC's Avast settlement ($16.5M) is precisely this fact pattern. Receipts
  contain pharmacy items (health data), alcohol, and embedded PII.

**Would change it:** nothing short of abandoning the privacy positioning
entirely, which is the whole business.

Full analysis: `MARKET_AND_GTM_STRATEGY.md` §4.

---

## D-002 · Subscription pricing

**2026-08-01 · Settled, not yet implemented**

Pro at **$6.99/mo**, **$39.99/yr** (7-day trial, highlighted default),
**$99.99 lifetime**. Free tier: 10 scans/month with full parsing + CSV export.

Higher-priced apps out-convert lower-priced ones (D35 2.7% vs 1.5%) with ~6x
LTV per payer. $39.99/yr undercuts every credible competitor's annual. Lifetime
at ~2.5x annual limits cannibalization and monetizes ad-averse privacy buyers.
10 free scans/month lets a hobbyist live free — they were never buyers — while
any real business hits the wall in week one, exactly when they've seen the
product work.

Enroll in the App Store Small Business Program (15%) at launch.

**Would change it:** sustained conversion above 4% argues for raising annual to
$49.99. Test via RevenueCat paywalls, which are remote-configurable.

---

## D-003 · EAS CLI work runs in GitHub Actions, not a Codespace

**2026-08-02 · Settled**

Claude Code remote sessions get a gateway 403 on every Expo domain —
`api.expo.dev`, `expo.dev`, `u.expo.dev`, `exp.host`, `cdn.expo.dev`. Verified
directly; the proxy status endpoint reports `connect_rejected` / policy denial.
It is not a misconfiguration and cannot be worked around.

Actions runners have unrestricted network access, and runs can be dispatched
and their logs read through the GitHub API. That lets an agent drive the entire
EAS pipeline while Tyler — usually iPhone-only — only taps in a browser.

**Consequence:** `.github/workflows/eas.yml` is the primary EAS interface. The
Codespace remains for the one thing CI cannot do (below).

---

## D-004 · Apple credentials are set up interactively, once

**2026-08-02 · Settled**

Verified against eas-cli 21.4.0: neither `eas credentials` nor
`eas credentials:configure-build` accepts `--non-interactive`. Certificate and
provisioning-profile creation requires authenticating to Apple.

The App Store Connect API key exists to substitute for that human — but the
`.p8` download **fails on iOS**, in both Safari and Chrome, in both desktop and
mobile modes. That appears to be a platform limitation, not a settings problem.

So credentials were created by signing in to Apple directly from a Codespace
terminal. `credentials:configure-build` stores the results on Expo's servers,
so CI builds run `--non-interactive` against them afterward.

**Current credentials:** distribution certificate and ad-hoc provisioning
profile, Apple Team `5M67JT29GJ`, both valid until **31 May 2027**. Provisioned
device: iPhone `00008110-000969302ED3A01E`.

**Would change it:** they expire May 2027, or a new test device is added. Either
means another interactive trip. If the `.p8` download ever works, an ASC API key
would remove the need entirely.

---

## D-005 · Bundle identifier `com.tylerthornbrue.receiptsnap`

**2026-08-02 · Settled, permanent**

Was `com.vaultvision.receiptsnap`, which implied ReceiptSnap is a VaultVision
sub-product and would strand the identifier if that brand were renamed or
retired.

A bundle ID is permanent once an app ships — changing it later means a new App
Store record and the loss of reviews and rankings. Changed while nothing was
registered with Apple and RevenueCat was unconfigured, so it cost one line.

`com.tylerthornbrue.*` is a namespace, not a brand: future apps slot in without
another decision like this. Shipped apps keep whatever ID they have, so
incorporating later doesn't create a problem.

**Note:** `setup-receiptsnap-mobile.sh` still emits the old identifier. It is
left byte-unchanged per the project guardrail; `mobile/` is authoritative.

---

## D-006 · Native dependencies front-loaded into the dev build

**2026-08-02 · Settled**

A development client can only exercise native modules compiled into it. The
production build is a separate future build regardless — that's where the
surface gets trimmed — so the dev client is deliberately generous.

Added: `react-native-document-scanner-plugin`, `expo-camera`,
`expo-local-authentication`, `expo-print`, `expo-haptics`, `expo-location`.

`expo-notifications` was in this set and then **removed** — it injects the
`aps-environment` entitlement, which broke signing against a provisioning
profile created before it (D-011). It is not needed until the Nov–Dec reminders
work, which coincides with the production build's fresh credentials.

**The document scanner is the important one.** The OCR engine is already Apple
Vision and cannot be improved on. What limits accuracy is the *image* handed to
it — a raw photo of an angled, curled receipt is the real bottleneck. VisionKit
gives automatic edge detection, perspective correction, and contrast
enhancement, plus multi-page capture for long receipts a single frame can't
hold. Verified New-Architecture compatible before adding (ships `codegenConfig`
and a TurboModule implementation).

**Rejected:** `react-native-vision-camera` (pulls nitro-modules peers; the
document scanner covers the need), `expo-media-library` (image-picker already
imports photos; adds a broad permission for nothing), `expo-secure-store` (no
account, no tokens), `reanimated`/`gesture-handler` (deliberately minimal native
surface).

**Correction to the GTM plan:** mileage is listed there as OTA-shippable. True
for a manual odometer log; **false for GPS tracking**, which needs
`expo-location` compiled in.

---

## D-007 · Permission surface is deliberately minimal

**2026-08-02 · Settled**

Verified by inspecting the prebuilt `Info.plist` rather than trusting plugin
defaults. The first prebuild silently added a **microphone** request
(`expo-image-picker` adds one by default) and **two always-on location** keys,
all with Expo's boilerplate text.

For an app whose differentiator is the "Data Not Collected" label, an
unexplained permission is corrosive. All three are now explicitly disabled, and
every remaining string states that processing happens on-device.

Shipping surface: camera, Face ID, photo library, when-in-use location.
`NSLocalNetworkUsageDescription` appears in dev builds only (Expo Dev Launcher)
and is absent from production.

**Rule going forward:** after any config-plugin change, re-inspect the generated
`Info.plist`. Plugins add permissions without asking.

---

## D-008 · Version-stamp discipline

**Standing rule**

Every deliverable carries a visible version. The PWA shows it on the home
screen; the Expo app shows it in the Summary footer via `src/lib/version.ts`.

- `JS_REVISION` — bump on every OTA update
- `APP_BUILD` — bump on every native build
- Always tell Tyler which version he's being handed

Without this, there is no way to tell which code is actually running on the
device, and parser debugging becomes guesswork.

---

## D-009 · No navigation library

**Inherited · Standing**

Custom 3-tab shell in `App.tsx`. Deliberate, to minimize native surface for the
single dev build. Every native addition requires a new build.

**Would change it:** enough screens that hand-rolled navigation becomes the
bigger cost. Not yet.

---

## D-010 · XLSX via SheetJS, not exceljs

**Inherited · Settled**

`xlsx@0.18.5` is pure JS and Hermes-safe. **exceljs does not work in React
Native** — it hangs at splash. Don't retry it.

---

## D-011 · Entitlements invalidate an existing provisioning profile

**2026-08-02 · Learned the expensive way**

The first EAS build failed at code signing:

```
Provisioning profile "*[expo] com.tylerthornbrue.receiptsnap AdHoc ..."
doesn't include the Push Notifications capability.
... doesn't include the aps-environment entitlement.
```

`expo-notifications` injects `aps-environment` into the entitlements. The
provisioning profile had been created ~40 minutes earlier, before that module
was added, so it carried no Push Notifications capability and Xcode refused to
sign.

There is no config escape. The plugin sets the entitlement unconditionally:

```js
withEntitlementsPlist(config, (config) => {
  if (!config.modResults['aps-environment']) {
    config.modResults['aps-environment'] = mode;
```

Any falsy override is simply overwritten. `expo-notifications` cannot exist
without the push entitlement, and local-only notification use doesn't change
that.

**Rule going forward:** adding a module that carries an entitlement invalidates
existing credentials. Capability changes need Apple authentication to sync, which
CI cannot do (D-004). So decide the entitlement-bearing module set *before*
generating credentials, not after — and preflight cannot catch this, because
`expo prebuild` succeeds fine; only signing fails.

---

## D-012 · RevenueCat dashboard config is API-driven from Atlas; restore behavior "Transfer if there are no active subscriptions"; no webhook

**2026-08-02 · Settled**

- Project **`proj63a7fa32`** was created via the RevenueCat MCP (OAuth-authed,
  the same Atlas session driving VaultVision's T-020 config), and the rest of
  the dashboard/store configuration runs the same way in checkpointed stages.
  Only steps with genuinely no API fall to Tyler's browser — restore behavior
  was one (done).
- **Restore behavior: "Transfer if there are no active subscriptions"**, with a
  deliberate nuance: `receiptsnap_pro_lifetime` will be a **non-consumable**,
  and a non-consumable is not an "active subscription" — so under this setting
  the lifetime unlock **transfers** between App User IDs on restore rather than
  duplicating. That is the intended behavior for a device-migrating owner.
- **No webhook integration will be created.** There is no backend, by design
  (the privacy positioning — everything on-device). The SDK's client-side
  entitlement checks are sufficient; a webhook can be added later without
  touching any of this config.

**Would change it:** building a backend (not planned; would contradict the
"Data Not Collected" label that is the product's differentiator).

---

## D-013 · App Store name: "ReceiptSnap: Expense Organizer"

**2026-08-02 · Settled**

- Plain "ReceiptSnap" — and several permutations — were already taken
  storewide. The ASC app record was created as **"ReceiptSnap: Expense
  Organizer"** (30-char limit respected), bundle `com.tylerthornbrue.receiptsnap`
  (D-005), iOS.
- The store name is changeable at any later version submission; the
  home-screen display name comes from the build (`app.json`), not this field —
  so the on-device branding stays "ReceiptSnap" regardless.

**Would change it:** a better name freeing up before first submission.

---

## D-014 · The dev client loads JS from EAS Update, not a dev server

**2026-08-02 · Settled**

The dev client's launcher wants a Metro dev server URL. We don't use one.

A dev server has to keep running somewhere the phone can reach. Claude Code
sessions can't host it (Expo domains blocked, container is ephemeral), and from
a Codespace it means babysitting a terminal on a phone while testing. Fragile
in exactly the situation where you want to be paying attention to the app.

Instead, publish the JS bundle to the `development` channel with `eas update`.
The client lists published updates and launches them — no server, nothing to
keep alive, and it works offline once fetched. The binary already carries
`https://u.expo.dev/d98a6958-...` from `update:configure`, and the development
build profile sets `channel: development`, so the two match.

`runtimeVersion` policy is `appVersion` (1.0.0), so updates only load into a
build with the same app version. Bumping `version` in `app.json` therefore
orphans existing installs from new updates — that is the intended safety
behaviour, not a bug.

Dispatched via the workflow's `update` step.

**Would change it:** heavy interactive iteration where live reload genuinely
pays for itself. Then a Codespace dev server with `--tunnel` is still available.

---

## D-015 · Real EAS quota, measured

**2026-08-02 · Corrects an earlier estimate**

The GTM doc's "free tier: 15 iOS builds/mo" was wrong. From the billing page:

- **30 total builds/month**
- **10 waived builds/month** — failed builds are waived rather than charged
- 10 uploaded builds/month, 1,000 MAU, 100 GiB edge bandwidth

The first signing failure cost nothing because it was waived. The waiver pool is
account-wide, and stood at 6/10 after that failure, so failures stop being free
after four more.

**Practical effect:** a failed build is cheap but not free forever, and the
30-build ceiling is far less tight than assumed. Tyler's one-build-per-approval
rule still stands as discipline — but a failure is not a crisis.

---

## D-016 · Receipt images are exportable, and not behind the paywall

**2026-08-06 · Settled**

Until now the photographs never left the app container. Every export was
data-only, and the JSON backup stored absolute `file://` paths that go stale on
reinstall — so the images existed in exactly one place, invisibly.

That quietly broke the core promise. The IRS accepts electronic records
(Rev. Proc. 97-22) provided the system can reproduce legible copies on demand.
A user who cannot get their images out cannot meet that bar, so the app could
not honestly tell anyone to throw away the paper.

`exportArchive()` produces a single zip — `images/`, `receipts.csv`,
`backup.json` (v3, each entry naming its `imageFile`), `README.txt` — through
the share sheet, so the user picks the destination. No account, no server.

**Not gated behind Pro**, deliberately. The existing JSON backup is free, so
gating images would be inconsistent; and putting a paywall between a user and
their own tax records is how a privacy-first app earns one-star reviews. The
Pro boundary stays where it is: XLSX, TXF, QuickBooks, unlimited scans.

**Would change it:** Tyler's call — it is a one-word change to the export row.

**Still missing:** restore. Reading an archive back needs `expo-document-picker`,
a native module, so it waits for the production build.

---

## D-017 · Long option lists are modals, not inline dropdowns

**2026-08-06 · Settled**

The category picker rendered all 29 options inline in a `<View>` carrying
`maxHeight: 300`. **`maxHeight` on a React Native `View` does not clip or scroll
its children** — the default `overflow` is visible, so every option drew past
the bound and painted over the notes field and the Save/Discard buttons. Both
layers were visible through each other. `ReceiptsScreen` had the same pattern
with no `maxHeight` at all.

`CategoryPicker` is a full-screen modal with a `FlatList`, used by all three
call sites (main category, split category, receipt edit).

A modal is the right shape here beyond fixing the overflow: 29 options don't fit
a cramped inline box; a nested vertical `ScrollView` inside the form's own
`ScrollView` fights it for gestures on iOS; and going full-screen dismisses the
keyboard instead of competing with it.

The dead `catList`/`catItem` styles were deleted rather than left behind, so the
pattern can't be copied forward.

**Rule:** an option list that can exceed a few items gets a modal. If something
inline ever needs bounding, it must be a `ScrollView` — `maxHeight` on a `View`
is not a bound.

---

## D-018 · Dev clients don't auto-update; the app offers a manual check

**2026-08-06 · Settled**

Tyler was still on `js r3` after r4 and r5 published successfully. The channel
was correct — `eas channel:view development` showed r5 as the most recent group
at runtime version 1.0.0, matching the build.

The cause is deliberate `expo-dev-client` behaviour: it **pins whichever update
was launched from its launcher and does not poll the channel**, so you aren't
yanked off the build you're debugging. Force-quitting relaunches the pinned
update. A production build behaves differently — it checks on start, downloads
in the background, and applies on the next launch.

Two consequences:

1. Getting a new revision onto a dev client means dev menu -> Go home -> pick
   the newest entry. Publishing is necessary but not sufficient.
2. **A successful publish is not evidence the device is running it.** Ask for
   the version stamp; don't infer it.

`SummaryScreen` now has "Tap to check for updates" under the version stamp —
`checkForUpdateAsync` -> `fetchUpdateAsync` -> `reloadAsync`, guarded by
`Updates.isEnabled` so it degrades cleanly when running from a dev server.

**Note:** this only helps from r6 onward, since the button ships *in* an update.
Reaching r6 the first time still needs the launcher.

---

## D-019 · Dev-only UI is gated on the release channel, not on a reminder

**2026-08-06 · Settled**

The "Tap to check for updates" affordance (D-018) must not ship in the released
app. Rather than a pre-submission checklist item — which is exactly the sort of
thing that gets forgotten — it is gated on `Updates.channel`:

```js
const showUpdateCheck = Updates.channel === 'development' || Updates.channel === 'preview';
```

`mobile/eas.json` gives the production profile `channel: "production"`, verified,
so the button disappears in a production build with no manual step.

The check **fails closed**: it shows only for explicitly-named non-production
channels, so an unset or unrecognised channel hides it. The safe default is
hidden.

**Rule:** any developer affordance gets the same treatment. A guard that cannot
be forgotten beats a checklist that can.

---

## D-020 · Sales tax must be plausible relative to the total

**2026-08-07 · Settled**

Two real receipts from Tyler both had tax parsed wrong, in different ways:

- **Bass Pro** printed `SALESTAX` / `$13.98 @ 6.0%`. The parser took `13.98` —
  the taxable *base*. The actual tax was OCR-mangled to `$0. 8-`, unreadable.
- **Safeway (Honolulu)** used a column layout where `TAX` is separated from its
  value by header lines, so the adjacent-line fallback grabbed `3.49`, an item
  price. Correct tax was `0.40`.

`tax = max(candidates)` meant a wrong-but-large value always won.

Three changes to `extractTaxInfo`:

1. **Plausibility bound** — a tax candidate above 25% of the grand total is not
   sales tax. This alone rejects both wrong values (94% and 39% of total).
2. **`$X @ Y%` is a base, not a tax** — compute `X × Y` instead. Bass Pro yields
   `13.98 × 6% = 0.84`, which is also more robust than reading a mangled glyph.
3. **Forward scan** — when the adjacent amount is implausible, look ahead up to
   six lines for the first plausible one. Recovers Safeway's `0.40`.

All 10 unit tests still pass, including the Costco FSA exclusion, and the
five-receipt corpus scores zero mismatches.

**Note:** `classifier.js` is shared with the PWA, which inlines its own copy and
therefore still has both bugs. Porting means editing the live `index.html`, so
it needs Tyler's go-ahead.

---

## D-021 · The PWA is retired; the Expo app is the product

**2026-08-07 · Settled by Tyler**

`index.html` was the proof of concept. The Expo app now does everything it did
and more, so the PWA is no longer maintained and parser fixes are **not** ported
back to it. It stays at v5.5 with the two tax bugs fixed in D-020.

This retires the "keep `classifier.js` and `exporters.js` in sync" rule that had
been in `CLAUDE.md` since the handoff. `mobile/` is the only copy that matters.

**`index.html` must not be modified or deleted.** Tyler still has receipts in the
PWA's browser storage that he may export, and that storage is bound to the page
at its current address — replacing the file would strand the data.

---

## D-022 · The App Privacy label is "Purchases, not linked to you"

**2026-08-07 · RESOLVED**

Resolved against RevenueCat's own App Privacy guidance, which Tyler retrieved —
revenuecat.com is blocked from Claude Code sessions.

**"Data Not Collected" is not available.** RevenueCat requires disclosing
Purchase History. But the outcome is far narrower than feared, because of how
this app uses the SDK — each verified in `src/lib/purchases.ts`, not assumed:

| Check | This app | Consequence |
|---|---|---|
| `Purchases.configure({apiKey})` with no `appUserID` | anonymous IDs | Linked to identity → **No** |
| No `setAttributes` / `setEmail` / `setDisplayName` | no customer attributes | Contact Info → **not required** |
| No IDFA, attribution or analytics SDK | none | Device ID → **not required**; Tracking → **No** |

**The label is one row:**

> **Data Not Linked to You** — Purchases (Purchase History)
> Purposes: Analytics, App Functionality. Not used for tracking.

RevenueCat requires both purposes: *App Functionality* covers receipt validation
and entitlements, *Analytics* covers their dashboard features.

Everything else is not collected per their table: no health, financial info,
location (locale and currency code only), sensitive info, contacts, browsing or
search history, or diagnostics.

**The marketing claim survives nearly intact.** The hero comparison cannot say
"Data Not Collected", but it can say **"Data Not Linked to You — purchases
only"** against Keeper, QuickBooks and Wave, which show identity-linked financial
data used for advertising. That contrast is still stark, and it is now provable
rather than aspirational.

**Would change it:** a custom app user ID, customer attributes, an analytics SDK,
or any attribution integration. Each adds rows to the label — so each is now a
marketing decision, not merely a technical one.

---

## D-023 · "ReceiptSnap" is unusable; the privacy position is contested

**2026-08-07 · Settled — the name must change**

Tyler found an App Store app called ReceiptSnap doing nearly the same thing. A
live search found **four**: three iOS listings and one Android, one of which also
advertises on-device storage, and one of which already ships return-expiry
alerts.

Worse, the differentiator is contested. `MARKET_AND_GTM_STRATEGY.md` §2.2 claims
the on-device/no-account niche is empty with "only occupants having 1 rating
each". [DocuFlexPro](https://docuflexpro.com/) markets 100% on-device AI, no
cloud, no account, Schedule C export, and explicitly pitches finding receipts for
returns. A free Android competitor claims on-device OCR with no accounts and no
subscriptions. Full findings: `docs/MARKET_REASSESSMENT_2026-08.md`.

**How this was missed.** D-013 recorded that the App Store name was taken, which
forced the record to "ReceiptSnap: Expense Organizer". That fact sat in the canon
and was cited repeatedly without anyone asking *what the app that took it does*.
A taken name in your own category is a competitor signal.

Compounding it: **WebSearch was available the whole time and was never used for
market questions.** Expo and RevenueCat being blocked created a false impression
that outbound research was unavailable. It was not.

**Consequences:**

1. The name changes. Criteria and a verification checklist are in the
   reassessment doc — App Store (both stores), USPTO, domain, distinctiveness,
   ASO. No candidate goes into the repo before all of it is checked live.
2. The bundle identifier changes with it. Permanent once shipped (D-005);
   nothing has shipped, so this is still free.
3. The headline claim changes. "Private, on-device" is no longer differentiating
   on its own. What competitors do not match is **Schedule C depth** — 29
   categories mapped to IRS lines, tax-aware splitting, TXF export, city
   sales-tax memory. Lead with depth; privacy becomes strong support.
4. D-002's pricing reasoning is incomplete — it was set against cloud
   competitors, not a free on-device one. Revisit before launch.

**The rule this produces** is now in `CLAUDE.md`: verify market claims against
live sources, and treat an unavailable name as a research trigger.

**What it did not cost:** nothing shipped publicly. No users, no reviews, no
rankings, no domain purchased. The expensive version of this mistake — finding
out after launch — did not happen.

---

## D-024

**Control Center / launcher shortcuts: ship the Shortcuts deep link, defer the
native control.**

Date: 2026-08-10 · Status: accepted

Tyler asked whether the app can put a scan button in the iOS Control Center and
the Android equivalent. Four paths exist. Verified each before recommending,
per the rule in `CLAUDE.md`.

**What is available today, for free, with build 1 already installed.** iOS 18's
Control Center gallery includes an **Open App** control under the Shortcuts
group — Control Center → *Add a Control* → Shortcuts → *Open App*. Any installed
app qualifies. Nothing is required of us. It opens the app to wherever it last
was, not to the camera.
([Apple Support](https://support.apple.com/guide/shortcuts/run-shortcuts-from-control-center-apd06a9201d4/ios))

**What we should actually ship: a URL scheme.** The same gallery has a
**Shortcut** control that runs any user shortcut. A one-action shortcut —
*Open URL `slipjar://capture`* — placed in Control Center lands the user
directly in the scanner. It also works from the Lock Screen, the Action Button
(iPhone 15 Pro and later), Back Tap, and the Home Screen, from one piece of
work.

The cost is one line: `"scheme": "<name>"` in `mobile/app.json`, which today has
**no scheme at all** (verified). That writes `CFBundleURLTypes` into
`Info.plist`, so it is a **native build** — but the rename forces a new bundle
identifier and therefore a new build anyway, so it batches in at zero marginal
cost. Handling the link in JS is `expo-linking`, already present, and ships over
the air.

Android gets the same thing from an intent filter on the scheme; the launcher
long-press shortcut (`shortcuts.xml`) can carry that URI with no native module.

**What we are deferring: a real Control Center control** with our own icon and
label, no user setup. This is a WidgetKit `ControlWidget`, which must live in a
widget-extension target.

- Expo's official `expo-widgets` is **SDK 56 and later** — npm's earliest
  published version is `56.0.21`, and nothing exists on the 55.x line. We are on
  SDK 55. Not an option without an SDK upgrade.
- `@bacons/apple-targets@5.0.0` **is** built for our SDK — it depends on
  `@expo/prebuild-config ~55.0.6` and dev-depends on `expo ^55` — and its
  supported target list includes `widget` and `app-intent`. So the path is real.
- But it means hand-written SwiftUI, and sharing data with the extension needs
  an **App Group entitlement**. Per D-011, adding an entitlement invalidates a
  provisioning profile created before it: signing then fails, and fixing it is
  an interactive Codespace trip. That is the same failure that cost us build 1.

**What we are not using: `expo-quick-actions`.** Home-screen long-press quick
actions would be a reasonable middle step, but the package has **no SDK 55
release**: `5.0.0` builds against `expo-modules-core ^2.3.12` (SDK 53),
`6.0.0`/`6.0.1` against `^3.0.15` (SDK 54), and `6.0.2` against `^56.0.13`
(SDK 56). SDK 55 ships `expo-modules-core 55.0.25`. `peerDependencies` is
`expo: "*"`, so npm would install it happily and the failure would surface at
native compile time. Not worth a build slot to find out.

**Android Quick Settings tile** — the true Control Center analogue — needs a
`TileService`, and no Expo wrapper was found. Deferred with the rest of Android,
which has never been audited.

**Decision:** add the URL scheme and a `capture` deep link to the production
build. Document the Control Center shortcut in the App Store listing and the
support page as a setup tip. Revisit the native control when we move to SDK 56,
where `expo-widgets` makes it a supported path rather than a custom one.

---

## D-025

**Standing rules live in three places, not one, because no single place reaches
every surface.**

Date: 2026-08-10 · Status: accepted

The ReceiptSnap name failure (D-023) had two causes: a settled fact in the canon
was never treated as a signal, and live search was never used for a market
question. Both fixes landed in `CLAUDE.md` — which **only Claude Code reads**.
Tyler also works in Cowork sessions and ordinary chat, and a separate session
("Atlas") drove the RevenueCat work. A rule that lives only in this repo does
not reach any of them.

The mechanisms, and what each actually covers:

| Where | Scope | Reaches |
|---|---|---|
| **claude.ai → Settings → Profile → custom instructions** | Every conversation on the account | Chat, Projects, Cowork — **and** it is the only account-wide surface |
| **claude.ai Project instructions** | Every chat inside that Project | Chat and Projects only |
| **Repo `CLAUDE.md`** | Any session whose working directory is this repo | Claude Code, and Cowork when pointed at this folder |
| `~/.claude/CLAUDE.md` | All projects on one machine | Not durable here — remote session containers are ephemeral |
| `.claude/rules/*.md` | Loaded like `CLAUDE.md`; `paths:` frontmatter scopes to file globs | Same reach as `CLAUDE.md` |

([Claude Code memory docs](https://code.claude.com/docs/en/memory))

Two properties matter and are easy to get wrong:

1. **None of these are enforcement.** The docs are explicit that CLAUDE.md is
   context, not configuration — "there's no guarantee of strict compliance."
   For something that must happen every time, a hook or a CI check is the
   mechanism. A rule in prose is a strong nudge.
2. **Length is inversely related to adherence.** The guidance is under 200 lines
   per file, and roughly 500 words for profile instructions. `CLAUDE.md` is
   already past that, which is an argument for moving procedure into
   `.claude/rules/` over time rather than adding to it.

**Decision:** the two rules that caused real damage are *behavioural and
cross-surface*, so they go in **profile custom instructions**, where every
surface picks them up. Everything project-specific stays in `CLAUDE.md`. The
exact text to paste is `docs/CROSS_SURFACE_RULES.md` — kept in the repo so it is
reviewable, versioned, and reachable from a phone browser.

---

## D-026

**Renamed to TaxTrail — and six identifiers deliberately still say ReceiptSnap.**

Date: 2026-08-10 · Status: accepted

Closes D-023. Tyler cleared **`TaxTrail: Receipt Scanner`** in App Store Connect
with subtitle *"Categorization for Schedule C"*, confirmed **zero USPTO hits**
for TAXTRAIL (searches for "tax trail" return only TAX and TRAIL separately),
and confirmed `taxtrail.app` is available at $10.98. Due diligence is in
`docs/NAMING_2026-08.md` §6. He asked for every instance to change "if we can
do it" — this records where we could not, and why.

84 strings across 21 files were renamed. The exceptions:

**1. `receiptsnap.db` — the SQLite filename stays.** `src/lib/db.ts` opens the
database by name. Renaming it makes the app open a fresh, empty database and
Tyler's scanned receipts become invisible — still on disk, but unreachable
without a migration. A cosmetic rename is not worth a data-loss path. The
filename is never shown to a user.

**2. `receiptsnap_pro_monthly` / `_annual` / `_lifetime` — the product IDs
stay.** These are App Store Connect product identifiers and are permanent once
created. Renaming means deleting and recreating them, which discards the
`ONE_WEEK` trial on the annual and the full territory price schedules already
configured (STATUS.md). They are internal strings no user ever sees. The
RevenueCat entitlement `pro` and offering `default` are unaffected. **They are
not hardcoded anywhere in `src/`** — offerings are fetched at runtime — so this
costs nothing in the codebase.

**3. `"slug": "receiptsnap"` in `app.json` stays — permanently, as it turns
out.** (Amended 2026-08-10 after testing; see D-028.) EAS CLI validates
the slug against the project identified by `extra.eas.projectId` and errors on a
mismatch. The project is `@tylerthornbrue/receiptsnap` on expo.dev, which cannot
be renamed from here — **every Expo domain returns a gateway 403** in these
sessions. Changing the slug before the server side would break the Actions
workflow, which is the only EAS interface we have. Two-step: Tyler renames the
project at expo.dev in a browser, then the slug flips. The `projectId` and the
`updates.url` are UUIDs and carry no name, so OTA updates are unaffected either
way.

**4. `index.html` and `setup-receiptsnap-mobile.sh` — untouched, per the
guardrail.** The PWA is retired but live, and Tyler still has unexported
receipts in its browser storage, which is bound to the page at its current
address. The installer is kept byte-unchanged deliberately.

**5. History is not rewritten.** `DECISIONS.md`, `CHANGELOG.md`,
`ROADMAP.md`, `docs/MARKET_REASSESSMENT_2026-08.md`, `docs/NAMING_2026-08.md`
and `docs/CROSS_SURFACE_RULES.md` keep "ReceiptSnap" wherever it refers to the
old name. D-013 and D-023 are *about* that name — find-and-replacing them would
erase the record of the mistake, which is the one thing guaranteeing we do not
repeat it. Renaming history to match the present is how a project forgets.

**6. `receipt-snap` — the GitHub repo name.** Tyler's to change. It is in the
GitHub Pages URLs that `privacy.html` and `support.html` are served from, and in
`FallbackPaywall.tsx`'s `PRIVACY_URL`, so those three change together with it or
they 404. Left correct-as-of-today rather than pre-emptively broken.

**The bundle identifier DID change** — `com.tylerthornbrue.receiptsnap` →
`com.tylerthornbrue.taxtrail`, on both iOS and Android. This is the one
expensive part, and it was Tyler's explicit call. It is permanent once shipped
(D-005) and nothing has shipped, so the window is now. It costs a new App ID, a
regenerated provisioning profile — an interactive Codespace trip, since
`eas credentials` has no non-interactive mode (D-004) — and a build. The build
was already required for the URL scheme (D-024) and `expo-document-picker`, so
they share one.

---

## D-027

**Launch on a borrowed email; buy the domain anyway.**

Date: 2026-08-10 · Status: accepted (with a dissent recorded)

Tyler's call: hold off on `taxtrail.app` and use `taxtrail@vaultvision.team` —
an address on a domain he already owns — so the app can ship and prove it earns
anything before more money goes in. That is now wired into `privacy.html` and
`support.html`, unblocking submission.

**The principle is right.** Apple requires a working support URL, a privacy
policy URL and a reachable contact. None of those require owning the brand's
domain. GitHub Pages serves both documents free, and the support email only has
to deliver. Spending before evidence is how projects die slowly, and this one
has already lost a week to an unverified assumption.

**The specific call is a bad trade, and this records why.** The sum is $10.98
a year, against $99 already committed to the Apple Developer Program and a
month of Tyler's evenings. Deferring it does not preserve meaningful
optionality — it is not the marginal dollar that decides whether this ships.

What it does do is create an asymmetric risk. `taxtrail.app` is unregistered
*today*. The moment the app is listed, the name becomes public and searchable,
and the domain becomes a thing someone can take for the same $10.98 — to park
it, resell it, or point it at something we would not want our users to find.
For an app whose entire pitch is "your receipts never leave your phone",
`taxtrail.app` resolving to somebody else's page is a trust problem that no
amount of listing copy repairs. The downside is small but effectively
irreversible; the cost of avoiding it is eleven dollars.

There is a second, softer cost: a support address on `vaultvision.team` reads
as unrelated to the product. App Review will not care. A privacy-conscious user
looking up who they are emailing might.

**What makes this reversible:** the support and privacy contact fields are App
Store *metadata*. Changing them later needs neither a build nor a review cycle,
so switching to `support@taxtrail.app` whenever the domain is bought costs
nothing. That is what makes shipping on the placeholder genuinely safe.

**Recommendation on the record:** buy `taxtrail.app` as a defensive
registration, not as a website. Keep the `vaultvision.team` address until there
is revenue. The $10.98 buys the name, not the infrastructure.

**Before submission, confirm `taxtrail@vaultvision.team` actually delivers** —
forwarding is configured per-address on that domain, and a support address that
bounces is worse than one on the wrong domain.


---

## D-028

**The Expo slug stays `receiptsnap` for good. Renaming the project did not
change it, and it is invisible to users.**

Date: 2026-08-10 · Status: accepted · Amends D-026

D-026 held the slug back and called it a two-step: Tyler renames the project at
expo.dev, then the slug flips. He renamed it. The flip still failed.

**Tested, not assumed** — two free `usage` runs, which cost nothing:

| Ref | `slug` in `app.json` | Result |
|---|---|---|
| `claude/receiptsnap-github-work-4rcvdf` | `taxtrail` | **failure** — `eas build:list` errored after a successful login |
| `main` | `receiptsnap` | **success** |

Identical workflow, identical token, minutes apart. The only difference was the
slug, so the server-side slug is still `receiptsnap`. Renaming a project in the
expo.dev dashboard changes its **display name**; the slug that
`extra.eas.projectId` resolves against does not follow.

**Decision: stop chasing it.** The slug appears in exactly one place a human
ever sees — the `expo.dev/accounts/tylerthornbrue/projects/<slug>` URL. It is
not in the app, not in the App Store listing, not in the bundle identifier, and
not in the OTA update URL (`updates.url` is the project UUID). The upside of
changing it is zero; the downside is breaking the Actions workflow, which is the
only EAS interface these sessions have, since every Expo domain returns a
gateway 403.

A future SDK upgrade or a fresh EAS project would be a natural moment to let it
change. Until then it is a piece of internal plumbing wearing the old name, like
`receiptsnap.db` and the three product IDs.

**Method note worth keeping:** the `usage` step is free and touches EAS for
real, which makes it a general-purpose probe for "did I just break the Expo
project config?" Running it on `main` as a control is what turned a vague
`build:list command failed` into a one-variable answer.

---

## D-029

**taxtrail.app is hosted on Cloudflare Pages from `site/`. GitHub Pages is left
alone on purpose — a custom domain there would strand Tyler's PWA receipts.**

Date: 2026-08-10 · Status: accepted · Answers "do we need the GitHub site or
the taxtrail.app website?"

**Answer: one canonical home, and it should be `taxtrail.app`.** GitHub Pages
was the stopgap while there was no domain. But the two are not
interchangeable, and the obvious move — pointing `taxtrail.app` at the existing
GitHub Pages site — is the one that must not be made.

**The hazard.** Setting a custom domain on a GitHub Pages site makes GitHub
redirect `<user>.github.io/<repo>` to that domain. The retired PWA
(`index.html`) is served from this repo's root, and Tyler still has unexported
receipts in its browser storage. **`localStorage` is scoped to the origin** —
`https://fluke211.github.io` — not to the path. That is why renaming the repo
from `receipt-snap` to `TaxTrail` was harmless: verified, the PWA still answers
200 at `https://fluke211.github.io/TaxTrail/` and the origin never moved. A
custom domain *does* move it. His receipts would still exist in the browser
under the old origin with no page left able to read them.

So GitHub Pages keeps serving the repo root, with no custom domain, until those
receipts are exported.

**The split:**

| | Serves | From |
|---|---|---|
| **Cloudflare Pages → `taxtrail.app`** | Landing page, privacy policy, support | `site/` |
| **GitHub Pages → `fluke211.github.io/TaxTrail/`** | The retired PWA, plus the current App Store URLs | repo root |

Cloudflare Pages' Git import takes a **build output directory**, so pointing it
at `site/` serves only those three files and never the PWA at the root. The repo
stays the single source of truth for both, which is the property Tyler actually
cares about — nothing is authored in a dashboard.

**Sequencing, deliberately.** The App Store URLs and the app's `PRIVACY_URL`
still point at GitHub Pages and **do not move until `taxtrail.app` answers 200**.
Switching them first is exactly the bug that shipped in js r10 — the repo rename
moved the Pages path and left the paywall linking to a 404. Guideline 3.1.2
requires a working privacy link on the purchase screen, so an unverified URL
there fails review.

**Later, once the PWA receipts are exported:** collapse the duplication by
turning the root `privacy.html` / `support.html` into redirects to
`taxtrail.app`. Two copies of a privacy policy is a drift hazard, and it is
accepted only while both addresses have to work.

---

## D-030

**Email is `support@taxtrail.app` via Cloudflare Email Routing. One address, not
three.**

Date: 2026-08-10 · Status: accepted · Supersedes the placeholder in D-027

D-027 shipped `taxtrail@vaultvision.team` as a borrowed address. Tyler bought
`taxtrail.app` (Cloudflare Registrar, $14.20), so that is resolved.

**One address, not a set.** `support@`, `privacy@`, `hello@` and `legal@` is
what a company with a support team does. For a solo developer it is four routing
rules, four things to check, and four ways to silently drop a customer email.
`support@taxtrail.app` goes in the privacy policy, the support page, the landing
page, and the App Store listing. A catch-all rule backstops anything else, so
mail to a guessed address still arrives.

**Cloudflare Email Routing rather than a mail host** — free, requires no
mailbox, and forwards to the inbox Tyler already reads. It configures its own
MX, SPF and DKIM records on the root domain automatically, and requires the
domain to use Cloudflare DNS, which a Cloudflare Registrar domain does by
default. Procedure in `docs/RUNBOOK.md`.

**It bounces until Tyler enables it**, which is why the app and the App Store
listing are not switched to it in the same change. Verify delivery first — a
support address that bounces is worse than one on the wrong domain.

---

## D-031

**Cloudflare gets a driver workflow, for the same reason EAS did.**

Date: 2026-08-10 · Status: accepted

Tyler asked whether Cloudflare could be configured directly, and whether some
other MCP server would give more access. Checked rather than assumed.

**No MCP path exists.** The connected **Cloudflare Developer Platform** server
covers compute and storage only — KV, R2, D1, Hyperdrive, Workers read, plus
`accounts_list` and the docs search. **No DNS, no Email Routing, no Pages.** A
registry search for DNS / email-routing / Pages returns that same server and
nothing else, so there is no second Cloudflare connector to add.

**The REST API is reachable, though.** `api.cloudflare.com` answers `400` from
these sessions — a real response from Cloudflare, not a proxy block. So the API
is usable; only the credential is missing.

**Decision: drive it from GitHub Actions, exactly like EAS.** A scoped token in
repository secrets, a `workflow_dispatch` workflow, and an agent triggering runs
and reading logs through the GitHub API. That pattern already exists here for a
near-identical reason (D-003: Expo domains are 403 from these sessions), Tyler
never has to paste a credential into a chat transcript, and the token is never
printed. `.github/workflows/cloudflare.yml` has `status` / `email` / `pages` /
`verify`.

Rejected alternative: having Tyler paste an API token into the conversation. It
would work, and the API is reachable, but the token would then live in the
transcript permanently. The secrets route costs one extra browser step and
avoids that entirely.

**What the automation still cannot do:** Cloudflare emails a verification link
to any new destination address, and the docs are explicit that **all routing
rules stay disabled until that link is clicked**. No API call substitutes for
it. Same for creating the token itself. Those two stay manual; everything else
is scriptable.

**Pages uses Direct Upload, not the Git integration.** Connecting a repo to
Pages needs a browser OAuth handshake that has no API equivalent. Direct upload
via `wrangler pages deploy site` is fully scriptable, deploys the same
`site/` directory, and has the side benefit of running from the same Actions
pipeline as everything else. D-029's split is unchanged — only the mechanism is.

---

## D-032

**Verify a credential by capability, not by a status endpoint — and never
assert a format from memory.**

Date: 2026-08-11 · Status: accepted

Getting the Cloudflare token working cost four runs and one needlessly rolled
credential. Both causes are the same mistake in different clothes, and this is
the third time this project has been bitten by it (D-013, D-023).

**Mistake one: an unverified fact stated as a check.** The preflight asserted
that a Cloudflare API token is 40 characters. That came from memory. It is
wrong — Tyler's token is 53, and so was the replacement he rolled *because of
the assertion*. A confident, specific, wrong diagnosis is worse than no
diagnosis: it sent him to do work that could not help.

The rule that already exists in `CLAUDE.md` — verify before recommending —
applies to **the contents of a check**, not just to advice given in prose. A
hardcoded expectation is a claim. If it cannot be verified, it must not be
allowed to fail the run; print it as information and let a real call decide.

**Mistake two: health-checking against the wrong endpoint.**
`/user/tokens/verify` is user-scoped. Cloudflare issues both user-owned and
account-owned API tokens, and an **account-owned token returns 401 there while
being completely valid**. The preflight could never have passed for Tyler's
token, and it reported that as "invalid credential".

**The general rule: verify a credential by doing the smallest real thing you
actually need it for.** Here that is `GET /zones?name=taxtrail.app` — the call
every subsequent step depends on anyway. It cannot be wrong about scope,
because it *is* the scope. And its failure modes are informative on their own:
401 the credential was rejected, 403 a permission is missing, 200 with an empty
result the resource is outside the token's scope.

**Corollary: never let a diagnostic swallow an error.** The first `status` step
printed `(no rules)` both when the call succeeded with an empty list and when it
failed — identical output for "nothing configured" and "not allowed". Printing
each endpoint's HTTP code turned a guessing loop into a single answer: zone DNS,
routing settings and routing rules all 200; account routing addresses and Pages
both 403. The token is zone-scoped, which no amount of re-reading the dashboard
would have revealed.

This matters more here than on most projects because Tyler is phone-only. Every
vague failure costs a full exchange, so a diagnostic that says "wrong, try
again" is not neutral — it spends the scarcest resource in the project.

---

## D-033

**`taxtrail.app` is live. Attaching a Pages custom domain does not create the
DNS record — you have to.**

Date: 2026-08-12 · Status: accepted · Completes D-029

Tyler added the two Account-level permissions and both endpoints flipped from
403 to 200, which unblocked everything. The site now serves from Cloudflare
Pages at `taxtrail.app`.

Three things that were not obvious and cost a round each:

**1. The Pages API reports a custom domain as "attached" while `taxtrail.app`
still resolves to nothing.** The attach call returned success and the zone had
no A, AAAA or CNAME at the apex. The record has to be created separately: read
the project's real `pages.dev` subdomain from
`GET /accounts/:id/pages/projects/:name` and point the apex at it with a
**proxied** CNAME, which Cloudflare flattens at the root.

**2. The project's subdomain is not the project name.** Cloudflare assigned
`taxtrail-arf.pages.dev`, not `taxtrail.pages.dev`. Hardcoding the expected name
would have produced a CNAME pointing at nothing — the same class of mistake as
D-032's token length. The workflow reads it from the API.

**3. A fresh custom domain returns 522 before it settles.** Cloudflare's edge
answers before it can reach the Pages origin, and the three pages returned a
mix of 200, 522 and connection failures for the first couple of minutes.
**Do not act on the first 200** — the check that matters is five consecutive
200s per page, which is what was actually run before repointing anything.

**Cloudflare rewrites the `mailto:` links, deliberately.** Scrape Shield's Email
Address Obfuscation replaces `support@taxtrail.app` with a
`/cdn-cgi/l/email-protection` link decoded by JavaScript. Left **on**: it is
exactly the anti-harvesting protection a solo developer's public support address
wants, and every real browser — including App Review's — renders it normally.
Worth knowing before someone reports the address as "missing" from the page.

**The destination address needed no verification email.**
`tylerthornbrue@gmail.com` was already a verified destination on the account,
presumably from VaultVision. The catch-all rule now forwards everything at
`taxtrail.app` to it; the `support@` rule reported `Duplicated Zone rule`,
meaning one already existed.

With the site verified, the app's `PRIVACY_URL` and both App Store URLs move to
`taxtrail.app` (js r11) — the sequencing D-029 insisted on, and the reason js
r10 exists.

---

## D-034

**An App Store Connect API key removes the Codespace requirement. D-004 and the
`CLAUDE.md` note about interactive Apple auth are superseded.**

Date: 2026-08-12 · Status: accepted

`CLAUDE.md` has said since the handoff that "the Codespace is only for
interactive Apple authentication, which CI cannot do — neither `eas credentials`
nor `eas credentials:configure-build` accepts `--non-interactive`." Half of that
is still true, and the conclusion drawn from it was wrong.

Verified by unpacking **eas-cli 22.0.0** and reading the shipped code, not from
memory:

- `commands/credentials/configure-build.js` hardcodes `nonInteractive: false`.
  **That command genuinely cannot run in CI** — the original observation holds.
- But `credentials/ios/actions/CreateProvisioningProfile.js`,
  `SetUpProvisioningProfile.js` and `ConfigureProvisioningProfile.js` all throw
  the *same* message: *"authentication with an ASC API key is required in
  non-interactive mode. Either set the
  `EXPO_ASC_API_KEY_PATH`/`EXPO_ASC_KEY_ID`/`EXPO_ASC_ISSUER_ID` environment
  variables…"* — which is a statement that **with** those variables, it works.
- `SetUpTargetBuildCredentials.js` calls `ensureBundleIdExistsAsync`, so EAS
  **registers the App ID on Apple itself**. That is the first link of the bundle
  identifier chain, and it needs no browser.

So the constraint was never interactivity. It was the absence of an ASC API key.
With one, a build creates the App ID, the distribution certificate and the
provisioning profile, all in CI.

**Where the credential work happens: inside `eas build`.** There is no free
preflight for it — `configure-build` is the interactive-only command. A
credentials problem therefore surfaces as a failed build. Failed builds are
waived rather than charged (D-015), but the waiver pool is account-wide and was
at 6/10, so this is cheap rather than free.

**Key handling.** Three repository secrets: `ASC_API_KEY_P8` (the whole file,
`BEGIN`/`END` lines included), `ASC_KEY_ID`, `ASC_ISSUER_ID`. The workflow
writes the key to `$RUNNER_TEMP` at mode 600 — outside the repo, so it cannot be
committed — checks only that the first line looks like a PEM header, exports the
three env vars, and shreds the directory in an `always()` step. The contents are
never printed.

**The key needs Admin access**, not Developer: creating certificates and
identifiers is an Admin-scoped operation. Generate it under Users and Access →
Integrations → **Team Keys**, not as an individual key.

**What this does not solve: the App Store Connect record's bundle identifier.**
Apple's own guidance is that it "can't be changed after you upload your first
build", and the field is frequently greyed out regardless. Uploaded builds is
still 0, so it may be editable — but that is a look-and-see in the browser, and
the ASC API offers no way to change it.

---

## D-036

**RevenueCat gets a driver workflow too — and the key already in the repo is
the wrong kind.**

Date: 2026-08-17 · Status: accepted

Tyler asked whether he had already set up a RevenueCat key. He had not, and the
reason it is easy to think otherwise is worth writing down: **there is a
RevenueCat key in this repo, and it cannot do any of this.**

| | `appl_lkFpBkvUDvsOfXJAZJluSWduCIv` | what is needed |
|---|---|---|
| Kind | **public SDK key** | **v2 secret key** (`sk_…`) |
| Lives in | `src/lib/config.ts`, shipped in the app | repository secret, never in the binary |
| Safe to publish? | **yes, by design** | **no** |
| Can it change project settings? | **no** — client-side only | yes, with the right permission |

The public key is what the SDK authenticates purchases with; it is meant to be
readable inside a shipped app. Managing the project needs a v2 secret key from
**Project settings → API keys**, version **V2**, with
`project_configuration:apps:read_write`.

`.github/workflows/revenuecat.yml` follows the pattern the Cloudflare and Apple
work settled into (D-031, D-034): a scoped credential in repository secrets, a
`workflow_dispatch` driver, and an agent reading the logs back. Three services,
three drivers, one shape.

Two things carried over deliberately from those:

- **The preflight names the likely mistake.** Pasting the `appl_` key here is
  the obvious error, so the shape check catches it and says exactly why it is
  the wrong credential, rather than letting the API return an opaque 401. This
  is the D-032 lesson: a diagnostic that only says "rejected" costs a whole
  exchange when the user is not at a terminal.
- **401 and 403 are reported differently.** Rejected key versus missing
  permission are different problems with different fixes, and they are
  indistinguishable if you only print "failed".

**Where it is deliberately unsure:** RevenueCat's API reference is blocked from
these sessions, so the exact verb for updating an app could not be read. The
step tries `POST`, reports the code, then tries `PATCH`, and reports that too —
if both fail it says to change it in the dashboard rather than pretending. One
run will settle which is right, and the workflow can then be simplified.

**Why the bundle identifier matters here at all:** RevenueCat validates receipts
against the app's bundle identifier. Leaving it as `com.tylerthornbrue.receiptsnap`
after the rename means purchases fail validation — which would look like a
paywall bug long before anyone suspected a stale dashboard field.

---

## D-037

**Correcting D-034: an ASC API key does not create a distribution certificate.
One interactive session is still required — exactly one.**

Date: 2026-08-20 · Status: accepted · Amends D-034

The production build failed at credential setup. The diagnosis, read from
eas-cli 22's shipped source rather than inferred from the error text:

```js
async runNonInteractiveAsync(_ctx, currentCertificate) {
    // TODO: implement validation
    log.warn('Distribution Certificate is not validated for non-interactive builds.');
    if (!currentCertificate) { throw new MissingCredentialsNonInteractiveError(); }
    return currentCertificate;
}
```

The warning prints unconditionally and is not the failure. The failure is
`!currentCertificate`: **eas-cli reuses a distribution certificate
non-interactively but never creates one.**

**What I got wrong.** D-034 said an ASC API key means credentials can be created
in CI. I verified the three *provisioning-profile* actions, found they support
ASC keys, and generalised to "credentials". `SetUpDistributionCertificate` is a
separate action carrying a literal `// TODO`, and I never opened it. The profile
half of D-034 is verified and stands — it is why the App ID and the `asc-*`
steps work. The certificate half was inference dressed as a finding, which is
the same error as the token-length assertion in D-032.

**What Apple actually holds**, from `asc-check`:

| | |
|---|---|
| `IOS_DISTRIBUTION` certificate | **exists** — "Tyler Thornbrue", expires **2027-05-31** |
| `IOS_APP_STORE` profile | **none** |
| `IOS_APP_ADHOC` profiles | two — old bundle id, and VaultVision |

So the certificate is not missing from *Apple*. It is missing from **EAS's
credential store for this app and this distribution type**. EAS keys credentials
per (app, distribution type); the August certificate was registered against
`com.tylerthornbrue.receiptsnap` with ad-hoc distribution, and `production` is a
different app identifier and a different distribution type.

**The failed build cost nothing.** `eas build:list` still shows **two** builds
total, both from 2026-08-02. Today's failure happened client-side during
credential setup and never reached the build queue — so it consumed neither the
monthly quota nor the waiver pool. Worth knowing before deciding how cautious to
be about the retry.

**Decision: one interactive `eas credentials -p ios -e production` session,
reusing the existing certificate.** It registers that certificate against the
new app and creates the App Store profile. Every build after it is
non-interactive, because eas-cli will then *find* a certificate to reuse. That
is one session, not a recurring tax — the certificate is good until May 2027.

**Rejected for now: local credentials.** `credentials.json` with
`credentialsSource: "local"` would remove interactivity permanently, and the ASC
API can mint a certificate and profile without a browser. But it needs a new
distribution certificate (the existing one's private key lives on Expo's
servers, not anywhere reachable), consumes one of Apple's limited certificate
slots, and puts a `.p12` private key in repository secrets. That is a lot of new
machinery to avoid ten minutes of Tyler's time, once. Revisit if the interactive
session proves painful or has to be repeated.

---

## D-038

**New app icon: a receipt cut at both ends, with shallow teeth. Staged, not
built.**

Date: 2026-08-22 · Status: accepted

Tyler installed build 2 from TestFlight and said the icon looked like "a broken
piece of paper with the zig zag feature at the bottom." He was right, and the
reason is worth writing down rather than just fixing.

**Why the old one failed.** The torn edge was drawn as large sharp triangles
*hanging below* the card's rounded bottom. That broke the silhouette, so at icon
size the eye read damage rather than perforation. Deep teeth plus a broken
outline is what "shattered" looks like.

**What replaced it (variant B4 of four shown):**

- Cut at **both** ends, because a real receipt is a strip torn from a roll —
  Tyler's suggestion, and it is more honest than cutting only the bottom.
- **Shallow, numerous teeth** (32 at 18px on a 1024 canvas). Fine perforation
  survives downscaling as texture; deep teeth turn into a sawtooth.
- Notches carved **into** the card, never drawn hanging off it, so the
  silhouette stays whole.
- **Square corners on the cut edges.** Rounding fights a cut; the two read as
  contradictory instructions.

Chosen against 60px renders, not just the 1024 master. The App Store shows an
icon large, but users see it at 60–120px daily, and that is where the earlier
candidates fell apart.

**Two things found while regenerating.** The Android adaptive foreground was
still **Expo's default blue chevron** — unrelated to this app, and it would have
shipped as the Android icon. And the first regeneration scaled the whole canvas
to reach Android's safe zone, which shrank the card to a speck; the fix crops to
the card and re-fits it so it *fills* the zone.

**The artwork is now code** — `mobile/scripts/make-icons.py` generates all seven
assets from one definition. They were opaque binaries nobody could adjust, which
is how a default chevron survived this long. The next tweak is a diff.

**Deliberately not built.** App icons are compiled into the binary and cannot
ship over the air, so this needs a build. Tyler is using TestFlight and will
find more; batching costs one build instead of two. `APP_BUILD` stays at 2 until
that build actually runs.

---

## D-039

**The iOS build number lives in git, not on a runner — `autoIncrement` is off,
and a free App Store Connect read guards every production build.**

Date: 2026-08-22 · Status: accepted · Amends D-008 (version-stamp discipline)

Found while confirming the staged icon: **the repo and the binary disagreed
about which build Tyler is holding.** `mobile/app.json` said `buildNumber: "1"`
and `version.ts` said `APP_BUILD = 1`, but the build on TestFlight is build 2.
So the Summary footer on his phone reads `build 1` on a build-2 binary — the
version stamp, which exists precisely to answer "which one is this?", was
naming the wrong thing.

**The cause, read from eas-cli 22.2.0's shipped source rather than inferred.**
`eas.json` had `autoIncrement: true` on the `production` profile with
`appVersionSource: "local"`. In `build/build/ios/build.js`:

```js
localAutoIncrement: ctx.easJsonCliConfig?.appVersionSource === AppVersionSource.REMOTE
  ? false
  : ctx.buildProfile.autoIncrement,
```

which resolves to `BumpStrategy.BUILD_NUMBER`, and then in
`build/build/ios/version.js` eas-cli reads `expo.ios.buildNumber` from
`app.json`, computes the next value, and **writes it back into `app.json` in
the working directory**. On a GitHub Actions runner that write is discarded
when the job ends. The committed value never moves.

**What that would have cost, concretely.** Every production build starts from a
clean checkout of `buildNumber: "1"` and produces build **2** — the number
already uploaded. App Store Connect requires `CFBundleVersion` to be unique for
a given `CFBundleShortVersionString`, so the next `eas submit` would have been
rejected as a duplicate *after* the build was spent. One build out of the 30/mo
allowance, burned for nothing, discovered only at the upload step.

**Decision.**

1. `autoIncrement` is removed from the `production` profile. The build number is
   set in `mobile/app.json` and committed, so `app.json`, the `Info.plist`, the
   in-app footer, `CHANGELOG.md` and TestFlight all carry the same number and
   it is in git.
2. `app.json` and `version.ts` are corrected to **2**, which is the truth: it is
   what is on TestFlight today.
3. **Bumping is now part of the pre-build commit**, not a runner side effect —
   see `docs/RUNBOOK.md`. This is what Tyler's standing rule ("bump `APP_BUILD`
   on every native build") always assumed; with `autoIncrement` on, the rule was
   unfollowable, because the number was not decided until after the commit.
4. A **`Build number preflight`** step in `.github/workflows/eas.yml` asks App
   Store Connect which build numbers already exist for the current marketing
   version and fails the run if `buildNumber` is not above all of them. It runs
   **before** `eas build`, so a caught mistake costs no quota, and it is a free
   API read.

**Why a guard and not just a note.** A note in a runbook is checked by whoever
remembers to check it; the failure mode here is silent until Apple rejects an
upload, which is the most expensive place to learn about it. The preflight is
`::error::`-hard when Apple answers and the number is taken, and a `::warning::`
that lets the build proceed when Apple cannot be reached — an unreachable API
is not a reason to block a build Tyler has already approved.

**What would change this:** switching `appVersionSource` to `remote`, which
moves the number to EAS's servers. That trades a git-visible number for one
neither Tyler nor the repo can see without a network call, so it is the wrong
direction for a project whose first rule is that every deliverable carries a
visible version.

---

## D-040

**PR #37's commit message described app changes its diff never contained. The
work was redone; the lesson is that a squash message is not evidence.**

Date: 2026-08-22 · Status: accepted

Found while confirming the staged icon. `git show --stat dd4221a` on
*"Stage the build: deep link, restore-from-archive, and a RevenueCat driver
(#37)"* lists four files: `revenuecat.yml`, `CHANGELOG.md`, `DECISIONS.md`,
`STATUS.md`. **Nothing under `mobile/`.** The message claims, in detail, work
that is not in the commit:

| Claimed in the message | Actually in the repo before today |
|---|---|
| `taxtrail://capture` deep link | no `scheme` in `app.json`, no `Linking` in `App.tsx` |
| Restore from archive | no `restoreArchive`, anywhere in the history |
| `expo-document-picker` added | not in `package.json` |
| *"fixes the app header, which still read ReceiptSnap"* | header still read `Receipt<Text>Snap</Text>` |
| `APP_BUILD 2, JS_REVISION 12` | `APP_BUILD = 1`, `JS_REVISION = 11` |
| *"10/10 tests, tsc clean"* | true, but of a tree without any of the above |

**The header is the one that mattered.** Build 2 went to TestFlight and Tyler
installed it, so the app on his phone has said **ReceiptSnap** at the top of
every screen since — under an App Store listing called TaxTrail, three weeks
after the rename was reported complete.

**Why nothing caught it.** Every check that ran was consistent with the failure:
`tsc` and the tests passed, because the tree was simply the old one. The canon
was *not* corrupted — `ROADMAP.md` still had the URL scheme and
`expo-document-picker` unticked, and `STATUS.md` still listed restore as
pending. The only artifact asserting the work existed was the commit message.
Checking the roadmap against the repo would have caught it; re-reading the
commit message would not.

**The likely mechanism** is the branch-reset step in the working agreement:
`git checkout -B <branch> origin/main` discards uncommitted work in the tree.
Run after the `mobile/` edits and before staging them, it leaves exactly this —
the canon edits re-applied, the app edits gone, and a commit message written
from intent rather than from the diff.

**Practice, going forward:**

1. **Verify a change from the repo, not from the message that claims it.** For
   anything user-visible, grep the built source. `ROADMAP.md` is the checklist
   worth reconciling against the tree before a build, precisely because it is
   maintained by hand and did not follow the message into being wrong.
2. **`git status` before the reset, not after.** The reset is safe only on a
   clean tree; on a dirty one it is a silent revert.
3. **Grep split across JSX nodes.** `ReceiptSnap` survived two rename sweeps as
   `Receipt<Text …>Snap</Text>`. A rename search must include the bare stems
   (`Receipt`, `Snap`), not just the joined word.

Redone in full today, plus a regression the second attempt adds: restore is
hidden unless `expo-document-picker` is actually present, because JS ships over
the air and can land on a binary compiled without the native module.

---

## D-041

**Parser test data is generated, not collected. Two real bugs on the first run,
one of them silently losing money.**

Date: 2026-08-29 · Status: accepted

Tyler asked whether receipt photos could be pulled off the internet in bulk to
improve the parser. The answer was no, for a reason that is worth keeping:

**Images are the wrong unit.** The corpus is OCR *text*; `classifier.js` never
sees an image. And the OCR is Apple Vision via `expo-text-extractor` — iOS-only,
on-device, not runnable from a CI or agent session. Any image would have to be
OCR'd by a different engine, whose line ordering and error modes differ from
Apple Vision's, so the parser would be tuned against the wrong distribution.
Secondary but real: receipt photos online are mostly licensed stock, and the
genuine ones carry names, partial card numbers and loyalty IDs that must not be
committed to a public repo.

**What replaced it:** `mobile/scripts/synth-corpus.js` generates receipts from
known numbers, so ground truth is a fact rather than a hand annotation — the
one thing scraped images cannot supply. Deterministic from a seed, nothing
written to the repo, scored by `npm run test:synth` against a committed
baseline so it ratchets rather than blocking.

**It paid for itself immediately. Two genuine bugs, both in `MONEY`:**

1. **A printed tax rate was read as the tax.** `TAX 8.25%   3.71` → the parser
   returned **8.25**. `MONEY` matched `8.25` out of `8.25%` before reaching the
   real amount. US receipts print the rate on the tax line constantly, so this
   was wrong on a large share of real input. Fixed by skipping any match
   immediately followed by `%` — while leaving the Bass Pro `$13.98 @ 6.0%`
   taxable-base path alone, which is verified by its own test.

2. **Amounts over $999 without a thousands separator lost their leading
   digits.** `MONEY` began `[0-9]{1,3}`, so `1124.06` matched as **124.06** and
   `12345.67` as **345.67**. A $12,345 equipment purchase would have been
   recorded as $345 — on a tax record, an order of magnitude understated, with
   nothing anywhere reporting an error. Fixed by accepting either a properly
   grouped number or a plain digit run; greedy `[0-9]+` means a match can no
   longer begin midway through a number. **No lookbehind**, deliberately —
   Hermes support is not worth betting the parser on.

Neither is exotic. Both would have hit real users, and neither was going to
surface from five hand-collected receipts.

**Two lessons about the method itself, both learned the hard way in one
session:**

- **An expected value must state what the receipt says, not what you think the
  answer is.** The first hard version scored tips as parser failures. They were
  not: whether a restaurant tip belongs in "the total" is a *product* decision.
  It is now reported in its own bucket rather than buried in the headline number
  — see the open question in `ROADMAP.md`.
- **A corpus that scores 100% has stopped teaching.** The first version passed
  everything, which meant it was only confirming what already worked. The
  formats that found bug #2 were added specifically because the score was
  suspiciously clean.

**Deliberately not claimed:** a synthetic pass does not mean a receipt parses on
device. This generator does not reproduce Apple Vision. Tyler's own receipts
remain the only on-distribution data, and the synthetic corpus supplements them
rather than replacing them.


---

## D-042

**A tip counts toward the receipt total — but only when the receipt prints the
post-tip figure.**

Date: 2026-08-29 · Status: accepted · Tyler's call

Raised by the synthetic corpus (D-041). A card slip prints the pre-tip figure
first and the amount actually paid lower down:

```
AMOUNT CHARGED   288.71
TIP               41.64
AMOUNT PAID      330.35
```

`extractTotal` returned **288.71**. "AMOUNT CHARGED" matches the highest-priority
total hint while "AMOUNT PAID" only matches a lower one, so the pre-tip line won
on priority. For a tax app that means **every tipped meal was under-deducted**.

**The rule is deliberately one-sided.** The tip is added only when the receipt
itself prints the post-tip figure on a total-ish line. Without that confirmation
there is no way to distinguish a pre-tip total from one that already includes
the tip, and guessing wrong *inflates* a deduction — a worse failure than the
one being fixed. Under-reporting an expense costs money; over-reporting it is
the kind of error that matters in an audit, and this app's whole proposition is
records a CPA can trust.

Consequences of that choice, each covered by a test:

- **Printed post-tip line** → tip added. The common card-slip case.
- **Total already includes the tip** → left alone, no double count.
- **Handwritten tip** → nothing printed to add, printed total stands. Correctly
  out of scope; the user edits it if they want the tip captured.
- **Suggested-tip guide** ("15% = 3.00") → ignored. These print plausible
  post-tip totals, which is exactly what would fool a careless rule, so lines
  carrying a `%` or the word "suggested" are never treated as a charge.

**What would change this:** if real receipts turn up where the tip is printed
but no post-tip total is, the conservative rule leaves money on the table and
the trade-off is worth revisiting — with the audit risk stated explicitly, not
assumed away.


---

## D-043

**Gating decisions are pure functions, because both were quietly wrong and
neither was testable.**

Date: 2026-08-29 · Status: accepted · The review prompt's rule is replaced by D-128

The free-tier limit and the review prompt both lived inline in `CaptureScreen`.
Neither is complicated; both are the kind of rule that stays wrong for months,
because the only way to exercise "what happens on the 11th scan" was to scan
eleven receipts on a phone. They now live in `src/lib/gates.js` as pure
functions with unit tests at the boundaries.

**The review prompt was actually broken.** It read
`countThisMonth() === 3`, which has two defects:

1. **It re-fired every month.** iOS throttles the review dialog to three a year,
   so nothing visibly failed — the app just spent that quota asking users it had
   already asked, instead of asking new ones.
2. **Exact equality against a live count is fragile.** Delete a receipt and the
   count revisits 3. Save two receipts before the check runs and it skips 3
   entirely and never asks at all.

Now: a **lifetime** count (`countAll()`), `>=` rather than `===`, and a
persisted `rs.reviewAsked.v1` flag written *before* the dialog is requested — so
a throw or a silent iOS decline still does not produce nagging on every save.

**The free-tier boundary is now pinned by tests** in both directions. Off by one
either gives away a scan or blocks a user who was promised ten; a malformed or
missing count resolves to "not gated", because failing open costs one free scan
while failing closed locks someone out of the app they just installed.


---

## D-044

**The `NSLocalNetworkUsageDescription` in the generated Info.plist does NOT
ship. Settled — do not re-raise.**

Date: 2026-08-29 · Status: accepted

`npx expo prebuild` produces an `Info.plist` with **five** usage descriptions,
one of which reads:

> Expo Dev Launcher uses the local network to discover and connect to
> development servers running on your computer.

On an app whose differentiator is "Data Not Collected" that looks alarming — a
shipping binary asking for local network access to reach dev servers is exactly
the unexplained permission D-007 warns about. It is also **not what ships.**

`expo-dev-launcher`'s config plugin adds a `PBXShellScriptBuildPhase` whose
script begins:

```sh
if [ "$CONFIGURATION" != "Debug" ]; then
  ...
  # Only delete the description if it matches the dev-launcher default text
  if echo "$DESC" | grep -q "Expo Dev Launcher"; then
    /usr/libexec/PlistBuddy -c "Delete :NSLocalNetworkUsageDescription" ...
```

It strips both that key and the `_expo._tcp` Bonjour service from every
non-Debug build. Production builds are Release, so the shipped binary carries
**four** permissions — camera, photo library, Face ID, location — which is
exactly what the App Review notes in `docs/APP_STORE_LISTING.md` claim.

**Two things to remember from this:**

- **A prebuild `Info.plist` is the source, not the artifact.** The runbook's
  "inspect the generated Info.plist" step is still right, but it sees the input
  to the build, not its output. A key present there may still be stripped.
- **The strip is conditional on the default text.** If anyone ever overrides
  `NSLocalNetworkUsageDescription` with custom wording, the `grep -q "Expo Dev
  Launcher"` no longer matches and the key **will** ship. So do not "fix" this
  by writing a nicer description — that is the one change that would actually
  break it.

Investigated because the review notes list four permissions and prebuild showed
five. The discrepancy was real; the conclusion is that the notes are correct and
the plist is not the last word.


---

## Note on D-035

`D-035` was never issued — it does not appear anywhere in this repo's history.
The gap is real, not a missing file. `D-037` was briefly used twice (the
distribution-certificate correction and the app-icon change); the icon entry was
renumbered to **D-038** and its references in `STATUS.md` and
`mobile/scripts/make-icons.py` updated.

## D-045

**A relaxed money pattern, but only where the strict one found nothing**
(2026-08-29)

Apple Vision routinely puts a space where a decimal point belongs. `costco-1.txt`
contains `POWER VEG      1. 49 A` and `AMOUNT: $140. 35`. The `MONEY` regex does
not match across that space, so those lines contributed **no amount at all** —
not a wrong amount, an absent one, which then fell through to the largest-number
fallback and picked up whatever else was on the receipt.

Measured before fixing: on the synthetic corpus the total was recovered on
**12.6%** of receipts carrying the artifact. After: 100%.

Three ways to fix it were available, and the choice matters:

1. Widen `MONEY` itself to allow the space. **Rejected** — `MONEY` is used in
   six places and its `.source` is reused to build global variants, so widening
   it changes the meaning of lines that already parse correctly today.
2. Pre-process the OCR text to close up `\d\. \d\d`. **Rejected** — it edits the
   evidence. The diagnostics dump would no longer be what the scanner produced,
   which is the one thing that dump is for.
3. **Chosen:** a second pattern, `MONEY_SPACED`, tried only when the strict pass
   returns nothing for that line. Strictly additive: no line that parses today
   can change meaning, because the loose pass never runs on it.

The separator class in the spaced form deliberately **excludes the comma**.
`[0-9]+[.,] [0-9]{2}` would read "Suite 200, 50 Main St" as $200.50 — a comma
followed by a space is ordinary English, a period followed by a space and
exactly two digits is not. Pinned by two tests.

`extractTotal` was also still calling the raw `MONEY` regex directly while every
other call site had moved to `matchMoney`, so it never got the percent-sign
guard from D-041 either. It now goes through the shared `scanMoney`, which is
where both behaviours live.

### The general point, which is the reason this is written down

The synthetic corpus was passing **100% on every axis** when this was found. A
generator the parser aces has stopped doing its job — it is measuring the
generator, not the parser. Both new axes (`spacedCents`, `glyphLabel`) were
copied from artifacts visible in the real corpus rather than invented, and one
of the two turned out to be a real defect while the other was already handled.
That ratio is the point: **when the corpus goes quiet, take the next hard case
from real data, not from imagination.**

## D-046

**Export-format audit: what was wrong, and the one thing that was already
right** (2026-08-29)

Tyler's call to audit every package-specific export before shipping was correct.
A file that fails to import is a support email; a file that imports cleanly with
wrong numbers is a wrong tax return. Findings, each checked against a primary
source rather than recalled:

### TXF sign convention — ALREADY CORRECT, no change

This was the open question with the most at stake, and the answer is that
`buildTXF` was right all along. The v042 spec's definition of the `$` field:
"Income, gains, and money received are positive numbers. Expenses, losses, and
money spent (including tax payments) are negative numbers." The refnum table
carries a per-code `Sgn` column, and every Schedule C expense code TaxTrail uses
is `E`. The spec's own Schedule C example ends `TS / N304 / C1 / L1 / $-668.00`.
Verified against four independent copies of the spec, including a Wayback
capture of Intuit's own first-party page. **Do not "fix" this later.**

### Record format 3 — was wrong, now fixed

Refnum 302 "Other business expense" is Record Format 3, not 1. The changelog
says so in as many words: "RNum 302 changed to Record Format 3". Format 3 is
`$ amount` + **`P description`**, and the spec's example emits one record per
description with an incrementing `L` (N287 on L1, then L2).

TaxTrail merged five categories into a single N302 record and listed their names
in an `X` line. `X` is a *detail-record* field — it appears only on `TD` records
in every example and in GnuCash, and its layout is columnar, beginning with a
space and a date. A bare category name there sits exactly where an importer
parsing columns expects a date. Schedule C line 27 is itemized in Part V, so the
old output also threw away the itemization the format exists to carry.

### Two categories were mapped to the wrong refnum

- **Shipping & Postage → 302** should be **313** (Office expense). The Line 18
  instruction is one sentence: "Include on this line your expenses for office
  supplies and postage."
- **Employee Benefits → 302** should be **308** (line 14). Refnum 308 exists and
  is exactly this. Worse, the app's own category label already said "Line 14 —
  Employee benefit programs", so the exported file contradicted the screen the
  user had just read.

### Schedule C line 27a became 27b for tax year 2025

The IRS swapped the sub-lines: 27a is now the energy-efficient-buildings
deduction (Form 7205) and "Other expenses (from line 48)" moved to 27b. Four
category labels said 27a — correct for TY2024, wrong for the returns being filed
now. The 2026 draft keeps the 2025 ordering, so this is not a one-year blip.

### QuickBooks: the BOM comes off, the date format gets a warning

Column order, negative-for-money-out and the header names are all correct
against Intuit's documented 3-column layout. Two changes:

- **BOM removed from the QuickBooks file only.** It exists on the CPA CSV
  because a human opens that one in Excel, which otherwise sniffs Windows-1252.
  Nobody opens the QuickBooks file — it goes into QBO's parser, where a leading
  BOM can only be read as part of the first header name. Intuit's docs never
  mention BOMs either way, so this is judgement, but it is asymmetric: the BOM
  buys nothing in this file and can only cost.
- **The date format now carries a warning in the UI.** MM/DD/YYYY is accepted
  but Intuit's own guidance recommends dd/mm/yyyy, and QuickBooks asks the user
  to pick at the mapping step. For any day from 1 to 12 both readings are valid,
  so a wrong choice imports **silently** into the wrong month. This is the
  highest-consequence finding in the whole audit precisely because nothing
  fails: a wrong BOM is a greyed-out button, a wrong date format is a clean
  import of wrong data.

Also renamed the export to "QuickBooks Online" (file
`taxtrail-quickbooks-online-<year>.csv`). QuickBooks **Desktop** cannot import
bank transactions from CSV at all — it needs Web Connect `.qbo` — so the old
generic name pointed Desktop users at a file that could never work.

### Deliberately NOT done

Intuit's docs say "Remove numbers from cells in the Description column".
Stripping digits would mangle "7-Eleven" and "Store #1234" into nonsense, which
trades a documented-but-unconfirmed import risk for guaranteed data loss. Left
alone, noted here so the next person does not have to re-reason it.

### Corroborated against a real production file

Beyond the spec, a shipping commercial product's April-2025 TXF export was
retrieved and read (CharityRecord, which documents importing into TurboTax
Desktop and H&R Block Desktop). Its records are literally `TD: N,C,L,$,X` and
`TS: N,C,L,$` — summary records carry no `X` — and its header date is
`D04/15/2025`, zero-padded with no space after the `D`. That is exactly the
shape TaxTrail now emits.

One caveat recorded honestly: the header-date padding is a conformance defect,
not a wrong-return risk. It is the export date, not a tax figure, and the spec's
own later examples use unpadded dates elsewhere, so producers have shipped both.

### Still unverified, and it is the part that matters most

Nobody has imported any of these files into TurboTax, H&R Block, TaxAct or
QuickBooks. Everything above is spec-reading. The byte-exact fixtures in
`__tests__/classifier.test.js` pin the output so it cannot drift, but a fixture
proves the file matches the spec as I read it — not that the importer agrees.
That test needs Tyler or a trial licence and stays open on the roadmap.

## D-047

**Android is parked for launch — but not for the reason anyone assumed**
(2026-08-29)

Android had never been audited. The assumption in the room was that OCR would be
the blocker, since the app is built on Apple Vision. **That assumption is
wrong**, and it is worth writing down so nobody re-derives it:

- `expo-text-extractor` ships an Android implementation. It is not iOS-only.
- Every other dependency has an Android build too, including
  `react-native-document-scanner-plugin`.
- `app.json` already carries an Android package name and an adaptive icon.
- The only `Platform.OS` branches in the whole app are cosmetic — a keyboard
  behaviour and a monospace font name.

So Android is technically plausible today. It is parked anyway, for four
reasons that have nothing to do with feasibility:

1. **The parser is tuned on Apple Vision output, and Android is not Vision.**
   `expo-text-extractor`'s Android build depends on
   `com.google.android.gms:play-services-mlkit-text-recognition`. ML Kit is a
   different engine with different line ordering and different error modes.
   Every fixture in `__tests__/corpus/` is Vision output, and the synthetic
   generator's noise model is built from those same artifacts. **The measured
   accuracy on Android is not "probably similar" — it is unknown**, and the
   corpus that would tell us does not exist.

2. **It is the *unbundled* ML Kit variant**, so the model is delivered through
   Google Play Services rather than shipped in the binary. That means a Play
   Services dependency (no AOSP or Amazon devices) and a first-use network
   fetch. For an app whose entire differentiator is the "Data Not Collected"
   label, that needs a careful answer before it needs a build — not after.

3. **A second store is a second everything**: Play Console account, a separate
   Data Safety declaration, separate RevenueCat products and Play Billing
   configuration, separate screenshots and review process.

4. **Tax season governs.** Installs run ~5x in late January and collapse after
   April 15. iOS has not shipped yet. Splitting attention across a second
   platform before the first one is in the store spends the only window that
   matters.

**Revisit after the iOS launch, and start by collecting an ML Kit corpus** —
the same "Parser diagnostics" export, from an Android device. Nothing else
about Android should be estimated until that number exists.

## D-048

**Sales tax is split by largest remainder, not by rounding each part**
(2026-08-29)

Splitting a receipt across categories splits its sales tax too. The old code
rounded each part independently, which does not add up:

| Tax | Split | Old result | Sum |
|---|---|---|---|
| $1.00 | 3 equal parts | 0.33 · 0.33 · 0.33 | **$0.99** — a cent lost |
| $0.01 | 2 equal parts | 0.01 · 0.01 | **$0.02** — a cent invented |
| $5.00 | 7 equal parts | 0.71 × 7 | **$4.97** — three cents lost |

Losing a cent understates a deduction, which is merely wrong. **Inventing one is
worse**: sales tax flows to Schedule A line 5a, so an over-reported figure is an
over-claim on a filed return. Both accumulate across a year of split receipts,
and neither announces itself — the exported column simply does not sum to the
tax the receipt shows.

Replaced with the largest-remainder method in whole cents (`src/lib/prorate.js`):
floor every part, then hand the leftover cents to the parts with the largest
discarded fractions. The parts always sum to exactly the amount divided, and no
part is more than a cent from its exact share. Ties break by index, so an export
re-run produces the same file — a CPA diffing two exports should see no churn.

Kept as plain CommonJS in `src/lib/` for the same reason as `gates.js` and
`restorePlan.js` (D-043): the Node test harness can require it, so "does $0.01
across two categories stay $0.01" is a unit test rather than an experiment on a
phone. Thirteen tests, including a sweep asserting the parts sum to the whole
across every shape from 1 to 40 cents over 1 to 7 parts.

**The Summary screen now uses the same split.** It was accumulating unrounded
shares and rounding once at the end, which is defensible in isolation and gives
a mathematically exact total — but it would then disagree with the CSV by a
cent, and the CPA reconciling the two has no way to tell which is right. One
number, computed one way.

## D-049

**Splitting a receipt could exceed it, and the screen said otherwise**
(2026-08-29)

Found while hardening a latent issue the export audit flagged as "currently
unreachable". It was reachable, and the path was two lines apart in the same
file.

`addSplit` checked only that the entered amount was positive. Nothing compared
the running total of the splits against the receipt. `save()` then stored the
leftover as `total - sum(allocations)`, so a **$50 receipt split into two $30
parts saved a -$10 allocation**.

The screen actively concealed it. The remainder hint read:

```
Remainder ${Math.max(0, totalNum - allocated).toFixed(2)} stays under "..."
```

The `Math.max(0, ...)` clamped the *display* while `save()` stored the raw
negative — so the app said "Remainder $0.00" at the exact moment it was about
to write minus ten dollars. A user had no way to see the problem.

Downstream, `buildTXF` built its amount as `'$-' + sum.toFixed(2)`, which for a
negative sum concatenated into **`$--10.00`** — a malformed record an importer
cannot read, in the file whose whole job is to be read by other software.
Reproduced before fixing.

Three fixes, because each layer should hold on its own:

1. **`addSplit` caps a split at what is left**, and says how much that is rather
   than silently refusing.
2. **The hint tells the truth.** No clamp; a negative remainder shows as
   negative.
3. **`buildTXF` negates rather than prefixing.** `'$' + (-sum).toFixed(2)`
   cannot produce `$--`, and it gives the *right* answer as well as a
   well-formed one: expense refnums carry `Sgn=E`, so a category that nets to a
   credit belongs on the expense line as a positive number. This is what GnuCash
   does when it calls `gnc-numeric-neg` on the way out.

Layer 3 is not redundant with layer 1. `planRestore` accepts whatever a restored
archive contains, so the exporter cannot assume the UI has already validated the
numbers.

**The lesson worth keeping:** the audit called this unreachable because the
amount fields use `keyboardType="decimal-pad"`, which has no minus key. That was
true and irrelevant — the negative was produced by *subtraction*, not typed. When
a report says a bad value is unreachable, check every arithmetic path that
constructs one, not just the inputs that accept one.

## D-050

**"Meals & Entertainment" is now "Business Meals", and line 20a exists**
(2026-08-29)

Tyler's call, made after the export audit flagged the name as a misnomer.

### The rename

Entertainment has been nondeductible since the TCJA. The 2025 Schedule C
instructions say so twice — "Do not include entertainment expenses on this
line" — and the line is now headed **"Deductible meals"**, not "Meals and
entertainment". A category called "Meals & Entertainment" invites a user to
scan a ballgame ticket into a 50%-deductible bucket, which is the single most
audit-attractive mistake this app could encourage.

The stored `scheduleC` label moved to the form's own wording:
`Line 24b — Deductible meals (50%)`.

Worth knowing, because it is the one case where an entertainment receipt IS
partly deductible: food and beverages bought at an entertainment event count
if they "were purchased separately from the entertainment, or the cost of the
food and beverages was stated separately ... on one or more bills, invoices, or
receipts." That is a receipt-level distinction, so it is a plausible future
feature — but it is a *separately stated line*, not a whole receipt, and the
instructions add "You cannot avoid the entertainment disallowance rule by
inflating the amount charged for food and beverages."

### A rename is a data migration, and it never ends

The category name is a string on every receipt row, inside every allocation,
and inside every exported archive. Three things follow, and all three are
implemented:

1. **Stored rows** — there was no migration mechanism at all, just
   `CREATE TABLE IF NOT EXISTS`. Added a `PRAGMA user_version` runner in
   `db.ts`; each migration is idempotent and runs in a transaction, so a crash
   halfway leaves the version unbumped and the next launch retries.
2. **Archives** — an export made before today keeps the old name forever, and
   people keep backups for years. `restorePlan.normalizeRow` now maps the
   category (and each allocation's category) through `canonicalCategory`, so an
   old archive lands under the new name instead of resurrecting a category that
   no longer exists and would export with **no TXF code at all**.
3. **One source of truth** — `CATEGORY_ALIASES` in `classifier.js`. Both the
   migration and restore read from it, so the next rename is a one-line change
   rather than three.

The migration was run against a real SQLite database (Node 22's `node:sqlite`)
rather than reasoned about: the category is rewritten, the allocations JSON is
rewritten and still parses, the `scheduleC` label refreshes, notes are
untouched, and zero occurrences of the old name survive.

The allocations rewrite is a plain `REPLACE` on the **quoted** JSON form
(`"Meals & Entertainment"`). That is safe because the category is the only
place the old name appears inside an allocation and it is always a quoted JSON
string value — a Schedule C label mentioning the same words is not touched.
Pinned by a test.

### The coverage audit: one real gap, four deliberate ones

Tyler asked whether every IRS line is covered. Checked category-by-category
against the 2025 form. Five Part II lines had no category. Four stay uncovered
**on purpose**, because they are not receipt-shaped:

| Line | Why it stays uncovered |
|---|---|
| 12 Depletion | Mining, timber, oil. No receipt, and not this audience |
| 16a Mortgage interest | Arrives on a Form 1098, not a receipt |
| 19 Pension and profit-sharing | Arrives from a plan administrator |
| 27a Energy efficient bldgs | Needs Form 7205 and a licensed engineer's certification |

**20a was the real gap**, and it is squarely receipt-shaped: renting a lift, a
trencher or a generator produces a receipt you photograph. Added
**Equipment Rental → line 20a**, TXF refnum **299** ("Rent on vehicles, mach,
eq" → `2011:C:20a`, verified in the v042 table).

The instructions split line 20 cleanly, so this is an addition rather than a
re-split: 20a is "vehicles, machinery, or equipment"; 20b is "other property,
such as office space in a building." Every existing `Rent & Lease` keyword is
space (storage unit, coworking, office rent), so that category stays on 20b
untouched — pinned by a test.

**Deliberately not claimed: rental cars.** A car rented while away from home on
business is a travel expense (24a), and Hertz/Avis/Enterprise stay in Travel &
Lodging. Moving trucks (U-Haul, Penske, Ryder) are the genuinely ambiguous case
— a vehicle rental by the letter of 20a, a travel cost in practice — and are
left where they land today rather than moved on a coin flip. **If Tyler wants
them on 20a, that is a keyword addition, not a redesign.**

## D-051

**Three bugs from the first real diagnostics export** (2026-08-29)

Six real receipts, and every one of the three defects was invisible to the
synthetic corpus — which was sitting at 100% throughout. That is the argument
for real data in one line.

### 1. The total was read as the subtotal (the serious one)

A Target receipt prints every label first and every value after, so amounts
line up by **position**, not adjacency:

```
SUBTOTAL
T = VA TAX 6.00000 on $25.00
TOTAL
$25.00      <- belongs to SUBTOTAL
$1.50       <- belongs to the tax line
$26.50      <- belongs to TOTAL
```

"The amount is on this line or the next" handed `TOTAL` the subtotal, and the
receipt exported **$1.50 light** — silently, because $25.00 is a real number
printed on the receipt. A wrong number on a tax record with nothing to notice.

`repairColumnTotal` fires only when a subtotal and tax were both found, the
chosen total equals the subtotal to the cent, **and subtotal + tax appears
verbatim as an amount somewhere on the receipt.** That last condition is what
makes it safe: a genuinely tax-inclusive receipt does not print the sum, so
there is nothing to match and the repair stands down. Pinned both ways.

### 2. A coupon decided the category

The Bass Pro receipt for fishing bait ends with a coupon for the *Islamorada
Fish Company **Restaurant***. That one word filed a bait purchase as a
50%-deductible business meal.

Keywords found only after a promotional marker now score at a quarter weight,
and — the part that actually fixes it — **a category whose entire case rests on
the footer does not qualify at all.** Marketing copy is not evidence of what was
bought. Bass Pro now lands Uncategorized, which asks the user rather than
quietly claiming a meal deduction.

The marker is searched **only in the back half** of the receipt. A real Cabelas
receipt has "NOW HIRING" on line 3; cutting there would discard the purchase.

### 3. The store's name was nowhere on the receipt

The Home Depot receipt opens *"How doers get more done."* — the name never
appears. Merchant parsed as "How doers", nothing matched, Uncategorized.

`sloganBrand()` matches against whitespace-flattened text, because OCR wrapped
the slogan across two lines, and it **overrides** an extracted merchant rather
than merely filling in for a missing one — "How doers" is not a shop. Kept
separate from the `BRANDS` fallback deliberately: brand names get mentioned
incidentally (one corpus receipt has an entire second receipt appended to it),
whereas a slogan at the top is the shop identifying itself.

### Not fixed, because it is a product call

Bass Pro and Cabelas now land Uncategorized. Whether a sporting-goods store
should map to a category by default is Tyler's decision, not a parser bug.

### Also worth recording

The diagnostics export records the stored category but not whether the **user**
changed it, so it cannot distinguish a parser result from a correction. Three of
these six read "Personal (non-deductible)" and there was no way to tell which.
An `edited` flag is agreed and comes next.

## D-052

**A money field bound to a number cannot be typed into** (2026-08-29)

Tyler tried to correct a sales tax to $0.40 and reported that the field "backs
out the 0". It was worse than that.

The receipt edit fields were controlled inputs bound directly to a number:

```jsx
value={selected.salesTax != null ? String(selected.salesTax) : ''}
onChangeText={(v) => setSelected({ ...selected, salesTax: parseFloat(v) > 0 ? parseFloat(v) : null })}
```

Every keystroke went **text → number → text**, and anything not yet a finished
number was erased on the way back. Simulated against the real binding:

```
press 0  -> field held "0"  -> re-rendered as ""
press .  -> field held "."  -> re-rendered as ""
press 4  -> field held "4"  -> re-rendered as "4"
press 0  -> field held "40" -> re-rendered as "40"
final: "40"
```

**Typing $0.40 recorded $40.00 — a factor of 100, silently.** The decimal point
could never be entered at all, on either the total or the sales-tax field, so
every edit of an existing receipt was integer-only. `1.` parses to `1` and
renders as `"1"`, which eats the dot before a user can reach the cents.

Fixed with `MoneyInput`, which keeps the user's raw text while the field is
focused and only falls back to the canonical number on blur. The rules live in
`src/lib/moneyInput.js` as pure functions so "does typing 0.40 give forty cents"
is a unit test rather than something checked by hand on a phone — the same
reasoning as `gates.js` and `prorate.js` (D-043).

Two decisions inside the sanitizer worth stating:

- **`""`, `"."` and `"0."` are legitimately null**, not zero. A receipt with no
  recorded tax is a different claim from one with zero tax, and the difference
  matters on a Schedule A line.
- **Cents truncate rather than round.** Rounding mid-keystroke would change
  digits the user had already typed while they were still typing more.

The capture screen was never affected — it holds its fields as strings. Only
editing an existing receipt was broken, which is exactly where a user goes to
*correct* a number.

## D-053

**Build 4 carries the native modules for work that has not shipped yet**
(2026-08-29)

Tyler has two days of free EAS builds left and wants one now. A native build is
the only moment native modules can be added, so the question is not "what
feature is ready" but "what will we wish were compiled in."

Added, with the SDK 55 versions taken from `expo/bundledNativeModules.json`
rather than guessed — `api.expo.dev` is blocked from these sessions, so
`npx expo install` cannot resolve versions here, but the map ships inside the
`expo` package:

| Module | Version | For |
|---|---|---|
| `react-native-gesture-handler` | ~2.30.0 | swipe-to-delete with real iOS momentum |
| `react-native-reanimated` | 4.2.1 | required by gesture-handler's Swipeable |
| `react-native-worklets` | 0.8.3 | pulled in by reanimated 4 |
| `expo-mail-composer` | ~55.0.16 | the feedback flow's prefilled mail |

**All three React Native packages declare `codegenConfig`**, which RN 0.83
requires — there is no legacy bridge fallback (CLAUDE.md). Verified by reading
each `package.json`, not assumed.

### The trap that would have wasted the credit

Reanimated 4 needs the `react-native-worklets` Babel plugin, and this project
has **no `babel.config.js` at all**. A missing plugin does not fail the build —
it fails at runtime, so the credit is spent on a binary that crashes.

Read `babel-preset-expo`'s shipped source to settle it:

```js
// Automatically add `react-native-reanimated/plugin` when the package is installed.
hasModule('react-native-worklets') && ... ? [require('react-native-worklets/plugin')]
```

The preset adds it automatically when the package is present. **No
`babel.config.js` is needed**, and adding one would risk overriding this.

### GestureHandlerRootView ships with the module, not the feature

`GestureHandlerRootView` must be the outermost view or gesture-handler's
recognizers never receive touches — and the failure is silent, a swipe simply
does nothing. It is wired into `App.tsx` now, with the module, so build 4
carries it and swipe-to-delete can then ship entirely over the air.

Swipe-to-delete itself is deliberately NOT in this build. The binary's job is
to contain the native surface; the behaviour is JS and follows by OTA.

## D-054

**Build 4 failed on a dependency npm chose for us** (2026-08-29)

The build died in `Install pods` with "Unknown error. See logs of the Install
pods build phase" — and **that log lives on expo.dev, which is blocked from
these sessions**, so the error itself was unreadable from here.

What was findable: `react-native-worklets` was installed at **0.8.3** while Expo
SDK 55 pins **0.7.4**.

Nobody chose 0.8.3. It arrived as a transitive peer of `react-native-reanimated`
(which only asks for `>=0.7.0`) when the three modules for build 4 were added.
Their versions were taken from `expo/bundledNativeModules.json` and were
correct — the failure was the fourth package that came in behind them, unasked.

`npx expo install` exists to prevent exactly this, and cannot run here:
`api.expo.dev` is blocked (CLAUDE.md), so packages get added with plain
`npm install` and a hand-copied version. **A hand-check covers the packages you
thought about. It cannot cover the ones you didn't.**

So the durable fix is `scripts/check-expo-pins.js`, run in CI: it walks every
package in `bundledNativeModules.json`, compares against what is actually
installed in `node_modules` (not merely what `package.json` declares), and names
the exact `npm install --save-exact` line to fix each one. Verified by
reintroducing 0.8.3 and watching it fail.

### The allowlist, and why it has to exist

The check immediately flagged a second divergence: `expo-font` resolves to
**57.0.1** at top level against a pin of `~55.0.8`. That one is **fine**, and
proving it mattered more than fixing it:

- `@expo/vector-icons@15` depends on `expo-font@57`, which npm hoists.
- `expo` keeps its own nested copy at the pinned `55.0.8`, so the native module
  the SDK links is the right one; 57 is only a JS consumer of the API.
- The lockfile shows this arrangement is **unchanged since before build 3**,
  which built and shipped.

A check that fails on a proven-good condition blocks every PR, so it carries an
`ALLOWED` map — and the rule for that map is that each entry needs evidence it
has shipped, not a hunch.

### Confirmed (2026-08-29, after the fact)

This was written while the cause was still a hypothesis — the pod log was
unreadable from here. Tyler then pasted it, and it names the cause exactly:

```
[Reanimated] Your installed version of Worklets (0.8.3) is not compatible with
installed version of Reanimated (4.2.1). Please install the latest supported
version of Worklets 0.7.x or older.
[!] Invalid `RNReanimated.podspec` file: [Reanimated] Failed to validate worklets version.
```

The fix had already been pushed by the time the log arrived. Reanimated
validates the worklets version in its **podspec**, so the mismatch is fatal at
pod resolution and never reaches a compile — which is why the failure was fast
and why nothing in the JS could have revealed it.

**Correction to the last line of this entry as first written:** it said build
failures are not charged against the EAS quota. That is only half right. They
draw on a *separate* pool of 10 failed builds a month rather than on the 10
completed builds — cheap relative to a completed build, not free. See the cost
model in `docs/RUNBOOK.md`, corrected 2026-08-30.

---

## D-055

**Read a build's error code, not just its status** (2026-08-30)

Build 4 took three submissions. Two failed, eleven minutes apart, and from a
Claude Code session they looked identical — the CLI reported a failure, and the
reason lived on expo.dev, which is blocked from here (CLAUDE.md).

They were not the same failure at all:

| Build | Code | Cause |
|---|---|---|
| `c5adc37f` | `UNKNOWN_ERROR` | `Install pods` — the worklets pin (D-054). **Our fault.** |
| `167f871b` | `SERVER_ERROR` | "Failed to upload application archive" — Expo's own infrastructure. **Not our fault.** |

The second one is the interesting case. The CLI surfaced only
`Network error: Service Unavailable / Response status: 503`, which reads like
the request never landed. It had: EAS recorded a build, marked it ERRORED, and
charged it against the failed-build pool. Judging by the CLI output alone, the
worklets fix looked like it had been tested and failed. It had never run.

**`eas build:list --json` carries `error.errorCode` and `error.message`** for
every build, and it is reachable from CI. It was already being called by the
workflow's `usage` step, which printed status and threw the error away. It now
prints it. Free, ~60 seconds, no approval needed.

The rule that follows:

- `SERVER_ERROR` → Expo's infrastructure. **Retry as-is.** Nothing in the diff
  is implicated, and treating it as a code failure sends you debugging a change
  that was never executed.
- anything else → it happened on the worker. **The diff is at fault.**

### What was tried and rejected

The first version of this also printed whether the build had reached a worker,
derived from `metrics.buildStartTimestamp`. `build:list --json` does not return
`metrics`, so it printed "never started on a worker" for a build whose own error
message said `See logs of the Install pods build phase` — confidently wrong
about the exact question it existed to answer. Removed rather than repaired: the
error code already separates the two cases, and a diagnostic that lies is worse
than no diagnostic, because it is believed.

---

## D-056

**Exports say what they cover, and are named for it** (2026-08-30)

Every export took ALL receipts while being named for the CURRENT year:
`taxtrail-2026.csv` could hold three years of data, and last year's return could
not be exported at all. Exporting twice produced the same filename twice, which
iOS resolves by appending "(1)".

Tyler asked for "export all, or just year to date, or an entire year".

`exportRange.js` holds the range logic, and the range decides **both** what goes
in the file and what the file is called:

```
taxtrail-2025-exported-2026-08-30.csv
taxtrail-2026-ytd-exported-2026-08-30.txf
taxtrail-all-exported-2026-08-30.xlsx
```

Coverage first so a folder sorts by tax year; the export date spelled out with
"exported" rather than merely appended, because `taxtrail-2025-2026-08-30` reads
as two ranges and nobody can tell which is which.

The export functions filter their own input rather than trusting the caller to.
A caller that passed the range for the filename and forgot to filter would
produce a file labelled "All of 2025" containing everything — the exact bug this
feature exists to fix, one layer up.

### ISO strings, never Date objects

`new Date('2026-01-01')` parses as **UTC midnight**, which is 2025-12-31 in every
US timezone. A Date-based year filter therefore drops New Year's Day receipts
for every American user — the entire market. Comparing `yyyy-mm-dd` strings
lexicographically has no timezone to get wrong. Demonstrated rather than
asserted: the naive version puts 2026-01-01 in 2025 under `TZ=America/Los_Angeles`,
and the suite is run under four timezones in CI.

### Undated receipts are reported, not dropped

A receipt with no date is not "outside 2025", it is unplaceable. Every bounded
range returns it separately and the UI says so, because silently dropping a row
from a tax export is how a deduction goes missing.

### Two things this turned up

- **A custom range would have crashed the XLSX export.** SheetJS *throws* on a
  worksheet name over 31 characters (verified, not assumed), and
  `Summary 2026-01-01 to 2026-06-30` is 32. Harmless while the label was always
  a four-digit year. `safeSheetName` falls back to the bare prefix rather than
  truncating to `Summary 2026-01-01 to 2026-0`, which reads as a corrupt file.
- **A ranged archive is not a backup.** Its README used to end "Keep this file
  somewhere durable"; for a partial range it now says, in as many words, that it
  is not a full backup and how to get one.

---

## D-057

**`edited` is derived from what the parser said, not tracked** (2026-08-30)

Tyler asked for an `edited: true` flag in the diagnostics export. The flag alone
answers "was this row touched". What the parser needs is "touched HOW", because
a corrected receipt is a labelled training example and an uncorrected one is not.

So a receipt stores `parsedSnapshot`: the classifier's own output, frozen at scan
time, before the merchant-memory override and before any keystroke. The flag is
then **derived** — no bookkeeping to fall out of sync — and diagnostics can emit
the pair that actually fixes a parser bug:

```
"parserSaid": { "total": 25.00, ... },
"stored":     { "total": 26.50, ... },
"edited": true, "editedFields": ["total"]
```

That is Tyler's real Target correction. The OCR text plus the right answer is
everything a regression fixture needs, so a scanning session now produces
labelled data instead of anecdotes.

### null, not false

A row scanned before the snapshot column existed reports `edited: null`.
Backfilling a snapshot from the current values would assert the parser got them
right, which is the one thing there is no evidence for — and it would silently
inflate every future accuracy measurement. The diagnostics summary counts
`corrected` / `unedited` / `unknown` as three separate things for the same
reason.

### What is not compared

Notes (never parsed) and `taxRate` (four possible sources: printed, city memory,
derived, last used). A difference in either says nothing about the parser.
Merchant compares case- and whitespace-insensitively, and money compares in whole
cents — a sub-cent float difference is not a user correction, and flagging it
would bury the real ones in noise.

---

## D-058

**Settings is its own tab, and the destructive control lives there** (2026-08-30)

Manage Subscription sat in the EXPORT card, between "Full JSON backup" and a note
about QuickBooks date formats. Tyler said he could not find it. He was right:
export is a workflow, and subscription, restore and deletion are settings.

The fourth tab holds subscription, restore-from-archive, about, developer
options and a danger zone.

### Three things came out of building it

- **There was no Restore Purchases control at all.** The only one lived inside
  the fallback paywall, which is shown *only* when RevenueCat's remote template
  fails to load — so in the normal case there was none. Apple requires one
  (Guideline 3.1.1); this is a review rejection as much as a user problem.
  `restorePurchases()` is now exported and on the Settings screen, and it says
  what happened either way, because silence after tapping Restore is
  indistinguishable from a broken button.
- **Delete-all removes the images too.** Deleting rows alone would leave every
  photograph in the documents directory while telling the user their data was
  gone. For an app whose whole claim is "it never leaves your phone", being
  wrong about deletion is the worst available failure. Rows go first: orphaned
  images are invisible and recoverable, rows pointing at deleted images show up
  as broken thumbnails in a tax record.
- **Two confirmations, and the second one names the number.** The first alert is
  the tap people make while reading. The copy points at the archive export,
  because that is the difference between a user who meant it and a user about to
  lose a year of records.

### The developer gate

The JSON backup and the diagnostics dump moved behind seven taps on the version
stamp. Both are useful to Tyler and misleading to everyone else — the JSON backup
records image *paths*, which go stale on reinstall, so it looks like a backup and
is not one. Hidden rather than removed: they are how parser bugs get fixed at all.

Taps were chosen because Tyler is usually phone-only and terminal paste does not
work on his phone. The counting rules live in `devMode.js`, pure, so "seven taps
unlocks it" is a unit test rather than something verified by tapping a phone
seven times — including that a pause resets the count, so it cannot be triggered
by idle scrolling.

**The version stamp stays in the Summary footer.** It is one of Tyler's standing
rules and it drifted silently once already (D-039), so it is not a thing to
relocate on a tidiness argument. Settings carries a second copy for the tap
gesture; both call `versionStamp()`, so they cannot disagree.

---

## D-059

**Feedback goes through the system Mail composer, and that is what keeps the privacy label** (2026-08-30)

Tyler wanted a feedback control with a checkbox for attaching receipt data, and
asked whether we want the images: *"If we don't need their receipt images, it's
fine to only get the raw OCR text and parsed fields, but I suspect we actually do
want the images."*

We do — a photo usually shows why a receipt read badly when the text alone does
not. The question is whether receiving any of it adds rows to the App Store
privacy label, which is the entire product pitch.

**Correction (2026-08-30):** as first written this entry said the label is
"Data Not Collected". It is not, and has not been since D-022 — RevenueCat
forces a Purchase History row, so the label is **"Data Not Linked to You —
Purchases only"**. The reasoning below is unaffected: the thing to protect is
that the label carries *purchases and nothing else*, and receipt data would add
rows far beyond it. The wrong phrase came from `CLAUDE.md`, which still carried
the pre-D-022 claim; that has been fixed at the source.

### What Apple actually says

Checked against `developer.apple.com/app-store/app-privacy-details` rather than
recalled. Data is **optional to disclose** only if it meets **all four**:

1. not used for tracking — not linked with third-party data for advertising or
   measurement, not shared with a data broker;
2. not used for third-party advertising, our advertising or marketing, or
   "Other Purposes";
3. *"Collection of the data occurs only in infrequent cases that are not part of
   your app's primary functionality, and which are optional for the user"*;
4. *"The data is provided by the user in your app's interface, it is clear to the
   user what data is collected, the user's name or account name is prominently
   displayed in the submission form alongside the other data elements being
   submitted, and the user affirmatively chooses to provide the data for
   collection each time."*

Apple names this exact case: *"data collected in optional feedback forms or
customer service requests that are unrelated to the primary purpose of the app
and meet the other criteria above."*

### Criterion 4 is why this is not an HTTP POST

An in-app upload to a support endpoint would satisfy 1–3 and **fail 4**. There is
no account name to display, and "affirmatively chooses each time" is weak when
the app is the thing doing the sending.

The system Mail composer satisfies it directly: *it is the submission form*. It
shows the user's own address in the From field, the body, and every attachment by
name, and nothing leaves until they tap Send. TaxTrail has no account and no
name to display — the user's own email address in the composer is the closest
true equivalent, and it is Apple's own UI presenting it.

So the design follows from the criteria rather than from taste:

- every attachment defaults to **off**, ticked individually, every time;
- each is named in plain words on the checkbox — the diagnostics option says
  "text only, no photos", which is the difference between someone attaching
  receipt text and believing they attached pictures;
- the body **restates what was attached**, so criterion 4's "clear to the user
  what data is collected" holds in the sent artifact, not only in a screen they
  have already dismissed;
- the app never sends; it opens the composer and stops.

### Report from the receipt, not from Settings

A report opened on a specific receipt carries that one receipt's text and photo.
That is the pair that fixes a parser bug. A general report from Settings would
otherwise carry every receipt on the device, most of which scanned fine — worse
for us to read and far worse for the person sending it.

### The size cap

8 MB, against a ~20–25 MB provider limit. A bounced support email is a **silent**
failure: the user tapped Send, watched it leave, and nothing arrived. Images are
attached newest-first until the budget is spent, and anything left out is
reported in the confirmation rather than dropped quietly.

---

## D-060

**Swipe-to-delete reveals, then confirms** (2026-08-30)

Tyler: *"It's totally fine to add a dependency if that makes it look and feel the
best."* It did not need one — `react-native-gesture-handler` and
`react-native-reanimated` both went into build 4 for exactly this (D-053), so
swipe-to-delete ships over the air with nothing new.

Uses `ReanimatedSwipeable`, gesture-handler's own implementation, which tracks
the finger on the UI thread through reanimated instead of crossing the JS bridge
every frame. That is the difference between "native" and "a list that lags".

**Import path:** `react-native-gesture-handler/ReanimatedSwipeable`. It is *not*
re-exported from the package root — the root exports the older `Swipeable`. The
subpath was verified to resolve (`require.resolve`, then a real Metro bundle)
before the component was written, rather than assumed from the docs.

### Reveal, tap, confirm — three steps on purpose

iOS Mail deletes on swipe with an Undo, which is the nicer interaction. Undo is
not available here: `deleteReceiptFiles` removes the JPEG, a receipt image is the
substantiation for a deduction, and there is no server copy to restore from — by
design. Photos confirms for the same reason, and this follows Photos, not Mail.

The confirmation names the merchant and the amount, so it informs rather than
merely obstructs. Cancelling re-closes the row: without that the row sits open
behind the dismissed alert, looking like the delete is still pending.

`overshootRight` is off. Rubber-banding past a destructive action suggests that
swiping further will delete, and here it will not. `rightThreshold` is raised to
40 from the default half-action-width, which on an 88pt action opens on almost
any horizontal movement — including the diagonal drift of a vertical scroll.

---

## D-061

**Light theme follows the system, and the palette's contrast is a test** (2026-08-30)

Tyler approved this despite a recommendation to defer it — 178 `T.*` references
across ten files.

### The mechanical part

`StyleSheet.create` runs once at module load, so a themed screen cannot keep its
styles at module scope. Every file got the same three edits:

```
  import { T } from '../lib/theme'   ->  import { styled, useTheme }
  const s = StyleSheet.create({…})   ->  const makeStyles = styled((T) => ({…}))
  (inside the component)             ->  const T = useTheme(); const s = makeStyles(T);
```

Done with a script rather than by hand, because ten identical edits done by hand
is ten chances to get one wrong, and `tsc` plus a real Metro bundle is the check
that they landed. `styled()` memoises per palette, and there are exactly two, so
a screen builds its styles at most twice for the life of the process.

`T` is still exported as the dark palette, so anything not yet converted keeps
working rather than failing at runtime.

**No in-app toggle.** iOS already has that setting and it is where people look
for it; an app-level override is one more thing to keep in sync for no benefit.
`useColorScheme` returns null before the value is known, and dark is the default,
because that is what the current binary and every screenshot look like.

### The part that mattered

The light palette is not the dark one inverted. `line` had to become a black
alpha — a white hairline on a white card is invisible, which would have silently
removed every border in the app — and `accent`, `danger`, `warn` and `good` all
had to darken to stay readable on white.

Getting that right by eye is not possible, so `scripts/check-contrast.js`
computes WCAG 2.1 ratios from the palette itself, flattening alpha onto the
background first (every `line` and `accentSoft` token has some). It found, on
its first run:

- **`#fff` title text on the fallback paywall.** On the light palette's near-white
  background that is invisible — on the purchase screen. It was hardcoded, so
  the theme conversion alone would not have caught it.
- **The danger-zone border and the Delete button border** hardcoded as the *dark*
  palette's red. Now a `dangerLine` token.
- **`muted2` at 2.85:1** in light, under the 3:1 bar for secondary text.
  Darkened to `#7f899c`.

### The baseline, and why the dark theme is not "fixed"

The check also found **five pairings in the DARK palette below the WCAG target**,
shipped that way for months — including white-on-accent at 3.71:1 on the primary
button, and white-on-danger at 2.78:1.

Those are Tyler's brand colours and a real design decision. Quietly restyling the
shipped app so a new script passes would be the wrong way round. So the check is a
**ratchet against a committed baseline, exactly like the synthetic parser corpus
(D-041)**: a palette that gets worse fails, one that is merely imperfect does not.
The five are printed as warnings on every run so they stay visible.

The LIGHT palette carries no baseline — it is new, so it meets the targets
outright, and it does.

**For Tyler:** those five dark-theme ratios are worth a decision, not a fix I
should make alone. White on `#4f7cff` clears WCAG's 3:1 large-text bar but not
the 4.5:1 body-text one, and the button label is 15–16px. Darkening the accent a
little would fix it and change the app's signature colour.

---

## D-062

**Never add a native module ahead of the feature that uses it** (2026-08-30)

Build 4 crashed on launch, on Tyler's only phone, and the cause was a decision
recorded approvingly in D-053: add `react-native-gesture-handler`,
`react-native-reanimated`, `react-native-worklets` and `expo-mail-composer` now,
because "a native build is the only moment native modules can be added — so the
question is not what feature is ready but what we will wish had been compiled
in."

That reasoning is wrong, and this entry supersedes it.

### What actually happened

`App.tsx` imported `GestureHandlerRootView` at module scope purely to pre-wire
swipe-to-delete, a feature that had not shipped. Importing gesture-handler drags
**Reanimated's entire runtime** in with it: build 4's bundle contains
`NativeReanimated` 87 times despite nothing in the app importing Reanimated.
Something in that graph threw during bundle evaluation.

The crash log is conclusive. `SIGABRT` on `expo.controller.errorRecoveryQueue`,
`-[NSException raise]` four frames into the app binary. That is
`ErrorRecovery.crash()` in expo-updates, which builds its exception name from
`RCTFatalExceptionName` and reads `RCTJSStackTraceKey` — a React Native **JS**
fatal error. The `JavaScript` and `hades` threads are both alive in the report,
so Hermes started and evaluated the bundle before it threw.

Removing the import takes the bundle from 1178 modules to **752**.

### Why it was terminal rather than annoying

expo-updates has a recovery pipeline — fetch a newer update, launch it, else
fall back to an older working one, else crash. A **fresh install has only its
embedded bundle**, so there is nothing for any step but the last. The user is
stuck until they reinstall, which is not something you can ask of someone who is
asleep or away.

### The second, worse mistake

The same `main` would have destroyed **build 3**, the only working fallback.
Build 3 has neither gesture-handler nor `expo-mail-composer`, and `main`
statically imported both. `runtimeVersion` policy is `appVersion`, so every
update reaches every v1.0.0 binary. One `eas update` would have taken out both
builds at once and left no working install anywhere.

That is the failure this entry exists to prevent, and it was one dispatch away.

### The rules

1. **A native module goes in the build that ships the feature using it.** Spare
   capacity in a build is not a reason to add one. An unused module is not free
   — it is untested weight in the startup path, and this one was fatal.
2. **A binary is not shipped until it has been observed to launch.** Building,
   signing, uploading and passing Apple's processing test none of that. Say
   "built", not "shipped", until a device has run it.
3. **Any module not in every live binary must never be statically imported.**
   Reach it through a guarded require inside a function and hide the control
   when it is absent — `isRestoreAvailable()` in `exportShare.ts`.

Rule 3 is now mechanical: `scripts/check-ota-safety.js` keeps a committed record
of what each live binary was compiled with, scans every static import the bundle
can reach, and fails CI on a mismatch. It was verified by running it against the
unfixed tree, where it named both landmines and the files importing them.

### What this cost, and what to do differently

Tyler lost a night to it and had to fetch a crash log from his phone. Two things
would have prevented it outright: not adding the modules (rule 1), and the CI
check (rule 3). A third would have caught it earlier — treating "it built" as
progress rather than completion (rule 2).

The airplane-mode test that was run mid-diagnosis is worth recording as a trap.
It **cannot** distinguish a JS fault from a native one: with no network,
recovery steps (a) and (b) are unavailable and a fresh install has nothing for
(c), so *any* startup fault ends identically. It was read as evidence of a
native cause and sent the diagnosis the wrong way for an hour.

---

## D-063

**A shop's own domain names it better than its header does** (2026-08-30)

Scoring the real corpus showed 6 of 9 receipts flagged, and the obvious reading —
"the categorizer is weak" — was wrong. Totals, tax and dates were correct on all
nine. **The merchant was the broken field**, and the bad category was downstream
of it, because `classify()` takes the merchant as a signal.

What the parser was producing:

| Receipt | Merchant |
|---|---|
| Cabela's | `All Ammo And Firearm Sales Are Final` |
| Target | `Glen Allen Broad St - 804-360-8900` |
| Costco | `Bw Yai Grup` |
| Bass Pro | `Bass` |
| Safeway | `Safeway €).` |

That is the string a CPA reads on the export, and the key merchant-memory
fingerprints on. A disclaimer line is not a merchant.

### The fix

`BRAND_MARKERS`: a domain or proprietary programme name only one retailer
prints. It overrides an extracted merchant, like `SLOGANS` and unlike `BRANDS`,
because a header line that reads like a street address is weaker evidence than
the shop's own domain.

Two details make it safe, and both came from the corpus rather than from
imagination:

1. **The earliest match wins.** The Target receipt has an entire second receipt
   appended: `cabelas. com/careers` sits at line 43, after `target circle` at
   line 27. Any-match would have named it Cabela's. Earliest-match names it
   Target, because a shop identifies itself before anything else on the paper.
2. **Dots match through OCR spacing.** The real Cabela's receipt reads
   `CABELAS. COM/CAREERS`, so the text is flattened with `\s*\.\s*` → `.`
   before matching.

Result: Bass Pro, Cabela's, Target and Safeway all resolve correctly, Target's
confidence rises from low to medium, and no total, tax or date moved.

### What was deliberately NOT fixed

Both Costco receipts. OCR mangled the name to `Bw Yai Grup` and `Howat Kai #1`,
and the domain appears nowhere in either — there is no marker to match. The
available "fix" would be pattern-matching the street address, which is inventing
evidence, and it would fire on any other shop at that address.

They are left wrong on purpose. The user corrects the merchant once and
`memory.ts` recognizes the store by fingerprint afterwards — that is the
mechanism that already exists for this, and it is better than a guess. There is
a test asserting Costco is NOT resolved, so nobody "improves" it later by
matching an address.

### On the metric

The triage score counts `uncategorized` as a flag, which made a correct
behaviour look like a defect. Bass Pro and Cabela's stay Uncategorized even now,
and that is right: whether a battery from a sporting-goods shop is a business
supply is not something the receipt can answer. Flagging it for review beats
guessing on a tax return. **Read the per-receipt output before chasing the
number** — the number pointed at the categorizer and the bug was in the merchant.

---

## D-064

**No cloud OCR, for MVP or for Pro. And the learning loop already exists** (2026-08-30)

Tyler asked three things on 2026-08-29 that were never answered:

> "how can we make the parser intelligent and able to continuously learn…
> Dare we allow pro users the ability to enhance recognition with cloud
> services?… do we use Cloudflare R2? or am I getting way too ahead of myself
> for our MVP launch?"

**Yes, too far ahead for MVP — but the cloud question deserves a real answer,
because it is not a scaling decision. It is the product.**

### Cloud OCR costs the label, and the label is the product

The App Store privacy label is currently one row: **Data Not Linked to You —
Purchases only** (D-022). That single row against Keeper, QuickBooks and Wave —
which carry identity-linked financial data used for advertising — is the entire
differentiator.

Sending receipt images or OCR text to a server for recognition does **not**
qualify for Apple's optional-disclosure exemption. The criteria are in
`src/lib/feedback.js`, quoted from Apple; the one that kills it is:

> "Collection of the data occurs only in **infrequent cases that are not part of
> your app's primary functionality**, and which are optional for the user."

Scanning receipts IS the primary functionality. So cloud OCR must be disclosed,
and what gets disclosed is not a small row: a receipt carries **Purchases**,
**Financial Info**, often **Location** (the store address) and, on a business
meal, arguably **Sensitive Info**. The label would go from one row to four or
five, and the marketing comparison collapses.

Gating it behind Pro does not help. The label describes the app, not the tier.
An app that *can* upload receipts discloses that it uploads receipts.

### It also would not buy much

The OCR engine is Apple Vision, and it is good. What limits accuracy is the
image handed to it — D-051 and D-063 were both failures of *interpretation*, not
of character recognition: a total read from a stacked column, a merchant read
from a disclaimer line. A cloud model would have read the same characters.

Where a cloud model would genuinely help is semantic classification — deciding
whether a Bass Pro battery is a business supply. But that is a question about
**Tyler's user's business**, which no model can answer from the receipt, and
which the app already handles correctly by flagging it for review (D-063).

### The learning loop that already exists

"Continuously learn" is the right instinct and two thirds of it already ships:

1. **Merchant memory** (`memory.ts`) — Dice-similarity fingerprints over the OCR
   text with a street-number gate. Correct a merchant once and that store is
   recognized afterwards. This is what makes the unfixable Costco receipts
   (D-063) a one-time annoyance rather than a permanent defect.
2. **`parsedSnapshot`** (D-057) — every receipt freezes what the classifier said
   before the user touched it. A correction is therefore a **labelled training
   pair**: OCR text in, right answer out. The diagnostics export emits them as
   `parserSaid` next to `stored`.

That second one is new and it changes what a scanning session produces. It is
already how D-063 was found.

**The missing third is not a model, it is a pipeline**: getting those pairs off
the device and into `__tests__/corpus/` regularly. That is the highest-value
parser work available, it needs no cloud, and it is bounded — the diagnostics
export already produces the file.

### On Cloudflare R2

R2 is object storage. Nothing in this product needs it. `taxtrail.app` is
already on Cloudflare Pages and email routes through Cloudflare (D-029) — that
is the right amount of Cloudflare for an app with no
servers. Adding a bucket means adding the thing the product exists to not have.

### Decision

- **No cloud OCR**, MVP or later, unless the positioning changes deliberately —
  in which case it is a marketing decision made first and a technical one
  second, exactly like D-022's closing note.
- **Learning stays on-device**: merchant memory plus snapshot-derived fixtures.
- **Revisit only if** real corpus data shows Apple Vision itself failing on
  characters, rather than the parser failing on interpretation. That has not
  happened once in nine real receipts.

---

## D-065

**A receipt's own vocabulary can name a shop that never prints its name**
(2026-08-30)

### Context

D-063 fixed merchants by reading the shop's domain off the receipt, and closed
by recording Costco as unresolvable: OCR mangled the header to "Bw Yai Grup" and
"Howat Kai 1", no domain appears, and guessing from the street address would be
inventing evidence. A test was written to pin that — so nobody would "fix" it by
pattern-matching an address.

That reasoning was sound and the conclusion was still wrong, for a reason that
only shows up if you look at what a Costco receipt actually prints. **It does
not print "Costco" anywhere.** The header is the warehouse location. There is no
name on the paper for OCR to have mangled, so no amount of header work would
ever have recovered it — the corpus was not showing a hard OCR problem, it was
showing that the evidence lives elsewhere on the page.

### Decision

Add a third merchant source, ranked between the domain markers and the header
guess: a **structural fingerprint** over terms the chain prints and others do
not. For Costco: the `whse:` / `Trm:` footer fields, "TOTAL NUMBER OF ITEMS
SOLD", and "INSTANT SAVINGS".

**Two markers must match.** This is the whole safety argument, and the corpus
supplies the counterexample rather than intuition: Safeway prints "TOTAL NUMBER
OF ITEMS SOLD" too. On a one-marker threshold, every Safeway receipt in the
world would have been renamed Costco. That is now a unit test in its own right,
so a future marker addition cannot quietly lower the bar.

Ranking matters as much as the threshold. A slogan or a domain is the shop
identifying itself and still wins. A fingerprint beats `extractMerchant`,
because a header line that reads like a street address is a weaker signal than
four fields of the chain's own receipt format.

### What it costs, and what it does not

Naming the merchant also settles the category — "costco" was already a General
Merchandise keyword — so the real corpus goes from 4 clean of 9 to 6. The three
still flagged are Bass Pro and Cabela's. Their merchants read correctly; their
*category* is unresolved, and that is left alone deliberately. A rod and reel is
deductible for a charter operator and not for anyone else, so the app asking is
correct behaviour, not a defect. Category keywords for ambiguous retailers are
Tyler's call, not a parser fix.

### The rule worth keeping

**"OCR could not read it" and "it was never printed" look identical in a
diagnostics dump, and they need opposite fixes.** Before hardening a reader,
check that the thing being read exists on the page. Both prior attempts here
went into the header because that is where a name usually is.

---

## D-066

**Build 4 asks for Face ID and Location, and the app has neither feature**
(2026-08-30)

### What was found

`expo-local-authentication` and `expo-location` are in `package.json`, are
configured as plugins in `app.json` with hand-written purpose strings, and are
compiled into build 4. **No file in `mobile/src/` or `App.tsx` imports either
one.** There is no app lock and no mileage log. Neither permission prompt can
ever appear, because nothing ever asks.

The App Review notes in `docs/APP_STORE_LISTING.md` described both as shipping
features — "Face ID — optional app lock", "Location (when in use) — optional
mileage logging" — and D-044 checked the permission list against the generated
`Info.plist` and found it correct.

### Why it survived two checks

Both checks were real and both were of the same kind. D-007 compared the plist
against the plugin config. D-044 compared the notes against the plist. The
config, the plist and the notes agreed with each other, so each check passed.
**Nothing compared any of them against the code**, which is the only place the
answer lived.

The permissions are not an accident either — D-006 added them to the dev client
deliberately, noting that GPS mileage "needs `expo-location` compiled in", and
recorded that the surface would be trimmed in the production build. That trim
never happened; build 4 became the production build with the dev client's
permission set.

### Decision

The notes are corrected now: they list camera and photo library, and carry an
explicit instruction not to paste the other two back. That part needs no build
and is done.

**What to do about the binary is Tyler's call, and it is one of two things:**

1. **Drop both plugins in build 5.** Smallest permission surface, which is the
   product's whole argument. Costs nothing extra — build 5 is already planned
   for swipe-to-delete — but forecloses GPS mileage without another build.
2. **Ship the features that justify them.** Both modules are already compiled
   into build 4, so the Face ID app lock and GPS mileage are **OTA-shippable
   today** — no build, no credit. This corrects D-006's note, which said GPS
   mileage needed a build: it needed the module compiled in, and it now is.

Not decided unilaterally, because it is a product question — whether TaxTrail
is an app with an unlock screen and a trip log — not a cleanup.

### Do not submit before this is resolved

An unexplained permission on an app whose entire pitch is restraint is the
corrosive thing D-007 was written to prevent, and this is that, arrived at from
the other direction: not a permission nobody disclosed, but a permission
disclosed for a feature nobody wrote.

### The rule worth keeping

**A claim about behaviour has to be checked against code at least once.**
Config, manifests and docs can agree perfectly and all be wrong together —
they are copies of an intention, not observations of a program. `grep` for the
import is the check that would have caught this on day one, and it takes a
second.

---

## D-067

**Build 5 is mandatory before submission — every fresh install of build 4
crashes on its first launch** (2026-08-30)

### The finding

Build 4's embedded bundle is **js r22**, and r22 is the bundle that crashed.
Verified directly rather than inferred: `git show fba11d5:mobile/src/lib/
version.ts` reads `JS_REVISION = 22`, and `git show fba11d5:mobile/App.tsx`
still has `import { GestureHandlerRootView } from 'react-native-gesture-handler'`
at line 6 — the exact import D-062 identified as fatal.

The OTA fix does not save a new install, because of *when* the bundle loads.
Read out of the installed `expo-updates` rather than from memory:

- `launchWaitMs` defaults to **0** — `UpdatesConfig.swift` ends its parse with
  `?? 0`, and `UpdatesConfiguration.kt` has
  `UPDATES_CONFIGURATION_LAUNCH_WAIT_MS_DEFAULT_VALUE = 0`. `app.json` sets no
  override; its `updates` block is a URL and nothing else.
- `AppLoaderTask.swift:158` — `if launchWaitMs == 0 || !shouldCheckForUpdate {
  isTimerFinished = true }`, then `loadEmbeddedUpdate { self.launch { ... } }`.

So the embedded bundle launches **immediately** and the remote update is fetched
alongside it, for the *next* launch. On a fresh install the first launch is
r22, and r22 aborts.

This is the same mechanism Tyler saw on 2026-08-29, when he deleted and
reinstalled build 3 and the footer read `build 3 · js r12` — an update that had
long since been published. It was recorded then as a shrug for a TestFlight
tester. It is not a shrug now: r12 merely ran an old parser, and r22 does not
run at all.

### What it means

- **Every new TestFlight tester Tyler adds today gets a crash on first launch.**
  His own install works only because it has been running since before the OTA.
- **Build 4 cannot be the submitted binary.** The App Store review device would
  be a fresh install, and so would every user's.
- **The recovery pipeline gives it five seconds, and that is the whole margin.**
  `ErrorRecovery.swift` runs `waitForRemoteUpdate -> launchNew -> launchCached
  -> crash`, and `RemoteLoadTimeoutMs = 5000`. On a JS fatal it fires
  `loadRemoteUpdate()` and waits 5s. Win that race and it relaunches into r25
  and the user sees a stall; lose it and `launchCached` finds nothing on a
  fresh install, so the next step is `crash()`.

  So the honest version of "every fresh install crashes" is: **every fresh
  install has five seconds to download the entire bundle or it crashes** — a
  coin flip on cellular, and the review device gets the same coin. It is also
  why the symptom will not reproduce reliably: on fast Wi-Fi it looks like a
  slow first launch, on a train it looks like a dead app. That is worse to
  diagnose than a clean crash and no better to ship.

### Decision

**Build 5 is a submission blocker, not the optional convenience STATUS called
it.** It was already planned to carry swipe-to-delete; its actual job is to
embed a bundle that launches. Everything else that wants to ride along —
whatever D-066 decides about the unused permissions, and Tyler's capture-screen
pick — should go in the same build, because this is the one that has to happen.

`buildNumber` to **5** in `mobile/app.json` and `APP_BUILD` to 5 in
`mobile/src/lib/version.ts`, same commit. Add build 5 to `LIVE_BUILDS` in
`scripts/check-ota-safety.js` only once it has been *observed to launch*
(D-062 rule 2).

### The rule worth keeping

**An OTA fixes the installs you already have, never the next one.** The
embedded bundle is the binary's floor and only a build can raise it. Any time a
crash is fixed over the air, the fix is a stopgap and the build is the repair —
say so at the time, because "fixed" reads as finished.

---

## D-068

**Moving trucks are Schedule C line 20a, and the line is drawn by purpose, not
by wheels** (2026-08-31)

### The question

U-Haul, Penske and Ryder had been open since 2026-08-29 as "a vehicle rental by
the letter of 20a but a travel cost in practice", and were left alone rather
than moved on a coin flip.

### What the research says

The Schedule C instructions for line 20a are the whole answer, and they are not
ambiguous: *"If you rented or leased vehicles, machinery, or equipment, enter on
line 20a the business portion of your rental cost."* Line 24a is scoped to
travel **away from home**, and Pub. 463's travel chapter is about trips, not
about hiring a vehicle to do a job.

So the distinction is **what the rental is for**, not what it has wheels on:

- Hire a car while away from home on business → **24a Travel**. Hertz, Avis and
  Enterprise stay exactly where they are.
- Hire a vehicle to move inventory, equipment or materials → **20a**. A box
  truck across town is not an overnight trip.

Both rules come from the same principle, which is why this is not a coin flip
and why the two merchant sets belong on different lines.

### It was not "left where it lands" — it was being misfiled

Checked rather than assumed, by reverting the change and re-running:

- `U-HAUL … ENV COVERAGE` → **Insurance (line 15)**, on the word "coverage"
- `PENSKE … 26FT BOX` → **Office Supplies**, on "box"
- Ryder and Budget Truck → Uncategorized

The roadmap recorded this as a tolerable ambiguity. It was actually two silent
wrong answers on a tax line, which is worse than Uncategorized in every way.

### Every brand keyword is scoped, because every brand has a sibling

The first version used the bare brands and a code review caught what that
breaks. Each of these is a real business that would be misfiled:

| Bare keyword | What it would also catch | Correct line |
|---|---|---|
| `u-haul` | U-Haul **self-storage**, one of the largest US operators | 20b Rent & Lease |
| `penske` | Penske **Automotive Group** dealerships | 9 Car & Truck |
| `ryder` | Ryder fleet management and logistics | varies |
| `budget` | Budget **Rent A Car** | 24a Travel |

A merchant-name hit carries 3x weight, so a bare `u-haul` outscores
`self storage` and moves a recurring storage bill onto the wrong line. All four
are now scoped to the rental arm (`u-haul truck`, `u-haul moving`,
`penske truck`, `ryder truck`, `budget truck`), with the generic operational
terms (`moving truck`, `box truck`, `cargo van rental`) carrying the rest.

The price is that a receipt whose OCR yields only "U-HAUL" lands Uncategorized.
That is the right trade: the app asking is a known state, and filing a storage
unit as equipment rental is a wrong answer delivered silently.

### The rule worth keeping

**A brand is not a category.** Large brands run several businesses on different
Schedule C lines, so a keyword that is a company name needs the arm attached.
The test file now pins the sibling case for each one.

---

## D-069

**Capture screen: the rectangle is the button, and the meter is free-tier only**
(2026-08-31)

Tyler picked concept A with concept C's recent list, from the four mockups
delivered 2026-08-30.

- **One big dashed target, no second button.** The old screen had a tappable
  hero *and* a "Scan Receipt" button doing the same thing, which made the large
  one read as decoration. The rectangle is now the only scan control.
- **A free-scan meter, for the free tier only.** `freeScanMeter()` in
  `gates.js` returns `null` for Pro, deliberately rather than as an edge case —
  a paying user has nothing to count and "3 of ∞" is a worse screen.
- **The bar fills as the month is spent.** The first version filled it with the
  fraction *remaining*, which made the exhausted bar 0% wide — the one state
  the warning colour existed for was the one state it could not render.
- **`exhausted` delegates to `isOverFreeLimit`** rather than restating the
  boundary. Two copies of "when does the free tier end" is how a screen comes to
  say "1 left" while the paywall fires.
- **Recents sort by `createdAt`, not `date`.** `allReceipts()` orders by the
  user-editable date field, so a receipt scanned now but dated last June sorts
  to the bottom and never appears — which reads as a failed save.
- Tapping a recent row **opens that receipt**, rather than dropping the user on
  an unscrolled list.

### GPS mileage: not now, but the room stays

Tyler's call, and the reasoning is his: a GPS trip tracker "seems like a
different app", though the TaxTrail name does lend itself to it eventually and
the export machinery is the obvious dovetail.

**So `expo-location` stays in build 5.** This is the one place D-066's
"unjustified permission" finding is answered by keeping the module rather than
dropping it: the whole value of leaving it compiled in is that mileage can then
ship over the air, with no build, whenever it is wanted. That is a deliberate
trade of one unused permission string for future optionality, made with the
cost known.

### Face ID stays; expo-camera goes (resolved 2026-08-31)

Tyler applied the same reasoning to **Face ID**: `expo-local-authentication`
stays compiled in, so an app lock can ship over the air later. A privacy-first
receipt app with a lock screen is on-brand, and the module being present is the
whole difference between "an OTA away" and "a build away".

**`expo-camera` is removed in build 5.** It is the one of the three that
optionality does not justify: the camera permission it asks for is already
earned by `expo-image-picker` and the document scanner, so keeping it buys no
future feature — it was dead native weight. Removed from `app.json` and
`package.json`.

So D-066 is now closed. Two permission strings ship without a feature behind
them, both deliberately, and `check-permissions.js` states the reason on every
run rather than calling them a baseline to be paid down.

---

## D-070

**Build 5 crashes too, which falsifies the build 4 diagnosis** (2026-08-31)

### What happened

Build 5 was cut specifically to fix the launch crash, on the reasoning in D-067:
build 4 embedded js r22, r22 aborted on evaluation, and an OTA could not rescue
a binary that never got far enough to apply one. Build 5 embeds js r26 instead.

Tyler installed it. **It crashes exactly the same way.**

### What that rules out

- **Not the embedded bundle.** r26 was exported and inspected here: it bundles
  clean at 752 modules, and a dev-mode export grepped for
  `NativeReanimated`, `react-native-reanimated`, `react-native-worklets`,
  `WorkletsModule`, `createSerializable` and `installValueUnpacker` returns
  **zero matches for all six**. The JS carries no Reanimated at all.
- **Not the `GestureHandlerRootView` import** (D-062's stated cause). It has not
  existed in `main` since r23, and build 5 was compiled from a tree without it.
- **Not a version mismatch.** `react-native-reanimated` 4.2.1,
  `react-native-worklets` 0.7.4 and `react-native-gesture-handler` 2.30.1 all
  match what Expo SDK 55's `bundledNativeModules.json` expects.
- **Not the OTA.** r26 was published from commit `f49d6a6` — the same commit
  build 5 was compiled from — so the embedded bundle and the channel head are
  byte-identical JS.

### Where that leaves it

The cause is something **build 4 and build 5 share and build 3 does not**. The
delta is four native modules added in build 4: `react-native-gesture-handler`,
`react-native-reanimated`, `react-native-worklets` and `expo-mail-composer`.
Three of those are still compiled into build 5 with nothing in the JS using
them — Reanimated 4 and Worklets do native-side JSI installation at launch
regardless of whether any JS imports them.

That is a hypothesis, not a finding, and it is not to be acted on until a crash
log says so. **The crash log is the only thing that has ever been conclusive
here** (D-062), and the mistake being repeated is reasoning from a bundle that
looks correct to a device that has not run it.

### The mistake worth naming

D-062 read a crash log correctly — a JS fatal during evaluation — and then
attributed it to the one JS change that looked guilty. The fix was shipped as
r23, r24 and r25, and **no device ever confirmed any of them**, because build 4
could not get far enough to apply an update. Three revisions were called fixes
on the strength of a smaller bundle and green unit tests.

**A cause is not established by removing something and watching the tests pass.
It is established by a device running the result.** D-062 rule 2 says exactly
this about builds; it applies just as hard to a diagnosis.
## D-071

**Make the app report the error instead of aborting** (2026-08-31)

### What the build 5 crash log establishes

- `build_version: 5`, so it is the right binary. TestFlight agrees.
- `EXC_CRASH / SIGABRT`, `abort() called`, on the
  **`expo.controller.errorRecoveryQueue`** — expo-updates' `ErrorRecovery`
  raising an uncaught NSException, which is its designed last resort.
- **Alive for 361 ms.** That number matters: `RemoteLoadTimeoutMs` is 5000, so
  the pipeline did not wait for a remote update. It asked, was told there is
  nothing newer — correctly, because build 5 embeds r26 and r26 *is* the
  channel head — dropped `launchNew`, found nothing cached on a fresh install,
  and aborted. The mechanism is fully explained.
- The `com.facebook.react.runtime.JavaScript` thread is parked in its run loop
  and `hades` is alive, so Hermes started and the bundle evaluated.

### What it does not establish

**Nothing about what the error actually was.** The abort destroys the message.
No JS revision since r21 has ever been observed to run on a device — the
channel itself labels r21 "last bundle proven to run on device" — so r23, r24,
r25 and r26 were all shipped as fixes for an error nobody has read (D-070).

### The native surface was ruled out first

Comparing every static import across the whole startup graph at r21 against
HEAD, the only external module that appears is **`expo-mail-composer`**, and
that is the guarded `require` inside a function in `FeedbackComposer`. The set
of native modules reachable at startup is otherwise **identical** to the tree
that is proven to run. So this is the app's own JavaScript, not a missing or
newly added native dependency.

### The change

`index.tsx` (was `index.ts`) wraps startup in three nets, because the crash
could come from three places and only one of them was previously catchable:

1. **`require('./App')` in a try/catch** — a module-evaluation throw. `require`
   rather than a static import on purpose: a static import is hoisted and would
   run App's whole module graph before the try block exists.
2. **An error boundary** — a throw during the first render.
3. **`ErrorUtils.setGlobalHandler`** — an async rejection or native callback
   after the first render. This is the one the evidence points at: a JS thread
   parked in its run loop at 361 ms looks like a fatal raised *after* mount, and
   neither of the other two nets can see it. The handler swallows fatals
   deliberately — a broken app that can say why beats a dead one that cannot —
   and passes non-fatals through to the previous handler.

Each renders a full-screen, scrollable, selectable report. The formatter was
tested against `Error`, a bare string, `null`, `undefined` and a plain object,
because a handler that throws while reporting a throw is worse than no handler.

### This is temporary

It is on `main` rather than a rescue branch because `main`'s JS currently does
not launch at all, so a build that can describe its own failure is strictly the
better state.

**Exit condition, corrected 2026-08-31 (D-072):** this originally said "it comes
out the moment the fault is known". That is too early, and read literally it
would have stripped the net the same day it earned its keep. The fault is now
known — expo-font at the wrong major — but the *fix* for it is an `overrides`
pin that needs **build 6**, and build 6 is a native change that could surprise
us exactly as builds 4 and 5 did.

So: **the net comes out once build 6 has been observed to launch on a device**,
not before. Removing it earlier trades the only instrument we have against a
class of failure that has now happened twice.

### The rule

**An app whose startup can fail needs a way to say why.** Three revisions were
spent guessing at an error that the process was busy destroying. The cost of
this net is a few dozen lines; the cost of not having it has been four days.

---

## D-072

**The crash was `expo-font` compiled at the wrong major, and my own pins check
waved it through** (2026-08-31)

### The error

The r27 diagnostic did its job on the first launch:

```
Error: Cannot find native module 'ExpoFontLoader'
    at requireNativeModule (...)
```

`ExpoFontLoader` is `expo-font`'s native module. `@expo/vector-icons` imports
`expo-font` at module scope, `App.tsx` imports `@expo/vector-icons/Ionicons`,
so the throw happened while the module graph was still evaluating — before
anything could render, and before any error boundary existed. That is the
361 ms abort, exactly.

### Why the module was missing

Two copies of `expo-font` were installed:

| copy | version | why |
|---|---|---|
| `node_modules/expo-font` | **57.0.1** | `@expo/vector-icons` peer-depends on `expo-font >=14.0.4`, so npm hoisted the newest |
| `node_modules/expo/node_modules/expo-font` | 55.0.8 | `expo` pins `~55.0.8` |

**Autolinking compiles the hoisted one.** Verified, not assumed —
`expo-modules-autolinking resolve -p apple` reports
`packageVersion: "57.0.1"` with the podspec at the top-level copy. So the binary
carried expo-font 57's native code built against expo-modules-core 55. It
linked, it built, it signed, it passed Apple's processing — and at runtime the
module never registered.

Nothing in the toolchain objects to this. A cross-major native module is not a
build error; it is a runtime absence.

### The part that is mine

`scripts/check-expo-pins.js` had an explicit allowance for this, which I wrote:

> "@expo/vector-icons@15 depends on expo-font@57, which npm hoists to the top
> level; `expo` itself keeps its own nested copy at the pinned 55.0.8, **so the
> native module the SDK links is the right one** and 57 is only a JS consumer of
> the API. This exact arrangement was in the tree for build 3, which built and
> shipped, **so it is proven rather than assumed**."

Both halves are wrong.

1. **"the native module the SDK links is the right one" is backwards.**
   Autolinking takes the hoisted copy, not the nested one. One command would
   have shown that; I reasoned instead.
2. **"built and shipped, so it is proven"** conflates *built* with *ran* — the
   same error as D-062 rule 2, committed in the very file meant to catch
   dependency problems.

A check with an exemption written from a guess is worse than no check: it
converts an open question into a settled one, and it did that for four days
across two native builds.

### The fixes

**Native (needs build 6):** an `overrides` entry pinning `expo-font` to
`55.0.8`. Verified locally: one copy installed, and autolinking now reports
`packageVersion: "55.0.8"`.

**JS (ships over the air, today):** `src/components/Icon.tsx` reaches Ionicons
through a guarded require and falls back to text glyphs when the font module is
absent. Deliberately self-healing — the moment a binary has a working
`ExpoFontLoader`, the require succeeds and real icons return with no follow-up
change to make or remember. Tested in Node against both binary states.

**The guard:** `check-expo-pins.js` now fails on any package that autolinks a
native module and is installed at more than one version. The old allowance list
is empty and the comment explains why it must stay that way. Verified by
running the check against build 5's actual shipped `package-lock.json`, where it
fails naming `expo-font 55.0.8 and 57.0.1`, and against the fixed tree, where it
passes.

### The rules

- **Duplication, not drift, is the native hazard.** A pin check compares the top
  level against a pin. It cannot see the same package present twice at different
  majors, which is the arrangement that actually breaks a binary.
- **An exemption needs a device, not an argument.** "It built" is not evidence
  that it runs. Before writing another entry in `ALLOWED`, name the device.

---

## D-073

**Build 6 failed in Install pods; the expo-font pin is the suspect and the log
is unreadable from here** (2026-08-31)

### What happened

Build 6 (`3625d12d`) errored 72 seconds in:

```
code:    UNKNOWN_ERROR
message: Unknown error. See logs of the Install pods build phase for more information.
```

Everything before it passed: expo-doctor, prebuild, credentials, and the
build-number guard. It failed at CocoaPods.

### RESOLVED 2026-08-31: it was the CocoaPods CDN, not the pin

Tyler pasted the Install pods log. The last lines before the failure:

```
Adding spec repo `trunk` with CDN `https://cdn.cocoapods.org/`
[!] CDN: trunk URL couldn't be downloaded:
    https://cdn.jsdelivr.net/cocoa/Specs/6/a/1/PurchasesHybridCommonUI/13.5.0/PurchasesHybridCommonUI.podspec.json
    Response: 400 400: Bad Request
pod install exited with non-zero code: 1
```

**jsDelivr returned a 400 for RevenueCat's podspec.** Infrastructure, not this
diff. `PurchasesHybridCommonUI` comes from `react-native-purchases-ui`, which
the change never touched — and pod install had already completed autolinking,
codegen, and the React Native and Hermes artifact downloads before it reached
the trunk spec repo. It was far past anything expo-font could affect.

**The suspicion below was wrong. It is left standing rather than deleted,
because being wrong in a named, checkable way is the point of writing it down.**
The reasoning was sound as far as it went — the lockfile diff really was two
lines, and CLAUDE.md really does warn that a version mismatch dies in Install
pods. But "the only thing I changed is the only candidate" quietly ignores
everything a build does that I did not change. **A generic error message plus a
recent change of mine is not a causal link.**

This is also the exact case the babysit rule carves out for a retry: an error
naming a service the diff does not touch. One retry is the right response — and
that only became knowable by reading the log instead of reasoning about it.

### Why the pin looked like the suspect (superseded — see above)

The lockfile diff against build 5 — which built, shipped and launched — is
exactly two lines:

```
- node_modules/expo/node_modules/expo-font   55.0.8   (removed)
~ node_modules/expo-font   57.0.1 -> 55.0.8
```

Nothing else moved. So the `overrides` pin is the only candidate, and CLAUDE.md
already names this shape: "a native dependency at a version this Expo SDK was
not built with is how a build dies in Install pods".

### Why it is not yet proven

The same generic message appears once before in the build list —
`c5adc37f`, 2026-08-29 — and that one had a *different* cause (a
`react-native-worklets` version npm pulled in, fixed by the pins check in #80).
So "Install pods UNKNOWN_ERROR" is a category, not a diagnosis. The podspec
itself looks ordinary: `s.dependency 'ExpoModulesCore'` with no constraint, the
same source files as 57.0.1, and the same registered module names.

**The actual error is in the Install pods phase log, which lives on expo.dev —
the one host these sessions cannot reach** (CLAUDE.md). So the reason is
written down in exactly the place the agent debugging it cannot look.

### Decision (made, and carried out)

**No second build until that log has been read.** Retrying on an
`UNKNOWN_ERROR` is guessing, and guessing is what turned a one-line dependency
fault into four days. Tyler opens the build URL; it is one tap and it ends the
question.

Build 5 with js r28 is working in the meantime, so nothing is on fire — the
only cost of waiting is text glyphs instead of icons.

### On the credit

EAS records 9 builds this month, 4 ERRORED. Failed builds are not charged
(D-015), so this attempt should not have consumed one — but that is EAS billing
policy rather than something the CLI asserts, so it is worth a glance at the
billing page rather than an assumption.

### The rules

- **When the only copy of an error is somewhere you cannot read, stop and get
  it.** The alternative is a retry loop that spends credits to re-observe a
  message nobody has looked at. This worked: one paste ended a question two
  builds could not have.
- **Your own recent change is not evidence.** It is the first thing to check
  and the easiest thing to over-weight. Suspecting it is fine; concluding it
  without reading the error is how D-062 happened, and this came close to
  repeating it.

---

## D-074

**Build 6 launches. The startup net stays, as a product surface** (2026-09-02)

### Build 6 is the first binary that launches unaided

Tyler installed build 6 from TestFlight and it opened: footer reads
`js r28`, and the icons are real Ionicons rather than the text-glyph fallback.
That is the end-to-end confirmation of D-072 — the `overrides` pin makes
autolinking compile expo-font at the SDK 55 major, so `ExpoFontLoader` registers
and `@expo/vector-icons` imports cleanly.

It also makes build 6 the first binary since build 3 whose **embedded** bundle
runs. Builds 4 and 5 needed an OTA to become usable, which meant a fresh install
died before it could fetch one. Build 6 is therefore the first submittable
binary.

Build 6 is now in `LIVE_BUILDS` (commit `4676b73`, same module set as build 5),
satisfying D-062 rule 2.

### `check-ota-safety.js` had three holes, and its own configuration was two

**It was not reading the entry point.** Its file list said `index.ts`; D-071
renamed that file to `index.tsx` and nothing updated the list, so for four
commits the one file that runs *first* was the one file the check skipped.
Nothing had slipped through, but the check could not have known that. It now
walks the project and names what it EXCLUDES — the same skip set as
`check-permissions.js`, which never had this bug because it was written that way
round. Anything added from here on is included by default.

**`PURE_JS` was not true.** The list is documented as "packages that ship no
native code", and it contained `expo` — which *is* the native SDK — and
`@expo/vector-icons`, which depends on expo-font, **the very module whose native
half took builds 4 and 5 down**. A static `import … from '@expo/vector-icons'`
in a new screen would have been waved straight through by the guard whose job is
to catch exactly that. Both are now listed as present in every live binary,
which is the honest way to say it and keeps the list meaning what it claims.

With it comes a limit worth stating: **this check answers presence, not
correctness.** Build 5 had expo-font in the binary and still crashed on it,
because it was the wrong major. `npm run test:pins` is the check for that; the
two are not interchangeable.

**`export … from 'pkg'` was invisible.** The pattern matched a leading `import`
only, so a re-export in a barrel file — hoisted and evaluated identically —
never reached the comparison. Both forms are caught now, and `import type` is
skipped, since it is erased before the bundle exists.

The first attempt at that widening was itself wrong, and review caught it with a
reproduction rather than an opinion: a lazy `[\s\S]*?` between the keyword and
`from` wanders across lines, so `export type Foo = …` sitting two lines above an
import **swallowed that import** and was then discarded as a type — a real
native import, gone, check still green. The same wander read
`// pulled from 'somewhere'` as an import and failed CI on a code comment. The
middle is now newline-, semicolon- and quote-free, braces are flattened first so
multi-line named imports still match, and comments are stripped before any of it
runs. Four probe cases were run against the real script to prove each one.

**The lesson inside the lesson:** the fix for a guard that was too narrow made it
too wide, in a way that fails silently in one direction and noisily in the
other. A guard change needs its own reproduction, not a reading.

The lesson is the usual one: **a check that silently narrows its own input still
reports green.** This is the second time in three days that a guard's own
configuration was the hole (the other was the pins-check allowance list, D-072),
and both times the configuration asserted something that was simply not true.

### The net stays, and stops being a diagnostic

D-071's exit condition — "the net comes out once build 6 has been observed to
launch" — is now met. It is not being taken out.

The reason to remove it was that a full-screen stack trace is not something to
put in front of a stranger. That is an argument about the *presentation*, not
about the nets. So the presentation changed instead:

- Plain headline, `TaxTrail couldn't start`, and a sentence that says the
  receipts are safe on the device and to force-quit and reopen. Someone who has
  never seen a stack trace can act on that.
- The trace, `when`, and the version stamp live behind **Show technical
  details** — still selectable, still complete.
- The stamp is read through a guarded require and deliberately carries **no
  build number**. It was hardcoded as `build 5 · js r27`; the obvious fix was
  `versionStamp()`, and that is wrong for a subtler reason — `APP_BUILD` is a JS
  constant, so an OTA pushes it to every live binary and a build-5 phone would
  report "build 6". A bundle can only tell the truth about its own JS revision.
  Guarded, not imported, because a static import in this file would run outside
  the very nets the file exists to provide.
- `when` and the stamp stay **visible** rather than moving behind the toggle.
  The likeliest thing a non-technical user does is screenshot the screen, and a
  screenshot without those two is the report that cost four days.
- The headline reads `TaxTrail hit an error` on the post-startup path. "Couldn't
  start" is a lie after ten minutes of scanning.

### The bug the rework found

The `ErrorUtils` handler raised the full-screen report for **non-fatal** errors
too. Its own comment said non-fatals "behave normally", and the code did pass
them to the previous handler — but it also fired the crash screen, unmounting a
healthy app. Any library reporting a soft exception could have replaced a live
session, taking an unsaved scan in the review form with it.

That was survivable while the net was a two-day diagnostic on Tyler's phone.
D-074 makes it permanent and ships it to strangers, so it had to be fixed:
non-fatals now go to the default handler and nowhere else. **Making something
permanent is the moment to re-read it as if it were new** — the standard it was
written to was "tell me what crashed tonight", not "be in the App Store".

### The price of keeping the message, and what pays it

Not re-throwing a fatal is not free, and it is worth naming rather than
discovering later. `previous` is the chain that reaches expo-updates'
`ErrorRecovery`, which is what rolls a crashing binary back to its last good
bundle. Swallowing the fatal to render it gives that up: a bad OTA would leave
every phone on the crash screen rather than automatically reverting.

Keeping the message is still the right trade — the rollback needs a cached good
bundle to exist, which a fresh install does not have (that is exactly how D-067
became terminal), and four days say what an unreadable crash costs. But the
recovery is now offered instead of merely lost:

- **A "Check for an update" button** on the crash screen: `checkForUpdateAsync`,
  `fetchUpdateAsync`, `reloadAsync`, through a guarded require, with a plain
  sentence for "nothing new yet" and for "couldn't reach the service".
- It is a shortcut, not the main instruction. `checkAutomatically` is ON_LOAD,
  so force-quit-and-reopen already fetches a fix on one launch and applies it on
  the next. The button turns two launches into one tap.

**Known limit, accepted:** a fatal still unmounts the app, so a scanned receipt
sitting unsaved in the review form is lost. Keeping a tree that just threw
mounted underneath an overlay risks a re-throw loop, and the window is narrow.
If it ever needs fixing, persist `pending` rather than keeping the tree alive.

The three nets themselves are unchanged, and they are cheap: a try/catch, an
error boundary, and an `ErrorUtils` handler. What they buy is not hypothetical —
their first launch produced the message that ended a four-day crash. Shipping to
the App Store is precisely when startup failures stop being observable, because
the person holding the phone is not Tyler and will not send a crash log.

**New exit condition: none.** This is permanent. If it ever needs to go, that is
a fresh decision with its own reason.

### Two smaller things review found in the same pass

- **The photo-library button could be double-fired.** `startScan` awaits the Pro
  check, the paywall and the picker before `busy` hides the controls, so two
  taps meant two paywalls or two pickers. It mattered less when the control was
  13pt of muted text; it is a 48pt button now. Guarded with a ref.
- **The crash screen's palette was outside `check-contrast.js`.** It hardcodes
  its own colours (the theme is app code, and app code is what just failed), and
  the ratios were asserted in a comment. The script parses that literal now, so
  the assertion is a check — and it reported the real figures, which the comment
  had understated.

### The rule

**An app whose startup can fail needs a way to say why — and the way it says it
is a product decision, not a debugging one.** A diagnostic that is only fit for
its author gets deleted before launch, which is exactly when it is worth most.
Make it fit for a stranger and it survives.

---

## D-075

**Receipt photographs are stored by relative path** (2026-09-02)

### The bug

Tyler installed build 6, and the Receipts tab showed every receipt with no
photograph. Nothing had been deleted, and the change that shipped alongside it
touched no image code.

iOS gives an app a Data container whose path contains a UUID:

```
file:///var/mobile/Containers/Data/Application/<UUID>/Documents/receipts/x.jpg
```

**That UUID is not stable.** Apple's File System Programming Guide says the
container may be relocated between launches, and installing a new build is the
common way it happens. The files move with the container; only the path
changes. Every receipt row held the absolute path under the *previous*
container, so the app was looking for the photographs at last week's address.

This has been latent since the first build that stored an image. It was
invisible while there was only ever one install.

### The fix

- **A stored path is a fact about the app; an absolute path is a fact about
  this launch**, and the two must not be confused. `receipts/x.jpg` is the
  right thing to store, and r30 reads it.
- **r30 still writes the absolute form**, deliberately. See below.
- `src/lib/paths.js` holds the rules, pure and unit-tested in node, the same
  split as classifier.js and gates.js. `src/lib/images.ts` is the two lines of
  it that need `documentDirectory`.
- **`resolveImage()` repairs a stale absolute path at the moment of use**, so
  Tyler's existing receipts render again on the first launch of r30. Nothing
  has to migrate first.
- Every read site goes through it: both screens, the archive export, and
  `deleteReceiptFiles` — that last one matters, because deleting a stale path
  silently leaves the real file on the device while telling the user it is
  gone, which for this app is the worst thing to be wrong about.

### The migration that is deliberately NOT here

The obvious companion change is a migration that rewrites every row to the
relative form. It was written, and then taken out before shipping — and with it,
the switch to writing relative paths for newly scanned receipts, which review
caught as setting exactly the same trap for every receipt scanned from now on.

An OTA reaches binaries that can fall back to an older bundle. Build 6 embeds
js r28, which has no `resolveImage` — hand it `receipts/x.jpg` and it renders
blank thumbnails and, worse, `deleteReceiptFiles` deletes nothing while
reporting success. So a one-way data change that only the newest JS can read is
a trap set for the exact recovery path this project has already used twice
(D-062, D-067).

And it buys nothing urgent: the resolver already fixes what Tyler can see.
**The rewrite waits until r30 has been observed on a device and a binary embeds
it** — the same rule as `LIVE_BUILDS` (D-062 rule 2), applied to data instead of
native modules.

`check-ota-safety.js` does not cover this. It answers "can the old bundle find
the native module", not "can the old bundle read the new data". That gap is
worth naming: **an OTA can break an older bundle through the database, not just
through imports.**

So r30 reads both forms and writes the old one. It is not the end state, it is
the state that is safe while three bundles are live. `ROADMAP.md` carries the
follow-up with its unblocking condition: a binary that embeds r30.

### What made it hard to see

The failure looks like data loss and is not. Nothing in the diff that shipped
with the build was near it, so the natural next move — read the change and find
the mistake — had nothing to find. What identified it was the one fact that
was different about that launch: a new container.

### Found by review, not by testing

Two more sites were wrong and neither would have raised an error:

- **FeedbackComposer was left behind.** It passed a stored path to
  `getInfoAsync` and to the attachment list, so every scan-problem report would
  have arrived with no photographs while telling the user it attached them. That
  is the feature's entire purpose.
- **`storedPath` guessed.** A path outside the receipts directory came back as
  `receipts/<basename>`, naming a file that does not exist. It returns null now:
  refusing is better than a confident wrong answer, especially for the caller
  that deletes.

`npm run test:paths` exists because of the first one. Both forms are `string`,
so TypeScript cannot tell them apart, and the failure is always silent.

### The rule

**Never persist an absolute path on iOS.** Store what is stable, resolve at
use. If a path in a database contains a UUID, it is already broken; it just has
not been reinstalled yet.

---

## D-076

**No em dashes in anything the user reads** (2026-09-02)

Tyler's rule, in his words: an em dash is fine "in lists and things like that"
and nowhere else. He counted two on the capture screen and does not want to see
them in the app at all.

Every user-facing sentence is rewritten with a full stop or a comma; a label
and its value are separated by `·`, which the app already used for the version
stamp and the receipt subtitle.

**Two structural exemptions, and they are not a matter of taste:**

- The `scheduleC` labels in classifier.js are the IRS's own line names in a data
  table (`Line 24a — Travel`) — the label case the rule allows. They are also
  copied onto every receipt row and into every CSV, XLSX and TXF export, so
  rewording them is a data migration rather than a copy edit.
- `exporters.js`'s `ascii()` names the characters because its job is to strip
  them.

`npm run test:prose` enforces it, in CI. A wording preference is exactly the
kind of rule that decays: the next screen gets written from memory, and nobody
notices until Tyler does. Comments are not scanned, deliberately — they are
written for whoever maintains this, not for the user.

---

## D-077

**An in-app appearance switch: System, Light, Dark** (2026-09-02)

This overturns a decision that was never written down as one. `useTheme` said:
"Follows the OS rather than offering an in-app switch. iOS already has that
setting, it is where people look for it, and an app-level override is one more
thing to keep in sync with no benefit."

Tyler asked for the switch, and the reasoning above is wrong for this app. It is
used at a restaurant table in the evening and at a desk in the morning, and
changing the whole phone's appearance to read one receipt is not a thing anyone
does. Plenty of shipped apps carry this control for the same reason.

### Two things move, not one

1. `useTheme()` returns the chosen palette, which repaints the app.
2. **`Appearance.setColorScheme()`**, which sets `window.overrideUserInterfaceStyle`
   and is what makes the SYSTEM surfaces follow: alerts, the keyboard, the share
   sheet, RevenueCat's paywall. Without it, a light-mode app raises black alert
   dialogs, and that reads as a bug rather than a theme.

### "System" is dark until build 7, and that is a plist fact

`app.json` had `userInterfaceStyle: "dark"`, which becomes `UIUserInterfaceStyle:
Dark` in `Info.plist` and pins the window's trait collection. With it set,
`useColorScheme()` returns 'dark' on a phone set to Light, so "System" cannot
work. Verified in the RN source rather than assumed: `RCTAppearance.mm` reads
the trait collection, and `setColorScheme` writes `overrideUserInterfaceStyle`,
which is why Light and Dark work immediately and System does not.

The value is now `"automatic"`, and it reaches a device with the next native
build. Until then, choosing System gives dark, and the Settings copy says so
rather than promising something the running binary cannot do.

**Light and Dark on build 6 are expected to work and are not verified.** A
window-level `overrideUserInterfaceStyle` is documented to win over the
app-level plist value, and that is the whole basis for the claim. UIKit trait
resolution is not something this environment can run, and CLAUDE.md is explicit
that reasoning is not verification. It is one tap for Tyler to settle.

### The rule

**A theme switch that leaves the system surfaces behind is half a theme
switch.** The palette is the visible part; the window override is the part
people notice only when it is missing.

---

## D-078

**Brighter greys in the dark palette** (2026-09-02)

Tyler reads the app in low light and found the grey text hard going. He is
right, and the numbers agree.

| Token | Was | Now | On the app background |
|---|---|---|---|
| `muted` | `#8a97ab` | `#9aa6b8` | 6.53:1 -> 7.85:1 |
| `muted2` | `#5b6678` | `#78849a` | 3.33:1 -> 5.13:1 |

`muted2 on card2` was one of the five ratios baselined below the WCAG target
(D-061). At 4.19:1 it now clears the 3.0 target outright, so it comes off the
baseline and is checked normally. **Four baselined ratios remain**, all of them
about the accent and danger colours, which are Tyler's brand and a separate
decision.

The hierarchy survives, which is the thing worth checking when brightening
secondary text: `text` is 16.45:1, `muted` 7.85:1, `muted2` 5.13:1. Each step is
still visibly dimmer than the one above it.

Light mode is untouched. The complaint was specific to reading in the dark, and
the light palette already meets every target.

---

## D-079

**A Face ID app lock, on by default** (2026-09-02)

`expo-local-authentication` has been compiled into every build since build 3
with a purpose string describing a feature that did not exist. That is half of
D-066, the open submission blocker. This is the feature, and it is worth having
on its own merits: the app holds a year of financial records on a device other
people pick up.

### The shape of it

- **On by default**, Tyler's call. Off is one tap away in Settings.
- **Never lock a phone that cannot unlock.** Availability is
  `getEnrolledLevelAsync() !== NONE`, not `isEnrolledAsync()`, because the
  prompt allows the device passcode as a fallback. A phone with neither
  biometrics nor a passcode is never locked: a privacy feature that shuts the
  owner out of their own receipts is not a privacy feature.
- **The passcode fallback stays enabled** for the same reason. A face that will
  not scan must not be the end of the road.
- **A 60-second grace period.** Photographing a receipt, sharing an export and
  picking an image all leave the app briefly. Demanding a scan on the way back
  from a two-second detour is how a feature gets switched off.
- **Only `background` starts the clock, never `inactive`.** iOS fires `inactive`
  for the Face ID prompt itself; treating that as leaving would mean the prompt
  re-arms the lock that raised it.
- **Nothing of the app renders while locked**, and nothing renders before the
  preference has been read either. The preference comes from AsyncStorage, so a
  frame of the receipt list before the lock appears is a real risk and would
  defeat the whole feature.

- **The app switcher's snapshot is covered**, by an overlay ON TOP of the
  screen rather than instead of it. iOS photographs the screen when the app
  resigns active, and that photograph is visible in the switcher to anyone
  holding the phone, so the content has to be gone before the snapshot. The
  first attempt returned early instead, which unmounted whichever screen was
  showing: a notification banner would have thrown away a scanned receipt, its
  typed corrections and its splits, none of which are in the database until
  Save. `inactive` covers; only a real `background` starts the clock.

The decision rules are in `src/lib/appLock.js`, pure and unit-tested, so "does a
two-second trip to the share sheet demand Face ID again" is a test rather than
something checked by unlocking a phone repeatedly.

### The loop review caught

The first version re-evaluated the lock on every `active` event against a
`backgroundedAt` that no unlock ever cleared. On a cold start that value is
null, which the rules read as "ask" — so the Face ID prompt, whose own dismissal
fires `active`, re-locked the app the instant it succeeded. **A loop with no way
into the app**, on a feature that is on by default, reachable by every user on
their first launch of r31.

The fix is to consume the timestamp: `active` only judges when the app actually
backgrounded, and clears the mark either way. The general shape is worth
keeping: **`inactive` is not `background`, and a state machine driven by
AppState needs to say which transitions it ignores**, not only which it acts on.

A second review pass found three more of the same kind, which is what settled
the design:

- **The cover was a replacement, not an overlay** (above), and would have
  discarded an unsaved scan.
- **The resume decision was asynchronous**, so the receipt list painted for a
  few frames before the lock screen. It is computed synchronously now, from
  values already in hand; the storage re-read refines the next decision rather
  than making this one.
- **A cancelled prompt was never re-asked.** `locked` stays true after a cancel,
  so the next lock event changed no boolean and no prompt could fire again. The
  state carries a `prompts` counter for exactly that.

So the whole gate is a reducer in `appLock.js` now, and every transition is a
fixture: the prompt-dismissal loop, the notification banner, both sides of the
grace period, and the cancelled-then-away case. **Pure rules with an untested
state machine wrapped around them is not a tested feature** — that split is what
let four bugs through in one file. `expo-local-authentication`
now comes off the `check-permissions.js` baseline.

### What this leaves

**`expo-location` is now the only unjustified permission.** Tyler ruled out GPS
mileage (it is a different app), so that permission can never be justified and
the plugin should come out in the next native build. That is the remaining half
of D-066, and it is what build 7 is for.

### The rule

**Ship the feature or drop the permission, and prefer shipping when the feature
is worth having.** The module was already paid for in binary size and in the
privacy label; what it lacked was five hundred lines of JavaScript.

---

## D-080

**A type scale, and brighter greys again** (2026-09-03)

Tyler's second pass on r31, both parts of the same complaint: the small text is
hard to read.

### The greys, once more

|  | original | D-078 | now | on the app background |
|---|---|---|---|---|
| `muted` | `#8a97ab` | `#9aa6b8` | `#b3bcca` | 6.5 -> 7.9 -> 10.1 |
| `muted2` | `#5b6678` | `#78849a` | `#98a3b5` | 3.3 -> 5.1 -> 7.6 |

The thing to watch when brightening secondary text is the hierarchy, and it
holds: `text` 16.5, `muted` 10.1, `muted2` 7.6. Three steps, each visibly
dimmer than the one above.

The light palette moved too, and for a different reason than the dark one: not
to match Tyler's complaint, but because `muted2` there was measurably below AA.
That is the section further down; the two changes are not the same change and
should not be read as one.

### The type scale

The app had **nine** distinct sizes below 15pt: 10, 10.5, 11, 11.5, 12, 12.5,
13, 13.5, 14. Some of those distinctions were real and most were an accident of
whoever wrote that screen. Changing "the small text" meant editing **58 sizes
across 10 files**, which is why the first answer to "it is hard to read" was a
colour change only.

So the palette carries the scale now:

```
xs    10, 10.5, 11    ->  12   overlines, tab labels, badges
sm    11.5, 12        ->  13   notes, hints, list metadata
md    12.5, 13        ->  14   secondary body
body  13.5, 14        ->  15   rows, controls, form labels
```

Headings, amounts and the brand mark keep their own sizes. They were tuned
individually and none of them was ever the complaint.

**Line heights moved with the sizes, and into the scale with them.** A bigger
font in the same box sets tighter than the small one did, which undoes some of
what the change is for. Leaving eight literal `lineHeight`s next to the new
tokens would have re-tightened every paragraph the moment the scale moved
again: the exact regression this entry warns about, one round later and
invisible in the diff that caused it. So `T.lh` sits beside `T.fs`.

**The capture screen has to keep fitting an iPhone 14 without scrolling**
(D-077's neighbour complaint), and a dozen points appeared down the page. The
privacy card gives back six, four in margin and two in padding. That does not
cover it and is not meant to; whether the page still fits is a device question,
not a computable one.

### Why this is worth a decision entry

**Nine sizes below 15pt is not a design, it is a residue.** The knob exists
because this is the second round of the same feedback and there will be a
third: "still a bit small" should be one number, not an afternoon.

`npm run test:type` keeps it that way, in CI: a literal `fontSize` below 17pt
fails, and the scale has to stay ordered. This repo's habit by now (D-061,
D-066, D-076), and for the same reason each time: a convention nobody enforces
is one the next screen forgets.

### Light mode came along for the ride

`muted2` in the light palette measured **3.3:1**, which is WCAG's threshold for
large text and non-text. It renders at 12 and 13 points, where the bar is 4.5,
so it was below AA everywhere it appeared, and `check-contrast.js` was holding
it to the wrong tier. Both are fixed: the light greys darken (`muted` 5.5 ->
7.0, `muted2` 3.3 -> 4.8) and the check holds hint text to AA in both palettes.

That was survivable while light mode was unreachable. r31 made it reachable and
Tyler uses it, so "the complaint was about dark mode" stopped being a reason to
leave it.

### What the ratios were not measuring

The comment claimed the three-tier hierarchy held, and offered three ratios
against the same near-black ground as evidence. Those stay ordered no matter how
close the colours get. The separation between adjacent tiers went 1.96 -> 1.53
-> 1.33 across the two brightenings and nothing was watching it.
`check-contrast.js` measures the steps now, with a floor, so a third
brightening cannot quietly collapse `muted` into `muted2`. It measures the
DIRECTION as well: a symmetric ratio cannot tell a healthy gap from an inverted
hierarchy, and the first version of the check could not have caught the case its
own error message described. Each tier must now stand out from the background
more than the tier below it, which is the same assertion in both palettes.

### Where the check still could not look

Every pairing was token-against-token, so text on a hardcoded ground was never
measured, and there is one: the full-screen photo backdrop is `#000` in both
palettes. Darkening `LIGHT.muted2` took the zoom hint there from 5.96:1 to
**4.07:1**, so a change made for legibility removed some, in the one place
nothing was watching. The hint takes a fixed grey now (10.96:1) and the check
carries the pairing.

**The lesson is the same one as the tier separation, one level up:** a check
that only compares the things it already knows about will keep reporting green
about the things it does not.

---

## D-081

**The appearance switch works. The window override is still unverified**
(2026-09-03)

D-077 shipped with a claim labelled as unverified: that Light and Dark would
work over the air on build 6, whose `Info.plist` still pins
`UIUserInterfaceStyle: Dark`, because `Appearance.setColorScheme()` sets a
window-level `overrideUserInterfaceStyle` and a window override beats the
app-level value.

**Tyler tapped Light and the app turned light.** That confirms the half that
matters most to him and the half that is nearly all of the visible surface.

### It does not confirm the override, and this entry first said it did

`useTheme()` returns `LIGHT` straight from the stored choice; it never consults
`useColorScheme()` on that path, and `apply()` wraps `setColorScheme` in a
try/catch that swallows any failure. So the app turning light happens
identically whether UIKit honoured the window override or ignored it. **The
observation cannot distinguish the two**, and the first version of this entry,
of the `appearance.ts` comment, of STATUS and of the CHANGELOG all read as
though it could.

The only observable for the override is a **system** surface: raise an alert
while Light is selected, and see whether it is light or black. Settings ->
Restore purchases, or Delete all receipts and then Cancel, both do it in one
tap.

### The rule this nearly broke

CLAUDE.md: verify before recommending, and reasoning is not verification. The
labelling worked exactly as intended right up to the point where a real but
*different* observation arrived and got filed against the open question because
it was adjacent to it. **Check that the evidence discriminates**, not only that
evidence exists: "the app turned light" and "the override works" are one
sentence apart and not the same claim.

"System" is still dark until build 7, which is a separate fact about the plist
and unaffected by any of this.

## D-082

**The type scale goes up again, to "readable without young eyes"** (2026-09-04)

D-080 raised the small end once, on Tyler's "the smaller font size is too small
to be comfortably read". He looked at the result and asked again, with a
different bar: *"Make it so it's easy to see and read for someone without young
eyes."*

That is not the same request. "A bit bigger" is a nudge; presbyopia is a
constraint, and the answer to it is that **nothing on the screen is small**.

| | before D-080 | D-080 | now |
|---|---|---|---|
| `xs` overlines, tab labels, badges | 10, 10.5, 11 | 12 | 13 |
| `sm` notes, hints, list metadata | 11.5, 12 | 13 | 14 |
| `md` secondary body | 12.5, 13 | 14 | 15 |
| `body` rows, controls, form labels | 13.5, 14 | 15 | 16 |
| `lg` primary buttons, picker rows | 16 | 16 | 17 |

`body` 16 and `lg` 17 put the app's reading sizes at iOS's own default body
size rather than below it, which is where they had sat since the PWA.

Headings moved with it, since they are read too and "across the board" was the
ask: the brand mark 20 -> 22, the capture hero and the Summary totals 22 -> 24,
sheet titles 17/18 -> 19/20, the paywall and lock screen 26 -> 28. The crash
screen's hand-kept sizes went up in step.

### The steps are one point apart, and that is the decision

A scale with 1pt gaps looks wrong written down. It is right on a phone held by
someone who needs reading glasses: a ratio-preserving scale that keeps its
rhythm has to put something at the bottom, and the bottom is what they cannot
read. Hierarchy moves to weight, colour, and the heading sizes above the scale,
all of which have room. `check-type-scale.js`'s `HEADING_MIN` tracks the top of
the scale (18, one above `lg`) so the two never meet.

### What it cost

The capture screen. It has to fit an iPhone 14 without scrolling, the raise
costs it roughly 20 points, and the hero's vertical padding pays for it (56 ->
40) exactly as the D-080 comment said it would have to.

## D-083

**Light mode was washed out because nothing separated its surfaces**
(2026-09-04)

Tyler, on r31: *"light mode doesn't really have any accent colors visible. It
feels very washed out."*

Two faults that look like one from the outside.

### 1. The surfaces had no value between them

`card` `#ffffff` on `bg` `#f6f7f9` is **1.07:1**. That is a card you can only
see because it has a border, and the border was a 10% black hairline, so barely
that. A page of white boxes on a white page has no depth to lose, which is what
"washed out" describes.

The ground drops to `#e9edf5` (1.17:1 under a white card), `card2` to `#eaeef7`,
and the hairline goes to 14%. `muted2` darkens a third time, to `#5e6879`,
purely to pay for the deeper ground: 4.81:1 there becomes 4.55:1, which is AA by
a rounding error.

### 2. The accent was in about four places

Dark mode gets brand presence for free. `card2` `#182333` and `accentSoft` both
read as blue against near-black, so every inset control, chip and input is
faintly branded without anyone deciding it. In light both were near-white, and
the accent survived only in the section overlines, the brand mark and two links.

So: `accentSoft` doubles (0.10 -> 0.16) and `accentLine` strengthens (0.35 ->
0.45), which puts the brand back on every chip and selected state; the export
formats get one accent icon each, which is the cheapest place to put colour that
also earns its keep, since the row you want becomes findable by shape; the
photo-library button's icon turns accent; and the ON-DEVICE badge gets a fill,
because on the deeper ground an empty bordered pill reads as unfinished.

**Dark is untouched.** It was never the complaint.

### The check that did not exist

Every row in `check-contrast.js` measured text against a ground. Nothing
measured ground against ground, so 1.07:1 between the two most-used surfaces in
the app passed every check in the repo and shipped. `SURFACES` measures it now,
and the old light palette fails it.

The floors are set where the DARK palette actually sits (1.10 for a card on the
page, 1.10 for an inset control on a card), which is deliberate: dark is as flat
as this can get before it stops reading as layered, so a tweak that goes below
it fails here rather than being noticed a month later on a phone.

## D-084

**The ON-DEVICE badge does something now, and the capture screen fits**
(2026-09-05)

Tyler on r33: *"Capture screen fits but barely. Just slightly shorter would fit
it. Or have that text be a little popup note that appears if you click the top
right on-device icon."*

Both, and the second is the better half of the idea.

### The badge was decoration

A green dot and one word, in the header of every screen, doing nothing. It
asserts the entire product thesis and then offers no way to ask what it means.
It is a `Pressable` now, and tapping it gives the claim in full: what happens on
the device, that there is no account and no ads or trackers, and that the only
way anything leaves is an export the user performs.

### Which is what freed the height

The capture screen's privacy card said *"Your data never leaves this device. No
account, no ads, no tracking."* The second sentence is what made it wrap to two
lines, and that card sits at the bottom, so every line it takes is a line the
page scrolls by. The sentence moved into the badge popup, where it has room to
be three sentences instead of five words, and 21 points of line height went with
it. Three more come from the card's own margin and padding.

That is on top of the 16 the hero's padding gave back in D-082, against roughly
20 the type raise cost. The page should now have room rather than "barely".

### The first sentence stays on the screen

Not everything moves behind the tap. Someone opening TaxTrail for the first time
reads the capture screen and may never touch a badge, and the claim is the
product. What is behind the tap is the elaboration, not the claim.

The line is `T.text` and semibold now rather than `T.muted` regular. It was
styled as a footnote because it used to be a two-sentence paragraph; alone, it
is the statement the app is built around.

## D-085

**Build 7 drops `expo-location`, and D-066 is closed** (2026-09-06)

Tyler: *"Go ahead on build 7."*

D-066 found that build 4 asked for three permissions with no feature behind
them. That list has now emptied from both ends, which is what D-069 said would
have to happen one way or the other:

| | how it closed |
|---|---|
| `expo-camera` | removed in build 5. Its permission was already justified by `expo-image-picker` and the document scanner, so it was dead native weight rather than optionality |
| `expo-local-authentication` | closed by **shipping the feature**. The Face ID app lock is real as of r31 (D-079) |
| `expo-location` | closed by **dropping the plugin**, here |

Location is the one that could not go the other way. D-069 kept the module
compiled in deliberately, so a GPS mileage log could ship over the air with no
build and no build credit. That was a good bet at the time and it did not come
in: mileage is ruled out, so the optionality was never going to be spent, and
in the meantime the app was asking a stranger for their location for nothing.
For an app whose differentiator is its privacy label, that is the most expensive
kind of dead code there is.

The plugin is out of `app.json` and the package is out of `package.json`.
`BASELINE` in `check-permissions.js` is now **empty**, which is the strongest
state that check can be in: every permission the app requests has code behind
it, and any new one fails CI outright rather than being weighed.

### The guard that had to come with it

Bumping `APP_BUILD` to 7 creates a window, and the window is dangerous.
`APP_BUILD` is a JavaScript constant, so `eas update` pushes it to every binary
that is out there. Publish this tree over the air before build 7 reaches phones
and every build-6 phone starts reporting "build 7" in the Summary footer. That
is not cosmetic: it is precisely the misdirection that cost four days during the
launch crash, when three JS revisions were shipped as fixes for a binary nobody
had correctly identified (D-070). The crash screen refuses to print a build
number for exactly this reason (D-074); the footer cannot refuse, because
showing one is Tyler's standing rule.

`scripts/check-publishable.js` compares `APP_BUILD` against the newest row in
`LIVE_BUILDS` and refuses to publish when the tree is ahead of every shipped
binary. It runs from the `update` step in `eas.yml` rather than from CI, because
this is a publish guard and not a merge guard: preparing build 7 in the
repository is correct, and publishing it before build 7 exists is not.

It clears itself. Add build 7 to `LIVE_BUILDS` once it is submitted, which is
what that file already instructs, and publishing works again.

### What the plist inspection actually found

CLAUDE.md requires reading the generated `Info.plist` after any config-plugin
change, so build 7's was read rather than assumed. `NSLocationWhenInUseUsage
Description` is gone, which is the point of the change. Three remain and all
three have code behind them: camera, photo library, Face ID.

A fourth was there and is worth writing down, because the next person to follow
that rule will see it and react as I did. `expo-dev-launcher`, pulled in by
`expo-dev-client`, adds `NSLocalNetworkUsageDescription` with the string
*"Expo Dev Launcher uses the local network to discover and connect to
development servers running on your computer"*, plus an `_expo._tcp` Bonjour
service. In an app that sells itself on its privacy label, that reads like a
disaster.

**It does not ship.** The same plugin installs an Xcode build phase, "Strip
Local Network Keys for Release", that deletes both whenever `$CONFIGURATION` is
not `Debug`. Read in `node_modules/expo-dev-launcher/plugin/build/
withDevLauncher.js` rather than inferred from the name. The note is in
`check-permissions.js`, next to the check that cannot see it: the plugin is
applied by autolinking rather than listed in `app.json`, so nothing in this repo
can find it by reading config.

## D-086

**Screenshot 2 keeps the contrast and drops the competitors** (2026-09-06)

`docs/APP_STORE_LISTING.md`, ROADMAP and STATUS have all said the same thing for
weeks: *"screenshot 2 is the privacy-label comparison against Keeper /
QuickBooks / Wave, and that contrast is the entire pitch."* It was never
challenged because it sounded obviously right, and it is half right.

Reading Apple's guidelines rather than remembering them, while building the
tooling to compose the screenshots:

- **2.3.3** "Screenshots should show the app in use, and not merely the title
  art, login page, or splash screen. They may also include text and image
  overlays." A slot that is only a comparison table is not the app in use. Text
  over the app is explicitly fine; a poster instead of the app is not.
- **2.3.7** "don't try to pack any of your metadata with trademarked terms,
  popular app names ..." That clause is aimed at keyword stuffing, so three
  competitors' marks in a screenshot is not an automatic rejection. It is a
  reviewer's discretion, on a submission that has already cost four days, and it
  invites a complaint from the mark holders that has nothing to do with Apple.

### The reason that is not about rules

A claim about someone else's privacy label is true only until they change it,
and they can change it without telling anyone. A screenshot is uploaded once and
sits on the store for months. So the comparison is not just risky, it is
**perishable**, and nothing in the process would notice it going stale.

Every line in slot 2 is now a claim about this app: no account, no cloud, no ads
or trackers, read and categorized on the phone. Verifiable, backed by Apple's
own privacy label for the app, and still true next year.

### The contrast is not lost

It was never the names that carried it. "Nothing leaves this device" against a
category where everything does is the same argument, and a reader who has used
one of the others supplies the comparison themselves. The claims sit on a card
over the middle of the frame, with the app visible above and below, which is
what keeps the slot compliant with 2.3.3 rather than merely arguable.

### What made this findable

Building `tools/screenshots/`, which exists because Tyler's iPhone 14 captures
at 1170x2532 and Apple will not accept that size. Writing the tool meant writing
down what each slot says, and writing slot 2 down meant reading the rule. **A
plan that nobody has had to implement has never been checked**, and this one had
been repeated across three canon files, which reads as corroboration and is
actually one claim copied twice.

## D-087

**Sales tax was missed on two thirds of real receipts, and it was one bug**
(2026-09-13)

Tyler scanned a pile of 24 real receipts and sent the diagnostics dump. Running
them back through the parser:

| | before | after |
|---|---|---|
| sales tax wrong or missing | **12 of 18** | 1 of 18 |
| total wrong | 3 of 18 | 1 of 18 |

The one that remains in both columns is a receipt photographed upside down,
whose OCR is mirrored gibberish that contains none of the figures. That is an
image problem, not a parser problem.

His report was "sales tax is being missed pretty often". It was two thirds, and
it was a single defect.

### What it was

Apple Vision reads a two-column layout by emitting **every label first and every
value after**. Safeway arrives as

```
TAX
**** BALANCE
You Pay
4.99 B
3.49 B
0.40      <- the tax
8.88
```

The parser looked for a label and a number near each other, and when that failed
it scanned ahead for the "first plausible" amount, which is an item price.
Scanning further does not help, because every amount is plausible. The question
was never *where* the number is. It is *which one*.

### The fix, and why it is a check rather than a heuristic

Two strategies, both of which prove themselves:

1. **Where a subtotal label exists**, find three values in order satisfying
   `subtotal + tax = total`. A line item does not satisfy that by accident. The
   values need not be adjacent, because AutoZone prints three separate tax lines
   and OCR leaves their fragments in between. The total must be the largest
   amount in the block, which Costco taught: without it the search found a
   `5.00-` instant saving that completed an equation, and reported 5.00 as the
   sales tax.
2. **Where there is no subtotal at all** (Safeway prints only TAX and BALANCE),
   anchor on the grand total, which is known independently, and take the value
   immediately before it. That is the row order every receipt prints.

Because strategy 1 does not need the total to already be right, it **corrects**
it. On Costco and City Mill the stored total was a line item ($2.47 for an
$18.29 receipt) and the block handed back the real one.

### Two bugs inside the fix, both found by measuring rather than reading

- The column reader was called before `grandTotal` was assigned. `var` hoisting
  made it read `undefined`, so it silently did nothing and the failure looked
  exactly like the block not matching. The score went **up** when the call
  moved four lines down.
- The label run ended at the first line that did not look like a label. A masked
  card number, `************2-30`, has no letters and no money, so AutoZone's run
  ended twelve lines early and the value column was never reached. The run ends
  where the values begin, and nowhere else.

### The corpus tripled

Nine receipts to thirty, all real, all from one session. Three of Tyler's were
left out as capture bugs rather than parser cases: two duplicate scans of the
same receipt, and one whose OCR contains an entire second receipt appended.

Three expectations record what is **right** rather than what he saved. He stored
the two AutoZone refunds as zero because the app refuses negatives; the receipts
say `130.87-` and `41.88-`. And Ross is pinned to 2026-07-25, the date on the
receipt, not the 2009-01-05 the parser produced and he did not catch.

## D-088

**Refunds are negative, and the app could not hold one** (2026-09-13)

From the same 24-receipt batch. Tyler: *"I had some refund receipts too, but
negative amounts are not recognized."*

Two AutoZone returns, `130.87-` and `41.88-`. US retail has printed credits with
a **trailing** minus for decades, sometimes with a tender letter after it
(`124.99-P`). The parser had a credit filter that recognised exactly this and
**discarded** it, which is right on an ordinary receipt where a `6.30-` instant
saving must never win, and wrong on a refund where every amount on the slip is
marked that way. Both came back with no total at all, and he stored them as
zero, which quietly dropped **$172.75 of returned money** out of his books.

### The rule

Credits are collected rather than discarded, and used only when **no positive
amount exists anywhere on the receipt**. That test is strict on purpose: an
ordinary receipt always prints positive line items, so a discount line can never
reach the refund path. Largest magnitude wins, the same rule the positive path
uses, because the grand total is the biggest figure on the slip.

Reading the amount beside the TOTAL label was not enough. AutoZone prints in a
column with three separate tax lines above the total, so there is nothing
adjacent to that label at all, which is the same layout problem as D-087.

### What is still missing, and it is not small

The parser produces a negative now. **The app still cannot accept one by hand.**
The total field uses `keyboardType="decimal-pad"`, which on iOS has no minus
key, so a refund the parser gets wrong cannot be corrected and one it misses
cannot be entered. The split control also refuses a non-positive total, which is
correct behaviour with a message written for a different case.

That is a UI change rather than a parser one, and it needs a decision about
shape: a refund is a state of the receipt, not a typing detail, so a marked
"this is a refund" control reads better than swapping in a keyboard with a minus
on it. Tyler also asked for refunds to be associated with the purchase they
reverse, which is the same feature seen from the other end. Left for its own
change rather than half-built here.

## D-089

**The merchant name is chosen by score, not by being first** (2026-09-13)

Four of the 24 receipts in Tyler's batch named the wrong thing as the store:

| receipt | read as | why |
|---|---|---|
| a Hele gas station | "Star-advertiser Hawaii's Best 2020" | three award banners printed above the name |
| City Mill | "House" | Tyler's own handwriting on the paper |
| Costco | "Mitco" | OCR of the logo, and the vocabulary check missed |
| Food Lion | "Food," | the header wrapped and OCR kept the comma |

`extractMerchant` returned the first line that looked plausible. That is right on
most receipts and wrong on every receipt that prints something above the name.

### Scored instead

Every viable header line becomes a candidate and the best one wins. The signals
are ordinary and they discriminate:

- **A name the receipt prints twice is the store.** Real merchants appear in the
  header and again in the footer address block; handwriting and banners appear
  once. This is what rescues City Mill.
- A known brand beats an unknown string.
- More words beats fewer, so "Food Lion #2507" beats "FOOD,".
- A dangling comma is OCR damage, not a name.

Ties go to the earlier line, so the old behaviour stands wherever the scores do
not separate. Accolades are skipped outright: Hawaii prints them constantly and
they are always ABOVE the name, which is exactly the case first-come loses.

### Four things scoring broke, each found by measuring

Preferring longer names made the address block competitive, and each fix is a
rule that was almost right already:

1. `ADDRESSY` wanted "Dr." with the period; OCR does not keep it. "515 PEPEEKEO
   DR" became the merchant.
2. Then the **city** won, because a city is printed twice on almost every
   receipt, which is the same signal that rescued City Mill. `extractCity`
   already knows how to find it; it only had to be refused.
3. Hele prints its address broken across lines, `HONOLULU` / `, HI` / `96825`,
   which `extractCity` cannot see. A bare state abbreviation or a ZIP on the
   next line or two says what the line above it is.
4. **`ADDRESSY` treats any five-digit run as a ZIP, and "HELE 61176" ends in
   one.** The store's own name was classified as an address, so it was never a
   candidate at all and the accolade won by default. The address and garbage
   tests now run on the cleaned name, after the store number is stripped.

Costco's fingerprint gained two markers that do not depend on a word being
spelled right: a twelve-digit membership number, and the `**** TOTAL` it prints.
The two existing markers were both written to survive OCR damage and were both
damaged past: `Trm:` had been read as `in:` and `rn:`, and `TOTAL NUMBER OF ITEMS
SOLD` as `TOTAL NUMBER CF TEMS SOLD`.

### Dates, from the same batch

Ross was dated **2009-01-05**. The MM-DD-YY pattern had matched "1-01-5" inside
`Tender Detail #:1-01-5-09-001360`; the receipt says `Date: 07/25/26`. A date
bounded by another digit or separator is part of a reference number, not a date.

And `8SEP2026` now parses. Safeway and Food Lion print that compact form in the
footer, and it is often the only unambiguous date on the slip, so it is read
before the numeric forms, which cannot tell 08/09 from 09/08.

### Where the corpus stands

Thirty real receipts, **zero expectation mismatches**. Thirteen carry triage
flags, which are to-dos rather than regressions, and most are category judgment
calls. One is the receipt photographed upside down.

## D-090

**The review of D-087 to D-089 found thirteen defects in them** (2026-09-14)

Tyler asked for a review before merging. It was worth asking for. The parser
work measured well against his 24 receipts and the synthetic corpus reported "No
regressions", and it still carried thirteen real defects, several severe. The
corpus and the generator both said the work was fine because **they only test
the receipts that exist**.

The worst three:

1. **A tip was reported as sales tax.** `total + tip = amount paid` is as true
   as `subtotal + tax = total`, and a restaurant slip prints both. The search
   found the tip triple and returned an 18.5% rate, which `CaptureScreen` then
   learned as that city's tax rate for every future split. Business Meals is a
   core category. Fixed with a 13% ceiling, which no US jurisdiction reaches and
   no tip stays under, plus positional alignment that does not require the total
   to be the largest number on the slip: on a tipped receipt the amount paid is.
2. **A stray positive beat a labelled refund.** One ordinary figure anywhere on
   a return slip, a rewards balance or a restocking fee, and the $130 credit
   became $1.05. That is the same money loss D-088 was written to stop,
   reintroduced one line lower down, because the credit check sat below the
   unlabelled max scan instead of above it.
3. **`sanitizeMoneyText` stripped the sign.** A refund rendered as "-130.87",
   and the first keystroke in the field made it 130.87. A credit became an
   expense silently, with no way to type the sign back.

### The pattern in the other ten

Almost all of them are **a new rule being slightly too wide**, and each one was
invisible because the corpus has no receipt that triggers it:

- `ADDRESSY` gained bare `dr`, `rd`, `ln`, `parkway`, which threw away Lane
  Bryant and Parkway Grill entirely.
- `ACCOLADE` matched `award` and `magazine` unanchored, so Seaward Marine and
  Magazine Street Cafe became unknown merchants.
- Scoring a point per word let a slogan beat the store: "Quality Service Since"
  over "Island Tire".
- `[a-z]*` after a month name let "REG 5 JUNIOR 2026" date a receipt to June.
- Reading the compact date form first let "POLICY EXPIRES ON 15NOV2026" beat the
  transaction date. Home Depot prints that block on every slip.
- Running the garbage filter on the *cleaned* string undid it: cleaning strips
  the punctuation the filter counts, so "\*\*\* WELCOME TO \*\*\*" became a
  merchant candidate.
- `plausibleTax` compared against a total that can now be negative, so a refund
  recorded no sales tax at all.
- `if (col) continue` suppressed the subtotal as well as the tax, which silently
  disabled `repairColumnTotal` on the receipts that needed it most.

### What to take from it

**A green corpus is evidence about the corpus.** Thirty real receipts and two
thousand synthetic ones both passed every version of this work, including the
version that reported a tip as sales tax. The failures were found by someone
constructing the receipt that would break each new rule, which is a different
activity from measuring, and not one the existing tooling does.

The rules that survived are the ones that **prove themselves**: `subtotal + tax
= total`, positional alignment, a name printed twice. The ones that needed
fixing are the ones that pattern-match on a word.

## D-091

**The app learned every guess, so the parser could never correct itself**
(2026-09-14)

Tyler rescanned the Hele gas station after the merchant fix shipped and got the
old wrong name back. The parser was right this time. It never got asked.

`CaptureScreen` does `const merchant = remembered || parsed.merchant`, so a
learned name wins over the parser by design, and `memLearn` ran on **every**
save whether or not the name had been touched. Together those mean a parser
guess is cached as though it were a correction, and **a store scanned once with
a bad guess can never be read correctly again**, however much the parser
improves. Every improvement is invisible on exactly the receipts the user
already has.

The fix is one line of intent: learn only what the user changed. Accepting what
was offered is not a correction.

This also closes something Tyler had reported separately as an annoyance, and it
is the same bug seen from the front: the app announced *"I'll remember this
store as ..."* when he had typed nothing. It was telling the truth, which was
the problem.

**What it does not fix:** names already learned from a guess. There is no way in
the app to forget one. That is a real gap and it is the next piece of this.

### Duplicate detection

Also Tyler's ask, and his own data makes the case: of 24 receipts in one
session, **two pairs were the same slip scanned twice** and nothing warned him.
A duplicated receipt is a wrong deduction.

Merchant, date and total together. Any two of those coincide constantly (two
$4.99 coffees on one day are not a duplicate); all three agreeing is a re-scan
often enough to be worth one question. It **asks** rather than refuses, because
two genuinely identical purchases in a day are possible and the user is the one
who knows.

### Landing on Capture

Saving used to jump to the Receipts tab. That was right when Capture had nothing
to come back to, and wrong once it grew a Recent list: the receipt just saved is
already visible there, and someone working through a pile wants the scan button.

### What could not be done, and why

Tyler also asked for capture to default to one receipt and offer a second page
rather than leaving the camera running. **`maxNumDocuments` is Android only** in
`react-native-document-scanner-plugin@2.0.4`, checked in its own type
definitions. On iOS the scanner is Apple's `VNDocumentCameraViewController`,
which always allows multiple pages and keeps the camera open, and no option
exposed by the plugin changes that.

What the app CAN do is stop silently fusing two receipts into one, which is the
real damage: one of Tyler's receipts has an entire second receipt's text
appended to it. That needs a question when more than one page comes back, and it
is a separate change rather than a guess bolted on here.

---

## D-092

**A wrong remembered name is now escapable, and a correction actually replaces**
(2026-09-14)

D-091 stopped the app learning names the user never typed. It left the gap it
named: **names already learned could not be unlearned**, so Tyler's gas station
stays wrong on every future scan no matter how good the parser gets.

Two things were wrong, not one.

**There was no way to forget.** Added `memForget`, and an escape hatch on the
merchant field that appears only when a name came from memory: *"Not this store?
Use the scanned name ..."*. It drops the stored entry and falls back to what the
receipt actually prints. It also moves `offeredMerchant` with it, so accepting
the parser's name is still not treated as a correction.

**And a correction did not replace.** `memLearn` removed only entries sharing
the NEW name, so correcting "Mitco" to "Costco" left both stored against the
same fingerprint, and the wrong one could still win on score. That is the same
class of bug as D-091 and it was sitting next to it: the fix for one made the
other reachable.

The rules moved into `src/lib/merchantMemory.js` — plain JS, no storage — so the
test harness can reach them. `memory.ts` is now only the AsyncStorage wrapper.
Eleven tests cover it, and the replacement test fails against the old code,
which is the point of writing it.

### Multi-page capture: ask instead of guessing

Tyler asked for capture to default to one receipt. It cannot:
`maxNumDocuments` is **Android only** in
`react-native-document-scanner-plugin@2.0.4`, read in its own type definitions,
and the iOS side is Apple's `VNDocumentCameraViewController`, which is
multi-page by design and reopens the camera after every page.

The annoyance is not the damage. The damage is that two different receipts get
concatenated into one block of text and parsed as a single purchase, silently —
one of Tyler's 24 receipts carries an entire second receipt inside it and
nothing said so. So when more than one page comes back the app asks: one
receipt, or keep the first page only.

### Refunds can be entered by hand

The parser reads a credit (D-088) but the total field is a `decimal-pad`, which
on iOS has **no minus key**, so a refund could never be typed or corrected. Both
of Tyler's AutoZone returns were stored as zero, dropping $172.75 of returned
money out of his books.

A named "Refund" checkbox rather than a bare ±, on both the capture form and the
receipt editor. The sign is not the point: a refund is a thing the receipt IS,
and naming it that way also carries the **sales tax** back out with the total,
which a minus on one field would not. `Pending` holds unsigned magnitudes and a
flag, so the sign survives editing on a keypad that cannot type it.

Saving a refund also offers to link it to the original purchase: same merchant,
on or before that date, large enough to cover it. Written into the notes on both
rows rather than a new column — the link is for the human reading the CPA
export, and a schema change would have to migrate every stored receipt to gain
nothing they would see.

Also fixed while in there: `salesTax > 0` silently dropped a refund's sales tax,
so a return recorded the money but not the tax.

### Two layout bugs Tyler reported

The keyboard covered the notes field with no way to scroll to it. The screen
used `KeyboardAvoidingView behavior="padding"` **around** a ScrollView, which
pads the container while the content scrolls under the keyboard regardless. It
now uses the ScrollView's own `automaticallyAdjustKeyboardInsets`, plus a
measured scroll on focus, because iOS scrolls only far enough to show the caret
and notes is the last field on a long form.

And the TOTAL and SALES TAX boxes sat at different heights, because
"SALES TAX ($)" wraps to two lines in a third of the screen and the row's
default `stretch` pushed its input down a line. Bottom-aligning the row keeps
the three inputs level whatever the labels do. Both screens had it.

---

## D-093

**Rescanning the same receipt is how the app disagrees with itself**
(2026-09-14)

Tyler sent the full archive: 28 receipts with their OCR and their images. Four of
them are **rescans made a day later of slips already scanned**, and that is what
made this round possible. A rescan is a different OCR of the same physical
receipt, so it is independent evidence with a known answer, and it found two live
defects that 30 corpus receipts and thousands of synthetic ones did not.

### A "Total" inside a savings block outranked the real total

`0026-safeway-2026-03-22` parsed to **$0.50**. The correct total is $48.42, which
the first scan of the same slip got right. This is the "multiple things wrong on
the totals" Tyler reported and could not describe further.

Safeway prints the coupon savings in the same column shape as a real total:

```
YOUR SAVINGS
Member Savings
Total
0.50
0.50
```

A bare `total` is the **strongest hint tier** in `TOTAL_HINTS`, and candidates
sort by tier before value, so $0.50 of savings beat the $48.42 sitting under
`PAYMENT AMOUNT` two tiers down. `NOT_TOTAL` already lists "savings", but it is
tested against the label line alone and the word is on the line *above*.

The sales tax was collateral: with the total wrong, the column reader could not
confirm an arithmetic triple, so `2.18` was dropped too.

**The first version of the fix was too wide, and a probe caught it.** Vetoing any
total whose preceding line says "savings" destroys an ordinary layout:

```
MEMBER SAVINGS  5.00
TOTAL          47.00
```

That receipt lost its total outright and fell back to the subtotal. The veto now
also requires the label to carry **no amount of its own**, which is what makes it
a column-layout label. An inline `TOTAL 47.00` states its own amount and is never
the savings figure printed above it. Both cases are unit tests now.

### An award banner dated 2920

`0025-hele-2026-08-14` parsed its merchant as *"Star-a)vertiser Hawaii's Best"*.
`ACCOLADE` skips award banners, which Hawaii receipts print constantly and always
above the store name, but it required the year to match `(19|20)\d{2}` and OCR had
read `2020` as **`2920`**. The two banners below it were caught; this one was not,
so it won by being first.

Now `\bbest\s+\d{4}\b`: four digits straight after the word "best" is an award year
however badly it scanned. It cannot reach a real name, because every retailer that
uses the word puts something between it and the number. Verified against Best Buy,
Best Buy Mobile, Best Western and Natures Best, all with store numbers attached.

### What the archive settled that was NOT a bug

- **`0004-target`** is the fused-receipt case in the flesh: a Target receipt with
  an entire Cabela's receipt concatenated after it. Its stored $25.00 was the
  *subtotal*; the parser's $26.50 is right. r37's multi-page question is what stops
  this happening again.
- **`0020-autozone`** was photographed upside down. Its OCR is mirrored gibberish
  (`O6890# IHO1S`, `IH 'ATATONOH`) containing none of the figures, and Tyler typed
  the numbers by hand. There is nothing for the parser to do.
- **`0007-times`** reads "Supermarkets" because OCR never captured the word
  "TIMES" at all: line 0 is `•SUPERMARKETS`. That is the best answer available
  from that text.

### The corpus is 37 receipts

Seven archive entries were absent from it, including all four rescans. Added with
ground truth taken from the receipts themselves rather than from what Tyler
stored, since his stored values are wrong on exactly the receipts that motivated
this work. Both defects above were pinned as failures *first*, then fixed.

**The lesson is about the data, not the code.** The corpus had 30 receipts and
both of these defects were sitting inside stores it already covered. What exposed
them was scanning the same slip twice and noticing the app gave two answers.

---

## D-094

**r38's merchant fix was wrong and shipped. The agents caught it, my probes did not**
(2026-09-14)

r38 widened the award-banner filter from `\bbest\s+(19|20)\d{2}\b` to
`\bbest\s+\d{4}\b`, to catch a banner OCR had dated "HAWAII'S BEST **2920**". The
comment justifying it said: *"It cannot catch a real name: 'Best Buy 1234' puts a
word between them, and no US retailer is called 'Best' followed by a bare
number."*

That is false, and it was published to Tyler's phone before anyone tested the
shape that breaks:

```
NATURE'S BEST 1234      ->  merchant lost entirely
AMERICA'S BEST 4412     ->  merchant lost entirely
BAKER'S BEST 0119       ->  merchant lost entirely
MOM'S BEST 8842         ->  merchant lost entirely
```

**America's Best** is a national chain with hundreds of US stores. The rule threw
away the merchant on every receipt from any of them, in exchange for one Hawaii
gas receipt reading its award banner as the store name. Reverted in r39.

### Why the probes missed it

They were not weak, they were **aimed wrong**. Every case tried put "best" FIRST:
`BEST BUY 1234`, `BEST WESTERN 2044`, `BEST BUY MOBILE 0421`, and a bare
`NATURES BEST` with no store number. The breaking shape puts "best" **LAST**,
immediately before the number, and it was never tried once.

That is the D-090 failure repeating with the same signature: a rule cut slightly
too wide, every harness green (254 unit tests, zero corpus mismatches, synthetic
"no regressions"), because **no receipt in the corpus is named "... Best
<number>"**. A green corpus is still only evidence about the corpus.

### What actually caught it

A parallel agent fan-out, launched to attack the fixes independently. It returned
after the work had been verified by hand, merged and published. Its verdict on
the shipped rule was blunt and correct, and it had measured the counterexamples
rather than asserted them.

Two lessons, and the second matters more:

1. **When probing a rule that matches a word next to a number, try the word on
   both sides of the number.** Both shapes are pinned in the unit tests now.
2. **The adversarial pass is worth waiting for.** Merging before it returned is
   what put a known-findable defect on a user's phone. The hand verification was
   real work and it was not sufficient, because the thing it could not do was
   disagree with its own framing.

The savings-block fix from the same round **survived** the same review. The agents
proved a vocabulary widening (`savings|saved|rewards`) destroys pay-at-pump fuel
receipts, where the loyalty discount sits directly above the total. That widening
was proposed but never shipped: r38 kept `\bsavings\b` and added a gate requiring
the label to carry no amount of its own. Their own isolation table showed that
combination clean on all seven fuel cases, and those cases are pinned now too.

### The corpus was not what it said it was

The same review found that "Corpus: 37 receipts" counted only **31 distinct
texts**. Six files were byte-identical copies of another fixture under a different
name, and three of those were added by the very change that quoted the number.

Duplicates are worse than useless: they inflate the score, they make a defect
found on one receipt look like it was found on two, and a regression against one
counts twice. Collapsed to 31, keeping the descriptive legacy name in each group
and merging the richer pin into it.

`npm run test:corpus` now fails on any duplicate text, any fixture with no
expectation, and any orphan expectation. It immediately found two fixtures that
had been scored for weeks with nothing asserted about them. Both are pinned now,
including the upside-down AutoZone photo, which is pinned to **null** on purpose:
the assertion is that garbage in produces nothing out rather than an invented
figure.

### Still open

`hele-2026-08-14-25.merchant` is a **known failure**, visible in every score run.
The receipt's banner cannot be told from a real "<X>'s Best" name by the banner
line alone, and the reverted rule is the safer of the two wrong answers. The pin
records the truth rather than the current behaviour, so it stays red until it is
genuinely fixed.

---

## D-095

**The tip receipt finally arrived, and it came with two tax-rate poisonings**
(2026-10-08)

Tyler sent a 36-receipt archive, eight of them new. He had said he owned no
receipt with a tip on it. He now owns three, and they found the worst defects of
any batch so far: **three of the eight get money wrong**, and two of those teach
the app a wrong tax rate for a whole city.

Corpus 31 to 39. Every defect below is pinned as a failing expectation first.

### A $11.00 tip dropped from a business meal (`0031-toms-watch-bar`)

The slip prints the post-tip figure, which is the exact condition D-042 requires
before a tip may be added:

```
85 Amount
86 + Tip:
87 = Total:
88 $61.61
89 11.00
90 72.61
```

`applyTip` looks for a tip label then takes money from that line or the next. Line
86 carries no amount and line 87 is another label, so it finds nothing and
returns the pre-tip figure. **Column layout again**, the same shape as D-087: all
labels, then all values. The deductible cost is $72.61 and the app recorded
$61.61.

### A service fee learned as a city tax rate (`0031`)

The same receipt prints `Srv Fee (4.00%)`, and `taxRatePrinted` came back
**0.04**. That is not a tax rate, and `taxMemLearn` stores it against the city, so
every future Sacramento receipt inherits a 4% rate that no jurisdiction charges.

This is D-090's tip-as-tax defect in a new costume. That one was caught by review
before shipping; this one shipped, because no receipt in the corpus had a service
fee until now.

### A suggested-tip percentage learned as a city tax rate (`0032`, `0033`)

Worse, because it is two receipts and the number is absurd. Coin Op prints:

```
43 Suggested Additional Tip:
44 + 2%: (Tip $0.09 Total $4.44)
```

`taxRatePrinted` came back **0.02** on both. The real rate is the 8.75%
Sacramento rate the receipts actually charge.

And the reported tax is the **Tip**, not the tax: $0.87 instead of $0.35, and
$2.17 instead of $0.87. The label block is `Subtotal / Tax / Tip / Total` with an
item price sitting ahead of the value run, so the alignment is off by one row and
lands on the tip every time.

### A subtotal read as the total (`0029-costco`)

```
34 SUBTOTAL      37 126.41
35 TAX           38 5.82
36 **** TOTAL    39 132.41
```

The parser returned **126.41**. The truth is $132.23: the receipt prints
`AMOUNT: $132.23`, and 126.41 + 5.82 = 132.23 exactly. The `132.41` in the column
is an OCR misread of that same figure, which is why the arithmetic self-proof
could not confirm the block and the next-line rule fell back to the first value in
the value column, which belongs to SUBTOTAL.

### Sales tax missed (`0030-starbucks`)

An airport Starbucks, labels `Subtotal / Other / Tax / Payment / Change Due` and
values nine rows below. Same column layout, tax came back null. Also carries a
`CHARGED TIP` of $3.00 already inside the $22.06, so the total is right.

### Two merchant names and a date

- `Tom's Watch Bar` reads as **"Watch Bar"**: the logo splits `TOM'S` and
  `WATCH BAR` across two lines, and the full name sits on the third
  (`Tom's Watch Bar - SACRAMENTO`), unused.
- Coin Op reads as **"Street"**, off vertical signage `STREET / GAME / COIN-OP /
  ROOM`, with `Coin Op - Sacramento` ignored on line 5 and `908 K Street` below.
- Mamaya has **no date**: it prints `05-Oct-2026`, and the month-name patterns all
  require whitespace separators while the compact form allows none. Hyphens match
  nothing.

### What this batch says

Every single defect here is a **column-layout** failure or a **percentage read as
a tax rate**. Both are families the parser already has machinery for, and both
were previously measured only on receipts that happen not to print a service fee,
a suggested tip, or a tip line with its value two rows down.

Restaurants and bars are where this app's user keeps his deductible meals, and
until this batch the corpus had none of them.

---

## D-096

**The three money defects, fixed, and one rule rewritten because probing it found it wrong**
(2026-10-08)

The three money defects from D-095 are fixed, plus the two tax-rate poisonings
that came with them. Four changes, every one of them proved by arithmetic the
receipt prints itself rather than by a heuristic.

### A tip in a column block (`columnTipTotal`)

`applyTip` looked for money on the tip label's own line or the next one. Tom's
Watch Bar prints `Amount / + Tip: / = Total:` and then its three values, so both
of those lines are labels and the $11.00 was dropped.

The new reader aligns labels to values **from the end of the run**: the N values
belong to the last N labels. That direction matters. Walking the run backwards is
unsafe here, because the lines above `Amount` on this very receipt are a masked
card number, an auth code and a terminal name, all of which read as labels.

The proof is `base + tip == an aligned value below the tip`. The receipt prints
the sum itself, so it cannot fire by accident, and a block whose total already
contains the tip does not satisfy it. $61.61 becomes $72.61.

### A tip row inside the totals block

Coin Op prints `Subtotal / Tax / Tip / Total`. Its Total already includes the
tip, so `subtotal + tax` can never equal it and strategy 1a fell through,
leaving the parser to report the **tip** as the sales tax: $0.87 for $0.35, and
$2.17 for $0.87.

Strategy 1a now finds an optional bare tip row between the tax and the total and
accepts `subtotal + tax + tip == total`. On both receipts that closes to the
cent, and the labels fix which row is which, so the tax can no longer be confused
with the tip.

### An OCR-damaged total repaired from the arithmetic

Costco's block reads `SUBTOTAL / TAX / **** TOTAL` over
`126.41 / 5.82 / 132.41`. The sum is **132.23**, which the receipt prints twice
lower down as its payment amount, so the `132.41` is the typo. The 0.18 mismatch
broke the self-proof and the next-line rule fell back to the first value in the
column, which belongs to SUBTOTAL: the app recorded $126.41 for a $132.23
purchase.

The repair trusts the implied sum, but only when that sum is **also printed
somewhere on the receipt**, which makes it the receipt's own second opinion
rather than our arithmetic overruling it, and only when the mismatch is inside 2%
of the total, which is the size of a scanning slip rather than a different number.

### A percentage is not a tax rate, and the first version of this rule was wrong

The printed-rate scan takes the first plausible `%` anywhere on the receipt.
Measured across the corpus it is wrong more often than right: it picks `2%` out
of a milk carton's name, `14.5%` out of a Home Depot SKU, `Srv Fee (4.00%)`, and
`+ 2%: (Tip $0.09 ...)` out of a suggested-tip block.

The last two are the dangerous ones, because `taxMemLearn` stores the result
against the **city**. One bar receipt taught the app that Sacramento charges 4%
and one pizza slip taught it 2%, for every future receipt there.

A word-based veto cannot do this job: Coin Op prints `closed with a 20%` and the
word "gratuity" is on the next line. So the arithmetic decides. When the column
block has proved a subtotal and a tax, their ratio is the rate.

**The first version of this test was symmetric, and probing it showed that was a
regression.** `tax / subtotal` can only ever *understate* the true rate, because
untaxed items sit inside the subtotal. A symmetric test therefore throws away the
correct printed rate on any grocery bill in a food-exempt state: derived 2.1%
against a printed 8.7% is a receipt agreeing with itself. The test is one-sided
now, rejecting only a printed rate materially **below** the derived one, which is
a rate the receipt demonstrably did not charge. Both poisoned cases miss by 4.8
and 6.8 points. That grocery case is a unit test.

### The review found three regressions in the above, before any of it merged

This is the first round where the adversarial pass finished **before** the merge,
which is the whole point of D-094. It was worth the wait: it broke three of the
four changes, and one of them on a receipt already in the corpus.

**The loose match pre-empted the exact one.** The new tip branch sat inside the
offset loop, so a three-term match at an early offset returned before the loop
reached the exact `subtotal + tax == total` at a later one. The three-term
equation is the universal identity *"the item prices sum to the subtotal"*, true
on every itemised receipt by definition. A three-item restaurant check therefore
matched at offset 0 and reported the first item as the subtotal and the second as
the sales tax. Coin Op escaped only by accident of having **one** item. The exact
test gets its own complete pass first now.

**The tip-specific test let a card surcharge be deleted.** Card networks require
a surcharging slip to print `Amount / Surcharge / Total`, where `Amount` *is*
subtotal plus tax. With no tip row to explain the gap, the OCR repair found that
`Amount` row, took it for the receipt's second opinion, and returned it as the
total: a $2.00 surcharge silently removed, or $25.00 on a $1367 plumbing invoice.
The test is keyed on **position** now, not on the word "tip": any aligned row
between the tax and the total that closes the equation explains the gap, and the
printed total stands. That covers a tip, a gratuity, a surcharge, a bag fee, a
bottle deposit and a round-up donation with one rule instead of five.

**The rate veto poisoned Honolulu, which is exactly what it exists to prevent.**
`tax / subtotal` is a tax rate only if `col.tax` is a tax amount. Mamaya prints
its rate on its own line, which added a label owning no value and shifted every
alignment by a row, so the block resolved the pre-tip total as the "subtotal" and
the **tip** as the tax. Derived became 14.3%, which vetoed the receipt's own
correctly printed 4.712% GET and stored 14.3% against the city, three times worse
than the 4% and 2% this veto was built to stop.

Two guards. A derived rate above **11.5%** is evidence the block misread a row,
not evidence against the printed rate, since no US jurisdiction reaches it. And
the slop now scales: tax prints to the cent, so on a sub-dollar subtotal rounding
alone moves the ratio by whole points (0.05 on 0.50 is 10% where the rate is
8.75%).

The review also supplied a second edit worth taking on its own: the loose
branches scan from the **last** offset backwards, because the totals block sits
at the end of a value run while the item prices sit at the front. Forwards, a
coincidence among the item prices is reached first; backwards, the real block is.

Measured independently over 1650 generated three-item checks spanning five tip
percentages: the original parser got 330 right, the first version of these fixes
got 1390 (better overall, but it broke cases that had been correct), and the
corrected version gets **1650 of 1650 with zero cases broken**.

### A fourth money defect, found by the review and not by me

Mamaya's sales tax was **$2.29**, which is the tip. The receipt charged **$0.72**.
Tyler stored the tip as sales tax, and my first corpus pin copied his value as
ground truth, so the measurement agreed with the bug.

The cause is that `4.712%` line: a line that is **only** a percentage annotates
the row above it rather than being a row of its own. Dropping it from the label
run makes six labels into five for five values, the exact arithmetic closes
(15.28 + 0.72 = 16.00), and the tip is then added by the tip reader to give the
18.29 actually charged. Safe because the exact arithmetic still has to close: if
dropping the line were wrong, no triple balances and the search falls through to
where it was.

**Lesson: a pin copied from what the user saved is not ground truth.** It is a
record of what the app did. Three of the earlier pins were corrected for this
reason (D-093) and this one slipped through anyway.

### Round two of the review broke the bare-percentage rule, which was mine

The percentage rule was the one change the first reviewers never saw, so it got
its own round. It was wrong, on a layout City Mill really prints: `Subtotal / Tax
/ Total`, then the item prices, then the totals column.

Dropping the rate line closes the gap between the tax and total labels from two
rows to one, so the exact test starts aligning on **(item, item, subtotal)**,
which is the universal identity the first review had already warned about. It
matched at the first offset and booked an item price as sales tax, lost $2.00 off
the purchase, and then let the derived 6.18% veto the receipt's own printed
4.712% and poison Honolulu. Exactly the failure the rate guard exists to prevent,
caused by the rule meant to help it. The review measured it as deterministic:
every receipt in that shape, not a sampling.

**The fix is that the dropped percentage has to earn it.** The number being
thrown away is itself the evidence. Pass 0 drops the line but accepts a triple
only when `tax / subtotal` matches the dropped rate: on Mamaya the correct triple
derives 4.712% and agrees exactly, on City Mill the spurious one derives 6.18%
against a printed 4.712% and is refused. Pass 1 is the old alignment, ungated, so
nothing that worked before the rule existed can be lost to it.

That also restored a rescue the rule had silently disabled: with the gap closed
to one row, the loop over intermediate rows could not execute at all, so a
gratuity or surcharge labelled only by its rate went back to being booked as
sales tax.

### And the printed-rate bound was too loose all along

Testing the above surfaced a separate poisoning the 25% bound had always allowed:
an `18%` auto-gratuity line was taken as a city's sales-tax rate. The US ceiling
is about 11.5% combined state and local, so the bound is **12%** now. A rate above
that is a gratuity, a service charge, a discount or a finance rate, never a sales
tax. It also stops a stray `18%` on one of Tyler's own Safeway receipts.

### What this round did not fix

A **fee row** between the subtotal and the total (`SUBTOTAL / TAX / BAG FEE /
TOTAL`) still reads the subtotal as the total. Found by probing, confirmed
**pre-existing**: the baseline parser gets it equally wrong, so it is not a
regression. No receipt in the corpus or in Tyler's 36 has that shape, and the
generalisation it needs is a weaker proof than the named tip row. Recorded rather
than widened on a synthetic case, which is the D-094 lesson.

---

## D-097

**The honest answer to "what if I lose my phone" was already true and nobody was told**
(2026-10-19)

Tyler stalled on launching over this, and the concern is legitimate: the thing
that makes the app worth trusting, that nothing leaves the device, is the same
thing that makes a lost phone frightening. He floated iCloud sync, Dropbox,
Google Drive, and an R2 bucket of our own.

**Most of the answer already shipped.** Checked rather than assumed:

- Nothing in the app marks its files `NSURLIsExcludedFromBackupKey`. The database
  sits at `Documents/SQLite/receiptsnap.db` (read out of expo-sqlite's own Swift
  source, not from memory) and the images in `Documents/`.
- Apple's own support page says iCloud Backup *"includes app data for the apps
  you've downloaded on your device"*. So **a device backup already carries the
  receipts and their photos**, and restoring a replacement phone brings them
  back.
- The archive export already goes through `expo-sharing`, which is the iOS share
  sheet, which already offers iCloud Drive, Dropbox, Google Drive and Files. So
  "back up to Dropbox" has been possible since the archive shipped.
- Restore from archive already existed.

So the gap was never capability. It was that the app never said any of it.

### What this adds

A `KEEPING YOUR RECEIPTS` panel in Settings stating what is and is not
protected, and one factual line in both Settings and Summary: how many receipts
no archive holds.

### What it refuses to say

**It never claims anything is "backed up"**, and a unit test enforces that
against the strings. iOS does not tell us whether the user has iCloud Backup on,
whether they switched it off for this app, where the share sheet put an archive,
or even whether they cancelled out of the sheet. Telling somebody their tax
records are safe when we cannot see that is the worst thing in this app to be
wrong about. The copy says "archive made", and the exact iOS path for the per-app
backup toggle is deliberately left out because Apple moves it between versions.

### Counted by timestamp, not by set size

`unexported` is the number of receipts created after the newest receipt the last
full archive contained. Comparing counts looks equivalent and is not: delete one
receipt and add another and the count is unchanged while a receipt no archive
holds now exists. That case is a unit test.

A **ranged** archive deliberately does not count as a backup. It is one year's
substantiation, the export's own README says so, and marking it as a backup would
report a user safe while nine months of their receipts sit in no file.

### What was rejected, and why

- **CloudKit.** Needs an entitlement, so a native build, and per D-011 adding one
  can invalidate the provisioning profile and force credentials to be redone.
- **Dropbox or Google Drive SDKs.** OAuth, native dependencies, New Architecture
  compatibility checks and three third parties on the privacy label, to do what
  the share sheet already does.
- **Our own R2 bucket.** This makes us a data controller holding other people's
  tax records: privacy policy, processing terms, state privacy laws, breach
  notification, deletion requests, retention, and a bill. It also destroys the
  one claim the product is built on. The engineering is the easy part.

### The OCR-improvement idea, and its one factual error

Tyler also proposed users opting in to share receipts "to improve our on-device
OCR". **We cannot improve the OCR**: it is Apple Vision via
`expo-text-extractor`, and Apple trains it. What his dumps improve is the
**parser**, and that loop is already the most productive thing in this project
(D-087 through D-096: fourteen defects, five of them money).

Collecting it from users is the problem, and it is measurable on his own data:
his full name appears in the OCR text of **7 of 39 receipts** (`Member: TYLER
THORNBRUE`), `CARDHOLDER` in 9, loyalty numbers in 5, masked card numbers in 23.
Uploading raw OCR text means uploading cardholder names attached to purchase
histories, in a tax app.

Parked in favour of a narrower design: a per-receipt **"this reading was wrong"**
button, fired by a correction, which is where all the signal is, sending scrubbed
text and never the image. Explicit consent each time rather than a blanket
toggle, and small enough that every submission can be read by a human. Not built
here: it needs an endpoint, and nothing should block launch.

**Also worth recording: OTA updates already exist and Tyler had forgotten.** r36
through r40 were all `eas update` on the production channel. Only native changes
need App Store review, which is why four money fixes reached his phone in one
week without Apple involved.

---

## D-098

**The last seven reds: a hyphenated date, two logo-split names, a bracket, and
a totals block with no total** (2026-10-20)

The money defects were fixed in r40. What was left from Tyler's October archive
was seven non-money reds, and all seven are now zero. Each one is a different
way for OCR to defeat a rule that reads correctly on a receipt printed the way
the rule expects.

**A hyphenated day-month-year.** Clover prints `05-Oct-2026 11:26:52A` and on a
Mamaya slip that is the only date on the receipt. The compact month-name reader
allowed whitespace between the three parts and nothing else, so the receipt
reached the export with no date at all. It takes a space, a hyphen or a slash
now. A hyphenated day-month-year is not ambiguous the way 08/09 is, which is
why that reader runs first.

Probing it found something worse sitting underneath. "REG 5 JUNIOR 2026" dating
a receipt 5 June 2026 is recorded in the code as fixed, and it was, in one
branch of three. The two spelled-out branches still carried `[a-z]*` after a
three-letter month and still produced 2026-06-05, and those branches are
reached in exactly the case that matters: when no numeric date parsed. They
take a full month name or a bare abbreviation now, so "January", "Sept" and
"Sep" all read and "JUNIOR" does not. **A note saying a defect is fixed is
about a line of code, not about the file.**

**"BRAND - LOCATION" is a brand and a location.** Tom's Watch Bar prints
`Tom's Watch Bar - SACRAMENTO`, Coin Op prints `Coin Op - Sacramento`. The
branch city does not belong on a tax export, and carrying it also wrecked the
repeat-printing bonus, which keys on the two longest words joined: for
"Coin Op - Sacramento" that is "coin sacramento", which appears nowhere on the
receipt, so the real name scored UNDER the "STREET" of the logo above it. A
spaced hyphen is a separator; a hyphen inside a name has no spaces around it
(Coin-Op, Wal-Mart, T-Mobile), so this cannot eat one.

**A logo that sets the name over two lines.** `TOM'S` / `WATCH BAR`, with
`Tom's Watch Bar - SACRAMENTO` printed intact below it. "Watch Bar" scored as
well as the whole name and the earliest-line tie-break handed it the tie, so
receipts filed under "Watch Bar". The fix reads the receipt's own evidence: a
line containing two ADJACENT header lines joined together is the intact form of
what those two lines were splitting.

It is a BONUS on the intact line, not a veto on the fragments, and that
distinction was found by probing rather than reasoning. Two narrower-looking
rules were written and thrown away first:

- A tie-break preferring whichever candidate contains the other worked on the
  fixture and only because that receipt prints itself twice, which doubles the
  full name's score. On a single-copy slip the fragment still won.
- A veto on any line whose pair-with-its-neighbour recurs eats correct names on
  every receipt that prints its header twice, since then every adjacent pair
  occurs twice. `*** WELCOME TO *** / KONA HUT` twice over would lose the
  merchant entirely, the banner above it being garbage.

A bonus can only ever promote a better candidate. It cannot lose a name, which
is the failure mode this scorer has produced four times now (D-089, D-094).

**A bracket inside a word is OCR damage.** Vision read the Star-Advertiser
banner on a Hele receipt as `STAR-A)VERTISER HAWAII'S BEST 2920`, and because
the year came out 2920 the accolade filter did not recognise it, so the award
line scored above the gas station's own name. The obvious fix is to widen the
accolade year gate to any four digits, and that is **settled and refused**: it
is exactly what r38 shipped and r39 reverted, because it throws away the
merchant on every "<something>'s Best <store number>" receipt, America's Best
among them (D-094). So the rule reads the damage instead. A bracket between two
letters is not a name; at a word edge it is punctuation, and "Shell (Downtown)"
is untouched.

**A totals block that never prints the word "Total".** The Starbucks at Honolulu
airport labels its block

    Subtotal / Other / Tax / Payment / Change Due

The column strategy requires a total label and discarded the candidate before
the alignment ever ran, so the receipt recorded no subtotal and no sales tax.
It accepts a tender row where no total label exists, and the label has to BE
the word rather than contain it, which keeps out the "Payment ID" and "Payment
Method" rows card slips print lower down. This is safe for a reason worth
stating: **the arithmetic is the gate, not the label.** A cash tender larger
than the bill cannot satisfy `subtotal + tax = total`, so it is refused rather
than reported, which is what the probe for it confirms.

The same receipt also moved the unexplained-row rescue. D-095 added it for
Coin Op, where a tip row sits between the tax and the total; Starbucks books
its charged tip as "Other", one row ABOVE the tax, and a scan that started
after the tax never reached it. It scans the whole block now. That costs
nothing on the ordinary Subtotal / Tax / Total shape, which has no row in
between to find, and the exact two-term pass still runs first and complete, so
the universal identity "the item prices sum to the subtotal" cannot pre-empt it
(D-096).

Corpus: 39 receipts, **zero expectation mismatches**, for the first time since
the real receipts started arriving. Unit tests 297 to 331. Every rule above is
pinned with the shape that would break it, which is the D-094 discipline: the
next attempt has to answer the probe, not the fixture.

---

## D-099

**A number in the App Store copy that no test reads will be wrong** (2026-10-20)

The listing says how many tax categories the app has. That number has now been
wrong twice.

It said 29. The 2026-08-29 copy-accuracy pass corrected it to 28, on the
ground that "Uncategorized" is the absence of a category rather than one of
them, and recorded that reasoning. Then a category was added, and 28 became
wrong by the pass's own rule. Nobody noticed, because App Store copy lives in
`docs/APP_STORE_LISTING.md` and `tools/screenshots/slots.json`, and no test
reads either file.

Found while checking what was actually left for Tyler before submission, which
is the only reason it was found at all. He was one paste away from submitting a
wrong number to Apple and printing it on a screenshot.

**The fix is `npm run test:cats`, not a corrected number.** Correcting the
number is what happened last time. The check derives the count from
`CATEGORIES` minus the "Uncategorized" entry and compares it against every
`<n> categories` claim in both files, so **adding a category now fails CI
until the copy carries it.** It also fails when it finds no count at all,
so moving the wording past its pattern cannot switch it off silently.

The current number is **29**: `CATEGORIES` holds 30 entries and one of them is
"Uncategorized". That is the 2026-08-29 rule applied to today's code, not a
reversal of it.

While deriving it, one thing worth recording rather than changing: **27 of the
29 name a specific IRS line, part or form.** The other two are "General
Merchandise", whose own label says "Review -- could be Supplies (L22) or Office
(L18)", and "Personal (non-deductible)". The copy's claim is about the set and
reads fine as written, and the accuracy table judged it so; the airtight
version would be "29 categories, 27 of them tied to a specific IRS line".
That is a call on the pitch, so it is flagged for Tyler rather than made for
him.

**The general lesson, which is the reason this is an entry and not a commit
message:** this project already enforces prose rules, image paths, permissions,
type scale, contrast, OTA safety, version stamps and corpus integrity in CI.
Every one of those checks exists because something silent went wrong once.
Claims about the product are in exactly the same category as code, and the two
files holding the ones Apple and customers read had no check over them at all.

---

## D-100

**A freeform date field was deleting receipts from the tax year, silently**
(2026-10-28)

Tyler reported three things about the receipt edit screen after correcting a
batch of receipts by hand. One of them is the worst defect this app has had.

**The date field stored whatever was typed.** It was a plain `TextInput` bound
straight to the stored string, on both the capture review and the receipt edit
screens. He typed `7-25-2026`, which is how a US receipt prints a date, and
that is what was saved.

Nothing downstream tolerates it, and all three failures are silent:

| Consumer | What it does | What happens |
|---|---|---|
| `yearsPresent()` | `date.slice(0, 4)`, requires four digits | gets `"7-25"`, so the receipt is in **no** per-year export option |
| `inRange()` | compares ISO strings | the receipt matches no year |
| `db.listReceipts` | `ORDER BY date DESC`, a string sort | `"7-25-..."` sorts above every `"2026-..."`, so it jumps to the top |

The receipt still shows its total, still has its category, and still appears
under "All receipts". **The only symptom is a year's export quietly coming up a
row short**, which on a tax record is the worst way to be wrong: it looks fine
and it under-reports.

He described this as "screws things up if done wrong order", which undersells
it. There is no wrong order any more. `normalizeDateInput` reads year-first,
US month-day-year, a two-digit year, eight bare digits, and any of `-`, `/`,
`.` or a space between the parts, and stores ISO. A first part over 12 cannot
be a month, so `25/07/2026` is read as day-month-year rather than refused:
month-day-year would be invalid anyway, so reading it loses nothing.

What it will NOT do is guess. `13/25/2026` and `2/29/2027` are not dates in any
order and return null, because storing a plausible-looking wrong date is how
this went wrong in the first place. Both screens then mark the field and refuse
to save it, so a date that cannot be read can no longer be stored at all.

**Migration 3 repairs rows already saved.** The field cannot store a bad date
any more, but Tyler already has at least one, and nothing would ever have told
him which. Rows that are not real ISO days and that read as a date are
rewritten. Anything unreadable is **left alone rather than blanked**: it is
still evidence of what was typed, and the edit screen now flags it.

**The money field was never broken; its resting display was.** He reported that
the total would not take two digits of cents. Typing "13.60" always stored 13.6
correctly, but `String(13.6)` is `"13.6"`, so the moment the field lost focus it
redrew without the last digit and read exactly like a field refusing the input.
`moneyDisplay` pads the resting state to two places. Only the resting state:
padding mid-keystroke would fight the typing, which is the whole reason the
field keeps a draft (D-043).

**Delete and Save Changes are out of the scroll area.** They were the last
thing in a long scrolling form, so finishing an edit meant scrolling to find
the button that finishes it. The two links above them were also stacked
full-width; they are one row now, "COPY RAW TEXT" and "REPORT A PROBLEM".

Trimming the form would have fixed the receipt in the screenshot and broken
again on the next one with three splits and a note, **because the form has no
fixed height and a footer does.** So the buttons are a pinned footer rather
than fewer pixels of padding. The scroll area keeps the focused field above the
keyboard with its own inset rather than a `KeyboardAvoidingView`, since padding
behaviour around a `ScrollView` does not work (D-092).

**The lesson worth keeping:** every one of the three was reported as a cosmetic
annoyance. One was cosmetic, one was a display bug over correct data, and one
was silently removing receipts from a tax year. A user cannot tell those apart
from the outside, and the severity of a report is not the severity of the bug.

**Follow-up in r44, from seeing it on the phone.** Tyler confirmed the dates
and the footer, and asked for the merchant name and the close control to be
pinned the same way. They are, and for the same reason: on a long receipt both
scrolled off, so which receipt was being edited and the way out of it left the
screen together. The form now scrolls between two fixed bars. "Report a
problem" is right-justified in its row, so the two links sit at the edges
rather than bunched at the left.

Worth noting that this came from looking at it, not from a test. Neither bar
has snapshot coverage, and nothing in CI would have said the header scrolled
away.

---

## D-101

**A category keyword has to be a word, not a run of letters inside one**
(2026-11-04)

Tyler scanned a Starbucks app receipt. Its header line reads `Mobile order`,
and the app filed the coffee as a **vehicle expense**.

Keyword matching was `haystack.indexOf(kw) !== -1`, a plain substring test, and
`mobil` is the Mobil petrol brand in the Car & Truck list. "mobil" is inside
"mobile". A keyword found in the MERCHANT name scores triple, so that one
accidental match scored 15 and won the category outright.

It is not one keyword. The same list reads:

| Receipt says | Filed as fuel because of |
|---|---|
| `Mobile order` | `mobil` |
| `MARCO'S PIZZA` | `arco` |
| `ENTIRE ORDER 10% OFF` | `tire` |
| `T-MOBILE` | `mobil` |
| `NESTLE TOLL HOUSE` | `toll` |

**Car and truck expenses are among the most audited lines on a Schedule C.**
A coffee filed there is worse than a coffee left uncategorized, because the
second one gets reviewed and the first one does not.

`hasKeyword` requires a word boundary at both ends. A trailing plural or
possessive still counts, because "TIRES" and "DOMINO'S" are the forms receipts
actually print, and a keyword that already ends in punctuation or a space
("pump #", "bar & ") carries its own boundary and gets none added.

Written as a scan rather than a regex, because the boundary before the match
needs a lookbehind and **Hermes support for lookbehind is not worth betting
the parser on**, which is the same call the MONEY pattern already records.

**The fix does more than avoid a wrong label; it unblocks the learning path.**
`CaptureScreen` re-classifies with a remembered merchant ONLY when the parser
returned `Uncategorized`. Under the old behaviour the Starbucks receipt came
back as a confident "Car & Truck / Fuel", so that branch never ran, and every
future Starbucks app receipt would have been mis-filed the same way even after
Tyler corrected the merchant name. Returning `Uncategorized` is what lets the
remembered name take over.

**Still wrong, and recorded rather than fixed: `NESTLE TOLL HOUSE`.** "Toll" is
genuinely the word there, so no boundary rule can separate it from a bridge
toll. A special case for one cookie brand is exactly the kind of narrow rule
D-094 says not to ship on a synthetic example. It waits for a real receipt.

Measured rather than assumed: 39 real receipts unchanged at zero expectation
mismatches, the synthetic corpus still at 100%, and every fuel brand in the
list pinned as still matching, plural and possessive forms included.

**The general shape, which has now bitten twice:** a rule written as "does this
string appear" will eventually find its string somewhere it means nothing.
D-089 was an address test matching a store number; this is a brand name
matching an adjective. Both read the characters and not the language.

---

## D-102

**The category and the confidence came from two different classifications**
(2026-11-05)

Found while looking at the finished App Store hero screenshot, not by a test.

After D-101 the Starbucks app receipt parses as Uncategorized, which is the
honest answer for a header that says only "Mobile order", and the remembered
merchant name then supplies the category on a second pass. That second pass
worked. What it reported did not:

    Auto-categorized as "Business Meals" (low confidence)

The category came from the new classification and the confidence from the old
one, which by definition had just returned Uncategorized and was therefore
always "low". The match it was describing scored 27 and was high.

    let category = parsed.category;
    if (remembered && parsed.category === 'Uncategorized') {
      const recls = C.classify(text, remembered);
      if (recls.name !== 'Uncategorized') category = recls.name;   // taken
    }
    ...
    category, confidence: parsed.confidence,                       // not taken

Nothing stored was wrong and no export was affected, so this is the mildest
defect in the canon. It is recorded because of where it lived. **The two
halves of that sentence did not come from the same judgement**, and a reader
has no way to tell: an app that says "low confidence" about a confident answer
teaches the user to distrust the confident ones too.

`resolveCategory` returns both from one classification. A category the parser
DID find is left alone, because it came from the receipt's own words and
outranks a guess made from the merchant name.

Extracted to a pure module rather than fixed in place. The bug was only ever
possible in screen wiring that nothing tested, which is the standing reason
this project keeps its rules in pure modules (D-043). It is now six lines with
seven tests around it.

**Worth noting how it was found.** r43's pinned footer, r44's pinned title bar
and this all came from Tyler or me looking at the screen, never from CI.
Building the App Store screenshots has been the most productive review pass
this project has had, because it is the only one that looks at the finished
surface instead of its parts.

---

## D-103

**Confidence is a claim about the parser, so an answer the user supplied needs
its own word** (2026-11-05)

Tyler, on r46: *"Should it say high confidence when the user has had to make an
update? Seems like a field that has a confidence score that has been manually
altered should say so. Corrected, or something like it."*

He is right, and this project had already written the rule down. Three lines
above the call site of the thing r46 changed:

    // `parsed`, not the values above: the merchant-memory override and the
    // tax-rate fallbacks are the app being helpful, and folding them in
    // would credit the parser with answers it did not produce.

That comment governs `parsedSnapshot`, and `parsedSnapshot` obeys it. The
`confidence` field stored beside it did not.

**r46 was a half fix, and the half it got wrong is the worse half.** Before it,
a category reached through a remembered merchant stored `low`, left over from
the pass that had returned Uncategorized. r46 made the label consistent by
storing the second classification's `high` instead. But `confidence` is
**stored on the row and travels into the diagnostics export**, where parser
accuracy is measured. A receipt the parser could not categorize at all,
recorded as a high-confidence parser success, inflates that measurement. That
is precisely the failure D-056 exists to prevent: "we do not know" is a
different claim from "it was correct". r46 traded a visible wrong label for an
invisible wrong number, which is the worse trade.

So the source is its own value. `REMEMBERED` is not a point on the
high/medium/low scale and is pinned as never equal to one. It answers where
the answer came from, which is a different question from how sure anyone is.

**The same question exposed a second defect, this one visible.** Forgetting a
remembered name reset the merchant and the flag but kept the category that
name had produced, so the app showed

    Auto-categorized as "Business Meals" (high confidence)

using the very name it had just been told was wrong, with nothing on screen
saying where it came from. Forgetting now restores the category and confidence
from the parser's own frozen snapshot, so giving up a name gives back exactly
what the receipt alone says. On a receipt headed "Mobile order" that is
Uncategorized and a prompt to pick one, which is the honest state.

Not taken: Tyler's word was "corrected". The category here was not corrected in
the moment, it came from a name saved on an earlier visit, and the banner
already has a green line for that case. "Remembered" matches it. If he prefers
"corrected" it is one string and one constant.

**The pattern worth keeping.** Three fixes in a row now (D-100's pinned footer,
D-102, this) came from somebody looking at the finished screen, and this one
came from a user questioning an answer the tests all agreed with. 411 unit
tests passed on r46 and none of them disagreed with crediting the parser for
work the user did, because every one of them asked whether the code did what I
meant rather than whether what I meant was right.

---

## D-104

**The app called the user's own choice "auto-categorized"** (2026-11-06)

The actual bug Tyler reported two entries ago, found only when he said the
sentence that made it obvious: *"I entered the business meals category
myself."*

Picking a category from the list did this:

    onSelect={(name) => setPending({ ...pending, category: name })}

`category` changed. `confidence` did not. So the review banner read

    Auto-categorized as "Business Meals" (low confidence)

about a category the app had not chosen at all. On that receipt the parser
scored **zero**: a Starbucks app receipt has no merchant it can read and
nothing else that classifies. So the app claimed credit for work it had not
done, and then undersold the work the user had.

`CHOSEN` joins `REMEMBERED` as a source rather than a confidence level, for
the same reason: the value is stored on the row and travels into the
diagnostics export, and a row the user categorized by hand is not a parser
success at any level (D-056). The banner says `"Business Meals", the category
you chose`.

**Three revisions to find a one-line bug, and the reason is worth recording.**
Tyler's first report was exact: *"a field that has a confidence score that has
been manually altered should say so."* Manually altered. I read it as a
question about the merchant-memory path, fixed that (r46), fixed my fix
(r47), and never looked at the category picker, which is the only place in
the app where a category is *manually altered*. Each round I verified the code
did what I meant and never rechecked what he meant.

The lesson is not "test more". 419 tests pass and none of them would have
caught this, because they all encode my reading. It is that **when a user
reports the same thing twice, the second report is evidence about my
diagnosis, not about the bug.** The second time he asked "Confidence score?"
I should have gone back to his words instead of further into my own theory.

**Also recorded: the receipt is a bad hero screenshot.** The parser scores it
zero, which is honest and correct, but slide 1 promises "Merchant, date, total
and tax category, in about a second" and this receipt cannot deliver the last
one. It reads money and dates correctly; it is only the category that is
blank, because the receipt genuinely does not say. A receipt whose printed
name the app recognizes is the right hero.

---

## D-105

**The gate that writes a city's tax rate was the loosest one in the app**
(2026-11-06)

Tyler rescanned a Costco receipt and the app reported **"Tax rate: 12%
(printed on receipt)"**. The paper says 4.712%, and the clean OCR of that same
receipt already on file reads it correctly, so this was a worse scan rather
than a parser regression. What it exposed is downstream of the misread.

**`taxMemLearn` still refused only rates above 25%.** The classifier stopped
accepting a printed rate above 12% in r40 and refuses a derived rate above
11.5%, both on the ground that the US combined ceiling is about 11.5%. The
function that actually writes the rate against a city never got the same
treatment, so it would have accepted this 12% and stored it for Honolulu,
where it is used for every later receipt in that city.

**The write gate must never be looser than the read gate**, or tightening the
reader buys nothing. It is `MAX_LEARNABLE_RATE = 0.12` now, matching the
printed-rate gate exactly, and the test asserts the two agree rather than
checking a number in isolation.

**And nothing could undo a poisoning that had already happened.** D-095 and
D-096 each fixed a SOURCE of a wrong city rate: a service fee read as 4%, a
suggested-tip percentage read as 2%, an 18% auto-gratuity. Neither gave the
user any way to clear one already stored, and **deleting every receipt did not
clear it either**, because the rates live under their own AsyncStorage key
that the delete never touched. So a single bad scan kept being wrong
indefinitely, long after the parser stopped making that mistake, with no
symptom beyond a rate quietly reading a little off.

Settings has a `WHAT TAXTRAIL REMEMBERS` card with `Forget learned sales-tax
rates`. All of them rather than one city, because the user knows a rate is
wrong but not which city string the parser filed it under, and the only cost
of clearing the lot is that the next receipt in each place reads its rate off
the receipt, which is what it should prefer anyway.

**Still open:** why that scan produced 12% at all. The corpus text yields
4.712%, so it needs the OCR from the bad scan to say, and guessing at it is
what cost three revisions in D-104. Asked for rather than theorised about.

**The shape worth keeping.** Two entries now (D-101, this) are the same
mistake in different clothes: a rule was tightened in the place I was looking
at, and the same rule elsewhere was left as it was. A ceiling is not a rule
until every gate that can admit a value enforces it.

## D-106

**Caption line breaks are measured, not eyeballed, and a shared width is the
wrong knob** (2026-11-06)

Tyler said slide 1's header "seems awkward". It read

    Photograph a receipt.
    Your phone
    reads it.

with one word alone on a third line under a 92px headline. I had looked at that
PNG several times and not seen it.

**Widening the shared `.sub` box fixed slide 1 and broke two other slides.**
The sub-line width is one constant for all six, so taking it from 1010px to the
full 1110px moved where every slide wraps. Slide 1 came onto one line; slides 4
and 6 fell into a single-word last line ("separately", "cent") that they did
not have before. A wider box does not remove a bad break, it relocates it.

**So the fix is `text-wrap: balance`, which asks the browser for lines of even
width instead of guessing a number.** It fixed all three subs at once, and it
keeps working when the copy changes, which a tuned width does not.

**It cannot fix a headline, because every headline carries a hard `<br>` from
the `\n` in `slots.json`, and balance does not rebalance across a forced
break.** A headline that spills is therefore a COPY defect and has to be fixed
in the words. Slide 3 read "29 categories, / mapped to real IRS / lines." and
had done since the slide was written. Moving its hard break was the worse
option, since the only other break point is inside a prepositional phrase
("mapped / to real IRS lines"), so the word went instead: "real" was the one
word the sub-line directly beneath it already proves, by naming Schedule C,
Schedule A, Form 8829 and 4562.

**The real decision is that this gets checked by a program.**
`tools/screenshots/measure-lines.js` renders each built slide, wraps every word
in a span, groups the spans by rendered top offset and prints words-per-line,
failing on any last line holding a single word. Three defects were invisible to
me and all three were obvious in one table. It reads the breaks back out of the
browser rather than reimplementing the rule, which could be wrong in exactly
the way the CSS is, and it costs one headless Chromium render per slide, about
four seconds for all six.

It is NOT wired into CI, deliberately: CI does not build screenshots and has no
Chromium, so adding it would mean installing a browser in CI to check six files
that change a few times a year. It exits nonzero so it can be wired in later if
that changes.

## D-107

**The compliant paywall is the one nobody sees** (2026-11-07)

`FallbackPaywall.tsx` was built carefully against Guideline 3.1.2. Its own
header says why:

    The primary paywall is RevenueCat's remote-configured template. This shows
    only when that fails to load -- but "only in an edge case" is not a defence
    at review time: if it renders for a reviewer, it is the paywall.

It carries every required element: the period beside each price, the
auto-renewal disclosure, a EULA link, a privacy policy link and Restore.

**The reasoning was right and it was applied to the wrong screen.** The primary
paywall is `RevenueCatUI.presentPaywallIfNeeded`, configured remotely in the
RevenueCat dashboard, and the fallback runs only when that call throws. So the
screen that always renders is the dashboard template, and a screenshot of it
taken on 2026-11-07, while preparing the App Review screenshot, shows:

- an app icon, the word TaxTrail, three priced rows, Purchase, Restore
- **no auto-renewal disclosure**
- **no Terms of Use link**
- **no Privacy Policy link**
- **no period**: the rows read "$6.99" and "$39.99", not per month or per year

Guideline 3.1.2 requires all of those on the screen that offers the
subscription. The fallback nobody sees is compliant; the one everybody sees is
not.

**It is also losing money, against this project's own pricing decision.** D-002
settled annual as the "highlighted default" with a 7-day trial. The template
preselects **Pro Monthly**, never mentions the trial, and states no saving,
though $39.99 against $6.99 a month is 52% off. It gives no reason to buy at
all: it never says what Pro includes, while the unused fallback manages
"Unlimited scans, plus Excel, TXF and QuickBooks exports. Everything still stays
on your device."

**The lesson is about where a rule gets enforced.** The compliance work went
into the code, because that is where the code review happens. The screen that
ships is configuration, and nothing in the repository can test it, lint it or
fail CI over it. A remote-configured surface needs checking the way a dependency
needs checking, by looking at the artifact, not by reading the source that was
supposed to produce it.

**Fixing it needs no build and no OTA**, since the template is dashboard
configuration and takes effect immediately for everyone. That also means it can
be fixed after submission, which is exactly the trap: it must be fixed BEFORE
review, because the reviewer sees it.

## D-108

**Guideline 3.1.2 has two surfaces, and we only fixed one** (2026-11-11)

TaxTrail 1.0 (7) was rejected under **3.1.2 Business: Payments -
Subscriptions**, one day after submission. The reason was not the paywall:

    The submission offers auto-renewable subscriptions ... but does not include
    a functional link to the Terms of Use (EULA) in the app metadata that
    appears on the app's App Store product page.

**D-107 was about the in-app offer screen, and it was right about that.** Twelve
paywall revisions put the period beside every price, an auto-renewal
disclosure in the sticky footer, and working Terms and Privacy links on the
screen that sells the subscription. RevenueCat's own audit passed every
compliance row. None of that was wasted and none of it was the problem.

**3.1.2 also governs the App Store product page**, which is metadata and lives
nowhere near the app. A reviewer reading the listing before ever launching the
binary must find a Terms of Use link in the **App Description**, in every
localization, when the standard Apple EULA is used. Ours had none. The
Privacy Policy URL field was filled, which is a different field and does not
satisfy this.

So the rule has two independent surfaces and passing one says nothing about the
other:

| Surface | What it needs | Where it is set |
|---|---|---|
| The in-app offer screen | Title, length, price per period, auto-renewal disclosure, EULA and privacy links | RevenueCat paywall config (D-107) |
| The App Store product page | A functional EULA link in the App Description, per localization | App Store Connect metadata |

**The lesson is the same one D-107 states and is worth stating twice, because
it recurred in a form D-107 did not cover.** A requirement was verified on the
artifact we could see, and satisfied there, while a second artifact the same
rule governs was never checked at all. The in-app paywall was inspected
obsessively, from the JSON and then from device screenshots; the App Store
listing's own compliance was assumed because its text had been reviewed for
accuracy, which is a different question from whether it carries the links Apple
requires.

**The fix is metadata only, no binary.** The description now ends with the
subscription terms in plain language, a Terms of Use link to Apple's standard
EULA, and a privacy policy link. 2188 characters of 4000. The three in-app
purchases and the subscription group were all accepted and read "Ready for
Review"; only the app version was rejected, so resubmission does not disturb
them.

## D-109

**A cash receipt, and three bugs a card receipt can never show** (2026-11-13)

Tyler scanned a Safeway receipt in Aberdeen, Washington and reported that it
"missed the total and tax". It was worse than that. The parser returned:

| Field | Parsed | Receipt |
|---|---|---|
| Total | **$204.00** | $143.85 |
| Tax | none | $2.36 |
| Printed tax rate | **10%** | none printed |

**The receipt was paid in cash. Every Safeway receipt in the corpus was paid by
card.** That one difference explains all of it, and it is why seven Safeway
fixtures never caught any of this.

### 1. Cash tendered read as the total

The column layout strands "**** BALANCE" from its value, so `extractTotal` finds
no labelled candidate and falls back to the largest amount on the receipt. On a
card receipt the largest amount is the Visa line, which equals the balance, so
the fallback is right **by coincidence**. In cash, the largest amount is what the
customer handed over.

Fixed by a proof the receipt prints itself: **CASH minus CHANGE is the
BALANCE**. It runs only when the receipt prints bare "Cash" and "Change" labels,
so no card receipt can reach it. It needs three ADJACENT amounts, searched from
the end, whose balance is at least every amount above it. Without that last
guard a savings block printed after the tender is met first, and "8.00 - 5.00 =
3.00" books a $3.00 bill; the unit test for it was confirmed to fail with the
guard removed.

### 2. A cap that small baskets never reach

`columnTotals` reads at most 25 amounts after the labels. Safeway prints the
totals AFTER both item columns, regular price and then "You Pay", so a
twenty-item basket has forty amounts ahead of its tax. Every Safeway fixture was
a small basket. Strategy 2 now searches past the cap, but only after the capped
search finds nothing, so a receipt that answered before still answers the same.

### 3. A savings percentage read as a tax rate

Safeway ends every receipt with "Total Savings Value" and a percentage. The
printed-rate scan takes the first percentage it meets. At 18% the 12% ceiling
threw it out, by luck. At 10% it did not.

**A receipt already in the corpus had been doing this since July**, reading
"Total Savings Value 5%" as a printed rate. It went unnoticed because its
expectation pinned the total and the tax but not the printed rate.

The existing arithmetic veto cannot catch it, and correctly so: it is one-sided,
keeping a printed rate ABOVE the derived one, because untaxed groceries make the
derived rate understate, and a grocery receipt is exactly where this percentage
lives. So it is decided by the label. A bare percentage belongs to the nearest
line above it that has words, past the amounts between them. Mamaya's "4.712%"
resolves to GET and is kept; Safeway's "10%" resolves to "Total Savings Value".

### 4. A derived rate is not learned any more

Fixing 3 exposed a fourth. With the savings percentage gone, Aberdeen derives
$2.36 / $141.49 = **1.67%**, because Washington does not tax most groceries. The
real rate is near 9.1%. `CaptureScreen` learned whatever rate a receipt ended
with, so fixing the parser alone would have taught Aberdeen 1.67% instead of
10%: **further from the truth than the bug it replaced**.

The classifier's own notes already state why a derived rate is not a rate:
"tax / subtotal can only ever UNDERSTATE the true rate, because non-taxable
items sit inside the subtotal." It is a floor. And a remembered city rate
outranks a later receipt's own derived one, so storing a floor makes it the
answer for every receipt after it.

**Only a printed rate is learned now.** The priority itself is unchanged and
moved into `src/lib/rateSource.js` so it can be tested (D-043). The cost is less
learning, from receipts that print no rate; the alternative was that most US
states, which exempt groceries, would teach every user's city a rate several
points low from their first grocery scan.

### And the reason none of this was caught

`test:score` compares every pinned field and exits non-zero on a mismatch, but it
was **never in CI**. The pins were checked only when someone ran the script by
hand. It gates CI now.

### What this does NOT fix

A rate that is genuinely per-item. Safeway marks taxable lines "T" and the rest
"S"; $2.36 over the $25.96 marked "T" is 9.09%, the real Aberdeen rate. Reading
those flags would recover true rates from grocery receipts, but the letters are
store-specific, and a guess there is a confident wrong rate rather than a
missing one. Recorded here as the obvious next step, not taken.

## D-110

**2.1(b): the reviewer could not buy, and every documented cause is ruled out before anything changes** (2026-11-28)

Rejected 2026-11-27 under Guideline 2.1(b), App Completeness: "The In-App
Purchase products in the app exhibited one or more bugs which create a poor user
experience. Specifically, we were unable to make any purchase." Review device
iPad Air 11-inch (M3), iPadOS 27.2.1, which runs TaxTrail in iPhone
compatibility mode because `supportsTablet` is false. Only the app version was
rejected; the three products and the subscription group read Ready for Review.
The daily watcher found it on 2026-11-28 and disabled itself.

Checked before proposing anything, all of it through APIs:

| Known cause of this rejection | TaxTrail | Verified by |
|---|---|---|
| Paid Apps Agreement not in effect | active since 2026-11-07 | Tyler, App Store Connect |
| Products not fetchable | all three `READY_TO_SUBMIT`, group localized "TaxTrail Pro" | `step: asc-iap`, 2026-11-28 |
| RevenueCat has no App Store Connect API key | configured | RevenueCat API v2, app `appc76b61980d` |
| RevenueCat has no In-App Purchase key | configured (`subscription_key_configured`) | same |
| Offering holds no App Store products | `default` is current: annual, monthly, lifetime, each an App Store product granting `pro` | same |
| App ships the wrong SDK key | `config.ts` holds that app's production key | `public_api_keys` |
| Product IDs differ between the stores | identical | both APIs |

**What has never been tested is a purchase through the paywall that shipped.**
Monthly and annual were bought in sandbox on build 7 on 2026-09-07, through the
v1 template. The v2 paywall (D-107) went live on 2026-11-07 and has been looked
at on a phone, never bought through. Lifetime has never been bought at all. No
iPad has ever run the app.

**So the call is to reproduce before changing code.** Public reports of this
rejection on iPads in compatibility mode, from iPadOS 26.1 to 27, have two kinds
of cause: configuration, all ruled out above, and failures inside StoreKit that
never reached RevenueCat, where no report found a cause. A code change made
without a reproduction is a guess, and a guess that passes the next review
proves nothing about the one after it.

The order:

1. Tyler buys **monthly** through the live paywall on his iPhone, in TestFlight
   build 7. Monthly lapses on its own under accelerated renewal; lifetime would
   not (RUNBOOK).
2. If he has an iPad, the same there, which is the reviewer's case.
3. RevenueCat's Customers view, with sandbox data on, for 2026-11-27: whether
   the reviewer's session loaded the offering and whether any purchase reached
   RevenueCat. The secret key here lacks `customer_information:customers:read`,
   so this is Tyler's to look at, or a key with that permission.
4. Then a code fix if anything reproduces, or a reply to App Review carrying the
   evidence if nothing does.

**Step 1 passed, 2026-11-28.** Tyler bought Monthly through the live v2
paywall on his iPhone in TestFlight build 7 (js r49). Apple confirmed the
purchase, the paywall closed by itself, and Settings switched to "TaxTrail Pro
is active" with Manage subscription and Restore purchases. So the whole chain
works on an iPhone: StoreKit, RevenueCat's validation with the In-App Purchase
key, the `pro` entitlement and the app reading it back. Whatever the reviewer
hit is specific to their setup, which leaves the iPad (Tyler may borrow one)
and RevenueCat's record of the review session.

**Step 3: the purchase never reached RevenueCat** (2026-11-28, from Tyler's
dashboard with sandbox data on). One customer, `$RCAnonymousID:1482bc8f...`,
was first seen 2026-11-27 at 21:54 UTC. Apple's rejection message is stamped
11:55 AM Hawaii time, which is 21:55 UTC, one minute later. Its history holds
exactly two events, both at 21:54: first seen, and last opened the app. No
transaction, no entitlement, USD 0 spent. So the review was one app open, and
whatever failed did so inside StoreKit on the review device before any purchase
reached RevenueCat: either the products did not load or the purchase sheet
failed. That is the same signature as a public report of this rejection on an
iPad Air in compatibility mode on iPadOS 27, September 2026 (hackernoon.com, "A
Dead Link, an Empty Paywall, and Three Rejections Later"), whose RevenueCat
record also showed no purchase, and where no cause was found either.

**The reviewer ran js r34, not r49.** A fresh install launches the binary's
embedded bundle and fetches the channel head for the next launch (D-067), and
the review was a single launch. Build 7 embeds r34. The purchase code is
identical in both (`purchases.ts`, `config.ts` and `FallbackPaywall.tsx` are
unchanged since build 7's commit, and the paywall itself is remote), so this
does not explain the failure. It does mean holding r50 never controlled what
the reviewer sees first, and that **every new App Store user's first session
will run r34**, a parser fifteen revisions old, until build 8 embeds a current
bundle.

**A defect found on the way, whatever the cause turns out to be.** The fallback
purchase path in `purchases.ts` ends `catch { resolve(false); }`, so a failed
purchase there shows nothing at all. It is reached only when RevenueCat's
paywall fails to present, so it may not be what the reviewer hit, but a purchase
button that silently does nothing is exactly the symptom Apple describes. It
gets fixed in the next JS revision either way. **Fixed in r51**: every failed
purchase, restore and empty store now gets a message ending in the store's own
error code (`src/lib/purchaseErrors.js`, unit-tested), so if a reviewer's
purchase fails again, their screenshot names the cause.

**The review notes told the reviewer something false**: "use the sandbox
account provided". None was ever provided, App Review brings its own sandbox
accounts, and the app has no sign-in. Replaced in `docs/APP_STORE_LISTING.md`
with where the paywall opens.

**Step 2 passed, 2026-12-01.** Tyler bought Pro Monthly on a family iPad in
TestFlight build 7, running in iPhone compatibility mode as the reviewer's did,
with no problem at all (reported through the VaultVision session; the iPad's
model and iPadOS version were not recorded). So the failure reproduces on
neither an iPhone nor an iPad, and per step 4 the answer is a reply to App
Review carrying the evidence, with **build 8** as the binary: it embeds current
code where build 7's first launch runs js r34, and since r51 every failed
purchase, restore or empty store shows the store's own error code, so a second
failure would name its cause. The reply is drafted in
`docs/APP_STORE_LISTING.md`.

**Resubmitted through the API, 2026-12-10**, at Tyler's request that the
App Store Connect steps be done for him. New `step: asc-resubmit` attached
build 8, set the review notes from `docs/app-review-notes.txt` (the old notes
plus the reply to this rejection, 2,503 of 4,000 characters), marked the
rejected item resolved, and resubmitted the same submission: version and
submission both WAITING_FOR_REVIEW at 07:53 UTC, all five items in it.

- **The reply lives in the notes** because App Review messages cannot be read
  or answered through the API: Apple documents no endpoint for posting one,
  and fastlane only reads the threads.
- **It never cancels the submission.** The three Pro products are in it for
  the first time, and Apple's forums (thread 844520) show developers whose
  subscriptions could then not be attached to anything. Whether resolving and
  resubmitting works through the API was contested on the forums; here it did,
  each call answering 200 or 204.
- **A read-only plan runs first** unless `confirm_resubmit` is RESUBMIT, and
  the review record's contact details are never printed, since the log is
  public.

The daily watcher (scheduled task `trig_011VZpnEmdcvWkmVzf8JnmCe`) is
re-armed with the new baseline and an approval step that no longer says
"publish r50".

**No SDK upgrade rides in build 8.** Raised on 2026-12-01 and checked against
RevenueCat's own changelogs: `react-native-purchases` 12.0.0 (released
2026-11-30) drops CocoaPods and needs React Native 0.88 and Expo SDK 58, where
the app is on 0.83 and 55. 11.x says Expo apps should stay on 10.x for now, and
its iOS change only reports a failed offerings load as `NETWORK_ERROR` instead
of "product not available", which renames a failure rather than preventing it.
The iOS SDK's `confirmInScene` purchase parameter (5.86.0) is opt-in, and
nothing shows the React Native SDK passing it on its own. With no
reproduction, an upgrade would be the guess this entry rules out, and a major
version swapped in days before a review is a risk of its own. The app stays on
10.6.0.

**APPROVED 2026-12-11.** The watcher's run that morning read version 1.0 as
`PENDING_DEVELOPER_RELEASE` and submission `27869d0f` as COMPLETE with all
five items APPROVED, the three Pro products included: about 34 hours after the
resubmission, against 15 days in the queue the first time. Tyler was pinged by
push and Slack, and the watcher turned itself off. Release stays MANUAL; the
reply in the review notes, with no change to the purchase code, was enough.

**RELEASED 2026-12-11.** Tyler pressed Release after the pre-launch review
(D-122) and the js r61 publish; the API reads version 1.0 as
READY_FOR_DISTRIBUTION.

## D-111

**Settings: controls and warnings stay in view, explanations fold away** (2026-11-28)

Tyler, 2026-11-07: the Settings screen was "cluttered and not well organized",
and he asked for each section's text and details to be collapsible. It was held
until App Review finished, so the binary under review would not change
mid-flight. The 2.1(b) rejection (D-110) means a build 8 is coming anyway, so it
rides in that.

**The rule for what folds.** A card shows its title, its controls, and anything
that changes or warns. Only the explanation behind them goes under "Details",
closed by default. Three things are deliberately NOT folded:

- **The backup count** ("2 receipts here, and no archive made yet"). It is the
  one line in that card that changes, and the reason the card exists (D-097).
- **Why the Face ID lock is unavailable**, when it is. That sentence explains a
  control that does nothing; folding it would leave a dead checkbox unexplained.
  When the lock IS available, its explanation folds like the rest.
- **The Danger zone warning.** It is the sentence that has to be read before the
  button is pressed, not after.

**The order** runs from the account to the one destructive control:
Subscription, Keeping your receipts, Privacy, Appearance, What TaxTrail
remembers, Help and about, Developer (hidden), Danger zone. Privacy moved up
past Appearance because it protects the data the card above it describes, and
the tax-rate memory moved down because it is a repair tool, not a setting
anyone visits on purpose.

**One sentence was dropped rather than folded.** The Appearance note said
"System follows your phone's Light or Dark setting", which the System button
already says; it now appears only on a binary older than build 7, where System
cannot follow the phone yet and the sentence carries information. Nothing else
was removed: every other paragraph is still there, one tap away.

**`Section` is a module-level component, not one declared inside the screen.** A
component declared in a render function is a new type on every render, so React
remounts it, and an open card would snap shut whenever anything else on the
screen re-rendered, such as a row's busy spinner.

Not verified on a device yet: no simulator runs here. It is JS only, so Tyler
sees it as soon as r51 reaches his phone, and anything he wants changed is an
OTA, not a build.

## D-112

**A receipt's tax rate can be corrected before it is saved, and the
correction fixes that city** (2026-11-28)

Tyler had two open questions from D-105. He answered one and asked about the
other.

### The 12% gates stay where they are

He did not remember whether lowering them was needed for the Costco case (a
4.712% receipt read as "12% printed on receipt"). It is not, and it would be
wrong: **a few US towns now charge more than 12% combined.** Numeral gives
Gillham, Arkansas at 12.625%, and Kintsugi reports Calera, Alabama at 13% from
October 2026 (a vendor ZIP-code figure, not checked against Alabama's own
tables). Tax Foundation's 2026 figures are state averages and top out at
Louisiana's 10.13%, so they do not settle the maximum either way.

So the premise this project has carried since r40, that the US combined
ceiling is about 11.5%, is **stale**, and the existing 12% printed-rate gate
already refuses those towns' real printed rates. That is left alone on purpose:
it affects a handful of ZIP codes, the gate exists to stop percentages that are
not tax rates at all (tips, gratuities, savings), and the override below is the
remedy for anyone it catches. Recorded so the next person does not lower it on
the old premise.

### The override

**Where:** the review screen, before Save. The "Tax rate: 12% (remembered for
this city)" line ends in **Change**, and the whole line is the target. A field
takes the rate as a percent, because that is how a receipt prints it, with a %
sign and a Use button beside it.

**Not on saved receipts, deliberately.** After saving, the rate is stored but
shown nowhere and used for nothing a user sees: it drives the "+ tax" split
arithmetic, which happens at capture, and it goes into the JSON backup. The city
is not stored on a receipt at all, so editing a saved one could not fix the
city either. The review screen is where the rate is visible, where it is used,
and where the city is known.

**Reversed the next day (r53).** The first thing Tyler did with r52 was open a
saved receipt and look for the rate there. The reasoning above was about where
the rate is *used*; he was looking where receipts are *kept*. And the city
argument was wrong: the OCR text is stored, and `parseReceipt` reads the city
back out of it. So the line and its editor are one component now
(`TaxRateLine`), on both screens. On a saved receipt the source reads "as
saved" until the user changes it, and a changed rate teaches the city on Save
exactly as after a scan.

**What a typed rate does:** it is used for this receipt and, on Save, replaces
the city's remembered rate (`rateSource` ENTERED, learned like a printed rate).
That is the targeted fix Settings' "Forget learned sales-tax rates" never was:
Tyler said forgetting every city to fix one felt like nuking data he wanted to
keep. The screen says what will happen before Save, by name: "remembered for
Honolulu from now on", or why not.

**What it refuses**, each with an example, because each would be stored:

| Typed | Read as | Why refused |
|---|---|---|
| `0.04712` | 0.04712% | a fraction typed as a percent; under 0.25% is refused |
| `4712` | 4712% | a missing decimal point; over 20% is refused |
| `4.7.1`, `abc` | | not a number |

Zero is allowed and means no sales tax; it is never remembered. A decimal comma
is read as a point. An empty field closes the editor.

**Above 12% from a person is used but not remembered.** The ceiling for typing
is 20%, so a resident of Gillham can record their real rate, but
`taxMemLearn`'s gate (`MAX_LEARNABLE_RATE`, now exported so the screen reads the
same number) still refuses it for the city, and the note says so. D-105's rule,
that the write gate is never looser than the read gate, holds.

**A known edge, not fixed:** a split added with "+ tax" before the rate is
corrected keeps the tax it was computed with. The rate line sits above the
split controls, so the natural order is right; recomputing existing splits
behind the user's back would be the worse surprise.

Unit-tested: parsing, formatting, the note's three cases, that an ENTERED rate
is learned and a typed zero is not, and that the screen and the write gate read
one ceiling (469 pass). Not seen on a device yet.

## D-113

**Ledger, with native switches: the redesign's direction, and its first two
screens** (2026-11-29)

Tyler picked direction A, "Ledger", from the three on the design canvas
(`docs/DESIGN_REVIEW_2026-11.md`), with one change: "native style toggles".
So the switches are the iOS system `Switch`, the one control everybody already
reads correctly, and everything else is the ledger: numbered sections under a
double rule, rows divided by hairlines, figures in a monospaced face so a
column of amounts lines up, and no box drawn inside another box.

**First two screens, in r54:** Settings and the saved receipt's editor, the
two he was looking at. The building blocks are `src/components/Ledger.tsx`
(section, row, field, switch row, segmented control, footnote), so Capture,
Summary and the receipt list can follow without each inventing its own.

**Settings, reorganised** as drawn: Plan, Your receipts, Lock, Appearance,
Sales tax rates, Help, then Delete all receipts, unnumbered and ruled in red.
What changed in substance, not just looks:

- **Make an archive** is in Settings now, beside "Last archive". The screen
  used to report the backup state and send the user to Summary to act on it.
  It always archives the whole library, the only kind recorded as a backup.
- "Last archive" shows the date; "Added since then" appears only when receipts
  arrived after it. The count line replaces the sentence that said the same.
- The learned tax rates show how many cities, and the footnote says one city
  is fixed from any of its receipts (D-112), so "forget them all" reads as the
  blunt tool it is.
- The four backup paragraphs sit behind "How backups work". Footnotes are one
  line. The repeated "100% on-device" line under the version stamp is gone.

**The receipt editor:** Close and Save in one pinned bar at the top; Delete is
the last line of the form, ruled in red, no longer beside Save in the footer.
The merchant is the page heading, edited in place, so the name no longer
appears twice. The photo is a small framed thumbnail beside it that still opens
full screen. Date, total and sales tax are ledger lines with right-aligned
figures; the tax rate is a line with its source underneath; Refund is a switch
with a plain-words subtitle. A refund prints as "-$28.88", never "$-28.88".

**Why the ground did not change yet.** The canvas drew the ledger on a warm
off-white. The app's light background stays its cool grey for now, because the
contrast check (correctly) requires a white card to stand out from the page,
and the screens not yet redone are still made of cards. When the last card is
gone the page colour moves, and that check retires with them.

Not seen on a device: no simulator here. **Reviewed by a separate agent
against the old screens before merging, and it found two real bugs**, both
fixed in the same revision:

- **A typed date could be lost on Save.** `DateInput` reports only on blur, by
  design, so the warning does not flash per keystroke. The old Save sat in a
  footer the keyboard covered, so reaching it meant dismissing the keyboard,
  which blurred the field first. The new Save is in the top bar, reachable
  with the keyboard up, and on iOS tapping a control outside the scroll view
  does not blur the field. Save now reads the date as typed (`onDraft`), and a
  tax rate typed but not confirmed with Use is applied, or refused with its
  reason, before anything is written. The old comment that said "Tapping Save
  does blur the input first" was true only because of where Save happened to
  be, which is the kind of thing a layout change breaks silently.
- **VoiceOver could not reach the switches.** A non-pressable row was one
  accessibility element, which swallowed the Switch inside it. Switch rows no
  longer group.

Also from the review: Manage subscription is a visible row again rather than
only an accessibility label, every row disables while another action runs, the
splits have a heading, and "How backups work" is a full-size target.

---

## D-114

**Apple Vision runs in CI after all, and accuracy is measured as silent
errors** (2026-11-30)

Tyler asked for a way to make receipt entry really accurate, given that his
own receipts are one drop of an ocean of formats. The full analysis, with
every number and how to rerun it, is `docs/PARSER_ACCURACY_2026-11.md`.

**D-041's objection to image data no longer holds.** It said Apple Vision is
"not runnable from a CI or agent session", so any image would be OCR'd by a
different engine. Standard macOS runners are free on public repositories, and
`.github/workflows/ocr-bench.yml` now runs `VNRecognizeTextRequest` on one,
at revision 3 with the same defaults the app uses. It reproduces the phone's
signature defect exactly: all the labels, then all the prices. What is not yet
proven is that the runner reads exactly as an iPhone does; it is a virtual Mac.
A parity test settles that, with one receipt that carries nothing personal.
D-041's other objection stands: real photos of other people's receipts carry
names and card digits, so only drawn receipts and CC0 data go in this repo.

**The weak link is what the app keeps from Vision, not Vision.** The wrapper
keeps each fragment's words and discards its position. Rebuilding lines from
positions paired 120 of 120 label and price rows over 12 drawn images, and
took the parser from 44 to 48 of 48 fields. Two methods failed first and are
recorded in the analysis: Vision's corner points report level up to about 1°,
and "the angle that makes fewest lines" finds a one-line-off angle as readily
as the right one. The receipt's own margins work.

**The metric is silent errors**: wrong money saved without a question. A
self-check that reads only the text and the parser's answer would have flagged
all 50 money mistakes in every parser version shipped, over today's corpus,
and let none through. It was written looking at those same receipts, so that
is optimistic until the bench feeds it unseen ones. It also asks about 16 of
40 receipts that are right, nearly all column-split, which is why it should be
a quiet line on the receipt rather than an alert, and why positions matter.

**Ruled out by measurement:** `RecognizeDocumentsRequest` found no table on any
receipt; turning language correction off made reading worse; Vision's
runner-up readings carry little. **Found:** a cash sale in a column layout
records the cash tendered as its total ($60.00 for $55.87), the D-109 family
in a new layout.

**Proposed, in order, nothing built into the app yet:** the self-check (OTA),
a positions module of our own shipped switched off in a build, a larger bench,
per-store learning from corrections, and Apple's on-device model as a referee
that may only choose among printed figures. Whether the positions module rides
in build 8 is Tyler's call; the recommendation is yes if it is ready and
preflighted when the iPad test passes, and never to hold build 8 for it.

---

## D-115

**The self-check only ever warns. Two reviews showed why** (2026-11-30)

Tyler approved all five steps of D-114. The first ships as js r55: under a
receipt's amounts, on the review screen and on a saved receipt, one line
appears **when the receipt contradicts a figure or one is missing**: "Check
this:" with the figure and why. Recomputed from the figures on screen, so
correcting the total clears it. `mobile/src/lib/selfCheck.js`.

**It never says a receipt "adds up", and that is the decision.** The plan said
it would. Two independent reviews (D-094's practice) broke that claim:

- **The first, in five ways.** On a cash sale the change always equals the gap
  between the cash handed over and subtotal plus tax, so "a printed tip makes
  up the difference" vouched for the very $60.00-for-$55.87 bug r55 fixes in
  the parser. Also debit cash back, a figure printed on two copies of a slip, a
  rate times the subtotal, and the Refund switch never questioned.
- **The second, in fourteen**, after all five were fixed: a pre-tip total
  under any of a dozen ways registers word a tip, an auto-gratuity plus a tip,
  refunds printed with CR or parentheses, a dozen ways of wording a tax line,
  a thousands separator OCR broke apart ($1,087.50 read as $87.50), a coupon
  after the total, exact cash, a tip read as tax under the ceiling.

Each round found the next. A wrong figure can look consistent in more ways
than rules written against forty receipts can foresee, and **an app that
vouches for a wrong number on a tax record does more harm than one that says
nothing.** A missed warning leaves the user exactly where the app was before
this line existed. So only warnings reach the screen. The positive tiers stay
in `selfCheck.js`, where the OCR bench can measure them on receipts they were
never written against, and come back only if those numbers earn it.

**Every case both reviews built is a test** in `__tests__/selfcheck.test.js`,
asserting what the user would see: a warning on the wrong figure, none on the
right one. The suite also tries 11,680 wrong totals over the corpus (every
printed amount, a flipped sign, six remembered rates, eight footers).

**The measurement**, every parser version ever shipped over the 40 real
receipts, 360 parses:

| | Warned | Not warned |
|---|---|---|
| Wrong total (22) | **21** | 1 |
| Wrong tax only (28) | **19** | 9 |
| Correct (310) | 9 | 301 |

The 9 are one slip that prints no total at all, once per version: on real
receipts a correct one was never warned about. Most of the 9 unwarned tax
mistakes are Safeway, which prints no subtotal, so a dropped tax there has
nothing on the receipt to contradict it.

**Rules worth knowing before changing any of it:**

- A rate the app remembers can never raise a warning: rates it DERIVED before
  r50 (D-109) are still in some phones' memory. Only a rate the receipt prints
  can, and only one-sidedly (a tax ABOVE the printed rate on the whole bill),
  because part of a bill can be untaxed.
- The tax ceiling is 15.5%: Chicago with soda and bag taxes reaches 14%, a tip
  read as tax is 15% to 22%. Lodging wording lifts it only on the tax line
  itself, not a resort's name in a restaurant's header.
- The sign is a figure: a negative on a payment or tender line is money moving,
  not a credit, and an exchange's return line is one item.

**The same caution applies to step 2.** `readings.js` lets a newer reading
replace the parser's only when the receipt contradicts the parser's figure and
not the newer one, never because the newer one "adds up".

**Found on the way, not fixed here:** the AutoZone refunds lose their sales tax
(ROADMAP).

---

## D-117

**A store's memory offers its line only where the receipt disputes the parser**
(2026-11-30)

Step 4 of D-114, wired into the scan and edit screens as js r57.
`storeMemory.js` was built and tested with r55; this decides how the app
uses it.

**Offer, never impose.** On a fresh scan, the line a store's memory points at
replaces the parser's total only through `readings.pick`: when the receipt
contradicts the parser's figure ("check this") and does not contradict the
remembered line's. A total the receipt merely cannot confirm stays, even a
wrong one, which is D-115's rule: the self-check does not dispute a total
above subtotal plus tax, because a tip or a fee can explain one, so neither
does the memory. A refund is never touched, and is never learned from.

**Learn only what the receipt vouches for.** A save teaches the store only
when the user changed the total and the new one adds up, or clears a
contradiction the old one raised. Saving the business share of a bill is a
deliberate edit that does not add up, so it is never learned. The same rule
applies to a total corrected later on a saved receipt, compared with the total
as it was saved before.

**Said on screen.** A total offered from memory carries a line under the
amounts saying so, as a remembered merchant name already does. An unexplained
figure on a tax record is the thing to avoid.

**Stored: the store fingerprint and the kind of line, nothing else.** No
figure, no photo, on the phone only (AsyncStorage `rs.storeMemory.v1`), so
the privacy label does not change.

**Review 4 broke the first cut, five ways.** An independent review found:
- **A misread remembered line could replace a proved total.** When two
  printed figures disagree, the larger is never contradicted (a tip could
  explain it), so "not check" is no evidence for the remembered figure. Costco
  September with its AMOUNT line read as $133.23 lost its right $132.23, which
  subtotal plus tax proves. Now a parser total the receipt proves gives way
  only to a remembered figure that is proved too.
- **The business share was learned when the tax field was emptied.** The old
  total was then disputed about its TAX, and the share "cleared" it. Now a
  dispute that is not about the total, with the tax left blank, teaches
  nothing.
- **A dispute about the tax alone let the memory replace a right total.** Now
  it does not.
- **Two stores in one ZIP code shared a memory** (D-118).
- **A label printed twice** (TOTAL before the tip, TOTAL after) was learned
  from the second line and recalled from the first. Now a label is learned
  only if recall reads that line.

One more rule came out of measuring the leftovers: unless it adds up, the
remembered figure must be **printed on two lines at least**. A one-digit
misread of the remembered line is printed once, and on a receipt where the
parser was also wrong it swapped one wrong total for another and removed the
warning: 12 times in 3,041 simulated misreads, now none, for 12 of 50 fixes.
Demanding that it add up outright would have cost 385 of the corpus fixes.

**Measured** over every pair of real receipts in the corpus that the store
fingerprint links (101 once D-118 stopped linking different stores), learning
from one's true total and offering on the other, with every other printed
amount standing in for a misread total: it never changed a right total, fixed
637 misread totals, filled all 92 missing totals correctly, and never turned a
wrong total into another wrong one. And over 3,041 one-digit misreads of the
receipts' own text: it fixed 38, and never replaced a right total, filled a
missing one wrongly, or swapped one wrong total for another. Before review 4
those were 8, 0 and 12. `accuracy.test.js` holds all of it, and every one of
those tests fails on the first cut.

**Not done:** the tax and subtotal are not learned, only the total; a wrong
memory is replaced by the next vouched-for correction, and there is no
"forget" in Settings yet, as there is none for merchant names.

## D-134

**Reels go out from a queue through Meta's API, one a day, dry run until
Tyler approves each post** (2026-12-23)

The TaxTrail channel asked for an automated Instagram and Facebook Reels
poster. Tyler's attached reply ("Yes, build it") carried no link to the
question it answered, so this rests on his own 2026-12-22 ask to "setup social
media", and nothing in it can publish without his yes on each post.

**How it works.** `.github/workflows/social.yml` runs daily at 17:23 UTC and
on demand. `tools/social/post_reels.py` reads `social/queue.json` and posts the
day's entry as an Instagram Reel (container with `media_type=REELS`, polled
once a minute for up to five minutes as Meta recommends, then `media_publish`)
and as a Facebook Page Reel (`video_reels` start, upload from the hosted URL
with a `file_url` header on rupload.facebook.com, finish as PUBLISHED). It
publishes only when the queue's `live` switch is true, the post is `approved`,
nothing went out in the last 20 hours, and Instagram's
`content_publishing_limit` has room. Meta allows 100 Instagram API posts and
30 Page Reels per 24 hours; one a day is far under both. Every other run is a
dry run that only reads.

**Why the Facebook Login path.** One long-lived Page access token covers both
(`instagram_basic`, `instagram_content_publish`, `pages_show_list`,
`pages_read_engagement`, `pages_manage_posts`), and Meta says such a token has
no expiration date. The app stays in development mode: it acts only for
people with a role on it, which is Tyler, on accounts he owns, so it needs no
App Review. Tyler pastes the token into repository secret `META_PAGE_TOKEN`
himself; it never passes through chat or a log.

**Videos** are served from `https://taxtrail.app/media/reels/` (in
`site/media/reels/`), because Meta fetches them from a public URL. `/media/*`
carries `X-Robots-Tag: noindex`, and the site's robots.txt blocks no crawler.

**Not chosen:** TikTok's API keeps posts private until TikTok audits the app,
so TikTok stays manual. Meta Business Suite's own scheduler does the same job
with no developer app or token, scheduled from a phone; the API route is worth
it only if posts should go out without Tyler opening an app.

**Would change it:** Meta revoking the token (a password change can), or
Tyler preferring Business Suite's scheduler.

## D-133

**Read with positions is on for everyone from build 9** (2026-12-23)

Tyler ran the phone test on build 8 with js r62 and the switch on: a Costco
and a Safeway receipt, both totals right, no slowdown he could notice on an
iPhone 14. The Safeway tax rate was off by a few thousandths and he corrected
it; totals were unaffected. With no printed rate, the app works the rate out
from tax over subtotal, and a tax rounded to the cent cannot give a rate to
three decimals, so that is arithmetic rather than a misread. His correction
also teaches the city's rate (D-112), so the next receipt there shows it
exactly. The diagnostics export would confirm which reading each scan kept.

D-124 listed four conditions for turning it on for everyone. The phone test
passed; the native queue for `recognize()` has been in `ReceiptOcrModule.swift`
since #172 and `ios-compile.yml` compiles it green; and two are settled here:

- **Raw text for everyone.** When the rebuilt lines win, the raw Vision text
  is stored with them (`reading.otherText`), so a user's diagnostics can still
  become a corpus receipt. Under 2.3 KB on every real receipt.
- **Fragments stay developer-only.** At 3 to 15 KB a receipt they would sit in
  memory with every receipt loaded and in every archive, for a corpus use only
  a developer has.

`READ_WITH_POSITIONS_DEFAULT` is true, so build 9 embeds it on. Because builds
8 and 9 share one update stream (D-129), the next update after build 9 turns
it on for build 8 phones too; build 8 has the module, which is what the test
ran on.

The "on-device AI: this device cannot run it" line in developer options is the
other module, Apple's Foundation Models referee (D-114), which nothing calls
yet. It needs an Apple Intelligence iPhone (15 Pro or later) on iOS 26 with
Apple Intelligence on, and it has no part in reading positions.

**Would change it:** diagnostics showing the rebuilt lines chosen where they
read worse, or scans taking noticeably longer on an older phone.

## D-132

**Site v2 went live before the label rows, worded to be true either way;
the promo text and featuring nomination go out through the API** (2026-12-23)

Tyler approved "go ahead on everything" on 2026-12-23: the live site, the
season's promotional text and the featuring nomination. The rule from D-131
was that the site waits for the two new label rows, and on 2026-12-23 the
public product page still showed Purchases only. Rather than keep a page that
says "Coming to the App Store", the site's privacy row says "Data Not Linked
to You" without listing rows, and its policy describes the update check "in
App Store privacy terms". Both are true before and after Tyler publishes the
rows, so the site no longer depends on that click. The 1.0.1 description
still names the rows and still waits for them.

The promotional text and the nomination need no click in App Store Connect:
`step: asc-version` sets the first (PROMO, from `store/promotional_text.txt`)
and sends the second (NOMINATE, `POST /v1/nominations`, in Apple's OpenAPI
spec 4.6.1). The App Privacy answers have no endpoint in that spec, so they
stay Tyler's, or Claude Duet's in its own browser with him signing in.

The nomination drops the bench figures for Read with positions (D-124), which
is still off by default pending Tyler's phone test; it can be edited later.
Its dates (2027-01-19 to 04-15) assume 1.0.1 is live by January 19.

## D-131

**The privacy label declares Expo's update check: Device ID and Crash Data,
not linked** (2026-12-22)

Every update check sends Expo a random per-install ID in the `EAS-Client-ID`
header (expo-updates `FileDownloader.swift`), and Expo stores it with the IP
address on each request record. After a failed launch the next request also
carries the failed update IDs and the error text. Expo's own guidance (its
"store privacy declarations" page, updated 2026-12-04) is to declare
**Identifiers, Device ID** (App Functionality, Analytics) and **Diagnostics,
Crash Data** (App Functionality), neither linked to the user nor used for
tracking. The label had listed Purchases only since 2026-11-06 (D-022).

Tyler said yes on 2026-12-22. Apple publishes no API for App Privacy answers,
so he makes the edit in App Store Connect; the clicks are in his brief. The
label keeps its "Data Not Linked to You" heading. The 1.0.1 description, the
new site and its privacy policy, README and CLAUDE.md say so now; the 1.0.1
description must not go up before the label does.

**Would change it:** dropping EAS Update for a self-hosted update server, or
Expo changing what it stores.

## D-130

**Business figures read in CI are encrypted in the log** (2026-12-22)

The repository is public, so its Actions logs are public too. Downloads,
proceeds, trials and revenue are Tyler's private figures and must never be
printed there. The read-only checks (`asc-reports-check` in `eas.yml`,
`metrics-check` in `revenuecat.yml`) therefore print only which reads each key
is allowed, and seal any figures with a public key passed as `result_pubkey`:
AES-GCM for the data, its key wrapped with RSA-OAEP. The matching private key
lives only in the session that dispatched the run (its scratchpad), which
decrypts the `SEALED-BEGIN` block and writes the figures to Tyler's private
brief. With no `result_pubkey`, no figures are printed at all.

Both checks are GET-only. In particular the App Analytics report request is
never created by the check: that is a write to the account, and it waits for
Tyler's yes.

**Would change it:** the repository going private, or a reporting service
Tyler signs into himself.

## D-129

**Build 9 shares build 8's update stream, so the version stamp reads the
binary** (2026-12-22)

Build 9 ships as version 1.0.1. Under the `appVersion` runtime policy that would
give it runtime "1.0.1", and every update published after it would stop
reaching build 8 phones until their owners updated from the App Store. Build 9
instead pins the string "1.0.0", the runtime builds 3 to 8 already have, so one
publish reaches both. `check-ota-safety.js` keeps that safe: no update may
import a native module a live binary lacks. Change the string only when a build
adds native code older binaries' JS cannot run without.

**The catch, and the fix.** `APP_VERSION` and `APP_BUILD` are JavaScript
constants, so an update prepared for build 9 would tell a build 8 phone it was
build 9: the misdirection that cost four days in D-070. The stamp now reads the
running binary's own `CFBundleVersion` from the `ExponentConstants` native
module (expo-constants, in every build; expo-modules-core exposes it as
`platform.ios.buildNumber`), looks up that build's marketing version, and falls
back to the constants only if it cannot read it. Merged now: on build 8 it
reads "build 8", as before.

**Build 9's native settings, held until Tyler approves the build** (a local
commit; redo from this list if it is lost):

- `app.json`: `version` 1.0.1, `ios.buildNumber` "9", `runtimeVersion` "1.0.0"
  (a string, replacing the `appVersion` policy), and
  `updates.fallbackToCacheTimeout` 5000.
- `version.ts`: `APP_VERSION` '1.0.1', `APP_BUILD` 9, and `9: '1.0.1'` in
  `VERSION_OF_BUILD`.
- Checked by prebuild: Expo.plist carries `EXUpdatesLaunchWaitMs` 5000 and
  `EXUpdatesRuntimeVersion` 1.0.0; Info.plist 1.0.1 (9); no entitlements.
- `test:publishable` then refuses every publish until build 9 is in
  `LIVE_BUILDS`, as designed.

The launch wait: expo-updates holds the launch screen until a newer update
finishes downloading, fails, or 5 seconds pass (`AppLoaderTask.swift`). With
nothing newer, the check returns at once. So a fresh install's first screen is
the newest code whenever the network allows, which is the fix for "first
impression, then it changes" that Tyler asked about on 2026-12-11.

## D-128

**A gentler rating prompt, and a way to tell a friend** (2026-12-22)

Tyler asked for growth at no cost, with the app live since 2026-12-11 and no
ratings yet: "a gentle rating prompt after a few successful scans", and a way
to share that needs no server, no tracking and no referral code. Both ride in
build 9 (1.0.1).

**What the audit found in the prompt D-043 left.** It did fire only after a
save, and D-043's two fixes held (a lifetime count, a flag written before
asking). Against the ask and Apple's guidance it still fell short five ways:

1. **It asked on top of the confirmation.** The request ran as the "Saved"
   alert appeared, so two dialogs stacked; after a refund, on top of "Is this
   a return against ...?", a question waiting for an answer.
2. **It did not care whether the scan went well.** The third save qualified
   even if its "Check this" line had shown (D-115) or the user had just retyped
   the total. Right after a misread is the worst moment to ask.
3. **It could ask in the first session.** Three receipts in the first sitting
   was enough. Apple: not "on first launch or during onboarding".
4. **Once, ever.** A user who tapped Not Now, or whose prompt iOS suppressed,
   was never asked again, not even on a new version. Apple's own sample asks
   once per version.
5. Smaller: `requestReview()` was not awaited, so its one throw (no foreground
   window) escaped the `try`; and the gate was `hasAction()`, which would say
   yes in TestFlight, where the prompt does nothing, the moment app.json gained
   a store URL. It has none today.

**The rule now** (`src/lib/growth.js`, pure, 58 tests in
`__tests__/growth.test.js`). All of these must hold:

- **Three clean saves in a row.** A save is a misread if "Check this" showed
  at any point, if the total was corrected, or if two or more of merchant,
  date, total, sales tax and category were. Corrections are measured against
  what the form first showed, through `edited.js`. One tidied name or one
  re-picked category is a preference, not a misread. A misread resets the run.
- **Not within a day of the first saved receipt.** Read from the oldest
  receipt's `createdAt`, so there is no new state to migrate. No session lasts
  a day, so this is "never in the first session" without defining a session.
- **Once per app version,** the running binary's marketing version
  (`runningVersion()` in version.ts). Not `APP_VERSION`: from build 9 an update
  prepared for 1.0.1 also runs on 1.0.0 phones (D-129).
- **At least 122 days after the last ask,** which is 365 / 3 rounded up. Our
  asks can then never exceed what iOS will show in a year, so none is spent on
  a dialog iOS suppresses. A three-year test, with a clean save every day and a
  new version every week, asks at most three times in any 365 days.

**When it is requested.** Never with the "Saved" alert. Closing it starts a
two-second quiet period, as Apple's sample waits on its completion screen, and
the prompt is requested at the end only if no scan has started, no receipt is
on the form and the app is in front. Leaving the tab cancels it, and nothing is
recorded. Never after a refund. Apple says never to call it "in response to a
button tap", because the prompt may not appear; closing a confirmation is not
a request for anything, and the pause keeps the two apart.

**Kept from D-043:** the ask is recorded before it is requested, so a throw or
a silent decline never becomes asking on every save. Now gated on
`isAvailableAsync()`, so TestFlight never spends it. A phone that answered
1.0.0's prompt is read as asked on 1.0.0 the first time 1.0.1 runs, so it waits
the full 122 days. `ASK_REVIEW_AFTER_SCANS` is gone from config.ts and the old
`shouldAskForReview` from gates.js.

**No pre-prompt.** Nothing asks "Do you like TaxTrail?" first and sends only
the happy ones on: Guideline 5.6.1 disallows custom review prompts, and gating
who sees Apple's is manipulation of the kind the guidelines expel developers
for.

**Settings, 07 Pass it on** (Developer is 08 now):

- **Tell a friend about TaxTrail** opens the iOS share sheet (React Native's
  own `Share`) with one line and the App Store link.
- **Rate TaxTrail on the App Store** opens Apple's write-review deep link,
  which Apple documents as the way to offer a rating from a settings screen. It
  counts as that version's ask, so nobody is prompted after rating on their
  own.

**After an export, once ever.** After the first CSV, Excel, TXF or QuickBooks
export that finished, one quiet line under the exports: "Know someone who does
their own taxes? Tell them about TaxTrail", with a cross to close it. Not a
dialog, and not after an archive, which is a backup. It is recorded as offered
the moment it appears, and sharing from Settings counts as offered too.

**Privacy.** The link is the plain product page, with no query string: no
referral code, no `pt` or `ct` campaign token. The app does not read what the
share sheet did, and stores only "offered". No new native module:
expo-store-review is in every live binary, and `Share` and `Linking` are React
Native core (`test:ota` passes).

**Apple's rules, read 2026-12-22:**

- `requestReview(in:)`: "a maximum of three times within a 365-day period" for
  a person who has not rated; "don't call ... in response to a button tap or
  other user action"; a persistent link with `action=write-review` "in your
  app's settings" is allowed.
  <https://developer.apple.com/documentation/storekit/skstorereviewcontroller/requestreview(in:)>
- Requesting App Store reviews (Apple's sample): once per app version, after
  the task is completed several times, after a pause of a few seconds; "Avoid
  requesting a review as the result of a user action."
  <https://developer.apple.com/documentation/storekit/requesting-app-store-reviews>
- HIG, Ratings and reviews: ask after "demonstrated engagement", not "on first
  launch or during onboarding", at "natural breaks", and "at least a week or
  two between requests, prompting again after people demonstrate additional
  engagement".
  <https://developer.apple.com/design/human-interface-guidelines/ratings-and-reviews>
- App Review Guideline 5.6.1: "Use the provided API to prompt users to review
  your app ... we will disallow custom review prompts."
  <https://developer.apple.com/app-store/review/guidelines/>

**What would change it.** The app cannot see how often the prompt fires, by
design. If installs grow through the season and ratings stay near zero, lower
the run from three to two first. The misread and first-session rules stay.

**Shipping.** Inside build 9's embedded bundle. Because builds 8 and 9 share
one update stream (D-129), the first update published after build 9 brings it
to 1.0.0 phones too, which is safe: nothing here needs a module build 8 lacks.

## D-127

**The new taxtrail.app waits in `site-next/` and goes out as a preview first;
the email capture is a `mailto:`** (2026-12-22)

Asked for a better landing page on a preview URL only, with the live site left
alone, for $0 and nothing that needs a new account.

**What exists, checked on 2026-12-22** (the `verify` step, run 50961749250,
plus direct fetches):

- **Domain and DNS.** `taxtrail.app` on Cloudflare Registrar. A proxied CNAME
  at the apex to `taxtrail-arf.pages.dev` (flattened to Cloudflare addresses),
  three Email Routing MX records, SPF and DKIM. No `www` record. The token is
  account-owned and can read DNS, Email Routing and Pages.
- **Hosting.** Pages project `taxtrail`, Direct Upload of `site/` from the
  `pages` step, production branch `main` (D-029, D-031, D-033). The last
  Cloudflare run of any kind before today was 2026-08-12, so `site/` has not
  been deployed since.
- **The pages say:** a dark, card-style home page under "Coming to the App
  Store", eleven days after launch; a privacy policy dated 7 August 2026 that
  still lists a Location permission build 7 removed (D-085); a support page
  that sends people to "Summary, Export, Parser diagnostics", an export that
  moved behind developer options when Report a scanning problem replaced it,
  and asks for "the Apple ID email", which Apple never gives a developer. The
  live HTML matches `site/` except for Cloudflare's email obfuscation. axe-core
  finds five serious colour-contrast failures on the home page (indigo links
  on navy) and no landmarks.
- **`taxtrail.pages.dev` is somebody else's**: "TaxTrail, guided, step-by-step
  self-filing for Canadians", in development. Under CLAUDE.md's naming rule a
  taken name is a competitive-research trigger: a search finds nothing indexed
  for it, and it is Canadian personal filing, not US receipts, so it is a name
  collision to know about rather than a competitor. The practical consequence
  is the preview URL: never `preview.taxtrail.pages.dev`.

**Why `site-next/`, not `site/`.** The `pages` step deploys `site/` from
whatever ref it runs on. Building in `site/` would mean the next production
deploy for any reason ships the new page unapproved. `site-next/` can merge to
`main` and wait; going live is one PR (`git rm -rq site && git mv site-next
site`) and one `pages` run, after Tyler says yes. RUNBOOK, "Preview the
website".

**The preview step.** `step: preview` in `cloudflare.yml` deploys `site-next/`
with `wrangler@4.172.1 pages deploy --branch preview`. It never creates the
project, attaches a domain or writes DNS. It refuses if `preview` were the
production branch, and fails if the production deployment id moves. Cloudflare
documents that preview deployments carry `X-Robots-Tag: noindex` and are
public by default, and that the branch alias is `<branch>.<project>.pages.dev`.
**Preview URL: `https://preview.taxtrail-arf.pages.dev`**, to be confirmed by
the first run's log; this session may not push, so it wrote and dry-ran the
step (stubbed network: the normal path, the production-branch refusal and the
moved-deployment failure) and actionlint and shellcheck pass, but it did not
dispatch it. `status` now also prints the project's subdomain, production
branch and deployment, and probes Workers KV.

**The page.** Ledger, the app's own look (D-113, D-119): numbered sections
over a double rule, hairline rows, figures in a monospaced face, no cards, on
the app's tokens, warm off-white light (D-125) and the dark ground. Five
sections: the problem, how it works, privacy, pricing, get it. System fonts and
no JavaScript of its own, so nothing is fetched from another origin. A
`_headers` CSP (`default-src 'none'`, scripts, styles and images from the site
only) keeps it that way, and was tested locally against Cloudflare's real
email-decode script under that policy: no violations, addresses restored.

- **Screens** are the app's, from `tools/web-preview` at 2x, cropped to
  780x1400 and served as WebP (light ones in light mode, dark in dark). The
  stock `review` sample is a deliberately disputed total (132.41 against
  132.23, for D-117), which would contradict the $132.23 on the other screens,
  so it was rendered from a scratch copy of the harness with the total
  agreeing. The repo's harness is unchanged. Captioned "with sample receipts".
- **Badge**: Apple's black "Download on the App Store" artwork, unmodified,
  from Apple's marketing toolbox API (`toolbox.marketingtools.apple.com`; the
  older `tools.applemarketingtools.com` host could not be reached from here). Apple's
  rules followed: the preferred black badge, 48 px tall (minimum 40), a quarter
  of its height clear on every side, **one badge per page** (the lower call to
  action is a text link), and the outside-US credit line in the footer, since a
  website is not US-only distribution.
- **Claims**, each checked: 29 categories (the `test:cats` count); prices
  $6.99, $39.99 with a 7-day trial, $99.99, all three read from the live App
  Store page; free is 10 scans a month with CSV and archive exports, and only
  scans and the Excel, TXF and QuickBooks exports are gated (`gates.js`,
  `SummaryScreen.tsx`; splitting is not); TXF "for TurboTax Desktop and H&R
  Block software" (D-122); the label "Data Not Linked to You · Purchases only"
  (D-022); "Requires iOS 15.1 or later" from the store page. No comparative or
  market claim: the old page's "every other receipt app uploads" was never
  checkable, and MyTaxTrail (docs/NAMING_2026-08.md) is also on-device.
- **Meta**: description, canonical, Open Graph and Twitter card with a
  1200x630 image composed from the real review screen, the Smart App Banner
  (`app-id=6797163508`), favicon and touch icon from the app icon, light and
  dark `theme-color`, a real `404.html` (without one Pages answers unknown
  paths with the home page and a 200). A visible stamp: "site v2 · 2026-12-22".
- Checked locally with `tools/site-preview` (new): every page at phone and
  desktop width, light and dark, with no errors, no CSP violations, no sideways
  scrolling, no em or en dashes and no axe-core findings at WCAG 2 A and AA.
  Rendered in Chromium with Inter; an iPhone shows SF Pro.

**Privacy and support, restyled and corrected. Tyler should read the policy
before it goes live, because its wording changed:**

- the Location permission row is gone (no location permission since build 7);
- "Feedback, only when you send it": the Mail composer route of D-059, with
  what it can attach and that it reaches the support inbox;
- "App updates": at launch the app asks Expo's update service for new code,
  sending the app version, the platform and a random per-install identifier
  (`EAS-Client-ID`, read in expo-updates' iOS source), and no receipt data;
- "Apple ID" is "Apple Account", and the date is 22 December 2026.

The App Review notes already named the Expo update check; the policy did not.
**Open for Tyler, not decided here:** D-022 settled the label for RevenueCat
only, and nothing in the canon weighs that per-install identifier against the
label. Support now points at Settings, Help, Send feedback (which adds the
version itself) and at Report a scanning problem, says where Restore purchases
and the archive live, and no longer asks for an Apple Account email.

**The email capture is a `mailto:`.** "Email me when there's news" opens Mail
to `support@taxtrail.app` with the subject "Keep me posted". Rejected: a Pages
Function writing addresses to Workers KV. The RUNBOOK's token has four
permissions and none is Workers KV, so it most likely cannot create or bind a
namespace. That is the documented scope, not a measurement: the new `status`
probe settles it on its next run. It would not change the answer, though: a
stored list makes taxtrail.app a server holding personal data, which the
privacy policy would have to disclose, and Tyler would need a way to read it
and to delete from it. The app is already on sale, so the page's job is the
badge; a news list is a nice-to-have that his inbox already does for free. Any
third-party form service needs a signup, which was ruled out.

**Would change it:** a launch announcement worth a real list (then a list
service is a privacy-label and policy decision, made on purpose), or Tyler
preferring to edit `site/` directly once there is only one version to keep.

## D-126

**The 1.0.1 listing: a subtitle and keywords chosen from Apple's own search
hints, copy checked claim by claim, and screenshots rendered from the real
screens** (2026-12-22)

TaxTrail went live on 2026-12-11 with zero ratings, and Tyler asked for a
growth push at no cost. The listing is the one lever that costs nothing and
ships with 1.0.1 (build 9, D-129). Everything is in the repo, nothing is
uploaded: the fields in `docs/APP_STORE_LISTING.md` ("1.0.1 package"), the six
slides in `store/1.0.1/screenshots/`.

**Keywords come from what people type, measured, not from what the copy
says.** Apple's search-hint endpoint answers from a cloud session when it is
given a US storefront header, and it returns Apple's own suggestions in
order; the iTunes Search API says who ranks and with how many ratings. Over
191 hint queries and 38 searches, three things decided it:

- **"schedule c" has no search presence.** Apple suggests calendar apps for
  it. The 1.0 subtitle, "Categorization for Schedule C", spent 29 of its
  30 characters on a phrase nobody types. It is now **"Private Tax & Expense
  Tracker"** (29), four words that each appear in Apple's suggestions
  (receipt tracker, tax receipt scanner, expense tracker, private receipt
  scanner), led by the reason to choose this app.
- **The 1.0 keyword field repeated the name** ("receipt", "scanner", "tax")
  and carried "mileage", a feature the app does not have. The new field has
  15 words and none of the name's, the subtitle's or the categories' (Business
  and Utilities are indexed on their own, Apple's search page says so), aimed
  at hint phrases with weak top results: receipt organizer, tax write off,
  tax deduction, and the self-employed and 1099 audience.
- **TaxTrail ranks in none of these, not even "receipt scanner".** Apple ranks
  on behaviour as well as text, and zero ratings is the floor. Metadata only
  decides which searches it may appear in. The review prompt after the third
  scan (D-043) is the other half, and the reason no keyword invites a download
  the app would disappoint (no "mileage", no "gig").

**The position is contested again, and the copy says so by omission.** At
least seven apps launched in 2026 on the private, offline or Schedule C ground
(Airtight, Snapledgr, LedgerSnap, Tally, Receipt Vault and others), all with
zero or one rating, five of them labelled "Data Not Collected", which TaxTrail
cannot be (D-022). The large competitors (SimplyWise, Smart Receipts, Keeper)
all link or track, so the contrast holds. But no line claims to be the only,
first or most private, and the description states the label exactly: Data Not
Linked to You, purchase history only. This is D-023's lesson applied: a crowded
niche is a fact to write around, not one to assert past.

**Every claim was checked against `mobile/src`, and four old ones failed.**
"In about a second" (slide 1) is measured nowhere. "Nothing leaves this
device" (slide 2) is contradicted by the RevenueCat purchase record and by
iCloud Backup, which carries the app's files (D-097); the slide now says
"No account. Nothing uploaded." and its sub-line names the backup. "By Schedule
C line" (slide 4) is not what Summary shows; it shows tax forms. And slide 5
now says which exports are free and which are Pro, which guideline 2.3.2 asks
screenshots to make clear.

**Screenshots are rendered from the real screens, not grabbed on the phone.**
`tools/web-preview` gained `store-*` screens: the app's components at 390x844
and 3x, so exactly an iPhone 14 screenshot's 1170x2532, with the iPhone 14
safe area, a copy of App.tsx's header and tab bar, an iOS status bar, and an
invented Austin business (no real brand on a store slide). Slide 1 is the
app's parser run over an invented receipt's text, so the form shows what the
parser really produces. It took about two minutes, against a phone session
for Tyler and the risk of something personal in a public image (the 1.0 set
showed real receipts and one of his own notes). Apple's screenshot specification does
not require on-device captures. What differs from iOS, the font (Inter for SF
Pro), the switch and a drawn status bar, is written down beside the slides so
Tyler can retake any slide on the phone.

`build.js` gained a palette per slide. Five slides are light, on the warm page
the Ledger design was drawn on (D-113, D-125), and the privacy slide is dark,
so the pitch is the one image that breaks the row. The phone frame grew from
900 to 990 wide, because on the light ground the old frame left a visible empty
band under the phone. Captions still pass `measure-lines.js` (D-106).

**Would change it:** search data showing "schedule c" has volume after all;
a mileage feature (then "mileage" earns its place back); the
annual product losing its introductory offer (the description names the 7-day
trial, last verified 2026-08-02, and must be checked before pasting); or a
device retake that shows a rendered slide misleads.

## D-125

**Light mode on a warm off-white, and a darker solid button in dark mode**
(2026-12-12)

Tyler's two calls from the pre-launch review (D-122), made from side-by-side
renders of today's look against each option:

- **Light mode's page is warm off-white** (`bg` #f6f3ed, `card2` #ebe6dc), the
  ground D-113's Ledger canvas was drawn on. It waited until no screen was
  made of white cards (D-119); that is now true. Every light pair passes:
  links 5.18:1, hint text 5.08:1, green figures 5.37:1, hairlines 1.33:1.
- **Solid buttons in dark mode fill with #2f5ae0** (a new `accentSolid` token)
  instead of the link blue #4f7cff, so white button text goes from 3.71:1,
  baselined as a known shortfall since D-080, to 5.74:1. Links stay the
  brighter blue, which reads well on the dark page. `check-contrast` now
  measures the pair actually used.

Both ride in build 9's embedded bundle and the OTA after r62.

## D-124

**"Read with positions": the receipt-ocr module wired into the scan, behind a
developer switch that is off** (2026-12-12)

Step 2 of D-114, the JavaScript half. Build 8 carries `receipt-ocr`; nothing
called it. Now the Developer section has a switch, **Read with positions**
("Puts each price back on the line with its label"), stored in AsyncStorage as
`rs.readPositions.v1`. Its default is one constant,
`READ_WITH_POSITIONS_DEFAULT` in `mobile/src/lib/positions.js`, so turning it on
for everyone is a one-line OTA. On a binary without the module (builds 3 to 7)
the switch shows off and disabled, with the reason, as the lock switch does.
Turning developer options off puts the switch back to the default, so no
setting keeps acting from a section nobody can see.

**How a scan chooses, and where.** `positions.readPages` reads each page
exactly as r61 did (the 1600 px working copy, expo-text-extractor, lines joined
with a newline), and then, with the switch on, asks the module for the same
working copy. Lines are rebuilt per page with `layout.rebuildLines` and joined
as pages always were. `positions.choose` hands both readings to
`readings.pick`, today's first: the rebuilt lines replace today's text only
when the receipt contradicts today's figures and does not contradict theirs.
That is D-114's "reads both ways and the self-check keeps whichever proves
itself", read through D-115: "adds up" is never a reason to switch. No new
policy was written. Two guards sit on top, both the store memory's (D-117),
and both only ever keep today's text:

- **The rebuilt reading must itself be undisputed.** `pick` skips a reading
  with no total, so without this a disputed rebuilt total could fill a
  missing one.
- **A rebuilt reading that moves today's total without adding up must print
  that total on two lines at least.** Added after the review below. The
  self-check never disputes a total below the subtotal (a coupon could explain
  it) or above it (a tip could), so lines paired one row off at the foot read
  "unconfirmed" and `pick` took them: on the Delta fixture, today's right
  $90.09, disputed only for its missing tax, gave way to $6.09, the tax
  figure paired with AMOUNT DUE, and the warning went with it. A misplaced
  tax figure is printed once; a real total is usually printed again on the
  card or paid line. Bench unchanged by it.

**The store memory's refund rule was deliberately not carried over.** It
exists because the memory learns from purchases only. The rebuilt reading is
the parser's own reading of the same receipt, sign included, and a column
refund read as a purchase is a case the self-check disputes and the rebuilt
lines put right (pinned in `accuracy.test.js`). Refusing to touch refunds would
have kept that wrong figure.

**The receipt keeps the winner's text**, as `ocrText`. The figures on screen
then come from the text that is stored: the saved receipt's self-check, its
re-parse for the subtotal, the merchant and store memories and "Scanned text"
all read what the figures were read from. On the bench, the store fingerprint
matched between the two texts on all 50 receipts that switched, and the
merchant name changed on 12, eleven of them from an item line or a total label
to the store's own name.

**Failure is silent and total.** Today's text is made first, by the same
call (`positions.readTodayPage`, which ocr.ts hands its resize and the
extractor), before the module is asked. A missing module, a newer module
version than this code knows, an error, a throw, a timeout, no fragments on a
page that has text, or a shape `rebuildLines` cannot be trusted with: today's
text stays and the reason is recorded. A blank page is blank both ways, not a
failure. One page failing means the whole receipt is read today's way, never
half and half, and later pages are not asked. An expo-text-extractor failure
still fails the scan, as in r61.

**The 8 second timeout does not shorten the wait on build 8.** Expo runs
every native async call without a queue of its own on one shared serial
queue (expo-modules-core 55, `AsyncFunctionDefinition.swift`), which also
serves expo-text-extractor, the image manipulator and the file system. After
a timeout the JavaScript gives up on the answer, but the next page's resize
and read, or the stored copy's, still wait behind the slow read, and `ms`
under-reports because it stops at the timeout. The timeout only keeps a hung
read from hanging the scan. `recognize()` now runs on a queue of its own
(`ReceiptOcrModule.swift`), which lands with build 9; it is native, so the
OTA is unaffected, and it has not been compiled yet (`ios-compile.yml` is
the free check before the build).

**With the switch off nothing changes**: the module is never touched, no
record is written, the snapshot stored is the very object r61 stored, and
`accuracy.test.js` compares the scan text with r61's loop, copied verbatim,
over 20 scans of one to three pages, asserts the 1600 px and 0.92 working
copy, and feeds the extractor padded lines, empty strings and a null.

**Diagnostics.** A scan made with the switch on adds `reading` to the stored
parser snapshot: which text was kept and why, both readings' self-check tiers,
the tilt, the time spent in the module, and whether the module's own text
equals expo-text-extractor's (`same`; if that holds on the phone, one Vision
pass could serve both). With developer options on it also keeps the fragments
with their positions, in the bench's own `read.json` shape, and the reading
not kept. The diagnostics export lifts it into its own `reading` field, so
`parserSaid` stays the parser's answer and every other row exports as before
(the version stays 2). `edited.js` compares named fields, so it is unaffected.
The row is now "Parser diagnostics (scanned text)", since a switched receipt's
text is rebuilt, not raw. The corpus takes raw text only: for an entry whose
`reading.path` is "positions", the `.txt` comes from `reading.otherText`, and
without it the receipt stays out (`__tests__/corpus/README.md`).

**Measured** on the bench's last run, 390 receipts read by real Vision
(`score-bench.js` now prints this table):

| | Switch off | Switch on |
|---|---|---|
| Total and tax right | 264 | **314** |
| Wrong figure, warned | 52 | **2** |
| Wrong figure, no warning | 74 | 74 |
| Right figure made wrong | | 0 |
| False alarms | 0 | 0 |

**What that leaves.** The rule fixes what the self-check already disputes and
nothing else, by design: the 74 wrong figures the receipt does not contradict
stay as they were, nearly all a tax the column split hid. Putting the rebuilt
reading first instead (not built) measures 373 right and 15 silent. That is a
change to readings.js's rule, not to this switch, and D-115 is the reason it
is not made on drawn receipts alone.

**Not verified: any of it on a phone.** The module has never run on a
device, so its timing, the `same` flag and real thermal paper are open. Two
Vision passes per page is the cost of keeping today's text exactly; `ms` is
recorded so the phone test can say what it is.

**Before turning it on for everyone:**

- the phone test;
- **keep the raw text for everyone.** Without developer options a switched
  receipt stores only the rebuilt lines, so its diagnostics carry no raw
  Vision text at all, and a scanning-problem report from a user could not
  become a corpus receipt. The raw text is small: under 2.3 KB on every real
  receipt in the corpus;
- decide whether everyone's receipts keep the fragments, which today only
  developer options do. They come to about 140 bytes a fragment: 3 to 5 KB on
  a bench receipt, nearer 15 KB on a long Costco one, held in the database, in
  memory with every receipt the app loads, and in every archive;
- build 9 on a phone, for the queue of its own.

**Reviewed before merge** (an independent review, D-094's practice), no
blockers. Fixed from it: the one-row-off swap above, the timeout claim, the
diagnostics label and the corpus rule, today's path made a pure function the
test drives (a resize to 1200, a trim or a filter on the lines all went
uncaught before), a blank page no longer switching positions off, and the
module lookup in Settings made only once developer options are on.

## D-123

**The pre-launch review's polish list, display only** (2026-12-12)

D-122 left a list for after launch (ROADMAP, "Left from the pre-launch
review"). All of it is done on branch `polish-build9` except the two looks that
are Tyler's call, the dark button colour and the App Store screenshots, and the
light page colour from D-119, which nobody touched.

**The rule that shaped every item: change what is drawn, never what is
stored.** The Schedule C labels, the form names, the confidence values and
the rate-source strings each have a twin in the database or an export, so
the screen's words come from a lookup applied where the label is drawn:
`labels.js` (Schedule C lines, form headings, the category note),
`rateSource.sourceText`, `receiptGroups.shortDay`, and `SC_DISPLAY` beside
`SC_BY_NAME` in `rows.ts`. Each test pins both halves: the words changed, and
the value underneath did not. The rate source turned out never to be stored or
exported at all (a saved receipt keeps the rate alone), but its constants are
compared against in code, so they stay too.

**Calls that were not obvious:**

- **An empty export is a disabled row, not an Alert.** With nothing in the
  range the export rows are off and one bold line at the top of Export says
  why. That is the pattern Settings already uses for the lock ("the reason
  stays in view: it explains a switch that does nothing"), and it answers the
  question before the tap rather than after. `exportRange.nothingToExport`.
- **The fallback paywall lost its bottom "Not now"** rather than gaining a
  second one. The close is in a pinned `LedgerSheetHeader`, as on every other
  sheet, and the 34 pt title became the header's title. On an SE (375 x 667)
  the whole sheet now fits: price and period, renewal terms, both links and
  Restore are all above the fold, which is more than the review asked for.
- **Capture's Recent rows are the receipt list's rows, compact.** One
  `ReceiptLine` draws both. At full size the three rows added 24 points and
  the preview put Capture's end at 618, plus about 42 for the free meter,
  over the iPhone 14's 658. So on Capture the photo is 32 x 42 rather than
  38 x 50 and the date and category take one line, which brings the row back
  to the height it replaced. Same weight, photo, date format and amount.
- **The empty photo switch is hidden, not disabled.** A dimmed switch beside
  "0 photos" still asks a question with one answer. A stale "on" from an
  earlier report cannot send anything either: images go only when there are
  some.
- **Dates:** "Dec 3" under a month heading; on Capture, with no heading, the
  year is added only when it is not this one ("Aug 12, 2025"). VoiceOver hears
  "December 3, 2026" in both. A date under "No date" stays as typed, because
  that is what has to be fixed.
- **The category note** says what to do rather than how sure the parser was:
  "Chosen from what the receipt says", "Chosen from the receipt. Worth a
  check.", "A best guess from the receipt. Check it."
- **"js r61" stays in the stamp** (owner's rule), and the stamp was not bumped
  here: this is unpublished. Whoever publishes it bumps `JS_REVISION`.

Not seen on a device. Rendered before and after in `tools/web-preview`, dark
and light, and at SE size for the paywall; the preview gained cases for the
editor, both empty states, an auto-categorized review and the feedback sheet
with a photo.

## D-122

**The pre-launch review: what was fixed before r61, and what waits**
(2026-12-11)

Apple approved 1.0 on 2026-12-11 (D-110). Before r61 went out and Tyler
pressed Release, he asked for "a final review by an agent ... to make sure all
is well and looks good and feels good and is ready for primetime". Two ran
independently: one on release safety and the code since r58, one on every
screen and sheet, dark and light, from `tools/web-preview`.

**The TXF export promised imports nobody can vouch for.** The row said
"TurboTax, H&R Block and TaxAct import it". Checked against live sources:
TurboTax imports TXF in its desktop software only, with Intuit's own
community saying Online cannot; H&R Block's downloaded software has a TXF
import path; nothing from TaxAct says it imports TXF, and its import pages
list PDFs, CSV and its own files. TXF is a paid Pro feature, so the claim is
narrowed to what holds: "For TurboTax Desktop and H&R Block software", with
the help text saying TurboTax Online cannot import it. No `.txf` has ever been
imported anywhere (STATUS item 8), so that test stays open. The App Store
listing only ever said "TXF for tax software", which is accurate, and the
retired PWA was left alone.

**Fixed in r61, all JS:**

- The receipt list cut the category to one line ("Supplies & Materi...",
  "Personal (non-ded..."), the one fact the row is there for. Two lines now.
- The fallback paywall's Restore said nothing on success or on "nothing to
  restore": the same silence D-110 was about. Both restore paths now share
  one message, and the paywall path waits for its OK, so a restore from the
  scan or export limit cannot open the scanner or share sheet over the alert
  (the follow-up safety check).
- The paywall footer wrapped at 390 pt to "Terms of Use · Privacy Policy ·"
  with Restore alone below; Restore is its own 44 pt line now. "Apple ID" is
  "Apple Account", Apple's current name and the app's own elsewhere.
- Summary's Upgrade row hard-coded "$39.99 a year"; the price comes from
  StoreKit on the paywall and nowhere else now.
- Money read "$18452.90" on a year's totals. One shared display formatter
  groups thousands ("$18,452.90"); exports and edit fields are untouched.
- The lock switch said "Require Face ID to open" on phones with Touch ID or
  only a passcode. It reads "Require unlock to open", "Face ID, Touch ID or
  your passcode", like the lock screen.
- A refused camera or photo permission ended in an OK button, and iOS never
  asks twice. It offers Open Settings now.
- The release-safety review found no blocker. Its one finding: r61's tip-guide
  pattern (`\s*:?\s*\$?\s*`) backtracked in cubic time on a long run of
  spaces, over 60 seconds on 10,000 of them. Real scans never carry more than
  a few dozen, but it is now written so each run matches one way only, back to
  r58's speed, matching exactly the same text.

**Left for later** (ROADMAP, Polish), none of them a reason to hold launch:
the dark button contrast (a look change, Tyler's call), words in the figure
font, the jargon the design review listed, empty states, and the App Store
screenshots, which still show the card design from before Ledger.

**Worth knowing:** a new customer's first session runs build 8's embedded
r57, so the card-style screens beside Ledger Settings that Tyler flagged on
2026-12-08, until a second cold launch picks up r61. Only a build changes
that.

## D-121

**Square, Toast and Clover shapes in the bench, and what they found**
(2026-12-10)

The ROADMAP's "grow the bench further", the card-reader part. A generator of
its own (`mobile/scripts/synth-pos.js`), so the synthetic corpus and its
baseline do not shift. Square's suggested-tip line is its published format,
"18% (Tip: $8.82, Total: $62.17)"; Toast's "Suggested Tip" block, and "Suggested
Additional Tip" at 3/5/7% after a gratuity, follow its support docs; Clover's
layout is the common one, as no published sample was found. The traps are
those tip guides, dollar signs, a rate in the tax label, a gratuity charge,
discounts, and paid slips where the bill is the after-tip figure.

- **Clean text: 100%** on 1,200 receipts, every field. `npm run test:pos`
  ratchets it per family and per trap, in CI.
- **Read by Vision** (30 of each, the OCR bench): Clover 30 of 30 on every
  field. Square and Toast totals only 17 and 18 of 30 on today's text, 27 of
  the misses silent, and 29 and 30 of 30 on lines rebuilt from positions.

Two causes, both fixed in js r61:

- **Suggested-tip lines were totals.** The "largest figure" fallback read
  Square's 25% line, and Toast's "(Total $20.15)" lines were labelled
  candidates. A line with a parenthesised "(Tip: $" or "(Total $" is never a
  total now. Not a test on "%": Vision reads "25%" as "258".
- **The largest-figure guess beat a proof.** With no line labelling the total,
  the parser takes the largest figure, which on a discounted check is an item
  price, and the column block's proven total was only ever allowed to raise
  it. Now the proven total also LOWERS that guess, but only that one, and only
  when the receipt prints the proven total twice (total and card charge) and
  the guess once. A labelled total, a cash balance and a tip already added are
  never lowered, which keeps the pre-tip restaurant case D-096 guards.

After: Square 29 and Toast 30 of 30 totals on today's text; the standard 300
from 289 to 292 totals and from 71 to 68 silent errors, with no false alarm.
Tests: the three receipts exactly as Vision read them (red on r60), and guards
for "TOTAL (TIP INCLUDED)" and tipped column slips.

**The independent review broke the lowering, and three smaller things**, all
fixed before merge:

- **It removed a real charge printed below the total**: a tip and total
  written in by hand, a card surcharge, a bottle deposit. The rule checked how
  often each figure was printed and never where. Item prices, the case it was
  for, sit ABOVE the totals block; what is added to a bill sits BELOW it. On
  the reviewer's generator, correct totals with a written-in tip fell from
  3,433 to 614 of 4,007, and with a surcharge from 2,038 to 10. Three of the
  four shapes then read "adds up", so nothing warned. **The guess is lowered
  now only when it is printed above the proven total's first charge print.**
  Cash back is the one exception, when the excess is printed: there the
  lowering was right, since cash handed over is not an expense.
- **With the guides gone, a gratuity or a coupon became the tax** on Toast
  slips whose tax line prints its own figure ("Sales Tax $3.26"): the column
  step took the figure before the total. It now stands down when the tax line
  carries its own amount.
- **The self-check warned on right Toast totals**, reading "$2.97 (Total
  $19.49)" as a larger total printed, on 1,435 generated slips and on r61's
  own Vision fixture. It knows that guide form now.
- **"TOTAL 43.40 (TIP 0.00)" was hidden as a guide.** A line that says total
  outside its parentheses is a total line.

**Checking the fix against the Vision bench found one more**, which the
reviewer could not run: Vision read "(Total $40.50)" as "(Iotal $40.50)" on
pos-toast-0020, so the guide was missed, and the old lowering had been
correcting it by accident. The guide test, here and in the self-check, now
accepts I, l and 1 for the T of "Total" and the i of "Tip". With that, the
Vision bench scores exactly what r61 did before the review, and the two
versions of the fix agree on all 128,000 generated receipts. Ten unit tests
hold the review's inputs and that Vision reading, each red on 8fa3f79.

**Still wrong, before and after:** a ticked Square box or circled Toast option
is the bill, and only its parentheses print it. That needs a ticked box
recognised, which is new work (ROADMAP).

## D-120

**A column of tax lines is summed when it proves itself, and a refund keeps its
sign** (2026-12-10)

The ROADMAP item "AutoZone refunds lose their sales tax", found by the
self-check (D-115). Three AutoZone returns print SUBTOTAL, three GET lines
(state 3.71% and two 0.5% surcharges) and TOTAL as a column of labels, then the
figures, and no tax total. The column reader looks for one tax value that
closes `subtotal + tax = total`, so it found nothing, and every return recorded
no tax. The figures were never the obstacle: they arrive without their trailing
minus, as magnitudes.

- **The sum, in column form** (D-116 did it for lines printed one by one).
  With two or more tax labels between SUBTOTAL and TOTAL and no tax-total
  label, the tax is the sum of the values at those positions, taken only when
  subtotal plus that sum is exactly the total. Equal amounts on two GET lines
  count twice here, because they are two rows, not a slip printed twice. A line
  that is only a rate ("@0.500", OCR's "00.500") is an annotation, not a row,
  and is left out of the alignment.
- **A refund keeps its minus.** Because the column reads magnitudes, its
  "raise the total" override compared $107.25 with -$107.25 and replaced the
  refund with a purchase. It was hidden on AutoZone only because their column
  never resolved. On a refund the override now works on the size of the
  figure and keeps the sign.

Corpus pins: the three returns now expect $1.88 and $5.88, red on the old
parser. Six unit tests hold the shapes around it. Synthetic suite: no
regressions.

**An independent review before the merge broke four parts of it** (D-094's
rule, again earning its keep). The synthetic suite had said "no regressions",
but it prints no labels-then-figures layouts, so it never reached the new code.
The reviewer's own column generators did. Fixed in the same PR, before r60 or
r61 was published:

- **Purchases were saved as refunds.** `extractTotal` returns a negative figure
  whenever a credit ("TOTAL COUPONS 2.00-", Costco's "3.00-" instant savings,
  an exchange's returned item) sits near the total label, and the new branch
  read any negative as a refund. About 3,000 of 20,000 generated purchases and
  net-positive exchanges flipped. The self-check flagged them, but the saved
  figure was wrong. **The minus is kept now only when the receipt prints the
  column's own total or subtotal with a minus**; otherwise the old rule stands.
- **The item prices could be read as the totals block.** When one tax figure
  is garbled, the true window fails and the backward scan reached the items,
  where "the items sum to the subtotal" closes the equation (D-096's trap). A
  window is now refused when a later figure could be its own total (no more
  than 13% above it), except where a tip row follows TOTAL.
- **Labels that only mention tax were summed as tax**: a checkout bag tax, a
  "Svc Fee (Non-Tax)", a "Tip (pre-tax)". In Chicago the bag tax also vetoed
  the printed 10.25%, so the city's rate stopped being learned. The walk now
  applies D-116's `TAX_QUALIFIER` and the taxable/FSA skip.
- **The tip dropped off two-tax column restaurant slips**, because the column
  total replaced the paid total before the tip was added to it. The column
  total is tip-adjusted first now.

All eight of the review's inputs are unit tests, each red on r60 and r61. The
fix changes nothing else: synthetic, card-reader, corpus, and the last Vision
bench run all score identically before and after it.

## D-119

**The redesign's last three screens, Summary's totals follow the range, and a
browser preview for layout** (2026-12-08)

Tyler, on build 8, of the Ledger Settings: "It doesn't really match the other
screens." D-113 redid two screens in r54 and left Capture, Summary and the
receipt list for later; js r58 does those three, with the building blocks in
`Ledger.tsx`, fixing the design review's list as each screen was touched.

**What changed in substance, not only in looks:**

- **Summary's totals follow the range.** The range chips sat inside Export,
  under totals that always covered every receipt, so choosing 2025 changed the
  exported file and not the figures above it (review item 11). The range is at
  the top now and scopes the whole page. "All" stays the default, which is
  what the totals always showed, so nothing changes for anyone who never taps
  it.
- **The receipt list is a page per month**, each headed by its total, net of
  refunds (`receiptGroups.js`, tested). A receipt whose date cannot be read is
  never dropped: it goes under "No date", at the end, where it can be fixed.
- **The form after a scan is the saved-receipt editor's form** (review item
  9): merchant as the heading, ledger lines for the amounts, Refund as a
  switch, the category as a row. Its Save now does what the editor's has done
  since D-113: it reads a date still being typed (`DateInput` reports only on
  blur, and with `keyboardShouldPersistTaps` the Save tap does not blur it) and
  applies a tax rate typed but not confirmed with Use.
- **One button style** for the actions that end a task (Save, Discard), where
  there were four (review item 5). Everything else is a row.
- **One privacy line on Capture**, not two: the card repeating it at the
  bottom is gone (review item 1).

**Seen before shipping, for the first time.** Every earlier redesign shipped
unseen, because no iOS simulator runs in a cloud session. `tools/web-preview`
builds a throwaway copy of the app for react-native-web, with native-only
modules stubbed and invented receipts, and screenshots each screen dark and
light at iPhone 14 width in about 40 seconds (RUNBOOK). It is a layout check,
not a device test: react-native-web is not iOS. It caught one thing already:
Summary read "All receipts · 6 receipts."

**An independent review before merging found six things**, all fixed in r58:

- **Opening the tax-rate line just to look, then saving, learned the rate.**
  Opening the box fills in the receipt's own rate, and Save read that back as
  a rate "entered by you", so a derived rate, or one last used in another
  city, was learned for this city: D-109's poisoning by another door. The
  saved-receipt editor has had it since r54 through the same hook. Now an
  untouched box changes nothing (`rateSource.rateAtSave`, tested).
- **Save did nothing, silently,** when the rate box held an impossible rate:
  the reason showed in the box, often off screen behind the keyboard. Both
  Saves now say so.
- **The export info buttons were unreachable with VoiceOver**, inside a
  pressable row. They sit beside it now.
- **Light-mode green measured 3.61:1 on the page**, where Ledger puts it at
  body size. It is darker (5.07:1), and the contrast check now tests green on
  the page, which it never did.
- **Capture had grown taller than an iPhone 14**: the scan box gives back the
  title's height, Recent names take one line, and the preview reports the
  page's end on every run (594 pt, plus about 42 for the free-scan meter,
  against about 658).
- **The preview squeezed a scrolling selector** that iOS would not.

**r59, the pop-ups, 2026-12-10**, at Tyler's "styles first": the category
picker (grouped by the classifier's own seven groups), the feedback composer,
the fallback paywall (its 3.1.2 disclosure and links unchanged), the lock
screen, the tax-rate box and the header badge, plus one sheet header that reads
the notch from the safe area where five sheets guessed it (review item 13).
The browser preview renders all four sheets.

**Left open on purpose: the light page colour.** D-113 planned to move it to
the canvas's warm off-white once the last card was gone, and the cards are
gone. But it is a change of look for every light-mode screen, not a fix, and
Tyler uses dark mode; it waits for him to see it.

## D-118

**A store's fingerprint leaves out its city line, as it was always meant to**
(2026-11-30)

`merchantMemory.js` fingerprints a receipt by its first eight header lines,
and was written to leave out a city line ("HONOLULU HI 96825"), which every
store in town prints. The pattern asked for an upper-case state code, and the
lines are lower-cased before it is tested, so it never matched. Since the
merchant-name memory began, a city line has counted toward "same store", and
two stores in one ZIP code could pass the two-line floor on it alone. Review 4
of D-117 found it: in the corpus, 10 of 128 linked receipt pairs were different
stores (Costco and Safeway in Hawaii Kai, Home Depot and Mamaya). After naming
a Safeway receipt "Safeway", a Costco receipt looked up as Safeway.

**The pattern is now case-insensitive and accepts ZIP+4.** Same-store links
are unchanged (118), and different-store links drop to none. Names and store
memories already saved keep matching their own store, because their other
header lines still match; a stored fingerprint that holds a city line can
still link to a neighbour until that store is named or corrected again, which
rewrites it. Three such links remain in the corpus.

A store name that ends in a two-letter word ("SHELL OIL CO") now reads as a
city line and drops out of the fingerprint, leaving its address and phone
lines to match. That costs nothing in the corpus.

## D-116

**The OCR bench at scale: positions take the tax from two thirds to all**
(2026-11-30)

Step 3 of D-114. `ocr-bench.yml` now draws 300 of the synthetic generator's
receipts, each with its own damage (a tilt up to 2 degrees, blur, faded ink),
reads them with Apple Vision at the app's defaults on a free macOS runner, in
about six minutes, and scores them (`tools/ocr-bench/score-bench.js`). The
ground truth is exact; the noise is Vision's own.

| Parser right | Today's text | Lines rebuilt from positions |
|---|---|---|
| Total | 289 of 300 | **300 of 300** |
| Tax, one tax line | 161 of 245 | **243 of 245** |
| Subtotal | 131 of 236 | **234 of 236** |

That is the case for step 2 in numbers: the module that keeps Vision's
positions (in build 8, switched off) is worth wiring as soon as build 8 is on a
phone.

**What the user would see**, today's text with r55's self-check: 50 wrong
figures warned, 94 not, and **no false alarm on 156 correct receipts**. The
internal "adds up" vouched for 2 wrong figures (a tip folded into the tax),
which is D-115's decision not to show it, confirmed on fresh data.

**Found: the parser drops a second tax line.** On every receipt printing state
and county tax separately it records the state line alone: 0 of 55, on either
text. The synthetic corpus never asserted a tax there (D-041 called summing
them a convention), so nothing failed. For a tax app the tax paid is all of
it. Nothing on such a receipt prints the sum, so the self-check cannot warn.
ROADMAP, for r56.

**Also found:** on two such restaurant slips the parser read the TIP as the
tax; the self-check warned on both, which the first scoring wrongly counted as
false alarms until split taxes were scored as their sum.

**Not claimed:** drawn receipts are not photographs of thermal paper (no curl,
no shadow, no crumple), and the runner is a virtual Mac. The parity test with
one real receipt is still owed.

**What may be summed (r56, review 3).** An independent review of the first cut
found the payment lines can "prove" a wrong sum: a zero line such as
"CITY TAX 0.00" borrowed the next figure (the cash change, a tip, a round-up
donation), and STATE TAX 3.00 plus CASH 53.50 then made $3.50 look printed. The
self-check would then have pushed the user to change a correct total. So the
sum takes **only a tax line's own amount**, never one borrowed from a later
line, and **never a line that names tax to qualify something else**: NON-TAX,
NO TAX, EXEMPT, PRE-TAX, DEDUCTIBLE, INCL, W/TAX, a bag, shipping, freight,
delivery, a donation, a tip or a fee. A bag tax is a per-bag charge, not sales
tax. Duplicate lines are compared on their letters alone, with 0 read as O, so
two copies of a slip still count once when OCR reads "TAX:" on one. Of the
reviewer's 63 cases, 11 improve on r55, 40 stay right and none gets worse; the
12 still wrong were wrong before (tip-guide lines, a tax amount printed after
its base, column layouts). The fuzz run shows no regression, and the bench is
unchanged at 47 of 55 on rebuilt lines, with no false alarm.
