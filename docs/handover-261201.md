# SoMe — handover (1 Dec 2026)

For a new chat. Paste this file (or point the chat at `docs/handover-261201.md`) as the first message.
The older handover `docs/handover-261112.md` covers steps 17–18 in detail; this one is the current state.

**Your first jobs, in this order:**
1. Help the user understand the main flow of the app (section 5), so they can test and explain it.
2. Plan and run the Android test of the main flows on the live sites (section 8.1).
3. Plan and run the load test (section 8.2), after the user answers its three open decisions.

---

## 1. The project in one paragraph

SoMe is a mobile-first web app (installable PWA): a Wire-like chat plus real profiles inside private,
admin-approved communities, so people with a shared interest can talk and meet in real life. Client:
Peter (Petter Magnusson). Our team: Ahsan (the user) and colleagues. Two of the client's domains are
ours to run: **theirl.net** and **aiproduktion.se**. Each domain is a "site": its communities, logins and
members belong to that site. The public front page of each domain is a WordPress site; everything else
(`/login`, `/join`, `/communities`, `/<community>/...`) is the Next.js app. Data lives in Supabase.

## 2. Rules (do not break these)

**How the user wants the work done**
- Performance, code quality, security, scalability and load are non-negotiable. Read
  `.cursor/rules/` (performance, scaling, code-standards, architecture) before designing or coding.
- The UI design is frozen. Build behaviour, not new looks; small additions the client asks for are fine.
- **Never touch adult (swingers) communities, domains, data or features.** Check
  `docs/scope-boundaries.md` before any task. Peter may move aiproduktion.se to his own new domain
  (possibly adult). That move is his: we only gave him the guide (`docs/move-domain.md`). We never
  configure, debug or log in to his new domain.
- Do not commit, push or deploy unless the user says so. Work on `dev`, never directly on `main`.
  The user commits, merges dev → main, and the deploy runs from `main`.
- Write user-facing messages (to Peter) short and in simple words; the user often asks for them.
- What Peter asked for is the decision. If two sources disagree, name the conflict and ask.

**Safety rules for Claude**
- Never type a password or create an account on the live sites (theirl.net, aiproduktion.se). For live
  checks behind a login, the user logs in in the browser pane and Claude drives the checks. On dev
  (localhost / 127.0.0.1) throwaway test logins are fine (see section 9).
- The browser pane has no camera and no file picker. Keep the Claude window in front, or screenshots fail.
- Never sign out the user's own sessions.

**Database**
- No Docker. The local Supabase CLI is linked to the **dev** project only. **Never `supabase link` to
  prod.** Prod is migrated only by the deploy pipeline. Changes on prod by hand: the user runs SQL in
  the Supabase dashboard (prod project → SQL Editor); after changing a community by SQL, restart the app
  (`sudo systemctl restart some.service`), because community settings are cached in memory.
- Migrations only add (live-safe). Removals wait in `supabase/deferred/`.
- Clients and the service role have no grants on internal tables: read them through
  `security definer` functions. Every query is scoped by `community_id`, with explicit columns and a
  limit; one round trip per screen; RLS uses `(select auth.uid())`.

**Code**
- Next.js 16.3.6 with `cacheComponents`: cookies, headers, params and database reads go inside
  `<Suspense>`; `'use cache'` functions can't read the request. Read `node_modules/next/dist/docs/`
  before framework code. `src/proxy.ts` only refreshes the session; no database queries in it.
- Pages are thin (`src/app/`), feature code in `src/features/<domain>/`, shared UI in `src/components/`,
  clients and helpers in `src/lib/`. Server data comes from props, never copied into `useState`; writes
  call `updateTag`. No new packages without a measured reason.
- `npm run typecheck`, `npm run test:db`, `npm run db:types`, `node scripts/speed-all.mjs`.

## 3. Setup: environments, servers and accounts

| Part | Where / what |
|---|---|
| Live app | VPS 187.124.131.7 (Hostinger, Ubuntu 26.04, 2 cores, 8 GB, 2 GB swap). systemd `some.service` runs `next start` on 127.0.0.1:3000 from `/srv/some/current` (a release folder). |
| App settings (prod) | `/srv/some/shared/.env.production`: `SITE_HOSTS` (domain → site), `SITE_SENDERS` (site → noreply@ sender), `BREVO_API_KEY`, Supabase keys. Deploys never change it. |
| Deploys | GitHub Actions on `main` (`.github/workflows/deploy-prod.yml`): prod migrations → build → release through `/usr/local/bin/some-deploy` (user `deploy`, restricted key). Live build id is visible in the page HTML as `dpl=<sha>`. |
| nginx | `/etc/nginx/sites-available/some` (repo: `deploy/vps/nginx-some.conf`) + snippets in `/etc/nginx/snippets/`: `some-app.conf` (the app), `wp-common.conf`, `wp-page.conf` (page cache), `wp-theirl-net.conf`, `wp-aiproduktion-se.conf`. A catch-all refuses unknown names (http and https). One certificate (certbot, name `theirl.net`) covers theirl.net and aiproduktion.se. |
| WordPress | One install per domain in `/srv/wp/<domain>/public`, own Linux user `wp-<slug>`, own PHP-FPM 8.5 pool, own MariaDB database. Public pages `/`, `/pricing`, `/about`, `/contact`, `/cookies` served by WordPress with nginx page caching (5 min). Mail through Brevo (mu-plugin). Nightly backups to `/srv/wp-backups`. Details: `docs/wordpress.md`. |
| Supabase | Two projects: **dev** (linked to the CLI) and **prod**. Chat: browser → Supabase directly (RPC + Realtime channel `chat:{id}`), not through the VPS. |
| Email | Brevo (client's account), one API key for all sites; app sends its own codes (sign-up, reset) and notices. |
| SSH | Our own user **`ahsan`** (sudo) with key `C:\Users\Lenovo\.ssh\some_dev`: `ssh -i ~/.ssh/some_dev ahsan@187.124.131.7`. Peter uses `peter`; the old shared key `id_ed25519` will be removed from `peter` once Peter sends his own public key. The user runs server commands in **cmd** (not PowerShell): one command per line, no `;` chaining. |
| Dev | `npm run dev` (or the `dev-no-email` launch config: no emails sent) on localhost:3000 against the dev Supabase. 127.0.0.1:3000 is a second "browser" with its own cookies and acts as a main domain (site `main`). |

## 4. File map

**App routes (`src/app/`)**
- `login/`, `join/`, `communities/`: the main domain's own login (email only), sign-up and community list
  (your communities, plus visible ones to join; platform admins get a "Platform admin" button).
- `platform/`: the platform admin screen (all communities of the site, create a community, appoint admins).
- `[community]/page.tsx`: a community's public start page. `[community]/privacy`, `terms`.
- `[community]/(auth)/login`, `join`, `pending`: community login (username or email), join, the
  application while it waits.
- `[community]/(member)/`: everything for approved members: `chats/` (list, chat, DM, group info,
  calendar, notes, leave), `groups/`, `profiles/` (list, filter, swipe, profile, albums, ads, notes),
  `ads/`, `account/` (blocked, delete), `admin/` (applications, members, fields = profile builder,
  lists, settings = start page editor + community settings, stats).
- `manifest.ts` (installed app from main-domain pages, starts at `/communities`);
  `[community]/manifest.webmanifest` (installed app of one community).

**Feature code (`src/features/`)**: `account`, `ads`, `albums`, `auth` (all login/join/code/reset
actions in `auth/actions.ts`), `blocks`, `calendar`, `chats`, `communities` (start page, settings,
chooser, queries with `'use cache'`), `fields` (profile builder), `groups`, `membership`
(applications, approval), `notes`, `platform`, `profiles`.

**Helpers (`src/lib/`)**: `sites.ts` (Host → site via `SITE_HOSTS`), `domains.ts` (communities on their
own domain, `COMMUNITY_DOMAINS`), `auth/` (`dal.ts` session, `logins.ts` per-site logins and codes),
`email.ts` (Brevo), `rate-limit.ts`, `limits.ts`, `supabase/` (server, browser, admin clients, types),
`i18n/en.ts` (all texts).

**Database (`supabase/`)**: `migrations/` (43, newest `20261124130000_site_login.sql`), `tests/database/`
(27 pgTAP files; run with `npm run test:db`), `deferred/` (removals waiting).

**Server and WordPress (`deploy/`)**: `vps/` (nginx files, `some-deploy.sh`, `some.service`, the
`wordpress-*.sh` scripts: setup, clone, plugins, finish, switch, tune, check, backup; `wp-mu-plugins/`),
`wordpress/` (the theirl.net pages as block HTML, `apply-content.sh`, `fix-layout.sh`, `fix-branding.sh`).

**Docs (`docs/`)**: `backend-design.md` (decisions, schema), `backend-build-plan.md` (every step),
`User-Stories-and-Requirements.tex`, `scope-boundaries.md`, `vps-setup.md`, `wordpress.md`,
`move-domain.md` (+ `Move-Domain-Guide.docx`, Peter's guide), `load-test-plan.md`,
`prod-db-changes-steps-9-11.md`, `future-features-261111.md`.

**Scripts (`scripts/`)**: `test-db.mjs` (database tests), `speed-all.mjs` + `speed/` (query timings).

## 5. The main flow (explain this to the user)

**Words:** a **site** is one domain (theirl.net = site `theirl`, aiproduktion.se = site `aiproduktion`).
A **login** (email + password) belongs to one site. A **community** belongs to one site and has its own
members, groups, profile questions and admins. A **member** is a login's account in one community, with
its own username and profile. A **group** is a chat room inside a community.

1. **Visitor** opens `theirl.net/` (WordPress). "Get started" → `/join`, "Log in" → `/login`.
2. **Sign-up** (`/join`): email + password → a 6-digit code by email (from noreply@theirl.net) →
   logged in → `/communities`.
3. **Choose a community** (`/communities`): your communities, and the communities marked "Visible on the
   main page". Join → `/<community>/join`: logged in, it only asks a username and the consents.
4. **Application** (`/<community>/pending`): fill in the profile fields the admin requires (for example
   status, district), an application photo (camera "Taken in app" or upload), text and real names →
   Apply. With "Direct join" on, approval is immediate.
5. **Admin approves** (`/<community>/admin/applications`); the member gets a chat with the admin.
6. **Member** uses the app: Chats (groups, DMs, calendar, notes), Profiles (filter, swipe, albums,
   private notes and stars), Ads, Account (block list, delete account).
7. **Logging in later**: on the main domain `/login` with email → `/communities`; or on a community's
   page `/<community>/login` with username or email → its chats. A login with no account in that
   community goes to its join form.
8. **Admins**: community admin → `/<community>/admin` (applications, members, profile builder, lists,
   settings with the start page editor and "Visible on the main page", stats). Platform admin (Peter)
   → `/platform` via the button on `/communities`.
9. **Installed app**: from a community's page it opens that community; from the main pages it opens
   `/communities`.

## 6. What is done (all committed and live)

- Backend steps 1–16 (chat, profiles, groups, albums, ads, calendar, admin tools, consents, blocks,
  platform screen), step 17 (sites: addresses and logins per domain, our own email codes), feedback
  261111 and 261115 (step 18–19).
- Step 20 (client guide 261123): community start page editor; main-domain `/login`, `/join`,
  `/communities`; WordPress on both domains (pages, logo, menu, footer; hardening; Brevo mail; nightly
  backups; nginx page caching; public pages switched to WordPress; small WebP logo; local fonts; 404 for
  bot probes); installed app starts at `/communities`.
- Fixes after deploy: community login with a login that has no account there → join form; platform
  admin reachable without a community.
- Server: OS updates and reboot (kernel 7.0.0-44), old setup database copies removed, catch-all that
  refuses unknown domain names, our own SSH user `ahsan`.
- Measured: server answers in 11–19 ms; cached WordPress pages 3,000–4,500 requests/s; an app page
  ~97 requests/s on one Node process; home page ~43 KB.
- "Visible on the main page" is on for Biking Stockholm on both domains (demo community; Peter will
  delete it later).
- Guides: `docs/move-domain.md` / `Move-Domain-Guide.docx` (new domain gets its own nginx file and
  certificate; no forward); Peter's own extended guide with our answers:
  `C:\Users\Lenovo\Desktop\some-app-move-guide.doc`.

## 7. Where things stand now

- Live build = latest `main` (last commit `b44f9d1`). Working tree clean on `dev`.
- **Peter is testing** both sites. We sent him the answers to his 13 questions, the updated move guide,
  and steps to make his own SSH key and change the `peter` password.
- **Waiting on Peter:** his public SSH key (`some_peter.pub`) → we add it to `peter` and remove the old
  shared key; real privacy policy and terms; real texts for About and Contact (Pricing comes with
  billing later); his domain move (his job, with the guide); a real Android test on his side too.
- **After Peter's move, our job:** retire aiproduktion.se: remove its `SITE_HOSTS` entries (restart the
  app), its nginx block and port-80 names, its names from the theirl.net certificate (re-issue), its
  WordPress (`/srv/wp/aiproduktion.se`, database, pool, timer, snippet); update the repo
  (`nginx-some.conf`, the `sites=(…)` lists in `wordpress-finish.sh`, `wordpress-switch.sh`,
  `wordpress-tune.sh`); then tell Peter he can delete its DNS.

## 8. Next, in priority order

### 8.1 Android test of the main flows (live)
On a real Android phone (Chrome), one round on theirl.net and one on aiproduktion.se: the flow in
section 5 steps 1–7, plus: camera photo for the application and profile; chat in a group and a DM;
photo in chat; add to home screen, open from there, log out and in; forgot password; dark mode;
back button behaviour. Write the results as a checklist with screenshots of problems; fix on `dev`.

### 8.2 Load test
Plan: `docs/load-test-plan.md` (100 users online sending messages; send p95 < 100 ms, delivery
p95 < 300 ms, 0 lost messages). Three decisions are still open for the user: run it on the dev or the
live Supabase project (recommended: dev, if both are on the same Supabase plan); which plan each project
is on (Free or Pro decides the busy-phase rate); go-ahead to create 100 test accounts
(`load-N@test.invalid`) and remove them afterwards.

### 8.3 Later (no one is waiting)
- Monitoring with email alerts (site down, certificate < 14 days, disk, missed backup).
- Backups off the server (WordPress backups are only on the VPS; check Supabase backups per plan).
- A first draft of the privacy policy and terms from what the app actually stores, for Peter or a lawyer.
- Database test `02_profile_builder` fails because of dev-data edits (fix the test data).
- The app's "not found" page answers status 200 instead of 404.
- Remove `deploy/vps/wp-mu-plugins/theirl-preview.php` from the repo (no longer on the server).
- Brevo API key expires every 90 days: new key → `.env.production`, restart, then
  `sudo bash /home/peter/wp/wordpress-plugins.sh theirl.net aiproduktion.se`.
- Wait for Peter's spec before building: an ads builder (ad types and fields), user-to-user
  verification ("met IRL"), billing (then the Pricing page). Kadence Pro licence: Peter decides.

## 9. Useful commands

```
# Dev database (linked project), read or change:
npx supabase db query --linked -o json "<sql>" < /dev/null
# Migrations to dev:
npx supabase db push --dry-run < /dev/null   then   npx supabase db push < /dev/null
# Throwaway login on dev: sign up at http://127.0.0.1:3000/join (launch config dev-no-email), then set a known code:
npx supabase db query --linked -o json "update private.login_codes c set code_hash = private.code_hash(c.user_id,'246810') from public.logins l where l.user_id = c.user_id and l.email = '<test email>' returning c.kind" < /dev/null
# ... and delete it afterwards:
npx supabase db query --linked -o json "delete from auth.users where id in (select user_id from public.logins where email = '<test email>') returning id" < /dev/null
# Server (cmd on the user's PC):
ssh -t -i ~/.ssh/some_dev ahsan@187.124.131.7 "<command>"
# WordPress health check on the server:
sudo bash /home/peter/wp/wordpress-check.sh   (the scripts also ship with every release: /srv/some/current/deploy/vps/)
# Live build id:
curl -s https://theirl.net/login | grep -o 'dpl=[a-z0-9]*' | sort -u
```

Claude's memory for this project (`MEMORY.md` and `feedback-261123.md`) carries the history; it loads
by itself in a new chat.
