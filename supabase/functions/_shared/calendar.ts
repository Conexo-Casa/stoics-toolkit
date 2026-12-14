// One place that knows the two kinds of connected calendar:
//   caldav — read + write (Nextcloud, Fastmail, iCloud, SOGo, Radicale…)
//   ics    — read-only private iCal link (Google Calendar's secret address, Outlook.com…)
// The ics link is itself a secret (anyone holding it can read the calendar), so
// it is stored encrypted in password_enc, like a CalDAV password.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { decrypt } from "./crypto.ts";
import { fetchEvents, type CalCreds, type CalEvent } from "./caldav.ts";
import { fetchFeedEvents } from "./icsfeed.ts";

export type ConnectedCalendar =
  | { kind: "caldav"; creds: CalCreds }
  | { kind: "ics"; url: string };

export async function loadCalendar(svc: SupabaseClient, userId: string): Promise<ConnectedCalendar | null> {
  const { data } = await svc.from("caldav_accounts").select("kind, calendar_url, username, password_enc").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  const secret = await decrypt(data.password_enc);
  if (data.kind === "ics") return { kind: "ics", url: secret };
  return { kind: "caldav", creds: { url: data.calendar_url, username: data.username ?? "", password: secret } };
}

export function calendarEvents(cal: ConnectedCalendar, startIso: string, endIso: string, tz: string): Promise<CalEvent[]> {
  return cal.kind === "ics" ? fetchFeedEvents(cal.url, startIso, endIso, tz) : fetchEvents(cal.creds, startIso, endIso, tz);
}

/** What the UI shows for a feed: the host only, never the secret path. */
export const feedLabel = (url: string) => {
  try { return new URL(url).hostname === "calendar.google.com" ? "Google Calendar" : new URL(url).hostname; } catch { return "iCal link"; }
};
