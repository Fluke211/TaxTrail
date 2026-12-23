"""Post one Reel a day to Instagram and the TaxTrail Facebook Page (D-134).

Run by .github/workflows/social.yml. Reads social/queue.json:

  {
    "live": false,                      the master switch; false = dry run always
    "posts": [
      {
        "id": "launch-1",
        "date": "2026-12-28",           UTC day it goes out
        "video": "launch-1.mp4",        file in site/media/reels/, served by taxtrail.app
        "caption": "...",
        "approved": false               true only after Tyler's yes on this post
      }
    ]
  }

A post is published only when ALL of these hold: the workflow runs in live
mode, queue "live" is true, the post is "approved", its date is today (or it
was named with post_id), its video answers 200 at its public URL, nothing was
published to the Instagram account in the last 20 hours, and Instagram's
content_publishing_limit has room. Anything else is a dry run, which only
reads: it checks the token, the Page, the linked Instagram account, the limit
and the video URL, and says what it would post.

Secrets (repository): META_PAGE_TOKEN, a long-lived Page access token for
the TaxTrail Page (no expiry, per Meta), and META_PAGE_ID. Never printed.
"""
import datetime, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = "https://graph.facebook.com/v25.0"
RUPLOAD = "https://rupload.facebook.com/video-upload/v25.0"
SITE = "https://taxtrail.app/media/reels/"
TOKEN = (os.environ.get("META_PAGE_TOKEN") or "").strip()
PAGE = (os.environ.get("META_PAGE_ID") or "").strip()
MODE = (os.environ.get("MODE") or "dry-run").strip()
ONLY = (os.environ.get("POST_ID") or "").strip()

queue = json.load(open("social/queue.json"))
LIVE = MODE == "live" and queue.get("live") is True


def call(method, url, params=None, headers=None):
    params = dict(params or {})
    data = None
    if method == "GET":
        params["access_token"] = TOKEN
        url = url + ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    else:
        params["access_token"] = TOKEN
        data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw or b"{}")
        except Exception:
            return e.code, {"raw": raw[:300].decode("utf-8", "replace")}


def err(d):
    e = d.get("error") or {}
    return f"{e.get('type')} {e.get('code')}/{e.get('error_subcode')}: {e.get('message')}" if e else json.dumps(d)[:300]


def need(code, d, what):
    if code >= 300 or "error" in d:
        print(f"::error::{what}: HTTP {code}. {err(d)}")
        sys.exit(1)
    return d


if not TOKEN or not PAGE:
    print("META_PAGE_TOKEN and META_PAGE_ID are not both set yet. Nothing to check; see the RUNBOOK, \"Social auto-posting\".")
    sys.exit(0 if MODE != "live" else 1)

print(f"mode: {'LIVE' if LIVE else 'dry run'} (input {MODE}, queue live={queue.get('live')})")

# 1. The Page and its Instagram account. Read-only.
page = need(*call("GET", f"{API}/{PAGE}", {"fields": "name,instagram_business_account{id,username}"}), "Reading the Page")
ig = (page.get("instagram_business_account") or {})
IG = ig.get("id")
print(f"Page: {page.get('name')}   Instagram: @{ig.get('username') or '(none linked)'}")
if not IG:
    print("::error::No Instagram professional account is linked to this Page.")
    sys.exit(1)

# 2. Room under Instagram's publishing limit (100 API posts per 24 h, per Meta).
code, lim = call("GET", f"{API}/{IG}/content_publishing_limit", {"fields": "quota_usage,config"})
usage = ((lim.get("data") or [{}])[0]) if code == 200 else {}
used = usage.get("quota_usage")
total = (usage.get("config") or {}).get("quota_total")
print(f"Instagram publishing limit: {used} of {total} used in the last 24 hours" if code == 200 else f"limit check: HTTP {code} {err(lim)}")

# 3. Anything published in the last 20 hours? One a day, never twice.
code, recent = call("GET", f"{API}/{IG}/media", {"fields": "id,timestamp", "limit": 5})
now = datetime.datetime.now(datetime.timezone.utc)
latest = None
for m in recent.get("data", []) if code == 200 else []:
    t = datetime.datetime.strptime(m["timestamp"], "%Y-%m-%dT%H:%M:%S%z")
    latest = t if latest is None or t > latest else latest
too_soon = latest is not None and (now - latest).total_seconds() < 20 * 3600
print(f"last Instagram post: {latest.isoformat() if latest else 'none'}" + ("  (under 20 h ago)" if too_soon else ""))

# 4. Which post.
today = now.date().isoformat()
posts = queue.get("posts", [])
post = next((p for p in posts if p.get("id") == ONLY), None) if ONLY else next((p for p in posts if p.get("date") == today), None)
if not post:
    print(f"No post {'named ' + ONLY if ONLY else 'dated ' + today} in social/queue.json. Nothing to do.")
    sys.exit(0)
url = SITE + post["video"]
print(f"\npost {post['id']}  date {post.get('date')}  approved {post.get('approved')}")
print(f"  video   {url}")
print(f"  caption {len(post['caption'])} characters: {post['caption'][:80]!r}...")
if len(post["caption"]) > 2200:
    print("::error::Instagram captions are limited to 2,200 characters."); sys.exit(1)
try:
    with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=30) as r:
        ctype = r.headers.get("Content-Type", "")
        size = int(r.headers.get("Content-Length") or 0)
    print(f"  video answers 200, {ctype}, {size} bytes")
except Exception as e:
    print(f"::error::The video is not reachable at its public URL: {e}"); sys.exit(1)

blockers = []
if not LIVE: blockers.append("dry run")
if not post.get("approved"): blockers.append("not approved by Tyler")
if too_soon: blockers.append("posted under 20 hours ago")
if used is not None and total is not None and used >= total: blockers.append("Instagram limit reached")
if blockers:
    print(f"\nNot publishing: {', '.join(blockers)}. Nothing was posted.")
    sys.exit(0)

# 5. Instagram Reel: container, wait for FINISHED (Meta: once a minute, up to 5 minutes), publish.
print("\nPublishing to Instagram.")
c = need(*call("POST", f"{API}/{IG}/media", {"media_type": "REELS", "video_url": url,
                                             "caption": post["caption"], "share_to_feed": "true"}), "Creating the Reel container")
cid = c["id"]
status = None
for _ in range(6):
    time.sleep(60)
    code, s = call("GET", f"{API}/{cid}", {"fields": "status_code"})
    status = s.get("status_code")
    print(f"  container {status}")
    if status in ("FINISHED", "ERROR", "EXPIRED"):
        break
if status != "FINISHED":
    print(f"::error::The Instagram container did not finish ({status}). Nothing was published.")
    sys.exit(1)
pub = need(*call("POST", f"{API}/{IG}/media_publish", {"creation_id": cid}), "Publishing the Reel")
print(f"  Instagram Reel published: {pub.get('id')}")

# 6. Facebook Page Reel: start, upload from the hosted URL, finish as PUBLISHED.
print("Publishing to the Facebook Page.")
st = need(*call("POST", f"{API}/{PAGE}/video_reels", {"upload_phase": "start"}), "Starting the Page Reel")
vid = st["video_id"]
req = urllib.request.Request(f"{RUPLOAD}/{vid}", data=b"", method="POST",
                             headers={"Authorization": f"OAuth {TOKEN}", "file_url": url})
try:
    with urllib.request.urlopen(req, timeout=180) as r:
        up = json.loads(r.read() or b"{}")
except urllib.error.HTTPError as e:
    up = {"raw": e.read()[:300].decode("utf-8", "replace")}
if not up.get("success"):
    print(f"::error::Uploading the Page Reel failed: {up}. Instagram is already published."); sys.exit(1)
fin = need(*call("POST", f"{API}/{PAGE}/video_reels", {"video_id": vid, "upload_phase": "finish",
                                                     "video_state": "PUBLISHED", "description": post["caption"]}),
           "Publishing the Page Reel")
print(f"  Facebook Page Reel published: {vid} {fin}")
