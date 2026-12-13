#!/bin/sh
# Stoic's Toolkit — self-updating static site.
# Runs from nginx's /docker-entrypoint.d at container start: syncs once in the
# foreground (so nginx never starts empty), then keeps polling in the
# background. Each new build is downloaded from the public GitHub release
# "web-latest", sha256-verified, unpacked into its own directory and switched
# in with an atomic symlink rename, so visitors never see a half-copied site.
# No inbound access to the server is needed to deploy.
set -u
REPO="${STOIC_REPO:-Conexo-Casa/stoics-toolkit}"
TAG="${STOIC_RELEASE_TAG:-web-latest}"
ASSET="stoics-toolkit-web.tar.gz"
INTERVAL="${STOIC_SYNC_INTERVAL:-300}"
ROOT=/srv/stoic
# STOIC_BASE_URL overrides the release location (tests, mirrors).
BASE="${STOIC_BASE_URL:-https://github.com/${REPO}/releases/download/${TAG}}"

log() { echo "[stoic-sync] $(date -u +%FT%TZ) $*"; }

sync_once() {
  want=$(curl -fsSL --max-time 30 "${BASE}/${ASSET}.sha256" | awk '{print $1}') || { log "checksum fetch failed"; return 1; }
  echo "$want" | grep -Eq '^[0-9a-f]{64}$' || { log "bad checksum file"; return 1; }
  have=$(cat "$ROOT/current.sha256" 2>/dev/null || true)
  [ "$want" = "$have" ] && [ -e "$ROOT/current/index.html" ] && return 0
  tmp=$(mktemp -d "$ROOT/.dl.XXXXXX")
  if ! curl -fsSL --max-time 120 -o "$tmp/a.tgz" "${BASE}/${ASSET}"; then log "download failed"; rm -rf "$tmp"; return 1; fi
  got=$(sha256sum "$tmp/a.tgz" | awk '{print $1}')
  [ "$got" = "$want" ] || { log "checksum mismatch ($got != $want)"; rm -rf "$tmp"; return 1; }
  mkdir "$tmp/site" && tar -xzf "$tmp/a.tgz" -C "$tmp/site" || { log "extract failed"; rm -rf "$tmp"; return 1; }
  [ -f "$tmp/site/index.html" ] || { log "archive has no index.html"; rm -rf "$tmp"; return 1; }
  rel="$ROOT/releases/${want}"
  rm -rf "$rel"; mkdir -p "$ROOT/releases"; mv "$tmp/site" "$rel"; rm -rf "$tmp"
  ln -sfn "$rel" "$ROOT/current.new" && mv -Tf "$ROOT/current.new" "$ROOT/current"
  echo "$want" > "$ROOT/current.sha256"
  # keep the 3 newest releases
  ls -1dt "$ROOT"/releases/* 2>/dev/null | tail -n +4 | xargs -r rm -rf
  log "deployed ${want}"
}

mkdir -p "$ROOT"
for i in 1 2 3 4 5; do sync_once && break; sleep 5; done
[ -e "$ROOT/current/index.html" ] || log "WARNING: no site yet; will keep retrying"
( while :; do sleep "$INTERVAL"; sync_once; done ) &
