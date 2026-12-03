# Before moving aiproduktion.se: what you need to know

Status 2 December 2026. Read this first, then follow `Move-Domain-Quick-Guide.docx`.

## The project in short

- **SoMe** is one web app (chat and profiles in private communities). It runs on one server, the
  Hostinger VPS 187.124.131.7, and serves every domain from there.
- **Data** (communities, members, chats, photos, logins) is in Supabase. **Emails** go out through
  Brevo. The **front page** of each domain is a small WordPress site on the same server.
- **Each domain is a "site"** in the app: theirl.net is site `theirl`, aiproduktion.se is site
  `aiproduktion`. Communities, members and logins belong to the site, not to the domain name.

## Where things stand

- theirl.net and aiproduktion.se are live and tested. aiproduktion.se has only test accounts.
- The server is ready for the move: a new domain gets its own nginx file and its own certificate, so
  theirl.net is never affected.
- The scripts the move uses are already on the server (in every release, `/srv/some/current/deploy`).

## What the move changes, and what not

**Changes:** the new domain's DNS, its Brevo sender, its certificate, its own nginx file, two app
settings (`SITE_HOSTS`, `SITE_SENDERS`) and a copy of the WordPress site for the new name.

**Does not change:**
- The database: all communities, members, chats and photos stay as they are.
- theirl.net, and the app's code.
- App updates: every future update reaches the new domain automatically.

Members log in once more on the new domain, because a login belongs to one domain. Phones that
installed the app from the old domain add it again from the new address.

## Before you start

- Tell the developers before you start the server steps (step 3 of the guide). They take a snapshot of
  the server (a full copy to go back to) and confirm. You do not need hPanel.
- Access to the new domain's DNS settings.
- Access to the Brevo account. It is shared with theirl.net, so its content rules apply to every
  email the new domain sends.
- Your own server login. Make your own SSH key and send only the `.pub` file to the developers (steps
  in the quick guide). They create your own user and give you a temporary sudo password, once,
  privately; you choose your own at the first login. No passwords are shared in any document.
- About an hour of work, plus waiting for DNS and Brevo (a few hours, sometimes a day). Do steps 1
  and 2 of the guide first, the rest when both are through.

## After the move

1. Tell the developers the move is done.
2. They remove aiproduktion.se from the server (app settings, nginx, certificate, WordPress) and your
   server user, and confirm.
3. Only then remove the DNS records of aiproduktion.se. Earlier, the certificate renewal for
   theirl.net would fail.

## Guides

- `Move-Domain-Quick-Guide.docx`: the steps, 3 pages.
- `Move-Domain-Guide.docx`: the same steps with explanations.
