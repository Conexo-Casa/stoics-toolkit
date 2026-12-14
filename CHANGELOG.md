# Changelog

All notable changes to Stoic's Toolkit. Versions follow [Semantic Versioning](https://semver.org/).

## [0.9.1] — 2026-12-13

### Added
- **Google Calendar.** Settings → Calendar has a new Google tab with step-by-step instructions. Paste
  your calendar's *Secret address in iCal format* and your daily plan includes your Google appointments.
  This covers repeating events (including deleted, moved and cancelled ones), all-day events and events
  that run past midnight. The private address is stored encrypted and never shown again. It works with
  other iCal links too (Outlook.com, Proton, iCloud public calendars).
- **"Add to calendar" for everyone.** Without a CalDAV calendar, a task can be opened in Google Calendar
  with everything filled in (tap Save), or downloaded as an .ics file for Apple Calendar or Outlook.
- Today offers to rebuild the plan once you connect a calendar, so your appointments show up straight away.

### Changed
- A "day" now runs from local midnight to the next local midnight, so 23- and 25-hour days around
  daylight-saving changes no longer miss or double-count events.
- The private-network guard for calendar addresses now also blocks the 100.64.0.0/10 range.

## [0.9.0] — 2026-12-13

First public release. Free, open source (AGPL-3.0), from Conexo Casa, an Arizona 501(c)(3) nonprofit.
Live at **https://stoic.conexo.casa** (mirror: https://conexo-casa.github.io/stoics-toolkit/).

### The four tools
- **Stoic's Mentor**: guided lessons on applied Stoicism in the spirit of Marcus Aurelius. Each one has
  a plain-language summary, a practice, and curated videos from the *Bygone Philosophy* and *Aperture*
  YouTube channels. There's also a suggested reading list.
- **Stoic's Checklist**: an AI coach interviews you, question by question, to map your values, roles,
  goals and the things you can and can't control. The result is the private memory the Assistant uses.
- **Stoic's Assistant (Today)**: a daily plan built from your checklist and your calendar. Each task is
  rated for relevance and importance and comes with a Stoic approach, a reflection topic and a daily
  "view from above" drawn from real science and world news. Push reminders arrive at a time you choose.
  It connects to any CalDAV calendar (Nextcloud, iCloud, Fastmail, SOGo and others), and passwords are
  stored encrypted.
- **Stoic's Library**: a reader for the public-domain *Meditations* (Long translation), Epictetus'
  *Enchiridion* and Seneca's *Moral Letters*, with search, bookmarks and offline reading.

### Platform
- Installable PWA, built mobile first. It works offline for lessons and the Library, and has a desktop
  layout with a top navigation bar.
- Email sign-up with confirmation and password reset, sent from `noreply@conexo.casa`.
- Logo set: Ionic column and laurel, with a Cinzel wordmark. It's generated from code by `scripts/make_brand.py`.
- Self-hosting: Supabase backend (migrations, edge functions, Vault-held secrets) plus a self-updating
  nginx container (`deploy/www/`) that follows the `web-latest` release.

### Known limitations
- The AI features need an account, and each account is capped at 60 AI calls per day.
- English only.
- The AI coach can make mistakes. It isn't medical, legal or financial advice.

[0.9.1]: https://github.com/Conexo-Casa/stoics-toolkit/releases/tag/v0.9.1
[0.9.0]: https://github.com/Conexo-Casa/stoics-toolkit/releases/tag/v0.9.0
