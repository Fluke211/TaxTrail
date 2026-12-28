"""App Store Connect: prepare and submit version 1.0.1 (eas.yml, step: asc-version).

Modes, chosen by the confirm_version input:

  (empty)   Read-only plan. Prints the versions, what 1.0.1 would change field by
            field, the screenshot sets, unanswered age-rating questions and the
            build. Changes nothing.
  PROMO     Sets only the promotional text on the version that is live now,
            from store/promotional_text.txt (the season's line). Apple allows
            that at any time without review.
  NOMINATE  Submits the featuring nomination in store/1.0.1/nomination.json
            (skipped if one with the same name exists). Apple lets the dates
            and text be edited afterwards, not the type or the app.
  PREPARE   Creates version 1.0.1 if it does not exist, sets subtitle, keywords,
            description, What's New and promotional text from
            store/1.0.1/metadata/, answers the age-rating questions listed in
            store/1.0.1/age_rating.json, and replaces the iPhone screenshots
            with store/1.0.1/screenshots/. Attaches no build, submits nothing.
  SUBMIT    Attaches build WANT_BUILD, sets the review notes from
            docs/app-review-notes.txt, and submits 1.0.1 for App Review.

Contact details in the review record are never printed: the log is public.
"""
import hashlib, json, os, sys, time, urllib.error, urllib.request

import jwt

KEY = open(os.environ["EXPO_ASC_API_KEY_PATH"]).read()
KID = os.environ["EXPO_ASC_KEY_ID"]
ISS = os.environ["EXPO_ASC_ISSUER_ID"]
APP = os.environ["ASC_APP_ID"]
MODE = (os.environ.get("CONFIRM") or "").strip()
WANT_VERSION = os.environ["WANT_VERSION"]
WANT_BUILD = os.environ["WANT_BUILD"]
LOCALE = "en-US"
BASE = "https://api.appstoreconnect.apple.com"
PKG = os.path.join("store", WANT_VERSION)
SHOTS = ["1-capture", "2-privacy", "3-categories", "4-summary", "5-export", "6-split"]

if MODE not in ("", "PROMO", "PREPARE", "SUBMIT", "NOMINATE"):
    print(f"::error::confirm_version must be empty, PROMO, PREPARE, SUBMIT or NOMINATE, not {MODE!r}.")
    sys.exit(1)

_tok = {"t": None, "at": 0}


def token():
    now = int(time.time())
    if not _tok["t"] or now - _tok["at"] > 600:
        _tok["t"] = jwt.encode({"iss": ISS, "iat": now, "exp": now + 1200, "aud": "appstoreconnect-v1"},
                               KEY, algorithm="ES256", headers={"kid": KID, "typ": "JWT"})
        _tok["at"] = now
    return _tok["t"]


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={
        "Authorization": f"Bearer {token()}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except Exception:
            return e.code, {"raw": raw[:300].decode("utf-8", "replace")}


def errors(d):
    return "; ".join(f"{x.get('code')}: {x.get('title')}. {x.get('detail')}"
                     for x in (d.get("errors") or [])) or json.dumps(d)[:300]


def need(code, d, what):
    if code >= 300:
        print(f"::error::{what}: HTTP {code}. {errors(d)}")
        sys.exit(1)
    return d


def text(name):
    return open(os.path.join(PKG, "metadata", name + ".txt")).read().strip()


def short(v, n=60):
    v = (v or "").replace("\n", " / ")
    return v if len(v) <= n else v[:n - 1] + "…"


# ---------------------------------------------------------------- the package
PACKAGE = {
    "subtitle": text("subtitle"),
    "keywords": text("keywords"),
    "description": text("description"),
    "whatsNew": text("whats_new"),
    "promotionalText": text("promotional_text"),
}
LIMITS = {"subtitle": 30, "keywords": 100, "description": 4000, "whatsNew": 4000, "promotionalText": 170}
for k, lim in LIMITS.items():
    if len(PACKAGE[k]) > lim:
        print(f"::error::{k} is {len(PACKAGE[k])} characters; Apple allows {lim}.")
        sys.exit(1)
    if "\u2014" in PACKAGE[k]:
        print(f"::error::{k} contains an em dash (D-076).")
        sys.exit(1)
LIVE_PROMO = open(os.path.join("store", "promotional_text.txt")).read().strip()
if len(LIVE_PROMO) > 170 or "\u2014" in LIVE_PROMO:
    print("::error::store/promotional_text.txt is over 170 characters or has an em dash."); sys.exit(1)
NOM = {k: v for k, v in json.load(open(os.path.join(PKG, "nomination.json"))).items() if not k.startswith("_")}
for k, lim in (("name", 60), ("description", 1000), ("notes", 500)):
    if len(NOM.get(k) or "") > lim or "\u2014" in (NOM.get(k) or ""):
        print(f"::error::nomination {k} is over {lim} characters or has an em dash."); sys.exit(1)
AGE = json.load(open(os.path.join(PKG, "age_rating.json")))
AGE = {k: v for k, v in AGE.items() if not k.startswith("_")}

# ---------------------------------------------------------------- read state
print("=== versions ===")
d = need(*call("GET", f"/v1/apps/{APP}/appStoreVersions?filter[platform]=IOS&limit=10"), "Reading versions")
versions = d.get("data", [])
for v in versions:
    a = v["attributes"]
    print(f"  {a.get('versionString'):<8} {a.get('appVersionState') or a.get('appStoreState')}")
live = next((v for v in versions if (v["attributes"].get("appVersionState") or v["attributes"].get("appStoreState"))
             in ("READY_FOR_DISTRIBUTION", "READY_FOR_SALE")), None)
target = next((v for v in versions if v["attributes"].get("versionString") == WANT_VERSION), None)


def version_loc(vid):
    d = need(*call("GET", f"/v1/appStoreVersions/{vid}/appStoreVersionLocalizations?limit=50"), "Reading localizations")
    return next((x for x in d.get("data", []) if x["attributes"].get("locale") == LOCALE), None)


def editable_app_info():
    d = need(*call("GET", f"/v1/apps/{APP}/appInfos?limit=10"), "Reading app infos")
    infos = d.get("data", [])
    for i in infos:
        st = i["attributes"].get("state") or i["attributes"].get("appStoreState")
        print(f"  app info {i['id'][:8]}: {st}")
    live_states = ("READY_FOR_DISTRIBUTION", "READY_FOR_SALE", "REPLACED_WITH_NEW_INFO")
    ed = [i for i in infos if (i["attributes"].get("state") or i["attributes"].get("appStoreState")) not in live_states]
    return ed[0] if ed else None


def info_loc(info_id):
    d = need(*call("GET", f"/v1/appInfos/{info_id}/appInfoLocalizations?limit=50"), "Reading app info localizations")
    return next((x for x in d.get("data", []) if x["attributes"].get("locale") == LOCALE), None)


def compare(label, current, wanted):
    same = (current or "").strip() == (wanted or "").strip()
    print(f"  {label:<16} {'unchanged' if same else 'CHANGE'}  now: {short(current)!r}")
    if not same:
        print(f"  {'':<16}            to:  {short(wanted)!r}  ({len(wanted)} chars)")
    return not same


print("\n=== app info (subtitle lives here) ===")
info = editable_app_info()
if info:
    il = info_loc(info["id"])
    compare("subtitle", il["attributes"].get("subtitle") if il else None, PACKAGE["subtitle"])
else:
    print("  no editable app info yet: it appears once version", WANT_VERSION, "exists")

print("\n=== age rating ===")
age_info = info
if age_info is None:
    d = need(*call("GET", f"/v1/apps/{APP}/appInfos?limit=10"), "Reading app infos")
    age_info = d["data"][0] if d.get("data") else None
age = None
if age_info:
    code, d = call("GET", f"/v1/appInfos/{age_info['id']}/ageRatingDeclaration")
    if code == 200:
        age = d["data"]
        unanswered = sorted(k for k, v in age["attributes"].items() if v is None)
        print(f"  unanswered: {', '.join(unanswered) or 'none'}")
        for k, v in AGE.items():
            print(f"  {k}: now {age['attributes'].get(k)!r}, package {v!r}")
    else:
        print(f"  HTTP {code}: {errors(d)}")

print(f"\n=== version {WANT_VERSION} ===")
if target:
    tv = target["attributes"]
    print(f"  exists: {tv.get('appVersionState') or tv.get('appStoreState')}, release {tv.get('releaseType')}")
    loc = version_loc(target["id"])
    cur = loc["attributes"] if loc else {}
    for k in ("keywords", "description", "whatsNew", "promotionalText"):
        compare(k, cur.get(k), PACKAGE[k])
else:
    print("  does not exist yet; PREPARE creates it (release MANUAL)")
    if live:
        lloc = version_loc(live["id"])
        cur = lloc["attributes"] if lloc else {}
        for k in ("keywords", "description", "promotionalText"):
            compare(k, cur.get(k), PACKAGE[k])

print("\n=== screenshots ===")
for f in SHOTS:
    p = os.path.join(PKG, "screenshots", f + ".png")
    print(f"  {f}.png  {os.path.getsize(p):>9} bytes")
src = target or live
if src:
    sloc = version_loc(src["id"])
    if sloc:
        d = need(*call("GET", f"/v1/appStoreVersionLocalizations/{sloc['id']}/appScreenshotSets?limit=50"), "Reading screenshot sets")
        for s in d.get("data", []):
            c2, d2 = call("GET", f"/v1/appScreenshotSets/{s['id']}/appScreenshots?limit=50")
            print(f"  on {src['attributes']['versionString']}: {s['attributes'].get('screenshotDisplayType')}: {len(d2.get('data', []))} screenshot(s)")

print("\n=== promotional text on the live version ===")
if live:
    _l = version_loc(live["id"])
    compare("promotionalText", (_l or {}).get("attributes", {}).get("promotionalText"), LIVE_PROMO)

print("\n=== featuring nominations ===")
noms = []
for _state in ("DRAFT", "SUBMITTED"):
    code, d = call("GET", f"/v1/nominations?filter[state]={_state}&filter[relatedApps]={APP}&limit=50")
    if code != 200:
        print(f"::error::Reading {_state} nominations: HTTP {code}: {errors(d)}")
        sys.exit(1)
    noms += d.get("data", [])
for n in noms:
    a = n["attributes"]
    print(f"  {a.get('state'):<9} {a.get('type'):<16} {a.get('name')!r}  {str(a.get('publishStartDate'))[:10]} to {str(a.get('publishEndDate'))[:10]}")
if not noms:
    print("  none yet")
print(f"  package: {NOM['type']} {NOM['name']!r}, {NOM['publishStartDate'][:10]} to {NOM['publishEndDate'][:10]}")

print(f"\n=== build {WANT_BUILD} ===")
d = need(*call("GET", f"/v1/builds?filter[app]={APP}&filter[version]={WANT_BUILD}&filter[preReleaseVersion.version]={WANT_VERSION}&limit=5"), "Reading builds")
builds = [b for b in d.get("data", []) if b["attributes"].get("processingState") == "VALID" and not b["attributes"].get("expired")]
print(f"  {'VALID, not expired' if builds else 'not uploaded or not valid yet'}")

if MODE == "":
    print("\nRead-only. Nothing was changed.")
    sys.exit(0)

# ---------------------------------------------------------------- PROMO
if MODE == "PROMO":
    if not live:
        print("::error::No live version to set promotional text on."); sys.exit(1)
    lloc = version_loc(live["id"])
    need(*call("PATCH", f"/v1/appStoreVersionLocalizations/{lloc['id']}", {"data": {
        "type": "appStoreVersionLocalizations", "id": lloc["id"],
        "attributes": {"promotionalText": LIVE_PROMO}}}), "Setting promotional text")
    print(f"\nPromotional text set on {live['attributes']['versionString']}. Nothing else changed.")
    sys.exit(0)

# ---------------------------------------------------------------- NOMINATE
if MODE == "NOMINATE":
    same = [n for n in noms if n["attributes"].get("name") == NOM["name"]]
    if same:
        print(f"\nA nomination named {NOM['name']!r} is already {same[0]['attributes'].get('state')}. Nothing was sent.")
        sys.exit(0)
    attrs = {k: NOM[k] for k in ("name", "type", "description", "notes", "publishStartDate", "publishEndDate",
                                 "deviceFamilies", "locales", "supplementalMaterialsUris", "hasInAppEvents",
                                 "launchInSelectMarketsFirst", "preOrderEnabled")}
    attrs["submitted"] = True
    rel = {"relatedApps": {"data": [{"type": "apps", "id": APP}]}}
    if NOM.get("territories"):
        rel["supportedTerritories"] = {"data": [{"type": "territories", "id": t} for t in NOM["territories"]]}
    d = need(*call("POST", "/v1/nominations", {"data": {"type": "nominations", "attributes": attrs,
                                                        "relationships": rel}}), "Submitting the nomination")
    a = d["data"]["attributes"]
    print(f"\nNomination sent: {a.get('state')}, {a.get('type')}, {a.get('name')!r}")
    sys.exit(0)

# ---------------------------------------------------------------- PREPARE
if MODE == "PREPARE":
    print(f"\nPreparing {WANT_VERSION}. Nothing is submitted.")
    if not target:
        d = need(*call("POST", "/v1/appStoreVersions", {"data": {
            "type": "appStoreVersions",
            "attributes": {"platform": "IOS", "versionString": WANT_VERSION, "releaseType": "MANUAL"},
            "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}}), "Creating the version")
        target = d["data"]
        print(f"  created {WANT_VERSION} (release MANUAL)")
    vid = target["id"]
    loc = version_loc(vid)
    attrs = {k: PACKAGE[k] for k in ("keywords", "description", "whatsNew", "promotionalText")}
    if loc:
        need(*call("PATCH", f"/v1/appStoreVersionLocalizations/{loc['id']}", {"data": {
            "type": "appStoreVersionLocalizations", "id": loc["id"], "attributes": attrs}}), "Setting the version text")
    else:
        d = need(*call("POST", "/v1/appStoreVersionLocalizations", {"data": {
            "type": "appStoreVersionLocalizations", "attributes": dict(attrs, locale=LOCALE),
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}}), "Creating the version text")
        loc = d["data"]
    print("  keywords, description, What's New and promotional text set")

    info = editable_app_info()
    if not info:
        print("::error::No editable app info after creating the version."); sys.exit(1)
    il = info_loc(info["id"])
    need(*call("PATCH", f"/v1/appInfoLocalizations/{il['id']}", {"data": {
        "type": "appInfoLocalizations", "id": il["id"], "attributes": {"subtitle": PACKAGE["subtitle"]}}}), "Setting the subtitle")
    print("  subtitle set")

    if AGE:
        code, d = call("GET", f"/v1/appInfos/{info['id']}/ageRatingDeclaration")
        need(code, d, "Reading the age rating")
        aid = d["data"]["id"]
        # Apple's reference does not yet say whether these new descriptors are
        # booleans or the NONE / INFREQUENT_OR_MILD / FREQUENT_OR_INTENSE enum
        # the older ones use. "No" is false for one and NONE for the other, so
        # a type refusal is retried once with NONE, and the log says which.
        code, d = call("PATCH", f"/v1/ageRatingDeclarations/{aid}", {"data": {
            "type": "ageRatingDeclarations", "id": aid, "attributes": AGE}})
        if code == 409 and all(v is False for v in AGE.values()):
            print(f"  false was refused ({errors(d)}); retrying with NONE")
            code, d = call("PATCH", f"/v1/ageRatingDeclarations/{aid}", {"data": {
                "type": "ageRatingDeclarations", "id": aid, "attributes": {k: "NONE" for k in AGE}}})
        need(code, d, "Answering the age rating")
        print(f"  age rating answered No: {', '.join(AGE)}")

    # Screenshots: replace every iPhone screenshot in the set the new version
    # carries (copied from 1.0), then upload the six in order.
    d = need(*call("GET", f"/v1/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets?limit=50"), "Reading screenshot sets")
    sets = [s for s in d.get("data", []) if (s["attributes"].get("screenshotDisplayType") or "").startswith("APP_IPHONE")]
    if len(sets) != 1:
        print(f"::error::Expected one iPhone screenshot set, found {[s['attributes'].get('screenshotDisplayType') for s in sets]}.")
        sys.exit(1)
    sid = sets[0]["id"]
    print(f"  screenshot set: {sets[0]['attributes'].get('screenshotDisplayType')}")
    d = need(*call("GET", f"/v1/appScreenshotSets/{sid}/appScreenshots?limit=50"), "Reading screenshots")
    have = [(x["attributes"].get("fileName"), x["attributes"].get("sourceFileChecksum")) for x in d.get("data", [])]
    want = [(f + ".png", hashlib.md5(open(os.path.join(PKG, "screenshots", f + ".png"), "rb").read()).hexdigest()) for f in SHOTS]
    if have == want:
        print("  screenshots already match the package; left as they are")
        print(f"\n{WANT_VERSION} is prepared. No build is attached and nothing is submitted.")
        sys.exit(0)
    for old in d.get("data", []):
        need(*call("DELETE", f"/v1/appScreenshots/{old['id']}"), "Removing an old screenshot")
    print(f"  removed {len(d.get('data', []))} old screenshot(s)")
    new_ids = []
    for f in SHOTS:
        p = os.path.join(PKG, "screenshots", f + ".png")
        blob = open(p, "rb").read()
        d = need(*call("POST", "/v1/appScreenshots", {"data": {
            "type": "appScreenshots", "attributes": {"fileName": f + ".png", "fileSize": len(blob)},
            "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": sid}}}}}), f"Reserving {f}")
        shot = d["data"]
        for op in shot["attributes"].get("uploadOperations") or []:
            part = blob[op["offset"]:op["offset"] + op["length"]]
            req = urllib.request.Request(op["url"], data=part, method=op["method"],
                                         headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
            with urllib.request.urlopen(req, timeout=120) as r:
                if r.status >= 300:
                    print(f"::error::Uploading {f}: HTTP {r.status}"); sys.exit(1)
        need(*call("PATCH", f"/v1/appScreenshots/{shot['id']}", {"data": {
            "type": "appScreenshots", "id": shot["id"],
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}), f"Committing {f}")
        new_ids.append(shot["id"])
        print(f"  uploaded {f}.png")
    for _ in range(30):
        states = []
        for i in new_ids:
            c, d = call("GET", f"/v1/appScreenshots/{i}")
            states.append(((d.get("data") or {}).get("attributes", {}).get("assetDeliveryState") or {}).get("state"))
        if all(s == "COMPLETE" for s in states):
            break
        if any(s == "FAILED" for s in states):
            print(f"::error::Apple refused a screenshot: {states}"); sys.exit(1)
        time.sleep(10)
    print(f"  processed: {states}")
    need(*call("PATCH", f"/v1/appScreenshotSets/{sid}/relationships/appScreenshots",
               {"data": [{"type": "appScreenshots", "id": i} for i in new_ids]}), "Ordering the screenshots")
    print(f"\n{WANT_VERSION} is prepared. No build is attached and nothing is submitted.")
    sys.exit(0)

# ---------------------------------------------------------------- SUBMIT
if MODE == "SUBMIT":
    if not target:
        print(f"::error::{WANT_VERSION} does not exist. Run PREPARE first."); sys.exit(1)
    if not builds:
        print(f"::error::Build {WANT_BUILD} is not a valid, unexpired build of {WANT_VERSION}."); sys.exit(1)
    vid = target["id"]
    need(*call("PATCH", f"/v1/appStoreVersions/{vid}/relationships/build",
               {"data": {"type": "builds", "id": builds[0]["id"]}}), "Attaching the build")
    print(f"  build {WANT_BUILD} attached")
    code, d = call("GET", f"/v1/appStoreVersions/{vid}/appStoreReviewDetail")
    notes = open("docs/app-review-notes.txt").read().strip()
    if len(notes) > 4000:
        print(f"::error::The review notes are {len(notes)} characters; Apple allows 4000."); sys.exit(1)
    if code == 200 and d.get("data"):
        rid = d["data"]["id"]
        need(*call("PATCH", f"/v1/appStoreReviewDetails/{rid}", {"data": {
            "type": "appStoreReviewDetails", "id": rid, "attributes": {"notes": notes}}}), "Setting the review notes")
        print("  review notes set")
    else:
        # A new version may carry no App Review contact. Copy 1.0's, field by
        # field; none of it is printed (the log is public).
        if not live:
            print("::error::No review details on this version and no live version to copy them from."); sys.exit(1)
        c2, d2 = call("GET", f"/v1/appStoreVersions/{live['id']}/appStoreReviewDetail")
        src_attrs = (d2.get("data") or {}).get("attributes") or {}
        keep = {k: src_attrs.get(k) for k in ("contactFirstName", "contactLastName", "contactPhone", "contactEmail",
                                              "demoAccountName", "demoAccountPassword", "demoAccountRequired")
                if src_attrs.get(k) is not None}
        if not keep.get("contactEmail"):
            print("::error::No App Review contact to copy from the live version; set it in App Store Connect."); sys.exit(1)
        keep["notes"] = notes
        need(*call("POST", "/v1/appStoreReviewDetails", {"data": {
            "type": "appStoreReviewDetails", "attributes": keep,
            "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}}),
             "Creating the review details")
        print("  review details copied from the live version (not printed), notes set")
    # Reuse a submission that is open and not yet sent, if there is one.
    code, d = call("GET", f"/v1/reviewSubmissions?filter[app]={APP}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW&limit=5")
    open_subs = d.get("data", []) if code == 200 else []
    if open_subs:
        sub = open_subs[0]["id"]
        print(f"  reusing open submission {sub[:8]}")
    else:
        d = need(*call("POST", "/v1/reviewSubmissions", {"data": {
            "type": "reviewSubmissions", "attributes": {"platform": "IOS"},
            "relationships": {"app": {"data": {"type": "apps", "id": APP}}}}}), "Opening a review submission")
        sub = d["data"]["id"]
    need(*call("POST", "/v1/reviewSubmissionItems", {"data": {
        "type": "reviewSubmissionItems",
        "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub}},
                          "appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}}), "Adding the version")
    d = need(*call("PATCH", f"/v1/reviewSubmissions/{sub}", {"data": {
        "type": "reviewSubmissions", "id": sub, "attributes": {"submitted": True}}}), "Submitting")
    print(f"  submitted: {d.get('data', {}).get('attributes', {}).get('state')}")
    print("\nRelease stays MANUAL: approval does not put it on sale.")
