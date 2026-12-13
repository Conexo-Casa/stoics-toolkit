// Web Push (RFC 8291 aes128gcm + VAPID) via the standard web-push library.
import webpush from "npm:web-push@3.6.7";
import { secret } from "./common.ts";

let configured = false;
async function setup() {
  if (configured) return;
  const pub = await secret("VAPID_PUBLIC_KEY"), priv = await secret("VAPID_PRIVATE_KEY");
  if (!pub || !priv) throw new Error("Push is not configured (missing VAPID keys).");
  webpush.setVapidDetails((await secret("VAPID_SUBJECT")) || "mailto:hello@conexo.casa", pub, priv);
  configured = true;
}

export interface Sub { endpoint: string; p256dh: string; auth: string }

/** Send one notification. Returns "gone" when the subscription should be deleted. */
export async function sendPush(sub: Sub, payload: Record<string, unknown>): Promise<"ok" | "gone" | "error"> {
  await setup();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 6, urgency: "normal" },
    );
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return "gone";
    console.error("push error", code, (e as Error).message);
    return "error";
  }
}
