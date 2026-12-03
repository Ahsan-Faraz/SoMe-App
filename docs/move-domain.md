# Moving aiproduktion.se to a new domain

Step by step: how to move the aiproduktion.se site to a new domain name on the VPS.

In the steps the new name is written **`newname.se`**. Replace it everywhere with the real name
before you run a command, and in the file names replace the dots with dashes (`newname-se`).

## What moves, and what stays

- **Everything in the app moves along by itself.** All communities, members, chats, photos and logins
  of aiproduktion.se belong to the site `aiproduktion` in the database, not to the domain name. The
  move changes settings, not data. Members only log in once more on the new name (a login cookie
  belongs to one domain).
- **The new name gets its own nginx file and its own certificate.** The existing nginx file and the
  theirl.net certificate are not changed by any step, and later updates to them never touch the new
  name's file.
- **theirl.net is not touched** by any step.
- **aiproduktion.se keeps working until the move is done.** It does not forward to the new name.
  Afterwards the developers remove it from the server (see "After the move").
- **Time:** about an hour of work, plus waiting for DNS and for Brevo to verify the domain (a few
  hours, sometimes up to a day). Do steps 1 and 2 first, and the rest once they are through.

## What you need

- The new domain, and access to its DNS settings.
- The client's Brevo account.
- Your own server login. Make your own SSH key (`ssh-keygen -t ed25519 -f ~/.ssh/some_move -C "some-vps move"`,
  with a passphrase of your own) and send only `some_move.pub` to the developers. They create your
  own user and give you a temporary sudo password, once, privately; at the first login
  (`ssh -i ~/.ssh/some_move <your user>@187.124.131.7`) you choose your own. Afterwards they remove
  the user again.
- The app release of 27 November 2026 or later deployed on the VPS (it brings the scripts used below).

## 1. DNS for the new name

At the new domain's DNS provider, add:

| Type | Name | Value |
|---|---|---|
| A | `newname.se` (often written `@`) | `187.124.131.7` |
| A | `www` | `187.124.131.7` |
| AAAA | `newname.se` (`@`) | `2a02:4780:c:ef62::1` |
| AAAA | `www` | `2a02:4780:c:ef62::1` |

Remove any other A or AAAA records for these two names (for example a parking page from the domain
seller). Leave MX records (email) as they are.

**Check** from your PC: `nslookup newname.se` and `nslookup www.newname.se` both show `187.124.131.7`.
Wait for this before step 4.

## 2. Brevo: the new sender

In Brevo: Senders, domains & dedicated IPs → Domains → Add a domain → `newname.se`. Add the DNS
records Brevo shows you (DKIM, the Brevo code, and DMARC if asked). When Brevo says the domain is
authenticated, add the sender `noreply@newname.se` (Senders → Add a sender). Any sender name works:
the app sets the name on each email itself.

**Check:** Brevo shows `newname.se` as authenticated. Without this, sign-up and password emails from
the new name land in spam or never arrive.

## 3. Get the scripts into a work folder

**Before this step,** tell the developers you are starting. They take a snapshot of the server (a full
copy of everything on it, to go back to if something goes badly wrong) and confirm. Wait for their OK.

On the VPS:

```
mkdir -p ~/move && cd ~/move
sudo cp /srv/some/current/deploy/vps/*.sh /srv/some/current/deploy/vps/*.conf /srv/some/current/deploy/vps/wp-mu-plugins/*.php /srv/some/current/deploy/wordpress/*.sh ~/move/
sudo chown "$USER": ~/move/*
```

**Check:** `ls ~/move` lists, among others, `wordpress-setup.sh`, `wordpress-clone.sh`,
`wordpress-plugins.sh` and `wordpress-check.sh`.

## 4. The new name's nginx file and certificate

To issue a certificate, Let's Encrypt checks the new name over plain http, so nginx must answer for
it on http first. Create the new name's own nginx file:

```
sudo nano /etc/nginx/sites-available/newname.se
```

Paste this (with the real name), save (Ctrl+O, Enter) and exit (Ctrl+X):

```
# newname.se: plain http goes straight to https.
server {
    listen 80;
    listen [::]:80;
    server_name newname.se www.newname.se;
    return 301 https://$host$request_uri;
}
```

Switch it on, test and reload, then get the certificate (its own, named after the new domain):

```
sudo ln -s /etc/nginx/sites-available/newname.se /etc/nginx/sites-enabled/newname.se
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --nginx --cert-name newname.se -d newname.se -d www.newname.se
```

**Check:** `nginx -t` says "syntax is ok" and "test is successful", and certbot ends with
"Successfully received certificate". If certbot says the domain could not be reached, the DNS from
step 1 is not through yet: wait and run the certbot command again. The certificate renews itself,
like the others on the server.

## 5. The app's settings

```
sudo cp -a /srv/some/shared/.env.production ~/move/env.production.before-move
sudo nano /srv/some/shared/.env.production
```

- In `SITE_HOSTS`, add at the end: `,newname.se=aiproduktion,www.newname.se=aiproduktion`
  (keep the `aiproduktion.se` entries; the developers remove them after the move).
- In `SITE_SENDERS`, change `aiproduktion=noreply@aiproduktion.se` to `aiproduktion=noreply@newname.se`.

Save (Ctrl+O, Enter, Ctrl+X), then restart the app:

```
sudo systemctl restart some.service
```

**Check:** `systemctl is-active some.service` says `active`.

## 6. WordPress for the new name

The WordPress sites live in folders named after their domain, so the new name gets its own copy of
the aiproduktion.se site, with the name replaced everywhere:

```
cd ~/move
sudo bash wordpress-setup.sh newname.se
sudo bash wordpress-clone.sh aiproduktion.se newname.se --icon-only
sudo bash wordpress-plugins.sh newname.se
sudo sed -e 's#/srv/wp/aiproduktion.se/#/srv/wp/newname.se/#' -e 's#aiproduktion-se.sock#newname-se.sock#g' /etc/nginx/snippets/wp-aiproduktion-se.conf | sudo tee /etc/nginx/snippets/wp-newname-se.conf >/dev/null
```

With `--icon-only` the header shows only the square icon; without it, the icon with the domain name
next to it. The logo can be changed later in WordPress, under Appearance → Customize.
`wordpress-setup.sh` restarts the WordPress database for a few seconds; visitors still get the pages
from the page cache meanwhile, and the app is not affected.

**Check:** the last lines of `wordpress-clone.sh` show `https://newname.se` and the five pages,
`wordpress-plugins.sh` says `newname.se: mail on, from noreply@newname.se`, and
`grep -c aiproduktion /etc/nginx/snippets/wp-newname-se.conf` prints `0`. The nightly backups pick
up the new site by themselves.

## 7. nginx: the new name serves the site

Open the new name's file again:

```
sudo nano /etc/nginx/sites-available/newname.se
```

Add this below the block from step 4, save and exit:

```
# newname.se: the site (the app, and WordPress on its own paths).
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name newname.se www.newname.se;

    ssl_certificate /etc/letsencrypt/live/newname.se/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/newname.se/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    include snippets/some-app.conf;
    include snippets/wp-newname-se.conf;
}
```

Then test and reload:

```
sudo nginx -t && sudo systemctl reload nginx
```

**Check:** `nginx -t` says "syntax is ok" and "test is successful". If it shows an error, nothing
has changed yet: fix the line it names (usually a missing `;` or `}`) and run it again.

## 8. Check everything

In a browser (a private window, so no old login is used):

1. `https://newname.se/` and `https://www.newname.se/` open the WordPress home page with the right
   logo and a padlock, and Get started opens the app's sign-up.
2. `https://newname.se/<a community>` opens the community; log in with an existing login.
3. Sign up with a new test address: the code arrives from `noreply@newname.se`.
4. `https://newname.se/wp-login.php`: log in to WordPress with your usual login.
5. `https://theirl.net/` works as before.

On the VPS:

```
sudo bash ~/move/wordpress-check.sh
```

**Check:** `newname.se` is listed with `mail (Brevo sandbox, nothing is sent): true`.

## If something goes wrong

- **The new name does not work after step 4 or 7:** switch its file off and reload; nothing else on
  the server depends on it:
  `sudo rm /etc/nginx/sites-enabled/newname.se && sudo nginx -t && sudo systemctl reload nginx`.
- **Logins or emails fail after step 5:** put the old settings back and restart the app:
  `sudo cp -a ~/move/env.production.before-move /srv/some/shared/.env.production && sudo systemctl restart some.service`.
- **Something else is badly wrong:** ask the developers to restore the snapshot from step 3.
- Nothing in these steps changes the database of the app, so no data needs restoring.

## After the move

- **aiproduktion.se is removed by the developers** (tell them when the move is done): its entries in
  `SITE_HOSTS`, its nginx block and names, its names in the theirl.net certificate, and its WordPress.
  Remove its DNS records only after they confirm the certificate is done: a certificate can only renew
  while every name in it still points at the server.
- **The new name's nginx file is yours.** The developers' scripts and deploys never change it. It uses
  three shared pieces that stay up to date by themselves: `snippets/some-app.conf` (the app),
  `snippets/wp-common.conf` and `snippets/wp-page.conf` (WordPress), and the login limit and page cache
  defined in the main nginx file.
- Deploys of new app versions change neither nginx nor `.env.production`; the new name gets every
  update automatically.
- `wordpress-check.sh` and the nightly backups find every site by themselves, the new one included.
- To renew the mail key for the new site later: `sudo bash ~/move/wordpress-plugins.sh newname.se`.
- Installed phone apps belong to the old name: members open the new address once and add it to the
  home screen again.
