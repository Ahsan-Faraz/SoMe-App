# SoMe — handover (15 Dec 2026)

For a new chat. First message in the new chat: **"Read docs/handover-261215.md, then CLAUDE.md,
AGENTS.md and your memory, and tell me you are ready."**
This replaces `docs/handover-261201.md` (still useful for history). No secrets are in this file:
passwords, keys and tokens live only on the server, in GitHub secrets and with the user.

---

## 0. Read these first (in this order)

1. `CLAUDE.md` and `AGENTS.md` (repo root): Next.js 16 is newer than your training; read
   `node_modules/next/dist/docs/` before framework code.
2. `.cursor/rules/` — `performance.mdc`, `scaling.mdc`, `code-standards.mdc`, `architecture.mdc`.
   Performance, security, code quality and load are non-negotiable.
3. `docs/scope-boundaries.md` — what we never touch (adult communities/domains).
4. This file, then as needed: `docs/backend-design.md` (decisions, schema), `docs/backend-build-plan.md`
   (every step), `docs/vps-setup.md` (server), `docs/wordpress.md` (WordPress + switch), 
   `docs/load-test-plan.md`, `docs/move-domain.md`.
5. Claude's memory for this project loads by itself (`MEMORY.md` + one file per topic). The newest
   files are `feedback-261212.md` and `feedback-261204.md`.

---

## 1. The project in one paragraph

SoMe is a mobile-first, installable web app (PWA): a Wire-like chat plus real profiles inside private,
admin-approved communities, so people with a shared interest can talk and meet in real life.
Client: **Peter** (Petter Magnusson). Our team: Ahsan (the user) and colleagues. Our domain is
**theirl.net**. Each domain is a "site" with its own communities, logins and members. The public pages
of theirl.net (`/`, `/pricing`, `/about`, `/contact`, `/cookies`, `/terms`) are WordPress; everything
else (`/login`, `/join`, `/communities`, `/platform`, `/<community>/...`) is the Next.js app. Data is
in Supabase. The demo community is **Biking Stockholm** (`/biking-stockholm`).

## 2. Domains

| Domain | Status | Ours? |
|---|---|---|
| **theirl.net** (+ www → 301 to theirl.net) | Live: WordPress front + the app. Site key `theirl`. | Yes — the only domain we check live. |
| aiproduktion.se | Retired from our server 3 Dec 2026 (nginx refuses it). Its data stays as site `aiproduktion`. | No longer. |
| thesatin.net | Peter's new domain (the aiproduktion site moved there, by an outside developer, 3 Dec). Own nginx file + own cert on the same VPS. | **No — never touch, check, debug or log in.** Possibly adult; see scope-boundaries. |
| some-app-mu.vercel.app | Our test site on Vercel, deploys the `dev` branch, uses the **dev** database. | Yes (testing only). |

DNS is at Oderland (cPanel, premium9.oderland.com). theirl.net: root A → 187.124.131.7, AAAA →
2a02:4780:c:ef62::1, www = CNAME to root. Never touch MX, TXT (SPF, DKIM, DMARC, Brevo) or nameservers.

## 3. Rules (do not break these)

**Work**
- The UI design is frozen (since Oct 2026). Build behaviour; small changes Peter asks for are fine.
- **Never touch adult (swingers) communities, domains, data or features.** Generic features (Couple
  statuses, 18+ toggle) stay generic.
- Never commit, push, merge or deploy unless the user says so. The user commits himself and asks
  Claude for a **one-line commit message**. Work on `dev`; `main` = live.
- What Peter asks for is the decision. If he is unclear, or a choice is made without him, list it as a
  question for Peter.
- The user often asks for short "one-liner messages for Peter": simple words, no technical detail.
- Never run prettier on the whole repo. Keep CRLF files CRLF (some files are CRLF, e.g.
  `ProfileAnswers.tsx`); edit scripts must handle `\r\n`.

**Safety (Claude)**
- Never type a password or create an account on live sites (theirl.net). For live checks behind a
  login, the user logs in in the browser pane; Claude drives the checks.
- On localhost/dev, throwaway test accounts are fine (`devtestMMDD@example.test`); never print their
  password in chat; delete them and their data afterwards (section 10).
- The browser pane has no camera and no file picker; it answers `window.confirm` with Cancel. Keep the
  Claude window in front: a hidden pane stops pages from starting (they never hydrate).
- Never sign out the user's sessions. Treat the user's email as private.
- Server commands: the user runs them himself over SSH, from **cmd.exe** — use **double quotes**
  around the remote command (single quotes break in cmd). Files copied from Windows have CRLF: strip
  with `sed -i 's/\r$//'` on the server before running scripts.

**Database**
- No Docker. The local Supabase CLI is linked to the **dev** project only. **Never `supabase link` to
  prod.** Prod gets migrations only through the deploy workflow. Hand changes on prod: the user runs
  SQL in the Supabase dashboard (prod project → SQL Editor).
- **Live-safe migrations:** only add (tables, defaulted columns, new functions, indexes). Never drop,
  rename or change the signature of anything the live build calls. Use a **new function name** instead
  of an overload (PostgREST errors on overloads, PGRST203). Removals wait as SQL in `supabase/deferred/`.
- `service_role` has no table grants by default; admin-client reads need an explicit grant in the
  migration. Clients have no grant on internal tables (e.g. `photos`): read through
  `security definer` RPCs.
- After changing a community by SQL on prod, restart the app (`sudo systemctl restart some.service`):
  community settings are cached in memory (`'use cache'`).
- Two `supabase db query` commands at the same time clash (temp-role login error): run them one by one.

**Code**
- Next.js 16 with `cacheComponents` + Activity (pages stay alive between visits), React 19.2.
  Cookies/headers/params/DB reads inside `<Suspense>`; `'use cache'` functions can't read the request.
  `src/proxy.ts` only refreshes the session.
- Pages thin (`src/app/`), feature code in `src/features/<domain>/`, shared UI in `src/components/`,
  helpers in `src/lib/`. A `'use client'` module can't export constants used by server components:
  shared style strings go in a plain module (e.g. `src/features/profiles/styles.ts`).
- Every query scoped by `community_id`, explicit columns, a limit, one round trip per screen; RLS uses
  `(select auth.uid())`. No new packages without a measured reason.
- Checks: `npx tsc --noEmit` (or `npm run typecheck`), `npm run test:db`, `npm run db:types`,
  `node scripts/speed-all.mjs`. There is no ESLint config.

## 4. Environments and how to reach them

| Part | Where / what |
|---|---|
| **VPS (prod)** | Hostinger, IP **187.124.131.7**, Ubuntu, 2 cores, 8 GB RAM, 2 GB swap. Firewall ufw, fail2ban. |
| **SSH** | Our user **`ahsan`** (sudo) with key `C:\Users\Lenovo\.ssh\some_dev`: `ssh -t -i ~/.ssh/some_dev ahsan@187.124.131.7 "<command>"` (`-t` because sudo asks the password). Peter has user `peter`. Root only from the Hostinger hPanel web console. The deploy uses user `deploy` with a restricted key (only `build`/`release`). |
| **App process** | systemd `some.service` runs `next start` on 127.0.0.1:3000 from `/srv/some/current` (a symlink to a release folder). One Node process on purpose (in-memory cache). Restart: `sudo systemctl restart some.service`. Logs: `sudo journalctl -u some.service -n 100`. |
| **Prod env file** | `/srv/some/shared/.env.production` (owner deploy, chmod 600, needs sudo to read). Template: `deploy/vps/env.production.example`. Keys: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SITE_HOSTS` (theirl.net=theirl,www.theirl.net=theirl, plus thesatin.net=aiproduktion for Peter's domain — leave it), `BREVO_API_KEY`, `SITE_SENDERS` (theirl=noreply@theirl.net, aiproduktion=noreply@thesatin.net), `EMAIL_FROM`, `WORDPRESS_TERMS_SITES=theirl`; `DEFAULT_COMMUNITY` and `COMMUNITY_DOMAINS` stay commented out. `NEXT_PUBLIC_*` changes need a redeploy; others a restart. Deploys never change this file. |
| **nginx** | `/etc/nginx/sites-available/some` (repo `deploy/vps/nginx-some.conf`), snippets in `/etc/nginx/snippets/` (`some-app.conf`, `wp-common.conf`, `wp-page.conf` page cache, `wp-theirl-net.conf`). Catch-all refuses unknown names on http and https. www.theirl.net → 301. `proxy_buffer_size 16k` (fixes 502 on big auth headers). The deploy does **not** touch nginx: nginx changes are installed by the user over SSH (`sudo nginx -t && sudo systemctl reload nginx`). thesatin.net has its own file — never edit it. |
| **TLS** | Let's Encrypt via certbot, cert name `theirl.net` (auto-renew). thesatin.net has its own cert. |
| **WordPress** | `/srv/wp/theirl.net/public`, Linux user `wp-theirl-net`, own PHP-FPM 8.5 pool, own MariaDB DB; Kadence theme (purposewrite's look). Pages Home 167, About 168, Contact 169, Pricing 171, Cookies 920, Terms 949. nginx page cache 5 min. Mail via Brevo (mu-plugin `some-mail`, key in `/srv/wp/theirl.net/secrets.php`). mu-plugins in repo `deploy/vps/wp-mu-plugins/`: `some-hardening`, `some-mail`, `some-install.php` (manifest + app tags + apple-touch-icon so "Add to Home Screen" from theirl.net/ installs the app). Install/update plugins: `sudo bash /srv/some/current/deploy/vps/wordpress-plugins.sh theirl.net`. Nightly backups `/srv/wp-backups`. Health: `sudo bash /srv/some/current/deploy/vps/wordpress-check.sh`. WP admin login = imported purposewrite account (Peter's). |
| **Supabase** | Two projects: **dev** (linked to the local CLI; also used by Vercel and localhost) and **prod** (only the deploy workflow and the user in the dashboard). Prod Auth: public sign-up OFF, confirm email ON, leaked-password check ON, min length 8, magic links ON, SSL enforced, daily backups. Chat goes browser → Supabase directly (RPC + Realtime `chat:{id}`). |
| **Email** | Brevo (Peter's account), transactional API key; senders noreply@theirl.net (SPF/DKIM/DMARC pass). The app sends its own 6-digit codes (sign-up, reset, change password) and notices (admin DM to applicant, 3 h throttle; welcome on approval). The key expires after 90 days unused: new key → env file, restart, then rerun `wordpress-plugins.sh`. |
| **GitHub** | Repo `Ahsan-Faraz/SoMe-App`, branches `dev` (work) and `main` (live). Issues via `gh`. Secrets for deploy: `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`, `VPS_HOST`, `PROD_DB_URL` (environment `production`). |
| **Local dev** | `.claude/launch.json` configs: `dev`, `dev-no-email` (no emails sent; use for tests), `two-sites`, `two-sites-prod` (production build; account-delete flows only work on a prod build). localhost:3000 against the dev DB. 127.0.0.1:3000 acts as a separate main-domain browser with its own cookies. |

## 5. Deployment (how a change goes live)

1. Build and test on `dev` (localhost + dev DB; migrations pushed to dev with
   `npx supabase db push --dry-run < /dev/null`, then without `--dry-run`).
2. Claude gives a one-line commit message; **the user commits and pushes `dev`** (Vercel test site
   updates by itself).
3. The user opens a PR dev → main and merges it (PR numbers so far up to #22).
4. GitHub Actions `.github/workflows/deploy-prod.yml` runs on the push to `main`:
   prod migrations (`supabase db push --db-url $PROD_DB_URL`) → build on the VPS (`deploy@VPS build
   <sha>`, live site untouched) → release (`release <sha>`, switch + restart, auto-rollback on failure).
   Server script: `deploy/vps/some-deploy.sh` → `/usr/local/bin/some-deploy`.
5. Check the live build id: `curl -s https://theirl.net/login | grep -o 'dpl=[a-z0-9]*' | sort -u`
   (= first 12 chars of the main commit).
6. Anything on the server outside the app (nginx, WordPress plugins, env) is a separate manual step
   by the user over SSH; the release ships the scripts in `/srv/some/current/deploy/`.

## 6. File map

**Routes (`src/app/`)**: `login/`, `join/`, `communities/` (main-domain login by email, sign-up,
community chooser; platform admins get a "Platform admin" button), `platform/` (create community with
first admin by email + username, appoint admins), `manifest.ts`. `[community]/page.tsx` (public start
page), `privacy`, `terms` (redirects to WordPress /terms on theirl), `manifest.webmanifest`.
`[community]/(auth)/login|join|pending` (community login by username or email, join, application).
`[community]/(member)/`: `chats/` (list, chat, DM, group info, calendar, notes), `groups/`,
`profiles/` (list, filter, swipe, profile, `[userId]/groups` = the admin "+" assign-groups screen,
linked, albums, ads, notes), `ads/`, `account/` (password, blocked, delete), `admin/` (applications,
members, groups, fields = profile builder, lists, settings = start page + community settings, stats).

**Features (`src/features/`)**: `account`, `ads`, `albums`, `auth` (`actions.ts`, `LegalLinks.tsx`,
`LogoutButton.tsx`), `blocks`, `calendar`, `chats` (`list.ts`, `queries.ts`, `ChatList.tsx`,
`ChatThread.tsx`, `useStickToBottom.ts`), `communities`, `fields` (profile builder; `types.ts` has
`REQUIRABLE_BUILTINS`), `groups` (`AssignGroups.tsx`, `AddList.tsx`), `membership`
(`CommunityApplication.tsx`, `ApplicationForm.tsx`, `MemberProfileScreen.tsx`), `notes`, `platform`,
`profiles` (`cards.ts`, `useCardPages.ts`, `ProfileList.tsx`, `ProfileEditor.tsx`, `ProfileView.tsx`,
`LinkedProfiles.tsx`, `required.ts`, `styles.ts`).

**Helpers (`src/lib/`)**: `sites.ts` (Host → site), `domains.ts`, `auth/` (`dal.ts`, `logins.ts`),
`email.ts` (Brevo), `rate-limit.ts`, `limits.ts`, `back.ts` (`backFrom`, `withBack`), `history.ts`,
`head-metadata.ts` (copies streamed manifest/app tags into `<head>` for iPhone install), `drafts.ts`
(unsent text kept on the device, cleared at logout), `photo-label.ts`, `theme.ts`, `supabase/`
(server, browser, admin clients, `database.types.ts`), `i18n/en.ts` (all texts).

**Database (`supabase/`)**: `migrations/` (56 files, newest `20261212120000_feedback_261212.sql`),
`tests/database/` (36 pgTAP files; `npm run test:db`), `deferred/`
(`20261110_drop_siteless_logins.sql`, `20261110_drop_siteless_platform.sql`).

**Server/WordPress (`deploy/`)**: `vps/` (nginx confs, `some-deploy.sh`, `some.service`,
`wordpress-*.sh`, `retire-aiproduktion.sh` (done), `wp-mu-plugins/`), `wordpress/` (theirl.net pages as
block HTML, `apply-content.sh`, `fix-layout.sh`, `fix-branding.sh`, `add-terms-login.sh`).

**Scripts**: `scripts/test-db.mjs`, `scripts/speed-all.mjs` + `scripts/speed/`.

## 7. Main flow (to explain or test)

Words: **site** = one domain; **login** = email + password on one site; **community** = belongs to one
site; **member** = a login's account in one community (own username and profile); **group** = a chat
room in a community.

1. Visitor opens theirl.net/ (WordPress): "Get started" → `/join`, "Log in" → `/login`.
2. Sign-up: email + password → 6-digit email code → `/communities`.
3. Choose a community → `/<community>/join` (username + consents; links to Privacy terms and Terms of use).
4. Application (`/<community>/pending`): message, camera photo (+ ID photo if asked), real names,
   "Create your profile" (required fields), sent when the profile is complete. Direct join = instant.
5. Admin approves (`/<community>/admin/applications`); welcome message; admin DMs email the applicant.
6. Member: Chats (groups, DMs, calendar, notes), Profiles (by latest activity, filter, swipe, albums,
   private notes/stars, linked profiles max 3), Ads, Account.
7. Admins: community admin `/<community>/admin`; group admins (shield) run their groups and use "+";
   platform admin (Peter) `/platform`.
8. Installed app: from a community page opens that community; from main pages/WordPress opens `/communities`.

## 8. What is done (all committed and LIVE — live build `a598373`, PR #22)

Steps 1–21 and all feedback rounds through 261212 are live. Most recent, in this chat (Dec 2026):

- **261208** (PR after 1caf614): info text, filter per person, required basic fields, group admins +
  group pictures, change password by email code, Last activity, "+" screen, etc. Checked live 9 Dec.
- **Install fixes**: home-screen install from any app page (`head-metadata.ts`); "View start page"
  opens in-app; WordPress mu-plugin `some-install.php` so adding theirl.net/ installs the app
  (installed on the VPS 11 Dec, checked with curl on /, /about/, /pricing/).
- **Clear date button removed** from date of birth (phone width + small PC field).
- **261212 High/Medium** (bf86a35, PR #21, migration `20261212120000`):
  - Chat list pages past 50 on scroll + server-side search (`chat_list_page`) — fixes "admin can't
    see groups with only their own post / no user posts".
  - Profiles sorted by latest activity (`search_profiles_active`, keyset on last_login_at).
  - "Looking for" can be required (builder switch; DB check `private.required_filled`).
  - Pulldowns scroll fully into view; Profiles list keeps its place on Back; smoother chat scroll-up
    (no content-visibility, older messages load earlier); "+" member search no password prompt
    ("Find people", autofill off); section headlines 20px pure white/black; locked-album text;
    "Linked profiles (max 3)" on own profile; Back from a linked profile returns to the profile you
    came from; Profile image shows "Required"; Edit Profile turns blue when the parts above are done;
    Privacy terms + Terms of use links on login and join pages.
- **261212 Low** (295afaf, PR #22, no DB change): unsent text kept when switching apps (chat/DM,
  profile, both application forms, ads, private notes; cleared on send/save and logout); "+"
  assign-groups screen fits phones (was 553px wide at 375px); cookie banner's privacy link no longer
  404s on /login, /join, /communities.

## 9. Open items / next

**Questions for Peter (decided by us, need his OK)**
- "(max 3)" shows only on your own profile; visitors see "Linked profiles".
- Privacy terms stay in the app (members accept a recorded version); only Terms of use is on WordPress.
- Older open ones: may a removed/rejected member apply again; live unread count in the chat list
  (performance trade-off); auto-send on first complete Save profile.

**Checks still to do (on real devices, after deploy)**
- iPhone: "+" screen no longer offers saved passwords; chat scroll-up feels smooth; Edit Profile turns
  blue; adding the app from theirl.net/ (WordPress) installs it; unsent chat text survives closing the app.
- Android: full main-flow test (camera, chat, DM, photo, install, logout/login, forgot password,
  dark mode, back button). Not done yet.

**Our cleanup**
- After nothing calls them anymore: move the old `chat_list` and `search_profiles` functions to
  `supabase/deferred/` (they stayed for the older build) and run deferred drops only with the user's OK.
- `02_profile_builder` DB test fails (8 checks) only because the dev seed data was edited — fix test
  data or fixture, not the code.
- The app's not-found page returns 200 instead of 404.
- Remove `deploy/vps/wp-mu-plugins/theirl-preview.php` from the repo (not on the server).
- Load test (plan `docs/load-test-plan.md`; open: dev vs prod project, Supabase plan, go-ahead for
  100 test accounts). Monitoring/alerts and off-server backups later.

**Waiting for Peter's spec (do not build yet)**: ads builder (ad types + fields), user-to-user
verification ("met IRL"), billing/Pricing, Kadence Pro licence, real legal texts, page texts.

## 10. Useful commands

```
# Dev DB (linked), read/change (write SQL to a scratch file, run one at a time):
npx supabase db query --linked -f <file.sql>
# Migrations to dev:
npx supabase db push --dry-run < /dev/null      then      npx supabase db push < /dev/null
# Types after a migration (write to a temp file, then copy over src/lib/supabase/database.types.ts):
npx supabase gen types typescript --linked --schema public > <temp file>
# DB tests and typecheck:
npm run test:db
npx tsc --noEmit

# Throwaway account on localhost (launch config dev-no-email): sign up at /biking-stockholm/join,
# then set a known code for it:
update private.login_codes c set code_hash = private.code_hash(c.user_id,'424242')
  from public.logins l where l.user_id = c.user_id and l.email = '<test email>' returning c.user_id;
# make it an approved admin:
update public.members set state='approved', role='admin' where user_id='<id>';
# delete it afterwards (and anything it created):
delete from public.chats where created_by='<id>';
delete from auth.users where id='<id>';

# Server (cmd.exe on the user's PC, double quotes):
ssh -t -i ~/.ssh/some_dev ahsan@187.124.131.7 "sudo systemctl status some.service"
ssh -t -i ~/.ssh/some_dev ahsan@187.124.131.7 "sudo journalctl -u some.service -n 100"
ssh -t -i ~/.ssh/some_dev ahsan@187.124.131.7 "sudo bash /srv/some/current/deploy/vps/wordpress-check.sh"
# Live build id:
curl -s https://theirl.net/login | grep -o 'dpl=[a-z0-9]*' | sort -u
```
