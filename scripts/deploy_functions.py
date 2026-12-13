"""Deploy edge functions through the Supabase Management API (no CLI needed).

Usage: SUPABASE_ACCESS_TOKEN=... python3 scripts/deploy_functions.py [name ...]
Uploads each function's index.ts plus every file in _shared/ and deno.json.
verify_jwt follows supabase/config.toml.
"""
import json, os, re, sys, uuid, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FN = ROOT / "supabase" / "functions"
cfg = (ROOT / "supabase" / "config.toml").read_text()
REF = re.search(r'project_id\s*=\s*"([^"]+)"', cfg).group(1)
TOKEN = os.environ["SUPABASE_ACCESS_TOKEN"]
names = sys.argv[1:] or sorted(p.name for p in FN.iterdir() if p.is_dir() and not p.name.startswith("_"))


def verify_jwt(name: str) -> bool:
    m = re.search(rf'\[functions\.{re.escape(name)}\]\s*\n\s*verify_jwt\s*=\s*(true|false)', cfg)
    return not (m and m.group(1) == "false")


for name in names:
    files = [(f"{name}/index.ts", FN / name / "index.ts"), ("deno.json", FN / "deno.json")]
    files += [(f"_shared/{p.name}", p) for p in sorted((FN / "_shared").glob("*.ts"))]
    meta = {"name": name, "entrypoint_path": f"{name}/index.ts", "verify_jwt": verify_jwt(name)}
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n{json.dumps(meta)}\r\n'.encode()]
    for rel, path in files:
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{rel}"\r\nContent-Type: application/typescript\r\n\r\n'.encode() + path.read_bytes() + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{REF}/functions/deploy?slug={name}",
        data=b"".join(parts), method="POST",
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": f"multipart/form-data; boundary={b}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            d = json.loads(r.read())
            print(f"{name}: {d.get('status')} v{d.get('version')} verify_jwt={d.get('verify_jwt')}")
    except urllib.error.HTTPError as e:
        print(f"{name}: HTTP {e.code} {e.read()[:300]!r}")
        sys.exit(1)
