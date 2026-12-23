# SoMe — Backend Build Plan

The step-by-step order for building the backend. Build **one step per chat**, finish it, test it, tick it, then move on. Each step keeps the app working.

- **What** to build and **why**: `docs/backend-design.md` (tables in §4, features in §6).
- **This file**: the **order**, the **checklist**, and the **tests** that prove each step works.

## How every step is done

A step is only finished when all of these are true:

1. **Migration**: tables, indexes and security rules (RLS) in one file in `supabase/migrations/`, applied to the Supabase project.
   The live site shares that project and runs an older build until the code is deployed: a migration only adds. Drops, renames and changed signatures of anything the live build uses wait in `supabase/deferred/` until the code is live (`docs/prod-db-changes-steps-9-11.md`).
2. **Database tests**: pgTAP tests in `supabase/tests/database/` pass (`npm run test:db`, which runs them on the linked project without Docker; `supabase test db` also works when Docker is running). They prove the rules: who can and can't read and write.
3. **App wired**: the screen reads and writes real data. Its mock data and `localStorage` code are deleted.
4. **Typecheck** passes (`npm run typecheck`) and **build** passes (`npm run build`).
5. **Manual test**: the step's "Test it" list, done in the browser at phone size, with two test users where needed.
6. **Speed check**: `EXPLAIN ANALYZE` on the step's main query, within the target in `backend-design.md` §11.
7. **Ticked** here, then committed.

Test accounts: use made-up emails (e.g. a `+test` alias of your own email). Never real member data.

---

## Step 0 — Foundation

Nothing visible yet. Sets up everything the other steps use.

- [x] Supabase project in **Stockholm (eu-north-1)**; `.env.local` filled
- [x] Supabase CLI linked to the project; `supabase/config.toml`
- [x] Extensions: `pgcrypto`, `pg_trgm`
- [x] `communities` table + seed **Biking Stockholm**
- [x] Generated types `src/lib/supabase/database.types.ts` (`npm run db:types`)
- [x] `src/lib/supabase/admin.ts` (server-only, service role), `src/lib/limits.ts` (shared length and size limits)
- [x] pgTAP test harness running (`npm run test:db`)

Helper functions moved: each is created with the table it reads (`is_member`, `is_approved`, `is_community_admin` in step 1; `is_chat_member`, `is_group_admin` in step 5).

**Test it:** the start page loads the community name and text from the database, not from `mocks/`.

---

## Step 1 — Accounts (sign up, verify email, log in)

- [x] `members` table (account per community), `platform_admins`
- [x] Helper functions: `is_member`, `is_approved`, `is_community_admin`; platform admin can write `communities`
- [x] Sign up: username + password ×2 + email → member created with state `profile`
- [x] Username check (unique per community, ignores upper/lower case)
- [x] Email verification: 6-digit code typed into the app (works in the installed PWA)
- [x] Log in with **username or email** + password (server-side lookup, one generic error)
- [x] Same email joining a second community: asks for the existing password, creates a new member account
- [x] Log out; forgot password
- [x] `last_login_at` saved on login
- [x] Session check in one place (`lib/auth/dal.ts`); `mocks/session.ts` deleted
- [x] No-reply system account created for the community (and for every new community, by trigger)

**Test it:**
- Sign up → email with a code arrives → typing the code in the app logs you in (on a phone, in the installed app).
- A wrong password gives the same message as an unknown username.
- Username "Anna" and "anna" can't both exist.
- After login, an applicant only sees the Welcome/apply screen.
- Logging out and pressing Back doesn't show member pages.

**Dashboard setup (once):** custom SMTP (Brevo, EU) under Auth → Emails, so templates can be edited and anyone can receive email. Templates **Confirm signup** and **Reset password** show the 6-digit `{{ .Token }}`, typed into the app (a link would open the browser, which on iOS doesn't share the installed PWA's login). Auth → URL Configuration: Site URL `http://localhost:3000` (Vercel URL later).

---

## Step 2 — Profile builder and choice lists (community admin)

- [x] `community_options` (Status, District) + seed: Man, Woman, Other, Couple MF/MM/FF; District = Sweden's 21 regions ("2 people" and "per person" were replaced by substatuses in step 3)
- [x] `profile_fields`, `profile_field_options`
- [x] Admin screen: add, edit, order and retire fields (all 8 types; required, searchable, on card, per person, which Statuses)
- [x] Admin screen: edit the Status and District lists
- [x] Field definitions cached per community, refreshed on save
- [x] Seed the Biking Stockholm fields

Built with: writes through three admin RPCs (`save_profile_field`, `save_community_options`, `reorder_profile_fields`); no client can delete a field, choice or list entry (retire only); key, type and community of a field never change. The profile screens read the cached builder (`features/fields/queries.ts`, service role read-only); answers stay device drafts until step 3.

**Test it:**
- The admin adds a "pick one" field → it appears on profiles.
- A field limited to "Couple MF" only shows for that Status.
- A normal member can't open the builder (the database refuses, not just the button).
- Retiring a field keeps the old answers.

---

## Step 3 — Profiles

- [x] `profile_values`, `profile_value_options`, `photos` (profile bucket), `profile_links`, `profile_people` (a birth date per person)
- [x] View profile in **one** database call (built-ins + answers + fields for that Status)
- [x] Edit profile: Status at the top decides the fields shown; the member sets it once (then locked), only the community admin can change it (A21)
- [x] Substatuses (client feedback 261013): each Status lists its people (Couple MF = The Man × 1 + The Woman × 1); a field shows in the main section or in each person's section; each person has a birth date and age
- [x] Country → District (per country) → Place; City per district later
- [x] Save checks each answer against its field type, choices and section
- [x] Username shown, not editable
- [x] One profile image (icon + search card): camera = **Taken in app** + date, upload = not Taken in app; resized on the phone (WebP + thumbnail). More photos are photo fields
- [x] Profile score computed on save (default rule)
- [x] "Profile visible in search" toggle
- [x] Basic fields the community admin switches on/off (Status always on), and moves among the fields ("Profile order")
- [x] Profiles show one column in that order; every photo (profile image, photo fields) full width at its place
- [x] Linked profiles: add up to 3, confirmed when the other person links back, remove; unconfirmed links only visible (dimmed) to the owner
- [x] Latest login and "Member since" (account creation date) shown; Reputation not shown

Built with: every write goes through a security definer RPC that checks the caller and validates each answer against its field and section (`save_profile`, `add_profile_photo`, `remove_profile_photo`, `set_profile_link`; admin `set_member_status`, `save_profile_builtins`, `save_community_options` with Status people and per-country districts). Clients have no direct grants on `photos`, `profile_values`, `profile_value_options`, `profile_people`, `profile_links`. Reads: `profile()` (one call per profile) and `profile_cards()` (the A5 list's first page, best score first, until `search_profiles` in step 9). Photos upload straight from the phone to the public `profile` bucket (own folder only, never overwritten); a replaced photo's row is deleted in the same transaction and its files after the response. A27 swipe shows the real members since feedback 261016 (basic fields only; answers with `search_profiles` in step 9). Migrations: `20261013120000_profiles.sql`, then `20261014120000_profile_sections.sql` (feedback 261013), then `20261015120000_profile_layout.sql` (basic fields in the profile order). Speed (5,000 couples): `profile()` 1.7 ms, `profile_cards()` 2.4–4.2 ms, `member_names()` 1.2 ms, `save_profile()` 3.3 ms.

**Test it** (two test accounts, phone size; one is the community admin):

*Profile builder (admin → Profile builder)*
1. Substatus list: add "The Kid". Status list: add "Family" with The Woman × 2 and The Kid × 3; save; reopen: the people are kept.
2. Country list: add "Norway". "Districts in Norway": add "Oslo". Sweden's 21 districts are unchanged.
3. Add a field "Male competition level" (short text), "Shown in section for" = The Man only.
4. Basic fields: switch off Profile score → the score disappears from profiles, the list and the filter. Switch it back on.
4b. Profile order: move "Profile image" below "About us" and a photo field to the top → open a profile: the order matches, and both photos are full width at those places. Basic fields switched off show "Hidden" in the order list.

*Own profile (member)*
5. New profile: pick Status Couple MF ("Set status") → it locks; the form shows the main section, then **The Man** and **The Woman**, each with a birth date.
6. Fill in every field type (text, long text, yes/no, pick one, pick several, number, date, photo) → Save → reload → all values are back, in the right sections. "Male competition level" shows only under The Man.
7. A single Status (e.g. Man) shows no section headings, just the fields and one birth date.
8. Country = Sweden (preselected) → District list shows Sweden's districts only.
9. Profile image: take it with the camera → "Taken in app · date", score goes up (+40). Replace it with an upload → no "Taken in app", score goes down (−30). The header icon is the same image.
10. "Profile visible in search" off → you're gone from the other account's Profiles list; back on → you're back.

*Other account / admin*
11. A member can't change their Status once set; the admin can (A21 → Status), and the profile then shows that Status's sections.
12. Linked profiles: link 3 → a 4th is refused. A one-way link isn't shown to others; once both link, it is.
13. The other member sees ages per person, no birth dates, no "Member since"; the admin does see "Member since".
14. Admin → Applications → open a new applicant's profile: it opens (no 404). (Real application records come in step 4.)

---

## Step 4 — Community application and approval

- [x] `applications`, `admin_records` (+ the private `private` bucket for application images, signed URLs only)
- [x] Application form (A25): community application text, image (camera = Taken in app, or upload), message, real name 1/2; required ones from community settings; the profile's required fields must be filled first
- [x] Apply → state `applied`, Apply button dimmed
- [x] "Chat with admin" only once there is an ongoing conversation (the admin has written first); otherwise no button at all, not even dimmed (real since step 5: `admin_chat`)
- [x] Admin: icon in the Chats header (admin only) → A19 → Applications list (A20) → admin profile view (A21)
- [x] Approve: member gets full access, real names copied to admin records, approval email sent
- [x] Admin records at community level: real names, 3 numbered states (labels from community settings), notes

Built with: RPCs `submit_application`, `decide_application` (approve now; `later`/`rejected` ready, Q5), `admin_roster` (A20 queue / A31 members), `admin_member` (A21), `save_admin_record`, `remove_member`. Applications are readable by the applicant (own) and the community admin; admin records only by the community admin (Q6). Application images upload to `private/{community}/{user}/…` and are signed by the server (1 hour) for the admin after the database confirms the role. The approval email goes out after the response through Brevo's API: set `BREVO_API_KEY` and `EMAIL_FROM` (a sender verified in Brevo) in `.env.local` and on Vercel; without them approval still works and the server logs "Email not sent". Group applications (A22–A24) and group records stay on device until step 7; the A31 member list and A33 statistics read the real community data. Migration `20261016120000_applications.sql`. Speed (5,000 members, 500 open applications): queue 5 ms, members list (2,000 rows) 18 ms, A21 0.5 ms.

**Test it** (two accounts: a new applicant and the community admin; phone size):
1. New account → Welcome/apply screen (A25) shows the community's application text, image, text and real names.
2. Apply before filling in the profile → "Fill in your profile first". Fill in Status + required fields, come back.
3. Apply without an image (or text, or name 1) → "Fill in everything that is asked for".
4. Take the image with the camera → "✓ Taken in app · date"; fill in the rest → Apply → the button turns to "Applied — an admin will review it" and stays dimmed after a reload.
5. As the applicant, try Chats or Profiles in the address bar → you're sent back to the apply screen.
6. Admin: Chats header → admin icon → Applications: the applicant is listed with message and real names.
7. Open them (A21): the profile, then the application image (Taken in app + date), text, real names, Status (changeable), profile states and notes.
8. Fill in a profile state and a note, leave the field, reload → kept. Type letters in a profile state → refused.
9. Approve → "Approved. The member gets an email." → the applicant is gone from Applications and listed under Members, with the real names filled in. With the email keys set, the email arrives.
10. The applicant reloads → full access (Chats, Profiles).
11. A normal member can't see the Applications list or anyone's real names (the admin icon isn't there; the database refuses too).
12. Members list: remove someone → they lose access (their next page load sends them to log in).

### Feedback 261016 (after steps 3–4; the design is locked after this round)

- [x] Linked profiles: a short comment (60 characters) of yours next to each link, edited on A32 and shown on the profile (`set_profile_link_comment`)
- [x] Applying: the profile fields still missing are listed by name, on the apply screen, in the refused-apply message and on your profile; required fields (Status and the fields the admin marks Required in the builder) carry a "Required" tag in the profile editor
- [x] After applying, the apply screen shows what was sent: image (signed for you), text, real names (`my_application`)
- [x] Demo data: swipe (A27) and "Find new user" (A2) show the real members instead of mock people (swipe shows the basic fields until step 9 brings answers). Mock chats went in step 5; mock groups and calendar go with steps 7 and 12
- [x] The admin's DM to an applicant wasn't visible: chats were still mock data. Real since step 5 (the admin DMs from A21, the applicant answers from "Chat with admin")

Migration `20261017120000_feedback_261016.sql`; tests `05_feedback_261016.test.sql` (02 and 03 now ignore "Test …" rows on the live project).

---

## Step 5 — Chats (core) and live messages

- [x] `chats`, `chat_members`, `messages`
- [x] Helper functions: `is_chat_member`, `is_group_admin`
- [x] Chat list (A1) in one call: unread first, then newest; unread number without counting
- [x] Chat page: newest 30, older ones load on scroll up
- [x] Send text: instant on screen, message numbers stay in order
- [x] Mark as read when opening and leaving the chat
- [x] Live delivery: private Broadcast channel for the open chat only; reconnect catches missed messages
- [x] Post header: username **(status)** · date + time (the status on group posts; DMs show the name only)
- [x] Chat list refreshes when the app is reopened
- [x] Pulled forward from step 6 so chats exist: find or create a DM (`open_dm`; blocks are added in step 6). The community admin can DM an applicant; the applicant can answer, and gets "Chat with admin" on A25, once the admin has written

Built with: no client grants on the three tables; every read and write is an RPC that checks the caller's chat membership (an account still in the community) and the community: `chat_list`, `chat_header`, `list_messages` (newest page, older page with `before`, catch-up with `after`), `find_dm`, `admin_chat`, `open_dm`, `send_message`, `mark_read`. `send_message` locks the chat row to number messages in order, saves a retry once (`client_id` made on the phone) and broadcasts the message on the private channel `chat:{id}` in the same transaction (`realtime.send`); joining that channel is allowed by a policy on `realtime.messages` for chat members only (`private.can_listen`). The phone shows a message at once ("Sending…", "Not sent. Tap to try again."), joins the channel of the open chat only, and catches up after a reconnect, on coming back to the app and when back online. Reactions, comments, edit/delete and chat images stay hidden until step 8; mock chats are deleted (mock groups stay in "Find new user/group" until step 7). Migration `20261018120000_chats.sql`, tests `06_chats.test.sql`. Speed (`scripts/speed/06_chats.sql`: 5,000 members, 120,865 messages, a user in 200 chats, a 5,000-message chat): chat list 2.7 ms, header 0.5 ms, newest page 0.8 ms, older page 1.3 ms, catch-up 2.0 ms, send 1.5 ms, mark read 0.3 ms.

Note: Realtime keeps broadcasts in daily partitions of `realtime.messages` that it creates once a phone has connected; until then a send still saves but its broadcast is dropped with a warning. The two broadcast checks in `06_chats.test.sql` check the stored broadcast once partitions exist.

**Test it (two phones or two browsers):**
- User A sends → User B sees it within about a second with the chat open.
- Unread badge counts are right and clear on open.
- Scrolling up loads older messages without duplicates.
- Turn Wi-Fi off and on → missed messages appear.
- A non-member gets nothing, even by calling the database directly.

Tested 2026-10-16 with two users in two browser tabs: delivered live in 331 ms and 678 ms; unread 2 shown, cleared after opening; 42 messages paged with no duplicates; missed messages caught up when coming back to the chat (the same catch-up a reconnect uses; a real Wi-Fi drop still to try on a phone); non-members: 10 database tests.

---

## Step 5b — Own domains, real members and privacy basics

The platform stays generic: each community admin builds their own community (any club or interest). These features apply to every community. Nothing here is built for one kind of community.

Domains
- [x] `communities.domain` (unique, lower-case host, nullable): a community can have its own domain (e.g. `club-example.com`); without one it stays at the platform path `/{slug}` as today
- [x] `src/proxy.ts`: a known custom host is **rewritten** to `/{slug}/…`, so `club-example.com/chats` serves `/[community]/chats`; `/` on that host opens the community's start page. The host → slug map comes from a setting (`COMMUNITY_DOMAINS`, e.g. `club-example.com=biking-stockholm`), not the database: the proxy stays free of database queries (project rule). A path already starting with the community's slug passes through; another community's slug is a 404 on that domain
- [x] The platform's `/` redirect is a setting (`DEFAULT_COMMUNITY`, default `biking-stockholm`) and skips own domains
- [x] Per-community app name: page `<title>`, iOS home-screen title and the manifest (`/{slug}/manifest.webmanifest`, start page) come from the community; icons stay the platform's until communities have their own. The email sender name was already the community's
- [x] The approval email link and redirects use the domain the admin works on
- [x] Links keep the `/{slug}` prefix, also on an own domain (the proxy lets them through). Not changed (decided 2026-10-27): our domains host several communities at `/{slug}` (`docs/scope-boundaries.md`), so the prefix is needed; a helper that drops it only fits a domain with one community

Real members: 18+ and identity (community settings)
- [x] Community settings: `require_age_18` and `require_identity` (on/off per community). Set by the platform admin in the database for now, like `require_app_*`; a settings screen for the community admin comes with the community settings screen (not built yet for any setting)
- [x] **18+**: a confirmation at sign-up when the community requires it (BankID later, see "Later")
- [x] **Identity check**: when required, the application asks for an ID photo (camera or upload) into the private bucket. Shown on A21 to the community admin (signed URLs, one call for both images); no automatic face matching
- [x] **Identity material is short-lived**: on approve or reject (not "later"), and when an applicant is removed, the application image and the ID photo are deleted (rows in the transaction, files after the response by the server). A21 then shows "Checked and deleted · date · who decided"

Privacy basics (before real users)
- [x] **Join never reveals an existing email.** A wrong password for an existing email shows the same "enter the code" step as a new email; the owner gets an email explaining it. Resending a code answers the same either way (only the rate limit is told apart)
- [x] **Consent at sign-up**, stored per member: the privacy terms (with their version, `communities.privacy_version`) + 18+ when required, in `member_consents`, in the same transaction as the account (sign-up trigger, or `join_community` for an existing login; the direct insert into `members` is gone). Terms of use are added when the client provides them
- [ ] Decide: **profile photos private?** Today the `profile` bucket is public with unguessable URLs (anyone holding a link can open it). Alternative: private bucket + signed URLs (batched, one call per page), at some cost in image speed (open question to the client)

Built with: migration `20261019120000_real_members.sql` (`member_consents`, `private.save_consents`, `join_community`, `private.drop_application_media`; `submit_application`, `decide_application`, `admin_member`, `my_application` updated; `remove_member` now returns the files) and `20261019130000_photo_fk_indexes.sql` (the four foreign keys to `photos` were not indexed: deleting a photo scanned `members`, `profile_values` and `applications`). Tests `07_real_members.test.sql` (38); every earlier test file signs up with consents. Speed (`scripts/speed/07_real_members.sql`: 5,000 members, 10,000 consents, 1,000 open applications): sign-up 0.9 ms per member, A21 0.9 ms, applications list 3.5 ms, approve with image deletion 2.5 ms (5.7 ms before the indexes), own application 0.5 ms. Domain routing checked on a production build with `Host` headers (own domain `/`, `/login`, `/join`, `/privacy`, slug paths pass through, another community 404, per-community title and manifest).

Settings to add where the app runs: `COMMUNITY_DOMAINS` (when a community gets its own domain) and optionally `DEFAULT_COMMUNITY`.

Cleaned up 2026-10-27: the applications approved before this step (test data from step 4) no longer point at images; their last 2 files (an image and its thumbnail, no row using them) were deleted from Storage. Older app builds can't sign anyone up any more (they don't send consents): deploy this code together with the migration.

**Test it:**
- `club-example.com/chats` (a test host mapped in the hosts file) opens the community's chats; links stay on the domain without `/{slug}`; the platform path `/{slug}/chats` still works.
- With identity required, applying without an ID photo is refused; after approval the ID photo and application image are gone from Storage and the database.
- With 18+ required, sign-up can't finish without the confirmation; it is stored with its version.
- Joining with an email that has a login elsewhere gives the same answer as a new email.

---

## Step 6 — DMs and blocking

- [x] Find or create a DM (refused when blocked or still an applicant): `open_dm` refuses when either has blocked the other
- [x] `blocks` (one row per block; primary key = "did I block them", index = "did they block me"; readable by the blocker only, written only by `leave_chat`)
- [x] Leave DM: "Keep chat, block writing" (read only for both, history stays) / "Delete chat, block user" (deleted for both, messages too); either way the other person is blocked and the profile links between the two are removed. The other person's open chat is told at once (Realtime `blocked` / `deleted`)
- [x] A block hides the two from each other: profile, Profiles list, swipe, "Find new user", name search, linked profiles; linking is refused (answered like an unknown member). The community admin still sees everyone. Search (step 9) and ads (step 14) add the same check
- [x] Private notes ⭐ from a DM open the same notes as the person's profile (since step 5; built fully in step 10)
- [x] Leave group: removes your own membership (the group admin can't leave); groups arrive in step 7
- [x] Chat "left" / "blocked" on this device (`features/chats/hidden.ts`, localStorage) deleted: it all comes from the database now

Built with: migration `20261020120000_blocks.sql` (`blocks`, `private.blocked_pair`, `leave_chat`; `open_dm`, `send_message`, `profile`, `profile_cards`, `member_names`, `set_profile_link` and `chat_header` (+ `blocked`) check blocks), then `20261020130000_member_names_search.sql`: the name search found matches through the trigram index instead of walking every member in name order (14 ms → 1.5 ms at 5,000 members). Tests `08_blocks.test.sql` (40). Speed (`scripts/speed/08_blocks.sql`: 5,000 members, 20,400 blocks, the viewer blocked 200 and blocked by 200): Profiles list 4.0 ms, name search 0.8–1.5 ms (6.0 ms when a fifth of all members match), profile 1.8 ms (a blocked one 0.1 ms), send 1.2 ms, chat header 0.6 ms.

Not in the spec yet: unblocking (a "blocked people" list could read the blocker's own rows). Browser-tested 2026-10-21 (see the review of steps 5b–8).

**Test it:**
- After "Keep chat, block writing", neither person can send, and the history stays.
- After "Delete chat", the other person's chat is gone too.
- The blocked person no longer finds you in search.

---

## Step 7 — Groups and group applications

- [x] Create group (community admin or members with group-create rights); creator becomes the group admin (one per group)
- [x] Edit group (A10): name, headline, application text, Info 1–3, every setting, 3 profile-state labels, "Save"; "Delete group" (asked first)
- [x] Group info (G3): headline, info posts, member list + count if allowed (admins always), Leave group (not for its group admin)
- [x] Info bar in the chat: calendar + Info 1 headline (from the chat header, one call)
- [x] Group application (A24) → group admin queue (A23) → admin view (A22) → approve adds the member and sends a No-reply DM; nobody can answer the No-reply DM
- [x] Direct join when the group allows it
- [x] History setting: new members don't see old posts when it's off
- [x] Posting setting enforced on send (group admins and the community admin may always post); commenting, reactions and editing are kept for step 8
- [x] Community admin: give group-create rights, set the group admin (`set_group_admin`; no screen for it yet); "Add to groups" (F1) by role: settings + every group for the community admin, only their own groups for a group admin
- [x] The group's screens (A10, A22, A23, A28, A30, "+") open for its group admin as well as the community admin; group admins run the group's calendar
- [x] Group mock data and the device-only rosters (`src/mocks/data.ts`, `features/membership/storage.ts`) deleted

Built with: migration `20261021120000_groups.sql`: group settings on `chats`, `group_info_posts`, applications linked to their group (+ the group admin's queue index). `private.can_manage_group` (group admin or community admin) guards every group RPC: `save_group`, `delete_group`, `group_settings`, `group_info` (G3 + B2 in one call), `group_card` (A24), `group_directory` (A2), `group_assignments` (F1), `group_roster` (A23/A30), `group_member` (A22), `join_group`, `apply_to_group`, `save_group_record`, `set_group_member`, `set_group_admin`, `set_group_rights`. `decide_application` decides group applications (by the group's admins), `send_message` enforces posting and No-reply, `chat_header` carries the rules and the info bar, `chat_list` shows a group from its first minute. Group admin records use the group's id as scope. Tests `09_groups.test.sql` (59). Speed (`scripts/speed/09_groups.sql`: 5,000 members, 200 groups, one with 2,001 members, 500 open applications, 5,000 messages): G3 13.8 ms (first 500 members + count), roster 13.3 ms (2,001) / 4.5 ms (500 applications), A22 1.2 ms, chat header 1.4 ms, send 1.4 ms, approve + No-reply DM 3.3 ms, edit 1.2 ms, directory 0.8 ms, A24 0.8 ms.

Also fixed on the way: the Realtime broadcast test now checks for today's partition (Realtime makes one per day while phones are connected).

Added 2026-10-27: the community admin picks a group's admin on F1 "Add to groups" ("Make admin", asked first; the admin until now stays a member; the admin's tick is locked); `group_assignments` says who runs each group (migration `20261027130000_group_admin_pick.sql`, one more check in `09_groups.test.sql`). The calendar's events stay on the device until step 12. Browser-tested 2026-10-21 (see the review of steps 5b–8).

**Test it:**
- A member without rights can't create a group.
- With history off, a new member sees only new posts.
- With the member list off, normal members can't get the list, even directly.
- Approving a group application adds the member and sends the No-reply DM.

---

## Step 8 — Post actions and chat images

- [x] `reactions`: one per person, changeable; any emoji; counts kept on the message (a trigger keeps them right, cascades included)
- [x] "Details": who reacted (the first 100 by name)
- [x] Comments: reply with a snippet of the original post (copied at send); deleting a post deletes its comments (and theirs)
- [x] Edit own post (if the group allows editing; its admins may always); delete own post; the group's admins delete any post in it
- [x] Group switches respected: posting, commenting, reactions, editing (refused by the database; the menu only offers what is allowed)
- [x] Chat images: camera (Taken in app) / upload / from profile/album (copied); private bucket; thumbnail in the chat at its own shape (no 16:9 crop), full image on tap
- [x] Reactions, edits and deletions arrive live (`reaction`, `edited`, `removed` on the chat's channel)
- [x] Deleting a post, a DM ("Delete chat") or a group also deletes its pictures' files (the server removes them after the response)

Built with: migration `20261022120000_post_actions.sql`: `messages` + `photo_id`, `reply_to_seq` (self-referencing, cascade), `reply_snippet`, `reactions` (counts), `edited_at`, body optional when there is a photo; `reactions` table + count trigger; `send_message` (+ comment, photo), `list_messages` (+ photo, comment's author and snippet, counts, your reaction), `set_reaction`, `reaction_details`, `edit_message`, `delete_message` (the whole comment thread), `leave_chat` / `delete_group` now return their image files. Chat images: storage policy `private_chat_photos_read` (`private.can_read_chat_photo`: a member who can see a post using the file); the server signs a page's thumbnails in one call, the phone signs live ones and the full image on tap. File deletion lives in a server-only module (`features/chats/files.ts`), never a Server Action. Tests `10_post_actions.test.sql` (47). Speed (`scripts/speed/10_post_actions.sql`: 2,000 members, 5,000 posts, 1,000 photos, comments, 2,000 reactions): newest page 2.7 ms, older page 3.2 ms, react 1.0 ms, Details 2.4 ms, edit 1.0 ms, image check 0.7 ms per file, delete 2.5 ms (best of 5; the post with 100 comments was not timed on its own).

"From profile/album" copies the picture into the chat: album photos are still on the device until step 13. Browser-tested 2026-10-21 (see the review of steps 5b–8).

**Test it:**
- Reacting twice with different emoji keeps one reaction (the latest).
- With editing off, the edit is refused.
- An admin deletes someone's post → it disappears for everyone.
- A non-member can't open a chat image URL.

---

### Review of steps 5b–8 (2026-10-23)

Database audit: RLS on every table, every security definer function has a fixed `search_path`, anon runs no public function, client write grants only where RLS checks the admin. Fixed (migration `20261023120000_review_fixes.sql`, tests `11_review_fixes.test.sql`):
- [x] Own domains: files (`/community/hero.png`…) and Next.js internals are never rewritten to a community page (they returned 404 on an own domain)
- [x] The join form's "this email already has a login" notice goes out at most once an hour per address (`join_notice_due`, a hash of the address only): it could have been used to flood someone's inbox
- [x] Group applications closed by adding or removing the person directly (A30 "+", F1), and a deleted group's applications, now delete their images too
- [x] Index for a group's applications (deleting a group scanned them all)
- [x] One server-only helper deletes private files for chats, groups and applications (`lib/supabase/private-files.ts`; it was in two places, once wrongly exported from a Server Action file)
- [x] The No-reply DM shows no ⭐ notes or Leave (there is no person behind it)

Browser test of steps 5b–8 (2026-10-21, two users): join form, groups (create, apply, approve, No-reply DM, history off, roster), post actions (live post, react / change / take back, Details, comment with quote, edit, delete with comments, picture with thumbnail and full view, file removed from Storage, reactions switch off), block (keep chat / delete chat, hidden from each other, live). Fixed (migration `20261024120000_history_preview.sql`, tests `12_history_preview.test.sql`):
- [x] With history off, the chat list showed a new member the group's last post from before they joined

---

## Step 9 — Search, filters, swipe, find new

Pulled forward from step 10 (decided 2026-10-21): the `notes` table and `set_note`, because three of this step's items use stars (the filter, the cards, swipe rating). `search_profiles` is the hottest query; building it once with the notes join avoids rewriting it, re-indexing and redoing the speed check in step 10. The notes screens stay in step 10.

- [x] `notes` (community, author, subject, text, stars 1–5), primary key `(community_id, author_id, subject_id)`; RLS: only the author reads it; written only through `set_note`
- [x] `search_profiles` in one call: Status, Looking for, age range, District (multi), Place, Profile score min, My stars min–max, searchable builder fields, text in a field
- [x] Filter applies on "Show"; saved on the account
- [x] Profiles list cards: username · age · status / district + place / photo + Taken in app / score · my stars / looking for
- [x] Swipe browse (A27): next, previous, star-rate (`set_note`) and move on
- [x] Find new user/group: empty until typing, only people/groups you're not connected to, Users/Groups filter, respects visibility and blocks

Built with: migration `20261025120000_search.sql`: `notes` + `set_note`; `members.search_filter` (written only by `save_search_filter`, which keeps known ids and searchable fields only; read with `search_filter`); `search_profiles` (plain SQL, reads the saved filter itself: approved, visible in search, never yourself, blocks either way; age as a birth-date range, a couple matches when either person is in it, only people of the member's current Status; text matches username, Place, District name or a searchable text answer; each builder field filter needs a matching answer in a section the Status has; basic fields the admin switched off are not filtered on; keyset on score, user); `find_new` (from 2 characters, trigram indexes on usernames and on group names (new `chats_group_name_trgm`); people without a DM with you, groups you are not in). Then `20261025130000_search_speed.sql`: inside the functions the planner expected few members to pass and scanned blocks and notes once per member (887 ms for the first page); now the people already known are one hashed set, stars a key lookup only when filtered on, and photo, stars and ages are added for the page's rows only. `20261025140000_live_compat.sql` keeps `profile_cards` and `group_directory` for the deployed build until this code is live (`docs/prod-db-changes-steps-9-11.md`). The app: the list and swipe start from the server's first page and load the next pages from the phone (`useCardPages`), swipe loads each profile's answers with `profile()` (the next one ahead), saving the filter and rating are browser → database. The group "+" screen started from `member_names` (the filtered list was the wrong start; step 11 gave it `group_candidates`), and you are no longer in your own Profiles list or swipe. Tests `13_search.test.sql` (64; 03, 08 and 09 moved to the new functions). Speed (`scripts/speed/11_search.sql`: 5,000 members, 3 Statuses, birth dates, 4 searchable fields answered by everyone, 1,000 notes, 400 blocks, 200 groups): search 9.5–38 ms (first page 12.9, three filters 10.3, age 28, field filters 32, text that matches nobody so every row is checked 37.5); find_new 2–17 ms (1,111 of 5,000 names matching: 17), 63 ms in the extreme case where all 5,000 names match.

Added 2026-10-27: the answers of fields the admin marks "Shown on card" are on the cards, a line each under Looking for, in the profile order (migration `20261027120000_card_answers.sql`: `search_profiles` + `answers`, built for the page's rows only, same section rules as `profile()`; photo fields stay off; 5 more checks in `13_search.test.sql`). Speed with 4 fields on the cards: first page 16.6 ms (was 12.9), every search under 33 ms. Browser-tested 2026-10-27 (admin + member): 3 filters combined, filter saved and cleared, never yourself, cards with "Shown on card" answers (each person's joined; in field order, so a person's field can come before a main-section one), swipe star moves on, Find new (2 characters, never yourself or people you have a DM with).

**Test it:**
- Combine 3 filters → only matching profiles show.
- Hidden profiles and blocked people never appear.
- Ages are right around birthdays.
- With 5,000 seeded members, search answers in under 50 ms.

---

## Step 10 — Private notes and stars

The `notes` table, `set_note`, card stars and the "My stars" filter come in step 9. This step is the notes screens.

- [x] The profile ⭐ and the DM ⭐ open the same note from the `notes` table (text + 1–5 stars); their `localStorage` code is deleted

Built with: no migration (the table and `set_note` came in step 9). The notes screen reads your note with one primary-key select under RLS (`features/notes/queries.ts`) and saves with `set_note` from the phone; empty text and no stars delete the note. The DM ⭐ opens the person's notes (the old `/chats/{id}/notes` address forwards there; groups have none). The device-only stars (`features/notes/stars.ts`) are deleted; the Ads list's "My stars" is 0 until ads come from the database (step 14). Notes kept on a phone by older builds are not moved. Tests `14_notes.test.sql` (16). Speed (`scripts/speed/12_notes.sql`: 5,000 members, 100,000 notes): read 0.03 ms, save 0.5–0.8 ms. Browser-tested 2026-10-27: a swipe star shows on the card and the notes, text and stars survive a reload, another member sees an empty note, a group's old notes address is a 404. A DM with no message yet has no ⭐ (it appears once the DM exists).

**Test it:**
- Another member, **including an admin**, gets 0 rows when reading your notes.
- A star set in swipe mode shows on the profile.

---

## Step 11 — Member lists, door list, statistics

- [x] One list screen (A30/A31) for group or community members and applications
- [x] Rows: username, status, real names, 3 states + notes, editable in the row; remove; + add
- [x] Statistics (A28 group, A33 community): member count, count per Status, sums of the 3 states

Built with: the screens and the row edits were real since steps 4 and 7, but `admin_roster` / `group_roster` returned at most 2,000 rows, and the search and the statistics ran on the phone over them (a bigger community was cut off and counted wrong). Migration `20261026120000_rosters.sql`: `roster_members` (by name, 50 a page, keyset on the username, unique per community), `roster_applications` (oldest first, keyset on applied at + id; the queue indexes gained the id), both for the community (`p_chat` null) or a group, searching username and the scope's real names in the database; `scope_stats` (count, per Status, the 3 sums, counted in the database; null for a group you don't run); `group_candidates` for the "+" list (approved members not in the group, blocks respected). The LIKE pattern is worked out once per call (inside a function it was rebuilt for every row: a search took 126 ms); `find_new` got the same fix (63 → 16 ms when every name matches). `20261026130000_roster_page_key.sql`: the database lower-cases the page key itself. Only adds: the old functions stay for the deployed build until this code is live (`docs/prod-db-changes-steps-9-11.md`). The app: the first page from the server, the next ones as you scroll and the search from the phone (`features/membership/rows.ts`, `RosterList`); a removed member leaves the loaded pages at once; the statistics render the database's counts. Tests `15_rosters.test.sql` (28). Speed (`scripts/speed/13_rosters.sql`: 5,000 members with records, a group of 2,001, 500 + 500 open applications): pages 1.4–10 ms, statistics 9 ms, "+" 4.7–8.5 ms, a search over every name 27 ms (50 ms target for a search).

Browser-tested 2026-10-27 (admin + a group admin): a row edit survives a reload, search finds usernames and real names, the statistics match the list (community and group), a group admin gets only their group's lists, statistics and F1 groups, and is sent away from the community lists. Cosmetic: a group with no state labels shows an empty "Profile state (sums)" heading.

**Test it:**
- An edit in the list saves and survives a reload.
- A group admin sees only their own groups.
- The statistics numbers match the list.

---

## Step 12 — Calendar

- [x] `events`: month view with marked dates
- [x] Group admin: add, edit, delete (with a confirm)
- [x] "DM Admin" on an event opens a DM with its creator
- [x] Hidden when the group's calendar is off

Built with: migration `20261028120000_calendar.sql`: `events` (group, date, headline 1–120, text up to 4,000, creator; the group's delete removes them, a deleted account leaves them without a creator); no client grants. `calendar_month` reads one month by date (the marked dates are its dates; its admins always, its approved members while the calendar is on; `created_by` only when "DM Admin" can open: someone else, still approved, no block either way, checked once per creator). `save_event` / `delete_event` for the group's admins only (group admin or community admin), while the calendar is on; the date must be YYYY-MM-DD (a cast alone takes 'tomorrow'); the creator stays the one who added it; at most 20 events a day, so a month is a bounded read on one index. The app: the server reads the month the calendar opens on, the phone reads each other month once when it is opened and again when the page is shown after a change; add, edit and delete go straight to the database (delete asks first, on the calendar and in the form); `features/calendar/storage.ts` (device-only events) is deleted. Tests `16_calendar.test.sql` (35). Speed (`scripts/speed/14_calendar.sql`: 2,000 members, 200 groups, 130,952 events, one group with 20 a day for three years): a full month (600 events) 4.5 ms (10.5 before "DM Admin" was worked out per creator, not per event), a normal month 2.0 ms, an empty one 2.4, not a member 2.8; add 1.5, edit 1.3, delete 1.3.

Browser-tested 2026-10-28 as a member (173): no "+", /calendar/new sends a member back, months read once each from the phone, an event with "DM Admin" opening a DM with its creator (no edit or delete for members). Browser-tested by 2026-11-10 as the group admin: add, edit, delete (asked first), the calendar switched off.

**Test it:**
- A member can't add an event.
- Delete asks first.
- DM Admin opens the right person.

---

## Step 13 — Albums

- [x] `albums`, `album_photos`
- [x] + menu: Camera (Taken in app) / Upload image / Delete album; 🗑 on each photo
- [x] Password: set it, and open only after the server checks it (signed links valid 1 hour)
- [x] Locked albums show a folder icon, never a photo

Built with: migration `20261029120000_albums.sql`: `albums` (name 1–80, `password_hash` = bcrypt cost 10, null = open), `album_photos` (a photo in one album, in order), `album_grants` (opened with the password: open for that person for an hour, the life of the signed links; a new password removes them), `album_attempts` (5 wrong passwords per album and person in 15 minutes, then "wait", checked before bcrypt runs). No client grants on the four tables: every read and write is an RPC that checks the caller, so the hash is never read by anyone. Albums are seen by their owner, and by approved members with no block either way (the community admin needs the password too). Reads: `album_list` (a locked album never has a cover, not even for its owner), `album_view` (photos only when the album is open to the caller), `my_album_photos` (your own, for "From profile/album"). Writes (owner, approved): `create_album` (at most 50), `add_album_photo` (at most 200 an album; your folder, both files uploaded; the album row is locked so uploads number in turn), `remove_album_photo` / `delete_album` (return the files), `set_album_password` (4–72 characters, or '' to remove), `open_album` ('open', 'wrong' or 'wait'). Files: no Storage policy lets other members read album files; the server signs an album's files with the service role right after `album_view` checked, once, that it is open to the caller (a per-file policy took 188 ms for 200 thumbnails); owners read their own folder through the existing own-folder policy. Also: `private.insert_photo` (every photo row: profile, application, chat, album) now finds the uploaded files through Storage's index (names are indexed in the "C" collation; the default one read every object: 13 ms, growing with Storage); same arguments and result. The app: list and album from the server (covers and photos signed there, one call each); create, delete, add, remove, set and open are Server Actions that send the updated page back in the same round trip, shown at once on screen; photos are resized on the phone and uploaded straight to your folder first. "From profile/album" (chat picture sheet, ad editor) reads your album photos when the picker opens, not on every chat page (`listAlbums` used to run on each chat, DM and ad page); the picked photo is copied. `features/albums/storage.ts` (device albums) and the mock albums are deleted; `todayLabel` became `formatDay()`. Tests `17_albums.test.sql` (46). Speed (`scripts/speed/15_albums.sql`: 1,000 members, 2,050 albums, 29,985 photos; one member with 50 albums of 200): list 3.8 ms, open album (200 photos) 4.3, locked 1.3, your 10,000 photos (newest 200) 6.6, signing 200 of your own thumbnails 10, add a photo 3.1 (18.8 before the index fix), create 2.0; a password check (bcrypt) 74–77 ms on purpose, an album already open 0.7.

Browser-tested 2026-10-28 as the owner (173): create, add a photo (preview, then the signed photo), set a password (stored as a bcrypt hash; the list then shows a locked folder with no photo), "From profile/album" in a group chat. Browser-tested by 2026-11-10 as another member: the password form (wrong, right, 5 wrong then wait).

**Test it:**
- A wrong password returns no photos.
- The password hash can never be read.
- A locked album never leaks a cover image.

---

## Step 14 — Ads

- [x] `ads`: looking for (multi), headline, text, district, place, image (camera / upload / from profile/album)
- [x] Age, status and score come from the author's profile
- [x] `search_ads` + filter (same engine as profiles), saved on the account
- [x] My ads; edit; delete; Profile and DM buttons on others' ads

Built with: migration `20261030120000_ads.sql`: `ads` (Looking for = 1 or more Status ids, headline 1–120, text up to 4,000, district, place up to 80, an image row, published / updated; `search_text` = headline, text and place lower-cased once when saved); no client grants. Age, Status and score are never on the ad: every read takes them from the author's profile. `members.ad_filter` (written only by `save_ad_filter`, which keeps known ids; read with `ad_filter`). `search_ads` (the Ads tab, newest first, keyset on published at + id, 30 a page, 100 at most): approved authors only, no block either way, members hidden from search left out (your own ads stay in); filters text (headline, text, place, author, district name), the author's Status, age (a couple matches when either person is in range) and score (age and score only while the community shows them), the ad's Looking for, district and place, my stars. The allowed authors are one hashed set worked out once; the ads are then read newest first until the page is full. `member_ads` (My ads and a profile's Ads: themselves, or approved with no block; a hidden member's ads stay on their profile), `ad_view` (one ad with its text and full image; null across a block or for a removed author). `save_ad` (publish or edit, yours only, approved, at most 20 each; Looking for and district must be the community's; a new image replaces the old one and its files are returned) and `delete_ad` (returns the image's files); the files are removed after the response. Images: always a new copy in your folder of the private bucket ("From profile/album" is fetched and uploaded again). The server signs a page's images with the service role right after the RPC checked access, like albums: a Storage policy would check each file again (30 thumbnails 8.4 ms, and `photos` has no index on its paths); signing on the server checks none. The app: the Ads tab's first page from the server, the next pages through `moreAdsAction` (signed in the same round trip), reloaded when the page is shown again; the filter is saved from the phone (`save_ad_filter`) and starts the list over; publish uploads the image first, then `saveAdAction`; the editor and filter work with ids. `features/ads/storage.ts` (device-only ads and the localStorage filter), the mock ads and `getChoiceLabels` are deleted. Tests `18_ads.test.sql` (65). Speed (`scripts/speed/16_ads.sql`: 5,000 members, 3 Statuses with birth dates, 10,000 ads, half with an image, 1,000 notes, 400 blocks): first page 18 ms, Status 17, three filters 16, age 30, score 16, my stars 26, text 31, text that matches nobody (every ad checked) 28, a page 4,000 ads deep 20; one ad 1.5, a member's ads 1.9; publish 1.7, edit with a new image 2.1, delete 0.8. Before the speed fixes: the first page 46 ms (all ads joined to their authors before the sort) and a text search 74 ms (lower() of every ad per search).

Browser-tested by 2026-11-10: age changes show on your ads, the filters work, ads from blocked people don't show.

**Test it:**
- Changing your age updates it on your ads.
- The filters work.
- Ads from blocked people don't show.

---

## Step 15 — Launch checks

Sorted (2026-10-28): what is code (done here), and what is an account, billing, DNS or legal step for you or the client (not done by us; each one is asked first).

**Code**
- [x] Cookie notice + privacy page link on the start page (already there: the banner is in the root layout, so it shows on every page including the start page; the start page links the privacy terms on phone and desktop. Only the privacy text changed: you can delete your account yourself)
- [x] Delete my account (removes data and files)
- [x] Our own rate limit on the sign-in steps (login runs on the server, so Supabase sees the server's IP for every user)
- [x] Every main query checked with `EXPLAIN ANALYZE` against the targets (`node scripts/speed-all.mjs`)
- [x] Load test plan: 100 users online sending messages (`docs/load-test-plan.md`); the run waits for the decisions in its section 6

**Yours or the client's (accounts, billing, DNS, legal)**
- [ ] EU email provider live (custom SMTP); Supabase Auth rate limits checked (our own limit now protects each sign-in step, but Supabase's per-IP limits still see one IP: raise them so they don't stop everyone together)
- [ ] Leaked password protection on (Auth settings)
- [ ] Sender on our own domain, authenticated in Brevo (DKIM + DMARC); not a Gmail address (one per community domain, see below)
- [ ] Switch Supabase to the **Pro** plan before real users
- [ ] Back up the database
- [ ] Hosting, domains and HTTPS: **conflict, waiting for your answer.** This plan says each domain goes to the Vercel project, `COMMUNITY_DOMAINS` on Vercel, and Vercel **Pro** (Hobby is non-commercial only). `docs/scope-boundaries.md` says we now deploy to one Hostinger domain. Which one holds decides these items (and the rate limit needs the host to pass the visitor's IP in `x-real-ip` or `x-forwarded-for`)
- [ ] Supabase Auth: Site URL and redirect allow-list list every domain
- [ ] Load test run (where, which plan, and the 100 test accounts: `docs/load-test-plan.md` section 6)
- [ ] Legal, by the client (not code): data processing agreement with each community admin, privacy policy naming Supabase/the host/Brevo and the transfer basis, breach runbook (IMY within 72 hours), contact point + report flow (DSA)

Built with: migration `20261031120000_launch.sql`, only adding. **Rate limits:** `rate_limits` (bucket, SHA-256 of the key, hits, since; no client grants) with `rate_limit_take` (takes one attempt for every key or says how many seconds to wait; the rows are locked in order, so attempts sent at once can't all pass) and `rate_limit_refund`, for the service role only. `src/lib/rate-limit.ts` counts per login and per IP (IPv6 per /64; no IP header = only the login limit, never one key for everyone; a failed check refuses the attempt): passwords 5 per login / 30 per IP in 15 minutes (log in, join with an existing login, delete my account), codes the same (sign-up code, reset code), emails 3 per email / 10 per IP an hour (join, resend, forgot password, the code re-sent at login). A success gives the attempt back, so people who get it right never wait. The answers still tell nothing about which accounts exist. **Delete my account:** `delete_my_account` in one transaction: the community's last admin can't; every file in your folders of both buckets (also uploads that never got a row, through Storage's index); other people's photos that lose their post with it (in your DMs, comments on your posts) are deleted too; the member row and everything below it (cascades); the login itself (email, password, sessions) when no account is left and you are not a platform admin. The server asks for your password again (limited like logging in, checked on a client that keeps nothing), removes the returned files after the response in batches of 1,000, and logs you out. A link "Delete my account" under Log out on your profile (members and applicants); the page lists what goes. Tests `19_launch.test.sql` (34). Speed (`scripts/speed/17_launch.sql`): a rate limit check 0.6 ms per login; deleting the heaviest account (50 albums of 200 photos = 20,000 files, 4,000 posts, 20 DMs) 1.3–1.7 s, all of it the per-row checks of 10,000 photo rows (no index missing). `scripts/speed-all.mjs` runs every speed script and prints one table: all within target (chat list 2.6 ms, chat page 2.3, profile search 9–32, ad search 16–38).

**Test it:** a full run-through as a new user (sign up → apply → approved → profile → chat → group → album → ad), on a real iPhone and a real Android phone. Done by 2026-11-10.

---

## Step 16 — Client feedback 261102

From the client's answers of 2 Nov 2026 (`docs/SoMe-Client-Feedback-261102.docx`). Built here: everything that needed no decision. The rest waits in "Pending" below.

- [x] **Unblock.** "Blocked people" on your own profile (link above "Delete my account") lists the people you blocked, each with Unblock. Unblocking only removes your own block: the two see each other again and can DM; a DM kept with "Keep chat, block writing" opens for writing again unless the other person has blocked you too, and their open chat updates at once (Realtime `unblocked`). Profile links removed by the block stay removed.
- [x] **The community admin sees a blocked person's ads and albums**, on that person's profile, as they already see the profile. A locked album still needs its password. The Ads tab and the Profiles list keep leaving blocked people out, for admins too.
- [x] **Community settings** (admin menu → Community settings): application instructions; ask for an application picture, text and real names (each yes/no); **direct join** yes/no. Required profile fields stay in the Profile builder (linked from the screen). With direct join, an application is approved as it's sent: no admin reviews it, so no picture or ID photo is asked for or kept; the real names go into the admin record as on approval.
- [x] **Only the platform admin creates communities and appoints their admins**: `/platform` (also linked from the admin menu for the platform admin). Create a community (address, name, headline; it starts with empty lists and its No-reply account); make a member admin by username, or remove an admin. Appointing someone still applying approves them, and their application images are deleted as on any approval: that's how the first admin of a new community gets in, since nobody there can approve them yet. `platform`, `auth` and `api` can't be community addresses.
- [x] **Legal placeholders**: a Terms of use page (`/{community}/terms`), linked next to the privacy terms on the start page. The privacy terms were already there.

Built with: migration `20261103120000_feedback_261102.sql`, only adding (new functions, one column `communities.direct_join`, and the same signatures for the replaced functions `submit_application`, `private.can_see_ads` and `private.can_see_albums`). New RPCs: `my_blocks`, `unblock`, `save_community_settings` (community admin), `platform_communities`, `create_community`, `set_community_admin` (platform admin). Tests `20_feedback_261102.test.sql` (45). `my_blocks` reads the `blocks` primary key (blocker first); `platform_communities` counts approved members per community through `members_state`; both are admin-sized lists, not hot paths.

**One-time setup for the client's account:** the platform admin is a row in `platform_admins`. Once the client has a login (signed up in any community), add it once in the SQL editor: `insert into public.platform_admins (user_id) select id from auth.users where email = '<their email>';`

**Test it:**
1. Block someone (DM → Leave → Keep chat), open your profile → Blocked people → Unblock: they're gone from the list, their profile shows again, and the DM lets both of you write. With the other person's DM open on a second phone, writing comes back there without reloading.
2. As the community admin, block a member, then open their profile → Ads and Albums: they show. As a normal member in a block, they don't.
3. Admin menu → Community settings: change the instructions and switches, Save, reload: they stay. The application form shows only what's switched on.
4. Turn on Direct join, sign up a new test user, fill in the profile, press Join: you're straight in, with no picture asked for, and nothing appears in Applications.
5. As the platform admin, open `/platform`: create "Test club" at `test-club`; sign up a test user there; make them admin by username: they're in, approved, and see the admin menu. Remove them as admin: the menu goes. As anyone else, `/platform` is "not found".
6. Start page: "Terms of use" opens the placeholder.

Browser-tested 2026-11-10 on dev: community settings, block and unblock, creating a community on `/platform`; direct join (only real names and "Join", straight into Chats, the application approved with no picture and the real name in the admin record); making a member of a new community its admin (approved + admin there, their account in another community unchanged) and removing them again. The test data was removed afterwards.

### Pending (waits for a decision)

1. **One login per domain** (decision needed, see `docs/backend-design.md` §13 Q12). Supabase allows one account per email in a project, and the client wants the same email to be separate accounts on theirl.net and aiproduktion.se with one shared database.
2. **Community picker after login, and hidden communities** (Q13). Which communities a domain lists depends on how domains group communities, which `communities.domain` (one domain per community, unique) can't express yet. Depends on 1.
3. **Sign-up confirmation by link or by code** (Q14). The client described a link; sign-up uses an emailed code today.
4. **VIP groups** (Q15): VIP members create groups of at most 10 and run their calendar. Waiting for the client to confirm that "max 10 profiles" means at most 10 members.

---

## Later (privacy, when the app takes off)

Deliberately not built yet: BankID age/identity check (an option per community; decide who pays), audit log of who viewed whose profile and identity material (exportable to the community admin), admin roles (e.g. owner/admin/verifier), self-service data export, retention jobs for chat and old accounts, per-field visibility + "as others see me". Report a post/profile comes with blocking (step 6) and post actions (step 8).

Open questions for the client:
1. Profile photos: visible to logged-in members only (private bucket), or keep public unguessable links?
2. Identity check: ID card photo, a photo of the person, or both?
3. Later, who pays for BankID checks: members or community admins?

## Step 17 — Sites: addresses and logins per domain

From the client's answers of 2 Nov 2026 (Q12): a login belongs to one domain, and domains are fully separate. Design: `docs/backend-design.md`, D17 note.

- [x] **A site per domain.** `communities.site` (default `main`). A request's site comes from its host through `SITE_HOSTS` (`src/lib/sites.ts`), not the database. `getCommunity(slug)` looks up by site + slug, so the same address on two domains is two communities, and a community never opens on another site's domain. `/platform` lists and creates communities for the domain it is opened on.
- [x] **A login per site.** `public.logins` (site + real email, unique together); Supabase Auth holds an internal address. The same email signs up separately on each site, with its own password. A trigger on `members` refuses an account in a community of another site.
- [x] **Our own codes.** Sign-up and reset codes are made and checked in the database (hash only, one hour, 5 tries) and sent through Brevo after the response, from the site's sender (`SITE_SENDERS`). Supabase Auth sends no email. The server creates logins with the admin API, so public sign-up in Supabase can be off.
- [x] **Sign-up can't be hijacked.** A sign-up code only confirms in the browser that typed the password. A sign-up that was never confirmed gives way to the next one for that email (its username is free again).
- [x] **Password reset** keeps the code until the new password is saved (a refused password doesn't cost the code), then ends every session of the login.
- [x] Join a second community on the same site with the existing password (as before); delete my account and the approval email work with the new logins.

Built with: migrations `20261110120000_sites.sql`, `20261110130000_logins.sql`, `20261110140000_reset_steps.sql`, `20261110150000_login_speed.sql` (only adding; `handle_new_user`, `decide_application` replaced with the same signatures). New RPCs: `platform_communities(p_site)`, `create_community(p_site, …)` (platform admin); `login_lookup`, `join_prepare`, `login_code_new`, `signup_resend`, `signup_confirm`, `reset_confirm`, `reset_finish` (service role only). Tests `21_sites.test.sql` (13) and `22_logins.test.sql` (40). Speed (`scripts/speed/18_logins.sql`: 20,000 logins on two sites, 10,000 members in a community): every lookup and code step under 1.1 ms, removing an unconfirmed sign-up 2.2 ms. A login is the same number of round trips as before. Checked in the browser on two local hosts mapped to two sites: the same email signs up on both, each password only works on its own site, wrong and right codes, reset.

**Before production:** `docs/prod-db-changes-steps-9-11.md` §5 (deploy this build everywhere before two communities share an address), and `docs/vps-setup.md` Part 10 (`SITE_HOSTS`, `SITE_SENDERS`, Confirm email on, sign-ups off, no SMTP).

**Pending:** Q13 (community picker after login, hidden communities), Q14 (link or code), Q15 (VIP groups of at most 10).

**Test it** (needs two host names, e.g. the `two-sites` entry in `.claude/launch.json`, with a second community on the other site):
1. Sign up with the same email on both domains, with different passwords: each gets its own code and its own account.
2. Log in on each domain: only that domain's password works. A community of the other domain doesn't open.
3. Type a wrong code, then the right one. Open the code step in another browser: the right code is refused there.
4. Forgot password on one domain: the other domain's password is unchanged, and other devices of that login are logged out.

## Step 18 — Client feedback 261111

From `SoMe-Test-Guide-261111pm.docx` (the "Problems" list and the notes in the test steps). The "near future" features are in `docs/future-features-261111.md` and are not built.

- [x] **Back goes up one level**, not to the browser's previous page (`src/lib/history.ts`): to the screen's parent, stepping back in the history when the parent is there (so it comes back as it was left), else opening it. Saving or deleting replaces the form in the history, so Back never returns to an edit form. Privacy terms opened from the join form go back to the form, with what was typed. The platform screen has a back arrow.
- [x] **In-app camera**: starts the stream explicitly (iOS), says "Starting the camera…", and every failure shows why (not allowed, no camera, in use, browser can't) with "Try again"; a failed capture no longer leaves the shutter dead. The chat gets the captured file directly. Not reproduced on the client's iPhone: to be confirmed there.
- [x] **Profile images as the round icons**: posts in chats, the chat list header, ad cards.
- [x] **"Taken in app" or "Uploaded" + date and time** under every image: profiles, profile cards, chats, the full-image view, ads and ad cards, albums, applications (`src/lib/photo-label.ts`).
- [x] A comment on a photo shows that photo small. A DM's name at the top opens the profile. Ad cards show "Looking for". Albums: tap a photo to see it whole, uncropped; the "+" form closes after creating an album.
- [x] **Community settings**: the names of the member list's three extra columns (the sums) are edited there.
- [x] Profile builder: the number of people in a Status can be cleared and typed again.
- [x] **Passwords**: a show/hide button on every password field and a hint on new passwords. The rule stays "at least 8 characters" plus the leaked-password check, with no forced mix of character kinds (current NIST guidance: length and a breach check protect better than composition rules, which push people to predictable patterns).

Built with: migrations `20261112130000_my_account.sql` (`my_account`: the caller's account and profile image in one query, replacing the direct read of `members`) and `20261112120000_feedback_261111.sql` (same arguments everywhere; results only gain columns or keys: `list_messages` and `message_json` + `author_icon`, `reply_photo`; `search_ads` and `member_ads` + `author_icon`, `photo_at`; every photo JSON + `created_at`; `save_community_settings` + optional `state_labels`). Tests `23_feedback_261111.test.sql` (24). The new columns are primary-key joins on rows already read; `scripts/speed-all.mjs` stays within its targets.

**Waiting for the client:** may a removed member apply again; keeping the application image after approval (per community and group).

**Not bugs:** "got in without approval" was direct join, switched on for Biking Stockholm when it was tested (9 Nov; off since 10 Nov). "Wait 46 minutes" on Forgot password is the limit of 3 emails an hour per account.

## Step 19 — Client feedback 261115

From `SoMe-Test-Guide-261115.docx` (the new list at the top and the notes in the test steps). Peter tested the step 16 build, so the 261111 list he repeats is covered by step 18. The future features are still not built (`docs/future-features-261111.md`).

- [x] **Opened ad**: the picture says "Taken in app" or "Uploaded" with date and time (the 261111 item step 18 missed).
- [x] **Keep application images after approval**: a setting per community (community settings) and per group (group form), off by default (= deleted on decision, as before). A rejected application's images are always deleted. Kept images go when the member is removed from or leaves that community or group, when the group is deleted, or with the account. The applicant's ID photo hint says which applies.
- [x] **18+ at sign-up** is switched in community settings (`require_age_18` had no screen).
- [x] **Ads stay in the Ads tab** when their author is hidden from search (an ad is a conscious choice). Blocks and removed members still hide them.
- [x] **Applying**: "Save profile" goes back to the application. A refused Apply names what is missing (application text, image, ID photo, real name) and marks those fields.
- [x] **Linked profiles**: the comment has a Save button (Enter also saves; leaving the field still saves, so nothing typed is lost).
- [x] **Group application**: after applying, and when coming back before being let in, the group shows "Application pending".
- [x] **Chat opens at the newest message**: it stays at the bottom while pictures and posts get their real height, and when a kept screen is shown again, unless you scrolled up (`src/features/chats/useStickToBottom.ts`: one ResizeObserver, no timers).
- [x] **Number fields in an application or the member list** no longer drop the focus after each save (the screen jumped on phones): a saved value updates only its own field (`src/lib/use-draft.ts`), instead of remounting the form.
- [x] **State labels**: no example text in the empty fields; the heading is "Numeric Profile Admin State Labels" (community settings and group form).

Built with: migrations `20261117120000_feedback_261115.sql` and `20261117130000_leave_group_images.sql` (same arguments and results everywhere; new settings keys optional, so the older build's calls keep their values). Tests `24_feedback_261115.test.sql` (24); `18_ads.test.sql` updated for the ads rule. `scripts/speed-all.mjs` within targets.

**Not built, and why:**
- Live unread number in the chat list while it is open: performance.mdc rules out a per-user live channel and polling (a message would push once per member). The list refreshes when it is shown again or the app comes back. Peter: "nice to fix but not urgent". Needs a decision before building.
- Email from `noreply@theirl.net`: code is ready (`SITE_SENDERS`); needs the theirl.net domain in Brevo (go-live D).
- Android UI test: needs an Android phone or emulator.
- Removing the block between petter-purposewrite and test-petterm: a data change on the shared database; waits for the go-ahead (the step 16 unblock may let Peter undo it himself).
- A blocked profile shows "404": it correctly doesn't open; a friendlier page waits for Peter.
- Scroll when coming back into an edit form: step 18 stops Back from returning into a saved form; to check in the browser test.

**Waiting for the client:** may a removed member apply again.

**Browser test (17 Nov, production build on localhost, dev database):** passed: community settings (18+, keep pictures, column names in the member list and statistics); a number field saves and the focus stays in the next field; group form (keep switch, empty labels, new heading); coming back into an edit form starts at the top (the old scroll problem doesn't show); opened ad labels; a chat with pictures stays at the newest message while they load, and a scrolled-up position is kept; link comment Save; group "Application pending" after applying and from Find new; 18+ required at sign-up; "Save profile" back to the application; missing parts named and outlined; deleting an account lands on the start page and removes the login. Two fixes from the test: the red outline lost to the grey border class (one border colour at a time now), and the comment button said "Saved" before anything was typed (now "Save" until a save, and the focus stays while it saves). Not covered here: camera and photo upload (no camera or file picker in the pane), real email, older iPhones.


## Step 21 — Client feedback 261203: a new community's first admin

**Problem:** a new community has no members, and "Make admin" took only an existing member's username, so the platform admin could not appoint its first admin. Joining it was a dead end too: every application needs a Status, which only an admin can create.

**What it does:**
- "New community" on `/platform` asks for the admin's email (a confirmed login on this domain) and their username in the community. The community and its admin account (approved, role admin) are made in one transaction: a wrong email leaves no community behind and the address stays free.
- "Make admin" on each community takes a username **or** an email (usernames have no "@"). An email shows a "Their username here" field, needed only when that login has no account in the community yet; an existing account keeps its own username and is promoted as before. A rejected or removed account is refused (whether they may come back is still Peter's decision).
- The appointed admin has no consents recorded: the platform admin's appointment stands in for the application.
- `/{community}/join` says "This community isn't open for new members yet" while the community has no active Status (read from the cached profile schema; only that yes/no reaches the page).

Built with: migration `20261203120000_community_admin_by_email.sql` (only adds: `private.appoint_admin`, `add_community_admin`, `create_community_with_admin`; `create_community` and `set_community_admin` stay for the older build). The login lookup is two key lookups (community primary key, `logins_site_email_uq`). Tests `27_community_admin.test.sql` (24).

**Browser test (3 Dec, dev server, dev database, throwaway logins removed after):** passed: an email with no login is refused and creates nothing; create with an email in capitals makes the community with its admin, listed at once; the join page of a community with no statuses shows the "not open yet" text, Biking Stockholm still shows the form; "Make admin" by email shows the username field, asks for a username, refuses a taken one, then appoints; the new admin opens chats, their profile, the admin screen and the profile builder with no console errors.

## Step 22 — Client feedback 261204, group 1 (no database change)

- **iPhone "browser sheet" (X and a browser bar) in the installed app:** iOS opens it for any page outside the app's scope or on another host. Both manifests now have scope `/` and a fixed `id` (= the old start_url, so installed apps stay the same app). `deploy/vps/nginx-some.conf`: `www.theirl.net` redirects to `theirl.net` (one host). Applied on the server by hand.
- **Camera:** opens on the front (selfie) camera, preview mirrored, photo saved unmirrored; a switch button when the phone has more than one camera.
- **Start page:** one image only, the admin's; the second built-in picture is gone (the join page shows the admin's image too).
- **Headers:** Chats uses the shared header (title in the middle, like Profiles and Ads); your own icon at the left of Chats, Profiles and Ads (hidden on wide screens, where the side rail has it). With `leading`, `ScreenHeader`'s sides grow with their buttons and share the rest, so the title stays centred and nothing is cut off.
- **Chats:** your own icon in a chat opens your profile; a DM in the chat list takes its colour from the other person, so one person has one colour everywhere.
- Tested on dev (phone and desktop sizes): manifests, one image, titles centred at 185–188 of 375 px with no overflow, own icon links, colours match, no console or server errors; production build passes. The camera and the iPhone sheet need a real iPhone on theirl.net after deploy.

## Step 23 — Client feedback 261204, group 2: the application screen

- **Community settings:** four application texts, one above each part of the screen (`application_text` plus new `application_text_2..4`).
- **Application screen (`/{community}/pending`, `CommunityApplication`):** the message, then the camera photo (and ID photo when asked for; camera only, no upload), then the real names, then "Create your profile". That button is active once the parts the community asks for are filled in; it saves them as a draft and opens the profile. There is no Apply button.
- **Sending:** "Save profile" sends the application when the profile's required fields and the parts are complete (`send_application`, called by `saveApplyingProfileAction`), then returns to the application screen, which says "Application waiting for approval" and shows "Show admin messages" once an admin has written. Every part stays editable until an admin decides (`save_application`: a sent application must stay complete).
- Built with: migration `20261204120000_application_screen.sql` (only adds: 3 columns, `application_drafts`, `application_screen`, `save_application`, `send_application`; `save_community_settings` takes an optional `application_texts`; `submit_application` and `my_application` stay for the older build). Tests `28_application_screen.test.sql` (28, passing on dev).
- **Review (5 Dec):** the pending page loads the profile schema in the same parallel batch as the rest (it was a second round trip). Every lookup uses an existing key or index (`applications_member`, the draft's primary key).
- **Browser test (5 Dec, dev server, dev database):** passed together with groups 3 and 4, see step 24.

## Step 24 — Client feedback 261204, groups 3 and 4

- **Email when an admin writes to an applicant:** after a community admin's first post in an open DM, the thread asks the server once (`notifyApplicantAction`). `applicant_notice` answers only to an admin who has just posted there (the newest 5 posts, read on the `(chat_id, seq)` key), and only for someone still applying, at most once per applicant per 3 hours (`private.applicant_notices`). The email (Brevo, after the response) says an admin wrote and links to the login; the message itself stays in the app.
- **Welcome message:** a new "Welcome message" in Community settings (`communities.welcome_message`). On approval it is posted in the new member's DM with the approving admin, as that admin, so they can answer (`private.welcome_dm`, inside the approval transaction). With direct join No-reply posts it. Nothing is posted when it is empty or the two have blocked each other. `decide_application`, `submit_application` and `send_application` are extended in place (the same rewrite as earlier steps), so the older build gets it too.
- **Filter:** searchable fields are grouped like the profile: the main fields first, then a heading per sub-status (The Man, The Woman, ...) in the builder's order (`filterSections`). A field asked of several people is listed once.
- **Join always makes a new user:** logged in, `/join` and `/{community}/join` no longer redirect. They say who you are and offer "Log out", plus a link to your communities, application or chats. A login with no account in the community still gets the short join form (from `/communities`).
- **WordPress:** `/terms` is a WordPress page on theirl.net (`nginx-wp-theirl-net.conf`; `terms` reserved for communities). With `WORDPRESS_TERMS_SITES=theirl` the start page links to it and the app's `/{community}/terms` redirects there. Every other site keeps the app's page. Privacy terms stay in the app (members agree to versions of them). `deploy/wordpress/add-terms-login.sh theirl.net` adds the page, "Log in" in the header menu and "Terms of use" in the footer, without resetting the pages Peter edited. `apply-content.sh` includes them for new sites.
- Built with: migration `20261205120000_admin_messages.sql` (pushed to dev) and tests `29_admin_messages.test.sql` (18, passing; 28 still passes). Types regenerated. The full suite passes except `02_profile_builder` (8 checks), which compares against Biking Stockholm's original seed data that has since been edited on dev (an extra district, a "Test" choice, an extra Status, "The Kid"); none of it is touched here. Typecheck and production build pass.
- **Browser test (5 Dec, dev server, dev database, throwaway admin and applicant, removed after):**
  - Settings: texts 2–4 and the welcome message save.
  - Application: the texts show, the camera part hides when the picture is off, and "Create your profile" opens the profile.
  - Save profile: with a required field empty it saves and stays with the message; when complete it sends and returns to "Application waiting for approval" (database: pending, draft gone).
  - After sending: an edit saves, and emptying a required part is refused.
  - Admin DM: the email is recorded and Brevo accepts it.
  - The applicant sees "Show admin messages" and the admin sees the edited application.
  - Approve: the welcome message is posted by the admin in their chat, and the new member lands on Chats with it.
  - Filter: "The Man" section and its fields; a filter in it saves.
  - Both Join pages show the logged-in notice, and Log out leads to the empty form.
  - Terms links stay on the app's page without the setting.
  - No console or server errors.
- One fix from the test: "My stars" sat right after the last person's section and looked like part of it; it now comes before the sections.
- **Go-live steps for groups 3–4:** add `WORDPRESS_TERMS_SITES=theirl` to the VPS env, copy the nginx WordPress snippet and reload, then run `add-terms-login.sh` on the server.

## Step 25 — Client feedback 261205

- **Both start page images by the admin:** Community settings → start page has "Top image" and "Second image". Each has a preview, "Choose image" and "Use built-in picture". Both upload on Save, at the same time (`uploadStartImage`). The second image falls back to `/community/ride.png`.
- **Start page layout:** on a computer, the second image sits beside the info text again, with the "Admin-approved members" badge. On a phone it comes after all the info paragraphs, before the Privacy and Terms links.
- **Default colour scheme:** a new "Colour scheme" setting (Dark / Light / Follow the phone, `communities.color_scheme`, default dark). A visitor with no choice of their own sees the community's default. Their own pick (the toggle or the picker) always wins. The default is remembered per community on the device (`some:theme-default:{slug}`), so from the second visit on the first paint is right. On the very first visit, a community whose setting is not dark is painted dark for a moment, then switches. Site pages (login, join, the community list) still follow the phone. The picker now stores "System" as a choice too, so it counts as the member's own pick.
- **Not done (client: "don't do now"):** the same blue for users with no picture in the chat list as inside a chat.
- Built with: migration `20261206120000_start_images_theme.sql` (only adds: `color_scheme` column, `save_start_page` returning the replaced files; `save_community_settings` takes an optional `color_scheme`; `save_community_start` stays for the older build). Tests `30_start_images_theme.test.sql` (13, passing on dev). Types regenerated. Typecheck and production build pass.
- **Browser test (dev server, dev database):**
  - Desktop: the second image is beside the text, with the badge.
  - Phone: the image comes after the three paragraphs.
  - Colour scheme: with the phone set to light, the community is dark, while `/login` follows the phone (light). The toggle makes it light, and it stays light after a reload. With the setting at Light and the phone dark, the page is light. The setting was put back to dark afterwards.
  - No console errors.
  - Not covered in the browser: the settings form itself (it needs an admin login) and picking a file (the pane has no file picker). The database side of both is covered by test 30.

## Step 26 — Client feedback 261205, second part

- **Profile pictures and the ad editor on a phone:** the profile form and the ad editor were wider than the screen. A grid column sized itself by a picture or a long choice (iPhone Safari does this with full-width pictures), and the "Save profile" button grew with it. The columns are now `minmax(0, 1fr)` (`grid-cols-1`), and the fields, pictures and pickers can shrink (`min-w-0`). Changed: `ProfileEditor`, `FieldInput` (`control`, `fieldLabel`), `FullPhoto`, `PhotoField`, `ProfileImage`, `AdEditor`, `MultiSelect`.
- **"Visible in group list":** a new group setting (`chats.listed`, off for new groups). Such a group shows under "Find new user/group" from the start, under "Groups", before anything is typed, while the Groups filter is on. Only groups the member is not in are shown, up to 50, in name order (`listed_groups`, on a partial index of the listed groups only). The setting is greyed out while "Group visible in search" is off, and a hidden group is never listed. The page loads the list in the same parallel batch as the profile schema.
- Built with: migration `20261207120000_group_list.sql` (only adds: column, partial index, `listed_groups`; `save_group` and `group_settings` are replaced with the same arguments and result, and the older build's saves keep the value). Tests `31_group_list.test.sql` (8, passing on dev). Types regenerated. Typecheck and production build pass.
- **Browser test (dev server, dev database, Biking Stockholm admin, phone width 375 px):**
  - Own profile: the picture is 335 px and "Save profile" is 323 px. Nothing on the page is wider than the screen.
  - Editing an ad: the picture is 343 px. Nothing in the form is wider than the screen.
  - Test group 4: "Visible in group list" was ticked and saved, and the database shows it set. A member who is not in the group (checked as that member in the database) gets it from `listed_groups`. The admin is in every group, so their own "Find new" screen correctly shows only the hint.
  - No console errors.
  - Not covered: the iPhone Safari layout itself (Chrome does not show that bug), and the list on screen for a member who is not in the group.
- **Community settings, browser test (dev, Biking Stockholm admin, phone width):**
  - Colour scheme: Light was saved through the form, and the start page then opened light on a phone set to dark. Dark was saved back, and the remembered default switched to dark at once.
  - Second image: a test picture was chosen. Picking a file was simulated in the page, because the pane has no file picker. It previewed and saved, it was uploaded to `{community}/start/`, and on the phone it showed after all the info text. "Use built-in picture" then saved, the community's `about_path` was cleared, and the uploaded file was deleted from Storage.
  - Fix from the test: the "Application texts" heading overlapped its hint text, because a legend sits outside the fieldset's grid and the hint had a negative margin. The hint now has its own space.
  - Biking Stockholm was left as before: colour scheme dark, both built-in pictures.
- **Group list on screen (dev, admin):** a temporary listed group run by another member was added in the database, and deleted after.
  - Phone and desktop: it shows under "Groups" on "Find new user/group" before anything is typed. It goes away when the Groups filter is off.
  - Search still works: "test" finds a user, and "temp" finds the group. Clearing the search brings the list back. Tapping the group opens its application page.
  - Group setup: with "Group visible in search" off, "Visible in group list" is greyed out and unticked. Turning search back on restores it.
  - Test group 4 was unticked again through the form. No group in Biking Stockholm is listed now, and there are no console errors.

## Step 28 — Client feedback 261214: likes, profile views, new profile layout

- **Like button** at the top of someone else's profile: blue "Like this profile", or "They liked you, like back" when they already like you; once liked it is grey, "Liked" or "Match!", and a tap takes the like back. It changes at once (`useOptimistic`, `setLikeAction`, `refresh()`).
- **Likes line:** "Likes: 112" on every profile; on your own "+3" in green (new since you last opened the list) and ">" to your likes list (newest first, icon, username, date and time, "Match!" where you liked them back). The "+" clears when you open the list, and again when you leave it.
- **Views:** your own profile only (decided by us, question for Peter): "Views: eye +8 >" in blue. One row per visitor, moved to now on a repeat visit (at most every 5 minutes), so "+8" is 8 people and the list is the latest 30 people, with "Match!", "Liked me" or "I liked". Opening the list clears the "+". In swipe mode a view counts only after a scroll down; skipping past a profile is not a view. Your own visits and people across a block never count.
- **Marks on your icon** (Chats, Profiles, Ads headers and the side rail): a small bold green "+" for new likes, a blue eye for new visitors; read again whenever a screen shows (pages stay alive) and after a list is opened.
- **Profile builder, "Like system":** the eight texts (4 button states, the "Likes:" line, 3 list labels), defaults from the app; empty = default (`communities.like_texts`).
- **Layout:** Status and Score on one line, Last activity, Likes, Views, kept low so the main picture comes soon (also in swipe mode); "Member since" moved to the end; the sub-status headline ("The Man") is a bold band, in the filter too.
- Built with: migration `20261215120000_likes_views.sql` (only adds: `profile_likes`, `profile_views`, `private.social_seen`, `communities.like_texts`, `profile_social`, `set_like`, `record_profile_view`, `mark_social_seen`, `my_likes`, `my_visitors`, `save_like_texts`; no client grants on the tables). Tests `36_likes_views.test.sql` (26, passing on dev). Types regenerated. Typecheck passes.
- **Browser test (dev server, dev database, phone width 375 px, throwaway devtest1215a/b removed after):** all four button states and the count; A's visit recorded, own visits not; the green "+" and blue eye on the icon; own profile "+1" on both lines; likes list with "Match!", Back clears the green "+1" while Views keeps its "+1"; visitors list with "Match!"; both marks gone afterwards; couple profile with the new headline and the picture right after the top block; swipe: no view on open or on skipping, one after a scroll; builder texts saved and shown ("Gillar: 1"), reset after; no overflow, no console or server errors. Not covered: the real iPhone/Android look, and two real logins liking each other in the browser (the second account was made in the database).
- **Second test round (2026-12-16):** two real logins (devtest1216a on localhost, devtest1216b on 127.0.0.1), removed after: a visit shows in the other's list; Liked me, Match!, I liked all from real clicks; They liked you, like back -> Match!; side-rail marks at desktop width; light mode (marks, green/blue numbers, grey button); filter section headlines. Fixed: swipe mode showed "Uploaded" without date and time (now taken from the profile call it already makes). Speed (3000 members liking and visiting one profile, rolled back): the like count ran the block check per liker, 46 ms per profile view and 91 ms on your own; migration `20261216120000_likes_views_speed.sql` (functions replaced in place, new `private.like_counts`) makes both 12 ms; the lists take 29 ms (200 likes) and 19 ms (30 visitors). Tests 36 and 08 pass.
- **Questions for Peter:** Views only on your own profile; "+8" counts people, not visits; no like button in swipe mode yet; likes list shows the newest 200.

## Step 29 — Client feedback 261218 (Peter's notes after testing 261214 on dev)

- **Someone else's profile:** the top block above the first picture is tighter (less padding and line height), and the Like button is lower (36 px).
- **Your own profile:** "Likes:   1234        ✚ 2  >" and "Views:   1234        👁 2  >". The totals start a few spaces out and line up. The new count has a fat green plus (no "+" character) or a blue eye, shown only when something is new, and sits a little further from the edge.
- **Views total = all views ever** (a view is what is recorded: at most one per visitor every 5 minutes). Counter table `private.profile_view_totals`, raised by `record_profile_view`, read by `social_json` as `views` (your own profile only). Migration `20261218120000_view_totals.sql` (adds a table, replaces two 261214 functions in place, back-fills from `profile_views`). Test 36: 30 checks.
- **Lists:** new rows have a grey background (`bg-soft`). They stay grey when you open a profile from the list and come back, and lose it when you leave the list another way. The list is marked seen only after its rows were read for that showing (`MarkSeen` gets the render time). Both are safe against React running effects twice.
- **Icon marks:** a fat green plus, and the blue eye without its dark circle.
- **Swipe mode:** a Like button under the name line, saved from the phone (`set_like`, no page reload). The top is tighter (name line, the "6 of 7" numbers, Status block).
- **Prod downtime:** the deploy builds next to the live app, then restarts it. A few seconds.
- Browser test on localhost at phone width with throwaway devtest1218a/b/c (removed afterwards): all of the above, including like, match and taking back in swipe mode, and a grey row kept after opening a profile and coming back, then gone after Back. No console errors, no overflow. Tests 36 and 08 pass; typecheck passes.

### Step 29b — Peter's chat fixes (same push as 261218)

- **Long threads jumped when scrolling up** while older pictures loaded. `useStickToBottom` now keeps the message at the top of the screen in place whenever the list changes size (iPhone Safari has no scroll anchoring of its own). Tested with Chrome's own anchoring turned off: the top post stayed put while a post above it grew by 300 px.
- **Edit box too small:** the writing box fits its text as soon as an old post goes into it (up to 40% of the screen while editing), with the cursor at the end.
- **Open a chat at the first unread message:** `getChatPage` reads up to 100 messages back to it, with 2 read ones above (one extra call only when it is further back than the newest 30). Coming back to a chat kept in the background opens at the first new post. Any number of unread: further back than 100, the page is the 100 messages from the first unread one, and newer ones load as you scroll down (past stretches of deleted posts too). Until the newest is on screen, live posts wait to load in order, the view does not stick to the bottom, and reading marks only what was loaded; sending jumps to the newest. Tested with 250 posts and 230 unread, and with 122 posts in a row deleted.
- **Unread mark that stayed:** when the newest post of a chat was deleted (by its writer, an admin, or with the writer's account), the chat's `last_seq` pointed past every post left, and reading marked only up to the newest one there. Reading now marks up to `last_seq` from the page and any deleted numbers. No migration needed.
- **Samsung S23 Ultra picture upload did nothing:** a picture the phone could not decode was dropped silently in chats. The chat now says so, decoding falls back to the `<img>` route, and the same file can be picked again. Not tested on a Samsung: ask Peter's user to try again and say whether a message shows.
- Tested on localhost at phone width with throwaway devtest1218g/h and a 60-post DM (removed afterwards, including the test picture's files). Database tests 06, 10, 12 and 35 pass; typecheck passes.

## Step 30 — Client feedback 261219

- **Chats jumped while scrolling up past pictures:** a picture had no height until it loaded (`w-auto h-auto` cancels the `width`/`height` attributes), then pushed the posts below it down by its full height. Its thumbnail's size is now reserved from the size saved with the photo (`pictureSize` in `ChatThread`). Biggest jump over 281 posts: 1 px, was 768.
- **Chats opened in a random place:** the same growth, read as "the reader scrolled up". Only scrolling up lets go of the bottom now, and the chat tells `useStickToBottom` where it placed the view (`stick`).
- **Chats came back at the first post:** Next.js moves a kept page in the document and the browser drops its scroll position. Shown again, a chat goes to its newest message (as before 261218). With many unread still to load it goes back to where the reader was.
- **New posts while you were away** now really open at the first of them: the rows come newest first, and the last one was taken.
- **Grey rows in the Likes and Views lists** came back when you left the list through a person's profile and reached your own profile another way. Your own profile now clears them (`new-rows.ts`).
- Bug fixes: no migration. Tested on localhost at phone width, dev server and production build, with Chrome's own scroll anchoring off in the jump tests, and throwaway devtest1219a/b/c (removed after). Database tests 06, 08, 09, 10, 12, 35 and 36 pass; typecheck and build pass. Not tested on a real iPhone.
- **Profile layout (drawing):** browse mode's top is three low lines (name, age, "1 of 5", star / Status, Score / Last activity, which comes with `profile()`), then the picture. The Like button moved to the bottom bar under Albums and Ads (`ProfileActions` `like`), in browse mode and on the profile page. Bar buttons are 36 px high, was 48 and 44. In browse mode only the stars keep clear of the phone's bottom edge (`barBelow`).
- **Like totals are private:** other people's profiles no longer show the total, and the database no longer sends it (`private.social_json`). Your own profile is unchanged.
- **Terms and privacy per community:** Community admin > Terms and privacy (`/admin/legal`), two Markdown texts with a preview (`components/ui/Markdown.tsx`: own small parser, React elements only, safe links only, no new package). Empty = as before (WordPress or placeholder terms, built-in privacy terms). Own terms win over the WordPress page (`termsHref`). A changed privacy text gets a new `privacy_version`, so a sign-up form opened before the change must be reloaded. Existing members are not asked again, and older texts are not kept.
- **Migration `20261219120000_legal_texts_private_likes.sql`:** live-safe, on dev only. Prod needs it BEFORE the code: `getCommunity` reads `terms_text`. Between the two, the old build shows "Likes: 0" on other people's profiles.
- Tested on a production build at phone width with a throwaway community (removed after). Database test 37 is new; 36 changed. Not run end to end: a sign-up with a changed privacy text.
- **Log out icon:** top right of your own profile (`LogoutButton` in the header). The Log out row at the bottom stays.
- **Profile filters:** Last activity (pull-down, choices in `ACTIVE_WITHIN`, `filter.ts`; the database takes any number of minutes up to a year), and They liked / I liked / Match with not set, yes, no, named by the admin's like texts (Lists 1, 2, 3). Saved keys `active_within`, `liked_me`, `i_liked`, `match`; applied by `search_profiles_active` (list and browse mode), not by the unused `search_profiles`. The activity ping is every 4 minutes now (was 5) and the server accepts one every 3, so whoever is online is within "5 min".
- **Migration `20261219130000_profile_filters.sql`:** live-safe, on dev only; prod needs it with the code. Without it the new filters are dropped when saved. Database test 38 is new. 10 to 19 ms per search with 5,000 members. Tested on a production build at phone width with a throwaway community (removed after).
- **Back from a DM opened on a profile** (any profile, the admin's applicant view, browse mode) returns to that profile: `dmHref(community, user, back)`, kept when the first message makes the DM. From the Chats list Back still goes to Chats.
- **Applications and members lists come back where you left them** (`useReturnPlace`): opening a person notes the place, the next showing of the list restores it once, also after a reload. Someone approved on their profile also leaves pages loaded by scrolling (`decided.ts`); only the first 50 came back fresh before. No migration. Tested with 68 applications on a production build at phone width (removed after).
- **Browse mode came back at the first profile** after the notes screen when the phone had dropped the page (reproduced with a reload). It now holds the person, not the place in the list: also after a reload (`browse-place`), in another order, or when the new stars put them outside the filter (they stay until you move on). Stars changed on the notes screen show at once.
- **Calendar:** today is picked in its own month only; other months open with no day picked ("Pick a day to see its events.").
- **Filter Member since (days), Min–Max:** `since_min`, `since_max`, whole days since `members.created_at`. The date itself is still shown only to yourself and the community admin, but this filter lets any member narrow it down; Peter should know.
- **Cookie popup:** links to the community's own privacy and terms pages (`CookieLinks` in the community layout, `termsHref`); none on the main domain's own pages.
- **Migration `20261220120000_member_since_filter.sql`:** live-safe, on dev only, with the other two before the code. Database test 38 covers it; 11 ms with 5,000 members. All four tested on a production build at phone width (removed after).
- **Chat with exactly 30, 60, 90… posts** (found while testing): the last, empty load left the noted place unused, so the view moved 34 px at the first post and could be thrown back by the next new message. `loadOlder` now always puts the place back. Tested with 300 posts (108 pictures) with scroll anchoring off, as on the iPhone.
- **`02_profile_builder.test.sql` fails 8 checks on dev only because Biking Stockholm's lists were edited there** (Family, The Kid, a district and a Bike type "Test", another field order); without those rows 63 of 65 pass, the other 2 are the same kind of edit.
- **New messages icon (261220):** an open chat saves its read mark at most every 1.5 s while posts come in (not in the background), and `read-here.ts` lets the chat list show a chat you just left as read at once, before its reload. Tested also when leaving the moment a post arrives; a post after leaving still counts.
- **Added to a group (261220):** `add_group_member` sets the read mark to the newest post, so the group looks read and opens at the end; the history stays readable. People added before this keep their old mark until they open the group.
- **NOT filter (261220):** press and hold (or right click) a choice in Status, Looking for, District and the choice fields: red, saved as `statuses_not`, `looking_for_not`, `districts_not`, `options_not`. Someone without an answer stays in the result. Not on yes/no fields. `useHold.ts`, `not-choice.ts`.
- **Migration `20261220130000_not_filter_group_read.sql`:** live-safe, on dev only, with the other three before the code. Database test 39.
- **Like filters as drop-downs (261222):** Liked me, I liked and Match look like Last activity; the blue "Not set" chips stood out too much. No database change.
- **Real total in browse mode (261223):** "1 of 100" from the start; it showed how many were loaded (30, 60, 90). `count_profiles` counts through `private.search_matches`, which now also holds the conditions of `search_profiles_active`, so the number always fits the list. Same results and speed as before with 5,000 members; the count takes 10 to 35 ms.
- **Migration `20261223120000_count_profiles.sql`:** live-safe; on dev. Prod needs it with the other four before the code. Database test 40.
- **Chats still jumped almost to the start on a phone (261223):** an iPhone keeps its own scroll position while it glides and drops the one the page sets, so older posts added during a glide moved the reader up by their whole height, which loaded the next ones, and so on. Older posts still load early (5000 px ahead while reading back) but are only added once the scrolling stops (`useScrollRest`). Reproduced by imitating such a glide: one flick went 69 posts up, now as far as it was flicked. No migration; not tested on a real iPhone.
- **Like button in browse mode (261223):** narrower, clear of the arrows below it.
