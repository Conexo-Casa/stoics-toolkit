"""Apply any supabase/migrations/*.sql not yet recorded in the project's
migration history (Supabase Management API). Safe to run on every push: it
diffs against the live tracker, not against the last commit.

Usage: SUPABASE_ACCESS_TOKEN=... python3 scripts/apply_migrations.py [--dry-run]
"""
import json, os, re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = re.search(r'project_id\s*=\s*"([^"]+)"', (ROOT / "supabase" / "config.toml").read_text()).group(1)
API = f"https://api.supabase.com/v1/projects/{REF}/database/migrations"
H = {"Authorization": f"Bearer {os.environ['SUPABASE_ACCESS_TOKEN']}", "Content-Type": "application/json"}


def call(method, body=None):
    req = urllib.request.Request(API, data=json.dumps(body).encode() if body else None, method=method, headers=H)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or b"[]")


# The API stamps its own version on apply, so the migration NAME is the key.
applied = {m["name"] for m in call("GET")}
pending = [p for p in sorted((ROOT / "supabase" / "migrations").glob("*.sql")) if p.stem.split("_", 1)[1] not in applied]
print(f"{len(applied)} applied, {len(pending)} pending")
for p in pending:
    version, name = p.stem.split("_", 1)
    if "--dry-run" in sys.argv:
        print("would apply", p.name); continue
    try:
        call("POST", {"query": p.read_text(), "name": name})
    except urllib.error.HTTPError as e:
        print(f"FAILED {p.name}: HTTP {e.code} {e.read()[:400]!r}"); sys.exit(1)
    print("applied", p.name)
after = {m["name"] for m in call("GET")}
missing = [p.name for p in pending if p.stem.split("_", 1)[1] not in after]
if missing and "--dry-run" not in sys.argv:
    print("NOT RECORDED after apply:", missing); sys.exit(1)
