# Runbook

How to perform the recurring operations. Each procedure states what it costs,
because the expensive ones are worth avoiding.

---

## Cost model — read this first

| Action | Cost | Needs Tyler? |
|---|---|---|
| JS/TS change → OTA update | Free | No |
| `verify` CI run | Free | No |
| `configure` CI run | Free | No |
| Preflight (`build` step, no confirmation) | Free | No |
| Publish an EAS Update | Free | No |
| **EAS build** | **1 of 30/month** | **Yes — explicit approval** |
| Apple credential work | Free, but a Codespace trip | Yes — types Apple password + 2FA |
| Website preview (`cloudflare.yml`, `step: preview`) | Free | No; putting it live does |

**JS-only changes never need a build.** Anything in `src/`, including the
classifier, screens, and exporters, ships over the air.

Quota (free plan). The "30 builds/month" figure that was here is **not one
pool**. Tyler read the dashboard on 2026-08-29 and it decomposes as:

| Pool | Per month | Spent in 2026-08 |
|---|---|---|
| Completed builds | 10 | 3 |
| Failed builds | 10 | 3 |
| SDK builds | 10 | 0 |

The consequence is the useful part: **a failed build does not cost a completed
one.** They draw on separate allowances, so retrying a build that errored is
much cheaper than the single-pool reading suggested — which matters, because
the honest response to an ambiguous failure is usually to retry it once.

The month totals above are what the `usage` step measured, and it is the only
number here this session can verify; the per-pool limits come from the billing
page, which is unreachable from Claude Code. Re-read them rather than trusting
this table if a build is ever refused.

---

## Reset the branch after every merge — do this first

PRs are **squash**-merged, so the feature branch's commits never become
ancestors of `main`. Keep working on the old branch and the next PR conflicts
with your own already-merged work. This has bitten four times.

Before starting any change:

```bash
git status --short                                        # must be empty first
git fetch origin main && git checkout -B <branch> origin/main
```

**`git status` first, every time.** `checkout -B` silently discards uncommitted
work in the tree. Run it mid-change and the edits are gone with no warning — see
D-040, where a whole PR's worth of app changes vanished this way and only the
canon edits, re-applied afterwards, made it into the commit. The commit message
still described the lost work, so nothing downstream caught it.

### `checkout -B` repoints the upstream at `main`, which fakes "unpushed commits"

`git checkout -B <branch> origin/main` sets the branch's **upstream** to
`origin/main`, not to its own remote branch. Nothing warns you. For the rest of
the session every tool that measures "am I pushed?" against `@{u}` compares the
feature branch to `main` instead, and reports the already-merged pre-squash
commits as unpushed work. In this session the stop hook claimed "1 unpushed
commit" three times on a branch that was clean and fully merged.

After the reset, or any time a push reports a non-fast-forward you cannot
explain, check what the upstream actually is:

```bash
git rev-parse --abbrev-ref @{u}        # want origin/<branch>, NOT origin/main
git branch --set-upstream-to=origin/<branch> <branch>
```

Then `git status -sb` and `git log @{u}..HEAD` tell the truth.

**Do not reach for `--force-with-lease` on the strength of that warning**, which
is the trap: the geometry really is strange after a squash merge, so the warning
looks plausible. Confirm it first, and the cheapest confirmation is a content
comparison rather than a commit count:

```bash
git diff --stat origin/main HEAD        # empty means nothing of yours is unmerged
```

An identical tree hash (`git rev-parse HEAD^{tree}` against
`origin/main^{tree}`) is the same proof in one line. If the content matches
`main` there is nothing to push, whatever the commit count says.

Where force-push is blocked, as it is in the cloud sessions, you can still make
a stale remote branch agree with your local one without rewriting anything:
`git merge origin/<branch>` and push the merge commit. Verify the tree hash is
unchanged afterwards, since the point is bookkeeping, not content.

If you only notice after committing, replay just the unmerged commits — do not
resolve a conflict against yourself:

```bash
git rebase --onto origin/main <last-already-merged-commit> HEAD
git checkout -B <branch>
git push --force-with-lease
```

---

## Ship a JS change (the common case)

0. **Reset the branch from `main`** — see above.
1. Edit under `mobile/src/`.
2. Bump `JS_REVISION` in `mobile/src/lib/version.ts`.
3. Run the tests: `cd mobile && npm run test:unit && npx tsc --noEmit`.
4. Commit, push, open a PR, merge to `main`.
5. Publish the update — dispatch the workflow with `step: update` and an
   `update_message`. It runs:
   ```bash
   eas update --branch development --message "..." --non-interactive
   ```
6. Tell Tyler the new `js r<N>` so he can confirm what he's running from the
   Summary footer.

The channel is `development` for the dev client. Production builds use the
`production` channel — see `mobile/eas.json`.

---

## Run a CI step

**A `workflow_dispatch` workflow can only be dispatched once it exists on the
default branch.** Triggering one that lives only on a feature branch returns a
bare `404`, which reads like a missing file rather than a policy. Merge first,
then dispatch — the `ref` input still selects which branch's copy runs.



All EAS CLI work runs in `.github/workflows/eas.yml`. Dispatch via the GitHub
API (an agent can do this directly) or from the Actions tab.

| Input `step` | What it does |
|---|---|
| `verify` | Reconstructs or installs the project, runs unit tests + `tsc --noEmit` |
| `configure` | `eas init` + `eas update:configure`, commits the result to an `eas-config` branch |
| `build` | `expo-doctor` + `expo prebuild` preflight, then the iOS build |
| `usage` | `eas build:list`, summarised by month and status |
| `update` | Publishes the JS bundle to the `development` channel |

**The build is double-gated.** The `build` step runs preflight unconditionally
but refuses the actual build unless the `confirm_build` input is exactly
`BUILD`. So:

- **Preflight only (free):** dispatch `step: build`, leave `confirm_build` empty.
  The run ends red with `Build not authorized` — that is success.
- **Real build:** dispatch `step: build` with `confirm_build: BUILD`. Only after
  explicit approval from Tyler.

Always preflight before building. It catches config-plugin and schema errors at
zero cost. It cannot catch Swift compile errors — only a real build does.

**And nothing in this pipeline tests whether the app launches.** Build 4 built,
signed, uploaded and cleared Apple's processing, then crashed on every launch
(D-062). Until a device has run it, say "built", not "shipped".

---

## Add a native dependency ONLY with the feature that uses it

The rule that build 4 cost us (D-062). Read it before adding a module.

A native build is the only moment native modules can be added, which makes it
tempting to add whatever might be wanted later while the build is being spent
anyway. **Do not.** An unused module is not free — it is untested weight in the
startup path. `GestureHandlerRootView` was imported for a feature that had not
shipped, that import drags Reanimated's entire runtime in, and the app died on
launch with no way back.

Three rules:

1. **A module goes in the build that ships the feature using it.** Spare
   capacity in a build is not a reason.
2. **A binary is not shipped until it has been observed to launch.**
3. **A module not present in EVERY live binary must never be statically
   imported.** `runtimeVersion` policy is `appVersion`, so one `eas update`
   reaches every v1.0.0 build — including older ones compiled without it. Reach
   it through a guarded require inside a function and hide the control when it
   is absent (`isRestoreAvailable()` in `exportShare.ts`).

Rule 3 is enforced: `npm run test:ota` holds a committed record of what each
live binary was compiled with and fails CI on any static import it cannot
resolve. **When a new build ships, add it to `LIVE_BUILDS` in
`mobile/scripts/check-ota-safety.js`.** Never weaken the rule to get a publish
through.

---

## An OTA can rescue a binary that crashes on launch

expo-updates runs a recovery pipeline on a startup crash: fetch a newer update →
launch it → else fall back to an older working update → else crash. So a JS
fatal error is recoverable **without a new build**, which matters enormously
when the person who would have to reinstall is asleep.

Publish a bundle known to run, from the last good commit:

```
step: update · update_branch: production · ref: <the good commit's branch>
```

`workflow_dispatch` needs a branch or tag, not a SHA — push a throwaway ref
first (`git push origin <sha>:refs/heads/rescue/<name>`).

It applies on the **second** launch: expo-updates runs the cached bundle and
downloads in the background, so it is launch, force-quit, launch again.

Two things to know:

- **A fresh install has no fallback.** Its embedded bundle is the only one it
  has ever had, so steps (b) and (c) have nothing to offer and the crash is
  terminal until a newer update exists to fetch. Publishing one IS the fix.
- **Airplane mode cannot tell you whether the fault is JS or native.** With no
  network the recovery pipeline collapses to "crash" either way. This was
  misread once and cost an hour (D-062).

---

## Add a native dependency — the procedure

Read the section above first: **only add what the feature needs now** (D-062).

1. Add to `mobile/package.json` with an SDK-55-compatible version
   (`npm view <pkg> versions --json` and look for `55.x`).
2. Add any config plugin entry to `mobile/app.json` with **explicit permission
   strings** that state on-device processing.
3. **Inspect the generated `Info.plist`** — plugins add permissions silently:
   ```bash
   cd mobile && npm install && npx expo prebuild --platform ios --no-install
   python3 -c "import plistlib,glob;d=plistlib.load(open(glob.glob('ios/*/Info.plist')[0],'rb'));[print(k) for k in sorted(d) if 'UsageDescription' in k]"
   rm -rf ios
   ```
   Disable anything unnecessary by passing `false` to the relevant plugin option
   (see `expo-image-picker`'s `microphonePermission`, `expo-location`'s
   `locationAlwaysPermission`).
   **A prebuild `Info.plist` is the build's INPUT, not its output.** Config
   plugins can add a shell build phase that edits the plist during the build —
   `expo-dev-launcher` strips its local-network key from every non-Debug build
   that way (D-044). A key visible here may not ship; check the plugin's build
   phases before concluding one does.
4. **Check the entitlements file too**, not just `Info.plist`. An added
   entitlement invalidates the existing provisioning profile and means redoing
   credentials (D-011):
   ```bash
   cat ios/*/*.entitlements     # `<dict/>` means nothing was added
   ```
   Some plugins add entitlements only under a condition — `expo-document-picker`
   adds iCloud ones **only** if `ios.usesIcloudStorage` is set, which this app
   does not set. Read the plugin's own source (`node_modules/<pkg>/plugin/build`)
   rather than assuming either way.
5. Verify New Architecture compatibility for non-Expo packages — look for
   `codegenConfig` in the package's `package.json`. RN 0.83 has no legacy
   bridge fallback.
6. **If the new module is reachable from JS that ships over the air, guard it.**
   An `eas update` can land on a binary compiled before the module existed;
   `require` it in a `try`/`catch` and hide the control rather than offering one
   that throws (see `isRestoreAvailable` in `exportShare.ts`).
7. **Run `npm run test:pins`.** npm resolves transitive peers on its own, and
   one arriving outside the SDK's pinned range kills the build in `Install
   pods`. This is exactly how build 4 died: three modules were hand-checked
   against `bundledNativeModules.json` and a fourth, `react-native-worklets`,
   came in as reanimated's peer at 0.8.3 against a pin of 0.7.4 (D-054). CI
   runs this too, so it is a pre-push convenience rather than the guard itself.
8. Bump the build number — see the next section.
9. Preflight in CI, then request approval for the build.

---

## A build errored — find out why, without expo.dev

An ERRORED build writes its reason to expo.dev, which these sessions cannot
reach. `build:list` carries it too, so the `usage` step prints it:

```
step: usage        # free, ~60s, no approval needed
```

Read the **error code** first, because it says whose fault it was:

| Code | Whose fault | What to do |
|---|---|---|
| `SERVER_ERROR` | Expo's infrastructure | Retry as-is. Nothing in the diff is implicated. |
| `UNKNOWN_ERROR` | The worker, usually `Install pods` | A native dependency conflict. Start with `npm run test:pins`. |
| `XCODE_BUILD_ERROR` | The worker, at signing or compile | The message names the target and the missing capability. |

Build 4 hit two of these eleven minutes apart and they looked identical from
here — both just "the build failed". The first was `UNKNOWN_ERROR … See logs of
the Install pods build phase` (the worklets pin), the second `SERVER_ERROR —
Failed to upload application archive`, which was Expo dropping the upload and
had nothing to do with the fix that had just been pushed. Retrying the first
would have wasted an attempt; not retrying the second would have wasted an
evening.

A `SERVER_ERROR` still records an ERRORED build against the failed-build pool,
so it is not free — it is just not a signal about the code.

---

## Bump the build number — same commit that dispatches the build

`autoIncrement` is **off** (D-039). The build number lives in git, so it does
not move on its own, and both places must move together:

| File | Field | What it drives |
|---|---|---|
| `mobile/app.json` | `ios.buildNumber` | the `CFBundleVersion` Apple sees |
| `mobile/src/lib/version.ts` | `APP_BUILD` | the version stamp in the Summary footer |

**Do this in the same commit that dispatches the build, not before.**
`version.ts` ships over the air, so bumping `APP_BUILD` early would make a
phone still running the *previous* binary display the *next* build's number —
which is the exact drift D-039 exists to stop.

Forgetting is not silent: the `Build number preflight` step asks App Store
Connect which numbers already exist for this marketing version and fails the run
**before** `eas build` starts, so it costs no quota. Its error names the number
to set.

---

## Preflighting a build costs nothing, and answers most of the question

`step: build` with **`confirm_build` left empty** runs everything a build needs
and then refuses to start one — the step's first line is
`if [ "$CONFIRM_BUILD" != "BUILD" ]; then exit 1`. The run ends red. That red is
the guard working, not a failure, and **no credit is consumed** (D-015).

What it tells you, for free:

- `expo-doctor` and `prebuild` — whether the tree actually builds
- the Apple API — that the key works and which build numbers App Store Connect
  already holds

Run it before asking Tyler for a build, every time. The 2026-08-30 preflight is
the model: doctor and prebuild passed, and the build-number step refused with
*"buildNumber 4 is not above what Apple already has for 1.0.0 (highest: 4)"* —
which turned "can we build?" into a two-line change before a credit was at risk.

**Bump `buildNumber` and `APP_BUILD` in the same commit that dispatches the
build, never earlier.** Those two numbers are what the footer prints, so an OTA
published from `main` in between would have every device on the *old* binary
reporting the new build number — the D-039 drift, from the other direction.

---

## An EAS build that dies in "Install pods"

`eas build:list` reports this as `UNKNOWN_ERROR` with the message *"Unknown
error. See logs of the Install pods build phase for more information."* That
message is a category, not a diagnosis — it has had at least two different
causes here:

| date | real cause | fix |
|---|---|---|
| 2026-08-29 | `react-native-worklets` at a version SDK 55 was not built with | pin it; `test:pins` now catches it |
| 2026-08-31 | **CocoaPods CDN 400** on `PurchasesHybridCommonUI.podspec.json` via jsDelivr | retry, nothing to fix |

So the two look identical from the CLI and need opposite responses: one is a
dependency bug, the other is somebody else's CDN having a bad minute.

**The phase log is only on expo.dev, which these sessions cannot reach.** There
is no CLI command that dumps it. So when a build dies here, the fastest route to
truth is to ask Tyler for the log — the build URL is printed in the workflow
output, opening it is one tap, and browser paste works fine on his phone.

Read the last few lines before `pod install exited with non-zero code: 1`:

- Names a **pod or spec repo the diff never touched** (a CDN URL, a 4xx/5xx, a
  timeout) → infrastructure. Retry once.
- Names a **module the change actually moved** → dependency mismatch. Fix the
  version; do not retry.

**Do not conclude from "the only thing I changed is the only candidate."** That
was the reasoning on 2026-08-31 and it was wrong: pod install had already
finished autolinking, codegen and the RN/Hermes downloads before it reached the
failure, so the recent change was nowhere near it (D-073).

---

## "Apple accepted the upload" is not "the build is installable"

`eas submit` finishing green means Apple took the bytes. Processing happens
afterwards and can still fail — invalid entitlements, a missing icon, a bad
`Info.plist` — and when it does, the build simply never appears in TestFlight.
The only signal is an email.

```bash
# GitHub Actions -> EAS -> Run workflow -> step: asc-builds
```

Read-only and free. It prints every build's `processingState` and whether it is
installable, and **fails the run if any build is FAILED or INVALID**. First real
run, 2026-08-31, immediately after build 5 was submitted:

```
build 5    VALID    installable
build 4    VALID    installable
```

`VALID` is the answer you want: Apple finished processing and the build can be
installed. `PROCESSING` means wait. `FAILED`/`INVALID` means **cut a new build**
— a resubmit of the same binary cannot fix it.

One gotcha: the `uploadedDate` Apple returns is not UTC. Build 5 was submitted
at 03:12 UTC and reads `2026-08-30T20:12:57`. Compare builds to each other, not
to your own clock.

This exists because the project had no way to ask. Build 4's crash was found by
Tyler, not by tooling (D-062), and a processing failure would have reached him
the same way.

---

## A permission needs a feature behind it

A config plugin writes a purpose string into the shipped `Info.plist` whether or
not any code ever asks for it. Everything downstream still passes: prebuild
succeeds, the plist matches the config, the App Review notes match the plist.
The permission is simply never used, and nothing notices.

Build 4 shipped three that way — `expo-local-authentication`, `expo-location`
and `expo-camera` (D-066). It got past D-007's plist inspection and D-044's
notes review because **both compared documents with documents.** Neither looked
at the code, which was the only place the answer was.

```bash
npm run test:perms    # also runs in CI on every PR
```

`scripts/check-permissions.js` reads the plugin list out of `app.json`, greps
the app's own sources for each module (a guarded `require` counts — that is a
real optional feature), and fails on any that nothing imports. The three that
already shipped are in `BASELINE`, so it ratchets: a fourth fails, and these
three can only get fewer.

**Removing a plugin does not remove the permission from a binary already in
someone's hands.** It takes a native build. So when D-066 is settled, whatever
comes out of `app.json` also comes out of `BASELINE`, and the permission itself
leaves at build 5.

The cheapest version of this check is one line, and it is worth running by hand
any time a claim is made about what the app does:

```bash
grep -rn "expo-location" mobile/src mobile/App.tsx    # nothing? then it has no feature
```

---

## An OTA can only use native modules the BINARY already has

`eas update` ships JavaScript. It cannot add a native module. So the moment
`main` imports one that the installed binary lacks, publishing breaks the app
on launch — and because `runtimeVersion` is `1.0.0` for every build so far,
**an update meant for the new build reaches the old one too.**

**This is now checked mechanically. Do not rely on remembering it:**

```bash
npm run test:ota      # also runs in CI on every PR
```

`scripts/check-ota-safety.js` holds a committed record of the native modules
each **live** binary was compiled with, scans every static import the bundle can
reach, and fails naming both the module and the files importing it.

The rule was already written here, in this section, before build 4 — as a manual
`git diff | grep` to run before publishing. Nobody ran it, `main` ended up
statically importing two modules build 3 lacks, and one dispatch would have
bricked the only working install (D-062). A procedure that depends on someone
remembering it is not a guard. That is the whole reason this is a script now.

When something does fail the check: either reach the module through a guarded
require and hide the control when it is absent (`isRestoreAvailable()` in
`exportShare.ts`), or hold the feature until every live binary carries it.
**Add each newly shipped build to `LIVE_BUILDS` in that script** — that is the
one maintenance step it needs.

The alternative is to give each build its own `runtimeVersion`, which stops
updates crossing between them — at the cost that an old build then receives no
updates at all. Not done yet; worth considering before the App Store release,
when real users will be on several builds at once.

## Which build am I updating? Read this before every `eas update`

**The channel is baked into the binary at build time; how the app got onto the
phone is a separate axis.** Publishing to the wrong channel is the single most
common way an OTA update appears to do nothing.

| Build | Bundle | Channel | Reaches it with |
|---|---|---|---|
| Build 1 — ad-hoc dev client | `com.tylerthornbrue.receiptsnap` | `development` | `eas update --branch development` |
| Build 2 — App Store / TestFlight | `com.tylerthornbrue.taxtrail` | `production` | `eas update --branch production` |

**Build 1 is stale and drifting.** It carries the *old* bundle identifier, so
RevenueCat — now configured for the new one — will not validate purchases
against it, and it has no `expo-document-picker`, so the Restore card added in
js r12 stays hidden there (`isRestoreAvailable()`). It is still fine for parser
and UI work; it is not a place to test purchases or restore.

**Default to TestFlight + `--branch production`.** It is the actual shipping
artifact, purchases work against the matching bundle identifier, and JS changes
still land in seconds without a build or a review. TestFlight builds expire
after 90 days.

**Workflow inputs never reach the shell directly.** Every one is passed through
`env:` and read as `"$VAR"`. A `${{ inputs.x }}` written inline is substituted
into the script *before* bash parses it, so an update message containing
`$1000` became a shell expansion and killed a publish under `set -u`. The same
hole would let arbitrary text run commands in a job holding `EXPO_TOKEN` and an
Apple signing key, so this is a rule rather than a preference.

**Publish it with `step: update` and the `update_branch` input** (defaults to
`production`). That input exists because the step used to hardcode
`--branch development` and therefore *could not* reach TestFlight at all — the
exact failure this section warns about, wired into the tooling. Before
publishing, the step now prints which binary the channel reaches and the
`version.ts` stamp the bundle carries, so the run log records what went where.

**`APP_BUILD` must match the binary you are publishing to**, not the next one.
It ships inside the JS bundle, so an update carrying a bumped `APP_BUILD` makes
the *current* binary misreport itself. Publish the OTA before the build-number
bump lands, or bump `JS_REVISION` and publish again afterwards. A build never
regresses to an older update: `LauncherSelectionPolicyFilterAware` picks the
matching-runtime update with the newest `commitTime`, and a fresh build's
embedded bundle is newer than anything published before it.

## Card-reader receipt shapes (Square, Toast, Clover)

`npm run test:pos` (free, a second) scores the parser on clean text in those
shapes, per family and per trap, and fails only below `pos-baseline.json`. If a
change improves it on purpose, run `node scripts/score-pos.js --update-baseline`
and commit the new baseline with the change. The OCR bench draws 30 of each
with Vision on every parser change and reports them apart from the standard
300 (`synth-specs.js <count> <seed> <posEach>`).

---

## See a layout change before it ships

There is no iOS simulator in a cloud session. To look at a screen anyway:

```bash
tools/web-preview/run.sh /path/to/outdir
```

It copies `mobile/` to a temporary folder, installs react-native-web there,
replaces native-only modules (database, camera scanner, purchases, OCR, file
system) with stubs, and renders each screen with invented receipts:
`capture`, `review` (the form after a scan), `receipts`, `summary`,
`settings`, and the sheets `picker`, `feedback`, `paywall` and `lock`, dark and
light, 390 points wide. Not in the default set, but there to ask for: `editor`
(a saved receipt open), `receipts-empty`, `summary-empty`, `review-auto` (a
category the classifier chose, a rate worked out from the receipt),
`feedback-general` and `feedback-photo`. `SCREENS=picker,lock` renders only
those; `SCALE=2 HEIGHT=844` makes screenshots a person will look at, and
`WIDTH=375 HEIGHT=667` is an iPhone SE, the smallest screen the app supports.
The `store-*` screens are the App Store slides' captures (D-126, and the
screenshots section below). `DEV=1` opens with developer options unlocked, so `settings` shows the
Developer section (on the web the positions module is absent, so its switch
shows disabled with the reason). It also prints where
Capture ends, against the iPhone 14's room for it. **About 40 seconds, free**, and the
app itself is never touched. Add a screen by adding a case to
`tools/web-preview/harness.tsx`.

What it is not: a device test. Fonts, switches and the keyboard are
react-native-web's, not iOS's, and nothing that needs a native module works. It
answers "does this layout hold together", which until D-119 nobody could ask
before Tyler's phone did.

---

## Iterate on the device

**Default: publish an update, don't run a dev server.** Dispatch `step: update`,
then open the dev client — the published update appears in its launcher and
launches with no server involved. See D-014.

If live reload is genuinely worth it for a heavy editing session, a dev server
still works from a Codespace:

```bash
cd mobile && npx expo start --dev-client --tunnel
```

`--tunnel` is required, since the dev server is never on the phone's local
network. The terminal must stay alive for the whole session, which is why this
is the exception rather than the default.

---

## Publish taxtrail.app — Cloudflare, one-time

The domain is on Cloudflare Registrar, so DNS is already Cloudflare's. Reasoning
for this split is D-029; do these in order, each is verifiable on its own.

### 1. Email routing (do this first — it is the App Store blocker)

**The dashboard wording moves around.** Depending on the account you will find
this at **Compute → Email Service → Email Routing** (newer) or under the domain
itself at **Websites → taxtrail.app → Email → Email Routing** (older). If there
is no "Onboard Domain" button, you are on the older UI — use "Get started"
there; it does the same thing.

Order matters, and it is not obvious:

1. **Add a destination address** and click the verification link Cloudflare
   emails to it. Until that link is clicked, **every routing rule stays
   disabled** — that is documented behaviour, not a bug.
2. **Enable Email Routing on the zone.** This is the step that writes the MX,
   SPF and DKIM records. Adding a destination address alone does *not* do it.
3. **Create the rules**: pattern `support` → forward to the verified inbox, plus
   a catch-all to the same place.

**Diagnosing "the DNS records are empty".** Do not wait for propagation — a zone
on Cloudflare's own nameservers has no propagation delay for its own resolver.
Ask public DNS directly:

```bash
curl -sS -H 'accept: application/dns-json' \
  "https://cloudflare-dns.com/dns-query?name=taxtrail.app&type=MX"
```

An empty `Answer` with an SOA in `Authority` means the records genuinely do not
exist, so step 2 did not complete. This is what happened on 2026-08-10.

**Or let the workflow do it** — `.github/workflows/cloudflare.yml`, `step: email`
with `forward_to` set to the verified inbox. It enables routing, writes the
records, creates both rules, and reports whether the destination is verified.
`step: status` shows current DNS, routing state and rules without changing
anything.

### 2. Site hosting

Dispatch `.github/workflows/cloudflare.yml` with `step: pages`. It creates the
Pages project, deploys `site/` by direct upload, and attaches `taxtrail.app`.

Direct upload rather than the dashboard's "connect to Git" — linking a repo to
Pages needs a browser OAuth handshake with no API equivalent, and direct upload
runs from the same pipeline as everything else (D-031). The `site/` scoping is
unchanged and still the point: the retired PWA at the repo root is never served.

**Prerequisite, one time:** two repository secrets, Settings → Secrets and
variables → Actions:

| Secret | Where to get it |
|---|---|
| `CLOUDFLARE_API_TOKEN` | dash.cloudflare.com → My Profile → API Tokens → Create Token → Custom token |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard sidebar, or the hex string in the dashboard URL |

Token permissions — least privilege, four lines:

| Scope | Resource | Level |
|---|---|---|
| Zone | Zone | Read |
| Zone | DNS | Edit |
| Zone | Email Routing Rules | Edit |
| Account | Cloudflare Pages | Edit |

Restrict zone resources to `taxtrail.app`. Never paste the token into a chat —
it belongs only in the GitHub secret, the same rule as `EXPO_TOKEN`.

### 3. Switch the app and the listing over — only after step 2 answers 200

```bash
curl -sSL -o /dev/null -w "%{http_code}\n" https://taxtrail.app/privacy.html
```

Must print `200`. Only then update `PRIVACY_URL` in
`mobile/src/components/FallbackPaywall.tsx` and the two URLs in
`docs/APP_STORE_LISTING.md`, and ship via `eas update`.

**Do not skip the check.** js r10 exists because the repo rename moved the Pages
path and left the paywall pointing at a 404 — and Guideline 3.1.2 requires a
working privacy link on the purchase screen.

### What NOT to do

**Never set a custom domain on this repo's GitHub Pages site.** GitHub then
redirects `fluke211.github.io/TaxTrail/` to it, which moves the origin. The
retired PWA's `localStorage` — holding Tyler's unexported receipts — is scoped to
`https://fluke211.github.io`, so the data would survive but nothing would be able
to read it. See D-029.

---

## Preview the website

The next version of taxtrail.app is built in **`site-next/`**, never in `site/`
(D-127). The production `pages` step uploads `site/` only, so `site-next/` can
sit on `main` for as long as it takes Tyler to look, and nothing a visitor sees
changes until he says yes. **Free**: a Pages preview deployment costs nothing,
and the workflow runs on a public repo's Actions minutes. Under two minutes.

### 1. Look at it locally first (free, about a minute)

```bash
tools/site-preview/run.sh site-next /path/to/outdir
```

It serves the folder the way Pages does (extensionless URLs, `_headers`, a real
404), renders every page at 390 pt and 1440 px in light and dark, and fails on
page errors, CSP violations, broken images, sideways scrolling, em or en dashes
and axe-core accessibility findings. Read the screenshots; a clean run is not a
look. `CF_DECODE=<file> node tools/site-preview/serve.js site-next <port>` also
imitates the zone's email obfuscation (D-033) with Cloudflare's own decoder, to
check the CSP does not break the support address on taxtrail.app.

Screens for the page come from `tools/web-preview` ("See a layout change before
it ships"): `SCALE=2 WIDTH=390 HEIGHT=844`, cropped to 780x1400 and written as
WebP at 780 and 390 wide. Check the sample receipts agree from one screen to
the next before using them: the stock `review` sample is a disputed total
(132.41 against 132.23) on purpose, for D-117.

### 2. Deploy the preview

Commit `site-next/` on a branch that is on GitHub, then:

```bash
gh api -X POST repos/Fluke211/TaxTrail/actions/workflows/cloudflare.yml/dispatches \
  -f ref=<branch> -f "inputs[step]=preview"
```

The step reads the project, **refuses** if `preview` would be the production
branch, deploys `site-next/` with `wrangler pages deploy --branch preview`,
then **fails** if the production deployment id changed, which a branch
deployment cannot do. It prints the URL as a notice and in the run summary,
and checks the pages, the assets and a real 404.

**The URL is `https://preview.taxtrail-arf.pages.dev`.** The project's
subdomain is `taxtrail-arf`, read from the API. `taxtrail.pages.dev` is
somebody else's site (a Canadian tax project), so do not send anyone there.
Every deployment also gets its own hash URL, in the log.

Pages marks preview deployments `noindex`; the step prints the header so that
is checked rather than assumed. A preview is public to anyone with the link,
and it is unlisted, not private.

### 3. Put it live, only after Tyler says yes

One PR on a branch reset from `main`:

```bash
git rm -rq site && git mv site-next site
```

Merge it, then dispatch `step: pages` from `main` (production), then
`step: verify`. After that, `step: preview` reports that there is nothing to
preview until the next `site-next/` exists, which is correct.

Checks after it is live, on Tyler's iPhone if he is there: the Smart App
Banner shows at the top of Safari; tapping "Email me when there's news" opens
Mail with the subject "Keep me posted" (Cloudflare's obfuscation rewrites that
link, and its decoder keeps a subject if the encoder put it in the payload,
which has not been seen yet); and a link pasted into Messages shows the card
from `assets/og.png`. Optionally, App Store Connect's Marketing URL can then
be set to `https://taxtrail.app`.

**Never** dispatch `pages` from a branch: it deploys whatever `site/` holds on
that branch to production.

---

## Apple credential work (rare)

Needed when certificates expire (**31 May 2027**), a new test device is added,
or signing breaks. Cannot run in CI — `eas credentials` has no non-interactive
mode.

1. Create a Codespace on `main`. Setup runs `npm install` in `mobile/`.
2. In the terminal:
   ```bash
   npm i -g eas-cli
   eas login --no-browser
   ```
   `--no-browser` is essential. The default OAuth flow redirects to
   `http://localhost:<port>` **inside the container**, which a phone browser
   cannot reach.
3. Then:
   ```bash
   cd mobile && eas credentials:configure-build -p ios -e development
   ```
   Answer the Apple ID, password, and 2FA prompts. Say yes to generating a
   distribution certificate and registering the bundle identifier; select the
   target device.
4. Delete the Codespace afterward — idle ones consume the storage allowance.

Everything created is stored on Expo's servers, not in the Codespace.

---

## Test a purchase

**TestFlight builds do not need a sandbox account.** This is the thing that
gets re-derived every time, because Apple's own help page describes signing
into a Sandbox Apple Account and that is about a *different* build type.

- **TestFlight build** — runs against the sandbox backend using the tester's
  **real** Apple Account. The purchase sheet is headed "TestFlight" and says
  "For testing purposes only. You will not be charged for confirming this
  purchase." Seeing your own Apple ID on that sheet is the CORRECT outcome,
  not a misconfiguration. Do not sign out of Media & Purchases.
- **Development build** (the EAS dev client) — this is what consumes
  `Settings → Developer → Sandbox Apple Account`. Sign in there with a
  sandbox tester.

Either way, **never sign into iCloud with a sandbox account.** The three
logins are separate: iCloud (Settings → your name), Media & Purchases
(Settings → your name → Media & Purchases), and the Sandbox slot above.

### Renewal speed differs between the two, and it looks like a bug

| Environment | Renewal | Stops after |
|---|---|---|
| TestFlight | 1 per **day**, whatever the real duration | 6 renewals |
| Sandbox (dev build) | minutes — 1 month ≈ 5 min, 1 year ≈ 1 hour | 6 renewals |

So on TestFlight nothing renews for a day. That is expected; do not go looking
for a broken subscription.

### What still needs a sandbox tester

Clearing purchase history (only possible on a sandbox account, so it is the
only way back to a never-purchased state), billing-failure and
renewal-failure scenarios, and non-US storefronts.

Sandbox testers are scoped to the whole App Store Connect **team**, not to an
app, so the same accounts serve every app on the account. Their name, email
and password **can never be edited after creation** — only the region — so
make two or three at once and save the passwords immediately.

## Make App Store screenshots and the preview video

**The screenshots no longer need the phone or a Mac (D-126).** The 1.0.1 set
was rendered from the real screens in a cloud session:

    SCALE=3 HEIGHT=844 SCREENS=store-review,store-capture,store-picker,store-summary,store-export,store-split \
      tools/web-preview/run.sh /tmp/caps
    cp /tmp/caps/*.png tools/screenshots/captures/
    node tools/screenshots/build.js
    node tools/screenshots/measure-lines.js

The `store-*` screens are iPhone 14 screenshots in all but origin: 1170x2532,
an iOS status bar, the app's header and tab bar, the 47/34 pt safe area, and an
invented Austin business's receipts (no real brand on a store slide). Slide 1's
form is the app's own parser run over an invented receipt's text, not typed
values. `slots.json` names which capture and which scheme each slide uses.
**Cost: about two minutes, free.** What differs from a phone grab (font, switch,
a drawn status bar) is listed in `tools/screenshots/README.md`; retake a slide
on the phone if one of those matters.

**Read the upload size off the iPhone tab in App Store Connect** (1179x2556
today, D-106), not the 6.9-inch sizes in the older note below.

The preview video is a different matter: full procedure in
[`MAC_SETUP.md`](MAC_SETUP.md). The constraints that decide the shape of it, so
nobody re-derives them:

- **Apple requires iPhone screenshots taken on iOS**, and a **6.9-inch** set is
  mandatory for an iPhone app (1260×2736, 1290×2796 or 1320×2868 portrait).
  Android captures are not accepted, so Tyler's redroid/Maestro rig cannot
  produce store assets no matter how good it is.
- **Maestro drives simulators only** — physical iPhones are not officially
  supported — and simulators only run on macOS. A Mac is the whole path, not a
  convenience.
- **The iOS Simulator has no camera.** The capture flow cannot be exercised
  there. Screenshots go through the photo-library import path, with receipt
  images dragged onto the simulator window first. Simulator runs prove the UI
  and never the scanner, which is why the real corpus still has to come from a
  physical phone.

Cost: about 25 GB of disk on the borrowed machine (fully reclaimable), an
overnight Xcode download, and roughly an hour of setup. No money.

### Check the captions before uploading

    node tools/screenshots/build.js
    node tools/screenshots/measure-lines.js

The second one prints how every headline and sub-line actually breaks, and
exits nonzero if any of them ends with a single word on its own line. **Run it;
do not look at the PNGs and judge.** Three real defects shipped or nearly
shipped because they are invisible at full size, including a headline that had
read "29 categories, / mapped to real IRS / lines." since the day it was
written (D-106).

Cost: one headless Chromium render per slide, about four seconds for all six,
no npm dependency. It is not in CI, because CI does not build screenshots and
has no browser installed.

Fixing what it reports:

- **A sub-line orphan** is a width problem. The sub has `text-wrap: balance`,
  so usually the copy is just long; shortening it is enough.
- **A headline orphan is a COPY problem, always.** Every headline carries a
  hard `<br>` from the `\n` in `slots.json`, and `text-wrap: balance` cannot
  rebalance across a forced break. Shorten the words or move the break, and
  prefer shortening: the break is already at the only natural clause boundary.

## Get an App Review screenshot of the paywall

Apple wants "a screenshot of the In-App Purchase that clearly shows the item or
service being offered". The paywall is gated on `!pro` in both places that open
it (`SummaryScreen` and the Settings subscription card), so **you cannot reach
it while a test purchase is active**.

**Order matters, and getting it wrong costs a sandbox account.**

1. **Clear the entitlement.** Delete the app and reinstall.
   `Purchases.configure({ apiKey })` passes no `appUserID`, so RevenueCat uses
   an anonymous user ID held in app storage; deleting discards it and a fresh
   install starts a new anonymous user with no entitlements. Do NOT tap Restore
   Purchases afterwards. Confirmed working 2026-11-07.
2. **Take the paywall screenshot NOW, before testing any purchase.**
3. Convert it: `node tools/screenshots/review-shot.js <grab.png>`. A raw
   iPhone 14 grab is 1170x2532, which App Store Connect refuses, and Apple's
   rule here is "a screenshot that meets any of the screenshot specifications
   your app supports". This scales to 1179x2556 by width and pads the 5px
   remainder, so nothing a reviewer reads is stretched. Not `build.js`, which
   stamps a marketing caption over it.
4. One screenshot serves all three products, because the paywall shows all
   three options.
5. **Only then** sandbox-test purchases.

**Why step 2 comes before step 5.** The lifetime tier is a non-consumable, and
a non-consumable NEVER expires for a sandbox Apple ID. Buy it before taking the
screenshot and that account can never see the paywall again: the only way back
is a brand new sandbox tester (Users and Access, Sandbox, Test Accounts, on an
email with no Apple ID attached, then Settings, Apps, App Store, SANDBOX
ACCOUNT on the phone). Subscriptions lapse on their own under accelerated
sandbox renewal; the non-consumable does not.

**A black placeholder passes Apple's automated check.** `step: asc-iap`
reported `READY_TO_SUBMIT` across all three products while the screenshot was a
black image, because the completeness check only asks whether a file exists.
The requirement it fails is the human one. Also note "once you've uploaded a
screenshot, you can update it but not remove it", so a placeholder can be
replaced but never deleted.

---

## Check where an App Review submission really is

**Cost: free. Read-only.** Dispatch `.github/workflows/eas.yml` with
`step: asc-review`. It reads the app store versions, every review submission
and each submission's items through the App Store Connect API, using the key
already in repository secrets, and prints what each state means.

Use it instead of reading the web page, because the web page cannot tell these
apart: after a rejection and a resubmit it keeps the SAME submission ID and reads
"Last Updated By Apple" whether the app is queued, in review, or waiting on us.

The two states that mean the wait is OURS, not Apple's:

| State | Means |
|---|---|
| submission `READY_FOR_REVIEW` | Added but never sent. Nothing reaches Apple until Submit is pressed |
| submission `UNRESOLVED_ISSUES` | Rejected, waiting on a reply or a fix from us |

Anything else is Apple's: `WAITING_FOR_REVIEW` is the queue, `IN_REVIEW` is a
reviewer, and a version in `PENDING_DEVELOPER_RELEASE` is APPROVED and waiting
for Release to be pressed.

It cannot read App Review's messages: Apple publishes no API for them, so a
reviewer's question only ever shows on the web page.

**What a long wait does and does not justify.** Apple's own page says it reviews
"90% in less than 48 hours", and offers an expedited review only for
"extenuating circumstances, such as fixing a critical bug in your app or
releasing your app to coincide with an event you're directly associated with".
A slow queue is neither, so do not dress it up as one. Cancelling and
resubmitting gives the app a new submission date, which is not a way to the
front. A polite status question on the submission's App Review page costs
nothing and promises nothing.

---

## Read downloads, revenue and reviews without publishing them

**Cost: free. Read-only.** Two steps test what the existing keys can read and,
where they can, bring the figures back encrypted (D-130):

- `eas.yml`, `step: asc-reports-check`: customer reviews, App Analytics report
  requests, a daily sales report, and whether the key can list users (only an
  Admin key can).
- `revenuecat.yml`, `step: metrics-check`: the metrics overview, the customer
  list and the revenue chart.

The repository is public, so its logs are too. Make a key pair in the
session's scratchpad, pass the public half as `result_pubkey`, then decrypt
the `SEALED-BEGIN` block from the log with the private half:

```
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out priv.pem
openssl pkey -in priv.pem -pubout -out pub.pem
base64 -w0 pub.pem        # this string is result_pubkey
```

The blob is base64 JSON `{k, n, c}`: `k` is the AES key wrapped with RSA-OAEP
(SHA-256), `n` the AES-GCM nonce, `c` the ciphertext. Never commit `priv.pem`
and never paste figures into a PR, an issue or a log. They go to Tyler's
private brief only.

Sales reports also need the vendor number, from repository secret
`ASC_VENDOR_NUMBER`. Without it the step calls with a placeholder, and the
answer still shows whether the key is allowed sales reports at all. The step
never creates the App Analytics report request: that is a write, and it waits
for Tyler's yes.

---

## Put 1.0.1 on the App Store through the API

`step: asc-version` in `eas.yml`. **Free.** One run per mode, each needing
Tyler's yes except the plan:

1. Empty `confirm_version`: a read-only plan. It prints the versions, what
   each field would change from, the screenshot set (1.0's is
   `APP_IPHONE_61`, six slides), the unanswered age-rating questions and
   whether build 9 is valid.
2. `PROMO`: the season's promotional text, from `store/promotional_text.txt`,
   on the live version only. Apple allows that any time, without review.
   The seasonal lines are in `docs/APP_STORE_LISTING.md`; change the file,
   merge, run PROMO.
   `NOMINATE`: sends the featuring nomination in
   `store/1.0.1/nomination.json` through `POST /v1/nominations` (API 3.8 and
   later). Skipped if one with the same name exists; dates and text can be
   edited afterwards, the type and app cannot.
3. `PREPARE`: creates 1.0.1 (release MANUAL), sets subtitle, keywords,
   description, What's New and promotional text from
   `store/1.0.1/metadata/`, answers the age-rating questions in
   `store/1.0.1/age_rating.json`, and replaces the six screenshots from
   `store/1.0.1/screenshots/`. No build, no submission. Safe to re-run.
4. `SUBMIT`, after build 9 is processed and checked on TestFlight: attaches
   build 9, sets the review notes from `docs/app-review-notes.txt` and
   submits. Release stays MANUAL.

The metadata files are the source; `docs/APP_STORE_LISTING.md` shows the same
text with its reasoning, so change both together. The step refuses a field
over Apple's limit or with an em dash (D-076).

---

## Social auto-posting (Instagram and Facebook Reels)

**Cost: free.** `.github/workflows/social.yml` with `tools/social/post_reels.py`
and `social/queue.json` (D-134). It needs two repository secrets,
`META_PAGE_TOKEN` and `META_PAGE_ID`; without them every run stops politely.

**One-time setup, Tyler's** (phone except where marked):

1. Instagram app: add an account, create `@taxtrailapp` with a TaxTrail
   email, then Settings, Account type and tools, Switch to professional
   account, Business, category Software or App page.
2. Meta Business Suite (the portfolio he uses for VaultVision): create a
   Page named TaxTrail, category App page.
3. Business Suite, Settings, Accounts, Instagram accounts: connect
   `@taxtrailapp` to the TaxTrail Page.
4. Computer: developers.facebook.com, My Apps, Create app (type Business),
   add the Instagram use case "Manage messaging and content on Instagram"
   with Facebook Login, and the Pages use case for managing a Page. Leave it
   in development mode.
5. Computer: Graph API Explorer, pick the app, User token with
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `instagram_basic`, `instagram_content_publish` and `business_management`,
   Generate and allow the TaxTrail Page and `@taxtrailapp`. Then the Access
   Token Debugger, Extend Access Token, and in the Explorer with that long-lived
   token, `me/accounts`: copy the TaxTrail Page's `access_token` and `id`.
6. GitHub, Settings, Secrets and variables, Actions: `META_PAGE_TOKEN` (the
   Page token) and `META_PAGE_ID` (the Page id).

**Then, each post:** the video goes in `site/media/reels/` (MP4, H.264 and
AAC, 9:16, 1080x1920, 3 to 90 s), deployed with `step: pages`; a queue entry
gets `id`, `date` (UTC), `video`, `caption` and `approved: false`. A manual
run with `mode: dry-run` checks the token, the Page, the linked Instagram
account, the limit and the video URL. `approved` becomes true only after
Tyler's yes on that post, and the queue's `live` switch only after his yes to
posting at all. Captions: 2,200 characters at most.

---

## Resubmit after a rejection

`step: asc-resubmit`, in two runs. **Free.**

1. Empty `confirm_resubmit`: a read-only plan. It prints the version's state
   and attached build, whether the wanted build is valid and unexpired, the
   notes' length now and to set, and the submission's items with the rejected
   one counted.
2. `confirm_resubmit` = `RESUBMIT`: attaches the build, sets the review notes
   from `docs/app-review-notes.txt`, marks the rejected item resolved and
   resubmits the same submission. It stops at the first refusal and prints
   Apple's own error.

The build and version are `WANT_BUILD` and `WANT_VERSION` in the step. Edit
the notes file first: App Review messages cannot be answered through the API,
so anything Apple must read goes in the notes, 4,000 characters at most. The
step never cancels a submission, because first-time in-app purchases ride in
it (D-110). Afterwards, `step: asc-review` confirms the state.

---

## Add an outside tester to TestFlight (family and friends)

**Cost: nothing**, one Beta App Review per new build version (usually under a
day; later builds of the same version are often approved automatically).

Only App Store Connect **users** can be internal testers, and Tyler is the
team's only user. Anyone else, Mya included, is an **external** tester, which
needs an external group and a build that has passed Beta App Review.

`step: asc-testflight`:

- `testflight_action: read` lists every app's groups and testers, and
  TaxTrail's builds with their expiry and beta state. Testers appear as an
  opaque ID and a first initial only.
- `testflight_action: family-group` creates the external group "Family and
  friends" (public link, capped at 5), fills the test information, copies the
  Beta App Review contact from the App Store version's review details without
  printing it, sets "What to Test" on the newest unexpired build, adds that
  build to the group and submits it for Beta App Review. Safe to rerun: each
  part checks what is already there.
- `testflight_action: add-tester` with `beta_tester_id` adds a tester already
  known on the account (for example from VaultVision) and sends the invite.

**This repository is public, and so are its Actions logs and run inputs.**
Never pass a name or email to this step, and the step never prints one, the
review contact or the public link. **Tyler copies the link himself**: App Store
Connect, Apps, TaxTrail, TestFlight, Family and friends, Public Link. Then he
sends it to the tester, who opens it on their device, taps Accept in TestFlight
and installs.

First run 2026-11-28: group created, build 7 submitted (expires 2026-12-04, so
build 8 needs the same submission when it lands).

## Register a new device

Do it in a browser, not the CLI (`eas device:create` accepts no flags at all
and is purely interactive):

**expo.dev → account settings → Apple devices → Register Apple device**

Open the resulting link on the device being registered. Afterward the
provisioning profile must be regenerated to include it — see the credential
procedure above.

---

## Parser fixes

`mobile/src/lib/classifier.js` is the only copy that matters. **Do not port
anything back into `index.html`** — the PWA was retired at v5.5 (D-021) and
CLAUDE.md forbids touching it. This section used to say otherwise; it was wrong.

1. Add a regression fixture to `mobile/__tests__/` reproducing the bug. **Every
   reported parser bug gets a fixture** — that suite is the only thing keeping
   the classifier honest.
2. Fix `mobile/src/lib/classifier.js`.
3. `npm run test:unit` and `npm run test:synth` — both green, and the synthetic
   run must report no regressions against its baseline.
4. **Prove the fixture actually tests the fix.** `git stash push --
   src/lib/classifier.js`, re-run the suite, confirm the new tests FAIL, then
   `git stash pop`. A test that passes before and after documents behaviour
   rather than pinning a fix, which is worth knowing either way — but you
   should know which one you wrote.
5. Ship via OTA. Bump `JS_REVISION`.

### When the synthetic corpus goes quiet

If `npm run test:synth` reports 100% on every axis, it has stopped measuring the
parser and started measuring the generator. **Take the next hard case from
`__tests__/corpus/` — real Vision output — not from imagination.** That is how
the spaced decimal (`1. 49`) was found: it was sitting in `costco-1.txt` the
whole time, and the parser recovered the total on 12.6% of receipts carrying it
(D-045).

Add it as a named axis in `scripts/synth-corpus.js` and score it in
`scripts/score-synthetic.js`, so a failure names the format rather than the
receipt. Expect roughly half your guesses to be wrong — of the two axes added in
D-045, one was a real defect and the other was already handled. That is the
reason to measure both instead of fixing the one you assumed.

### Read receipts with real Apple Vision, in CI (D-114)

**Cost: nothing.** Standard macOS runners are free on public repositories. A
run takes about four minutes.

The workflow is `.github/workflows/ocr-bench.yml`. It runs on any push to the
work branch that touches `tools/ocr-bench/`, or by dispatch. Read the log with
`gh api repos/Fluke211/TaxTrail/actions/jobs/<job id>/logs`, and the images and
positions from the run's artifact.

- **Only drawn receipts or CC0 data.** The logs are public, and a real receipt
  carries names and card digits.
- The probe uses the app's own call and defaults. Change a Vision setting in the
  probe to see what it would do on the phone before spending a build on it.
- `node tools/ocr-bench/prototype/layout-test.js` scores the parser on the saved
  positions, today's text against rebuilt lines. `retro.js` replays every
  shipped parser version through the self-check.
- **The run itself scores 300 synthetic receipts** drawn with damage (D-116). It
  starts on any push that touches the parser, the self-check, the row rebuild or
  the generator, and prints the parser on today's text against rebuilt lines and
  what the self-check would show. To score a run here: download its artifact
  (`gh api repos/Fluke211/TaxTrail/actions/runs/<id>/artifacts`, then the zip),
  and `node tools/ocr-bench/score-bench.js specs.json read.json`. Its last
  table is the app itself with **Read with positions** on (D-124): what
  `positions.js` keeps, against today's text alone.
- **Turning Read with positions on for everyone** is one line,
  `READ_WITH_POSITIONS_DEFAULT` in `mobile/src/lib/positions.js`, shipped as an
  OTA: free, no build, back off the same way. Only after the phone test, and
  after deciding whether everyone's receipts keep the fragments (D-124).

---

## Wording and image paths, checked in CI

Two checks added 2026-09-02, both because the failure they catch is silent.

```bash
npm run test:prose    # no em or en dashes in user-facing text (D-076)
npm run test:paths    # a stored image path never reaches a consumer (D-075)
```

**`test:prose`** scans source under `src/`, the entry point, and the string
values in `app.json` (the iOS permission prompts there are shown verbatim in a
system alert). Comments are not scanned: they are written for whoever maintains
this, not for Tyler.

Its exemptions are structural, and adding one is not the way to make it pass:

| Exempt | Why |
|---|---|
| `scheduleC:` lines in `classifier.js` | IRS line labels in a data table. They are also copied onto every receipt row and into every export, so rewording them is a data migration |
| the dash class in `exporters.js` | `ascii()` names those characters because it strips them |

**Rewrite the sentence instead.** A full stop or a comma for prose; `·` between
a label and a value, which the app already used for the version stamp.

The comment stripper inside it is a character scanner, not a regex, and it
knows about regex literals. Both of those cost a round: a regex stripper blanked
half of `classifier.js` the first time, and reading `return /[",\n]/` as
division desynced the rest of `exporters.js`. If it ever reports a comment as
user-facing text, that is the bug, not the comment.

**`test:paths`** catches a stored path (`receipts/x.jpg`) passed straight to
`<Image>`, `getInfoAsync`, `deleteAsync` and friends without `resolveImage()`.
It only sees the one-line form; a path put in a variable first is the correct
shape and is not chased. It is a guard, not a proof.

### `test:cats` · the category count in the listing

```bash
npm run test:cats     # "<n> categories" in the copy equals the code (D-099)
```

Added 2026-10-20, after the number was wrong twice. The listing said 29, a copy
pass corrected it to 28 on the recorded ground that "Uncategorized" is the
absence of a category rather than one of them, and then a category was added
and 28 was wrong again. Nothing caught it, because App Store copy lives in a
Markdown file and a JSON file that no test read.

It derives the number from `CATEGORIES` minus the "Uncategorized" entry and
checks every `<n> categories` claim in `docs/APP_STORE_LISTING.md` and
`tools/screenshots/slots.json`. **So adding a category now fails CI until the
copy carries it**, which is the whole point: the copy is submitted to Apple and
read by customers, and a count nobody checks is a count that drifts.

It also fails if it finds NO count at all, so moving the wording past the
pattern cannot quietly switch the check off.

Cost: nothing. It reads two files and the category table.

---

## Recovering a lost project

If `mobile/` is ever missing, `setup-receiptsnap-mobile.sh` reconstructs it from
the deployed PWA. **The reconstruction is not EAS-linked** — no `projectId`, and
it emits the old bundle identifier. Prefer restoring `mobile/` from git history.
