# traverse.news

Traverse City local news: original reporting in full, aggregated headlines from other desks (headline + dek + source pills + link out), events, and civic listings. Staff Desk manages sources by beat.

## Talk to Traverse News

Cloud coding agents on this repo are **not** Traverse News. Traverse News is Nick’s user-facing Grok Bot in the traverse.news Cursor chat: real browser, signed-in Facebook / Overheard tip wire, pages that **403 from datacenters** (e.g. Visit TC Simpleview).

**When a fetch is blocked:** do not invent events or quotes. Say in the PR and in user-visible status: **Need Traverse News to pull \<URL\> on the live computer.** There is no cloud→bot API yet — Nick + that chat is the bridge. Full handshake: [`AGENTS.md`](./AGENTS.md). Event lists land via `POST /api/desk/events/import`.

## Stack

- Next.js App Router + TypeScript
- Tailwind CSS v4
- Supabase (optional) for Postgres + Desk auth
- Cloudflare via `@opennextjs/cloudflare` + Wrangler
- Local JSON/memory seed when Supabase env vars are missing

## Quick start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Desk (local mode): [http://localhost:3000/desk/login](http://localhost:3000/desk/login)

- Email: `nick@traverse.news` (or `DEV_DESK_EMAIL`)
- Password: `desk` (or `DEV_DESK_PASSWORD`)

### Pull feeds

Enabled RSS and ICS sources:

```bash
# in the browser or with curl
curl -X POST http://localhost:3000/api/pull

# or
npm run pull
```

HTML, Facebook, and original sources are stored but not auto-fetched in v1. Aggregated cards never store full bodies from other desks.

## Routes

Public: `/`, `/whats-on`, `/civic`, `/story/[slug]`, `/email`

Desk: `/desk/login`, `/desk`, `/desk/sources/new`, `/desk/sources/[id]`, `/desk/originals`, `/desk/originals/new`, `/desk/originals/[id]`, plus Queue / Email / Editions

API: `POST /api/subscribe`, `GET|POST /api/pull`, Desk CRUD under `/api/desk/*` (including `/api/desk/originals`, `POST /api/desk/sources/research`, `POST /api/desk/events/import`)

## Environment

See `.env.example`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key for Auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional admin key |
| `DEV_DESK_PASSWORD` | Local Desk password when Supabase is unset |
| `DEV_DESK_EMAIL` | Local Desk email |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL |

Without Supabase vars the app seeds **beats and sources** only (empty stories/events), then fills the public site from `/api/pull`. Desk edits persist to `.data/store.json` during `next dev` / Node. On Cloudflare Workers, `TRAVERSE_DATA` KV holds the durable store.

## Supabase

1. Create a project.
2. Run `supabase/migrations/001_initial.sql` in the SQL editor.
3. Create a staff Auth user.
4. Set the env vars and redeploy.

Source catalog lives in `src/lib/data/seed.ts` (Traverse) and `src/lib/sites/ann-arbor/seed.ts` (Ann Arbor / Washtenaw). Feeds and beats only. Do not paste invented journalism into seed — write real pieces in Desk when ready.

## Second city (Ann Arbor / Washtenaw)

Same repo, **separate Worker + KV + Desk catalog**. Never write AA rows into Traverse `TRAVERSE_DATA`.

Coverage is Ann Arbor plus the Washtenaw towns that read as its suburbs: **Ypsilanti, Saline, Chelsea, and Dexter**.

| | Traverse | Ann Arbor / Washtenaw |
| --- | --- | --- |
| `SITE_ID` | `traverse` (default) | `ann-arbor` |
| Wrangler | `wrangler.jsonc` | `wrangler.ann-arbor.jsonc` |
| Seed | `src/lib/data/seed.ts` | `src/lib/sites/ann-arbor/seed.ts` |
| Wordmark | traverse.news | a2.news (placeholder until a domain is bought) |
| Letter | live from Desk | preview-only (`letterPreviewOnly`) |

```bash
# Local AA preview (empty catalog + researched feeds)
npm run dev:ann-arbor

# Isolation / branding checks
npm run test:site-config
```

**Preview:** [https://ann-arbor-news.nickperez.workers.dev](https://ann-arbor-news.nickperez.workers.dev)

AA KV (`ann-arbor-news-data` / `e0901286e33743c08638345e46080014`) and R2 (`ann-arbor-news-media`, `ann-arbor-news-backups`) already exist. Never reuse Traverse ids. Redeploy:

```bash
npm run deploy:ann-arbor
```

Desk **Cities** menu links each instance `/desk`. Same staff password for now. A city-only cultivator later: set `STAFF_SITES=ann-arbor` on that Worker.

**Worker already reads** (printed times only): City Legistar (`src_a2_legistar`), City newsroom headlines (`src_a2_news`), City of Ypsilanti / Saline / Chelsea official RSS, Saline Summit, Washtenaw Voice, The Ark event pages (`src_ark_events`), UMS season dates (`src_ums_events`, `time_unknown`), Marquee live events (`src_marquee_events`) and film clocks (`src_marquee_shows`), AADL upcoming cards (`src_aadl_events`), Washtenaw CivicClerk OData (`src_washtenaw_calendar`). AAPS Google ICS + Dexter Finalsite ICS → `/schools` (all-day = `time_unknown`, not 8:00 PM).

**Need a home-browser scrape** (datacenter 403 / JS / Facebook):

- https://www.annarbor.org/events/ (Simpleview — cloud 403)
- Pioneer / Skyline / Huron / Dexter ArbiterLive fronts
- Ypsilanti / Saline / Chelsea athletics fronts (`ypsigrizzlies.com`, Saline BigTeams, `chelseabulldogs.org`)
- YCS / Saline / Chelsea school calendars (no Worker ICS)
- Facebook / Overheard (signed-in browser only)
- Full Marquee / State Theatre grid if the homepage cards miss a printed clock (`michigantheater.org` is hijacked — do not use)

Land those with `POST /api/desk/events/import`, `/civic/import`, `/schools/import`, `/shows/import`, `/athletics/import` against the **AA** Desk token. Never invent times. Do not re-import AADL / Washtenaw CivicClerk / Dexter schools / city official RSS — the Worker already replaces those source ids.

## Cloudflare deploy

**Live:** [https://traverse-news.nickperez.workers.dev](https://traverse-news.nickperez.workers.dev)

Config: `wrangler.jsonc`, `cloudflare-worker.ts` (custom OpenNext entry + cron), `open-next.config.ts`, `public/_headers`.

```bash
npm run deploy
# runs: opennextjs-cloudflare build && opennextjs-cloudflare deploy
```

You must run `npx wrangler deploy` / `npm run deploy` after changing bindings in `wrangler.jsonc` so the Worker picks up the new KV namespace and cron.

Preview the Worker build locally:

```bash
npm run preview
```

### Persistent store (KV)

Pulled stories, events, Desk source edits, and email subscribers persist in Cloudflare KV. Binding name: **`TRAVERSE_DATA`**. Key: `app_data`.

This does **not** require Supabase. Local `next dev` still uses `.data/store.json` (or in-memory seed) when the binding is unavailable.

Create namespaces (once per account):

```bash
npx wrangler kv namespace create traverse-news-data
npx wrangler kv namespace create traverse-news-data --preview
```

Put the returned ids into `wrangler.jsonc`:

```jsonc
"kv_namespaces": [
  {
    "binding": "TRAVERSE_DATA",
    "id": "<production id>",
    "preview_id": "<preview id>"
  }
]
```

Then regenerate types and deploy:

```bash
npx wrangler types --env-interface CloudflareEnv
npm run deploy
```

Verify a pull lands in KV and shows on the homepage:

```bash
curl -X POST https://traverse-news.nickperez.workers.dev/api/pull
# response includes "persisted":"kv"
curl https://traverse-news.nickperez.workers.dev/
# Around the bay should be live RSS (Ticker / IPR / 9&10), not seed placeholders
```

### Morning cron

Mon–Sat at **11:30 UTC** (7:30am EDT): `30 11 * * 1-6` in `wrangler.jsonc` → `cloudflare-worker.ts` `scheduled` handler POSTs `/api/pull` via the self service binding.

Mon–Sat every **15 minutes across UTC 12–14** (`*/15 12-14 * * 1-6`), wall-clock gated to **America/Detroit 8:00–9:00** (covers both EST and EDT; the old `0 12 * * 1-6` fired at 7:00am EST). POST `/api/desk/email/send` with `{"preview":true,"auto":true}` — Nick-only preview of a Desk-locked lead+Around only; unlocked ticks skip and retry. Does not mark the day publicly sent. Locking on Desk does not send. **Live send** is from Desk `/desk/email` (POST `{"live":true,"preview":false}` to the same route). Empty `{}` is rejected — mode must be explicit.

Test locally:

```bash
npx wrangler dev --test-scheduled
curl "http://localhost:8787/__scheduled?cron=30+11+*+*+1-6"
curl "http://localhost:8787/__scheduled?cron=%2A/15+12-14+*+*+1-6"
```

Secrets already set on the Worker for Desk demo mode: `DEV_DESK_PASSWORD`, `DEV_DESK_EMAIL`. Bind Supabase vars the same way when ready (optional):

```bash
npx wrangler secret put NEXT_PUBLIC_SUPABASE_URL
npx wrangler secret put NEXT_PUBLIC_SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

OpenNext deploys this app as a **Worker with static assets** (not classic Pages). Point a custom domain at the Worker in the Cloudflare dashboard when you want traverse.news on it.

## Editions archive

Each successful `/api/pull` writes (or refreshes) today's edition snapshot in the same `TRAVERSE_DATA` KV blob (`app_data.editions[]`).

- Date key: `YYYY-MM-DD` in **America/Detroit**
- One edition per day; later pulls the same day overwrite that day's snapshot so the archive matches the last homepage readers saw — **unless** Desk locked today’s Around slate (`around_locked`), in which case pulls keep the Desk mix and still refresh lead/events/civic
- Payload: lead (staff original only — empty if none), around-the-bay cards, tonight/community events, civic meetings (no third-party full bodies)
- Auto Around mixer prefers hard news (same `preferHardNews` path as the morning letter): RE cap 2, Eyes Only family cap 2, drop past letter/homepage heads, same-story title rewrites (~21 days), and entity follow-ups from title+dek (~120 days; Desk shows a “possible follow-up of …” badge)
- Desk: `/desk/editions` → pick/reorder/lock homepage Around (up to 18) via `POST /api/desk/editions/cards` (`around: [...]` lock, `around: null` reset to auto). Independent of the letter lock at `/api/desk/email/cards`
- Public: `/editions`, `/editions/[date]` (linked from the footer)

## Editorial

**Hard rule — never invent journalism.**

- Do **not** invent quotes, events, crashes, officials, or original articles.
- Seed data may include **real source records only** (beats, outlet names, feed/ICS URLs, enable flags, notes). No fake `Story` bodies. No fake bylines on fiction. No placeholder wire cards that point at outlet homepages instead of article permalinks.
- Homepage originals / “More from us” stay **empty** until a real piece is saved in the Desk. Empty layout is correct; do not invent copy to make the page look full.
- Around the bay and civic/events listings must come from a real RSS/ICS pull (real title, dek, permalink). If a pull has not run yet, show empty — not fabricated seed stories.
- Around the bay filters lifestyle columns/briefs/calendars and **mixes desks** (about 3 slots max per outlet) so one feed cannot dominate the homepage. Unattended pulls prefer hard news over soft memorial/lifestyle fillers; Desk can lock a custom mix on `/desk/editions`.
- **Tonight & What's on** = night-out (concerts, markets, festivals, Visit TC, Interlochen, TADL). **Civic** = government + school board only. Meeting titles never lead What's on.
- If there is no staff original, the homepage hero stays empty and **Around the bay** starts the page. Never promote another desk's crime story to the hero.
- `src/lib/data/scrub.ts` strips known invented seed IDs from KV on load. Do not reintroduce those slugs or placeholder journalism.
- **Desk originals workflow:** Nick drafts from a live pulled story (real title/dek/permalink → `source_urls[]`), edits in Desk, then publishes. Status is `draft | published`. Unpublished drafts never appear on the public site. Publish writes an `is_original` story with public byline **By traverse.news** (staff name stays Desk-only). Optional `POST /api/desk/originals/[id]/generate` uses `OPENAI_API_KEY` when set; without it, Nick writes the body himself. Generation must not invent quotes or facts beyond the cited source.

## Desk originals

1. Pull feeds so Around the bay has live items.
2. Desk → Originals → **Draft from a pulled story**.
3. Edit title/dek/body; keep `source_urls` accurate; run the checklist.
4. Optional: **Generate from source** if `OPENAI_API_KEY` is configured (still review — no invented quotes).
5. **Publish** → public `/story/[slug]` + homepage lead / More from us.
6. **Unpublish** or delete removes it from the public site.

### Smart add (sources)

On `/desk` and `/desk/sources/new`: paste a URL → **Research** → review card (name, homepage, feed, method, beat, enabled, notes) → confirm. Never silent insert. Detects RSS/Atom/ICS when present; otherwise `html`. Facebook → tip wire. Duplicates flagged by host/feed — actions are **Update existing source** (keep id/name/beat; replace homepage/feed/method/notes), **Add source**, or **Skip**.

### Browser event import (Visit TC / bot walls)

Cloud Agents cannot fetch bot-blocked calendars (e.g. Visit TC Simpleview → 403). **Do not invent events.** **Need Traverse News to pull this URL on the live computer** (see [`AGENTS.md`](./AGENTS.md) — Talk to Traverse News). Nick relays; there is no cloud→bot API yet.

```bash
# After Desk login cookie, or with Bearer token:
curl -X POST https://traverse-news.nickperez.workers.dev/api/desk/events/import \
  -H "Authorization: Bearer $DESK_IMPORT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "source_id": "src_visit_events",
    "replace": true,
    "events": [
      {
        "title": "Concert example",
        "starts_at": "2026-08-23T23:00:00.000Z",
        "place": "Downtown Traverse City",
        "url": "https://www.traversecity.com/event/example/123/"
      }
    ]
  }'
```

- Auth: Desk session cookie **or** `Authorization: Bearer` (`DESK_IMPORT_TOKEN` if set, else `DEV_DESK_PASSWORD`).
- Default `source_id`: `src_visit_events` (Visit TC Events — sports, community, concerts).
- `starts_at`: ISO with `Z`/offset, **or** naive `YYYY-MM-DDTHH:mm` treated as **America/Detroit** wall time (not Worker UTC). Relative words (`tomorrow`) are rejected.
- Recurring markets/brunches: prefer `{ "recurrence_weekdays": ["Wed","Sat"], "recurrence_time": "07:30" }` — expands next Detroit occurrences. Do not invent a next-day one-off.
- Replaces that source’s rows in KV when `replace: true` (default). Never invents missing titles/times — invalid rows are skipped.
- First handoff URL: https://www.traversecity.com/events/
- Do **not** re-import wrong Sunday rows for Saturday markets (Sara Hardy, Bubbly Brunch, etc.).

### Browser shows import (AMC / Bay / Old Town / City Opera)

Movies and live theatre live on `/shows`, never `/whats-on`. Cloudflare / IP blocks mean the Worker cannot pull AMC, Old Town Playhouse, the Bay Theatre JS app, or City Opera House. **Do not invent showtimes.** Group by title — do not dump a 14-screen grid as separate rows.

```bash
curl -X POST https://traverse-news.nickperez.workers.dev/api/desk/shows/import \
  -H "Authorization: Bearer $DESK_IMPORT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "source_id": "src_amc_cherry",
    "replace": true,
    "shows": [
      {
        "title": "Example Film",
        "starts_at": "2026-08-28",
        "times": ["1:00 PM", "4:00 PM", "7:00 PM"],
        "venue": "AMC Cherry Blossom 14",
        "url": "https://www.amctheatres.com/movie-theatres/traverse-city-mi/amc-cherry-blossom-14"
      }
    ]
  }'
```

- Source ids: `src_state_theatre`, `src_bay_theatre`, `src_elk_cinema`, `src_amc_cherry`, `src_oldtown`, `src_city_opera`, `src_alluvion`.
- State Theatre + Elk Rapids + The Alluvion have Worker HTML pulls; AMC / Bay / OTP / City Opera are import-only until a browser pull lands.
- The Alluvion (`src_alluvion`) — Worker reads Squarespace https://www.thealluvion.org/tickets. If empty, Desk import with that `source_id`.
- Date-only `starts_at` → midnight Detroit + blank clock display (never invent noon).

### Browser story import (Facebook alerts)

Cloud Agents do not scrape Facebook. **Do not invent posts.** Traverse News pulls official alert posts (Grand Traverse 911, GTCRC, BATA, and true Ticker-only tips) on the live computer and POSTs here. The homepage **Alerts** strip shows stories from `ALERT_SOURCE_IDS` (`src_gt911`, `src_gtcrc`, `src_bata_fb`, `src_bata`, `src_ticker_fb`) — 1–3 total, newest first; it stays hidden when empty. Those source ids never appear as Around the bay cards. Separate from The Ticker RSS (`src_ticker`) bay wire.

```bash
curl -X POST https://traverse-news.nickperez.workers.dev/api/desk/stories/import \
  -H "Authorization: Bearer $DESK_IMPORT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "source_id": "src_gt911",
    "replace": true,
    "stories": [
      {
        "title": "Power outage — west side TC",
        "dek": "Crews on scene. Avoid downed lines.",
        "url": "https://www.facebook.com/GrandTraverse911/posts/example",
        "published_at": "2026-08-23T18:00:00-04:00"
      }
    ]
  }'
```

- Auth: same as events import (`DESK_IMPORT_TOKEN` or `DEV_DESK_PASSWORD`).
- Default `source_id`: `src_gt911`. Also accepts `src_gtcrc`, `src_bata_fb`, `src_bata` (printed/GTFS), and `src_ticker_fb` (Ticker Facebook tips only). Agency Facebook URLs are inferred from the page path/id when importing.
- Always send `published_at` (agency post time). Homepage strip + `/alerts` date from that field and hide rows older than `ALERTS_MAX_AGE_DAYS` (3 America/Detroit calendar days). Freshness runs on snapshot **write and read** (`filterFreshAlertCards`) so a warm `public:home:v1` cannot keep showing pre-cutoff rows after deploy. Empty → strip hidden; never fall back to stale.
- Replaces that source’s story rows when `replace: true` (default). Does not wipe RSS / originals.
- Hand-add from Desk **Alerts** (`/desk/alerts`): paste URL + title (+ optional dek), `replace: false`. If the URL is already on the strip, API returns `409` + `needsConfirm` until `confirm: true` (Replace) or the editor Skips.
- RSS pulls preserve browser-imported alert stories for other source ids.

## Product rules (v1)

- Public nav: Today, What's on, Civic, plus morning email CTA
- Photos only on original stories, and only when they match
- Overheard in TC is On (Facebook tip wire, no scrape yet)
- TC Business News is Off (paywall)
- Morning email preview leads with an original when one exists; otherwise a live wire card
- Empty Sports / HS sports beats stay on the Desk only
- Editorial rule above is non-negotiable for seed, homepage, and Desk originals

## License

Private for now.
