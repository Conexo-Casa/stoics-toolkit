# Stoic's Toolkit

**Applied Stoicism in your pocket.** Learn from Marcus Aurelius, map what is and isn't in your control, and get a daily plan with a Stoic approach to every task.

Free, ad-free and open source (AGPL-3.0) from [Conexo Casa](https://conexo.casa), an Arizona 501(c)(3) nonprofit. Built mobile-first as an installable Progressive Web App (PWA).

**Use it:** https://stoic.conexo.casa. On your phone, open the link and choose *Add to Home Screen*.
(Mirror: https://conexo-casa.github.io/stoics-toolkit/)

---

## The four tools

| | |
|---|---|
| **Stoic's Mentor** | 12 short lessons, from the dichotomy of control and the three disciplines to memento mori, the view from above and the evening review. Each has an original summary, a practice exercise, passages from the classic texts, and linked videos from the [Bygone Philosophy](https://www.youtube.com/@BygonePhilosophy) and [Aperture](https://www.youtube.com/@ApertureThinking) YouTube channels. Plus a curated reading list. |
| **Stoic's Checklist** | An AI coach interviews you, one question at a time, and builds your personal checklist: values, roles, goals, objectives, habits, and what is **in your control**, what you can **influence**, and what is **not in your control**. This becomes the assistant's memory. You can edit everything by hand too. |
| **Stoic's Assistant** | Every morning it builds your plan from your checklist, today's events on your calendar (**Google Calendar** via its private iCal address, or any **CalDAV** calendar) and yesterday's progress. Each task is scored for **relevance** and **importance**, tagged with what you control and a virtue, and given a practical Stoic **approach** and a **topic to reflect on**. It adds a daily "view from above" note drawn from current science and nature news, with a cited source, plus evening-review questions. It can send an optional **daily push reminder** and add tasks to your calendar. |
| **Stoic's Library** | The public-domain classics, readable offline with search, bookmarks and sharing: *Meditations* (George Long translation), Epictetus' *Enchiridion* (Higginson) and Seneca's *Of a Happy Life* and *Of Anger* (L'Estrange). Includes a daily quote. |

Mentor and Library work without an account. Checklist and Assistant need a free account so your data stays private to you.

## Architecture

Same framework as Conexo Casa's `conexo-network` app:

- **Frontend:** Vite 8 + React 18 + TypeScript + Tailwind + shadcn/ui (Radix), `vite-plugin-pwa` with a custom service worker (`src/sw.ts`) for offline use and Web Push.
- **Backend:** Supabase (Postgres with Row Level Security, Auth, and Deno Edge Functions).
  - `stoic-coach`: checklist interviewer (LLM tool calls write `checklist_items`).
  - `daily-plan`: builds the daily plan, and in scheduler mode sends the morning reminders.
  - `calendar`: connect a CalDAV calendar (read + add events, server-side recurrence expansion) or a read-only iCal link such as Google Calendar's secret address (recurrence, EXDATE and moved instances expanded in `_shared/icsfeed.ts`). Passwords and private links are AES-256-GCM encrypted at rest.
  - `push`: VAPID public key and test notification.
- **AI:** any OpenAI-compatible model via [OpenRouter](https://openrouter.ai) (default `anthropic/claude-haiku-4.5`). Each user has a daily usage cap.
- **Content:** `src/content/` (lessons, videos, reading list) and `public/library/*.json` (generated from Project Gutenberg plain text).

```
src/                React app (pages/, components/, content/, lib/, sw.ts)
public/library/     public-domain texts as JSON
supabase/
  migrations/       schema + RLS
  functions/        edge functions (+ _shared/)
scripts/            content builders, icon renderer, function deployer
tests/deno/         unit tests for the edge-function shared code
```

## Run it yourself

```bash
npm install
cp .env.example .env.local      # set VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                     # http://localhost:8080
npm run typecheck && npm run lint && npm run build
```

Self-hosting the web app: `deploy/www/` holds the Docker stack that serves
stoic.conexo.casa. It's an nginx container that polls the `web-latest` GitHub
release (published by `release-web.yml` on every push), verifies the sha256 and
switches versions atomically, so deploying needs no inbound access.

Self-hosting the backend:

1. Create a Supabase project and set `project_id` in `supabase/config.toml`.
2. Apply `supabase/migrations/*.sql` in order.
3. Provide these secrets, either as Edge Function secrets (env vars) or in Supabase Vault with the prefix `stoic_` (for example `stoic_OPENROUTER_API_KEY`):
   - `OPENROUTER_API_KEY`, optional `OPENROUTER_MODEL`
   - `CALDAV_ENC_KEY`: 64 hex chars (`openssl rand -hex 32`)
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:you@example.org`)
   - `CRON_SECRET`, and optional `AI_DAILY_LIMIT` (default 60)
4. Deploy the functions: `supabase functions deploy --project-ref <ref>`, or `SUPABASE_ACCESS_TOKEN=… python3 scripts/deploy_functions.py`.
5. Schedule reminders with `pg_cron` + `pg_net`: POST to `/functions/v1/daily-plan` every 15 minutes with header `x-cron-secret`.

Tests: `cd tests/deno && deno test -A .`

## Privacy

- Your checklist, coach conversation, plans and calendar connection are visible only to you (Row Level Security). The daily news note is shared by everyone and contains no personal data.
- Your CalDAV password or private calendar link is encrypted and never sent back to the browser. Use an app password where your provider offers one.
- No ads, no analytics, no tracking. Videos open on YouTube.
- The AI can make mistakes and is not a substitute for medical, legal, financial or mental-health care. In the US, call or text **988** if you are in crisis.

## Credits

- Texts: [Project Gutenberg](https://www.gutenberg.org): George Long (Meditations), T. W. Higginson (Enchiridion), Sir Roger L'Estrange (Seneca). All public domain.
- Videos © their creators ([Bygone Philosophy](https://www.youtube.com/@BygonePhilosophy), [Aperture](https://www.youtube.com/@ApertureThinking)). We only link to them. Please support their channels.
- Daily news note sources: ScienceDaily, NASA, BBC Science, Phys.org, Smithsonian (linked, never copied).

## License

[GNU Affero General Public License v3.0 or later](LICENSE). You may use, study, share and modify this app. If you run a modified version as a network service, you must offer your users its source code.

Copyright © 2026 Conexo Casa.
