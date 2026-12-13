// push — Web Push helpers. actions: vapid (public key, no auth needed) | test
import { cors, fail, json, requireUser, secret } from "../_shared/common.ts";
import { sendPush } from "../_shared/push.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");
  let b: { action?: string } = {};
  try { b = await req.json(); } catch { /* empty */ }

  if (b.action === "vapid") {
    const key = await secret("VAPID_PUBLIC_KEY");
    return key ? json({ key }) : fail(503, "Push notifications are not configured on this server.");
  }

  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  const { db } = auth;
  if (b.action === "test") {
    const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth");
    if (!subs?.length) return fail(400, "This device isn't subscribed to reminders yet.");
    let ok = 0;
    for (const s of subs) {
      const r = await sendPush(s, { title: "Stoic's Toolkit", body: "Reminders are working. \"No longer talk at all about the kind of man that a good man ought to be, but be such.\" (Meditations 10.16)", tag: "test" });
      if (r === "gone") await db.from("push_subscriptions").delete().eq("id", s.id);
      if (r === "ok") ok++;
    }
    return ok ? json({ sent: ok }) : fail(502, "The push service didn't accept the notification. Try turning reminders off and on again.");
  }
  return fail(400, "Unknown action.");
});
