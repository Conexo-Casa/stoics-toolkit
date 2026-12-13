import { secret } from "./common.ts";

// AES-256-GCM for CalDAV passwords at rest. Key = CALDAV_ENC_KEY (64 hex chars),
// held only as an edge-function secret. Format: base64(iv[12] || ciphertext).

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("CALDAV_ENC_KEY must be 64 hex characters");
  return new Uint8Array(hex.match(/../g)!.map((h) => parseInt(h, 16)));
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key(): Promise<CryptoKey> {
  const raw = await secret("CALDAV_ENC_KEY");
  if (!raw) throw new Error("Calendar storage is not configured (missing CALDAV_ENC_KEY).");
  return crypto.subtle.importKey("raw", hexToBytes(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(plain)));
  const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length);
  return b64(out);
}

export async function decrypt(enc: string): Promise<string> {
  const all = unb64(enc);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, await key(), all.slice(12));
  return new TextDecoder().decode(pt);
}
