# Moving aiproduktion.se to a new domain: quick steps

Replace `newname.se` with the real domain everywhere, and `newname-se` in file names.

## Before you start

- Have ready: access to the new domain's DNS and the Brevo account.
- Make your own SSH key (choose your own passphrase):
  `ssh-keygen -t ed25519 -f ~/.ssh/some_move -C "some-vps move"`
- Send only `some_move.pub` to the developers. Never send the file without `.pub`.
- The developers create your own server user and give you a temporary sudo password, once, privately.
- Log in: `ssh -i ~/.ssh/some_move <your user>@187.124.131.7`. At the first login, type the
  temporary password, then choose your own new one (twice).

## 1. DNS (at the domain's DNS provider)

| Type | Name | Value |
|---|---|---|
| A | `@` | `187.124.131.7` |
| A | `www` | `187.124.131.7` |
| AAAA | `@` | `2a02:4780:c:ef62::1` |
| AAAA | `www` | `2a02:4780:c:ef62::1` |

- Remove other A/AAAA records for these names. Leave MX records.
- **Check:** `nslookup newname.se` shows `187.124.131.7`. Wait for this before step 4.

## 2. Brevo

- Senders, domains & dedicated IPs → Domains → Add a domain → `newname.se`. Add the DNS records Brevo shows.
- When authenticated: Senders → Add a sender → `noreply@newname.se`.

## 3. Scripts (on the VPS)

- **Before this step:** tell the developers you are starting. They take a snapshot of the server (a full
  copy to go back to) and confirm. Wait for their OK.

```
mkdir -p ~/move && cd ~/move
sudo cp /srv/some/current/deploy/vps/*.sh /srv/some/current/deploy/vps/*.conf /srv/some/current/deploy/vps/wp-mu-plugins/*.php /srv/some/current/deploy/wordpress/*.sh ~/move/
sudo chown "$USER": ~/move/*
```

## 4. nginx file and certificate

```
sudo nano /etc/nginx/sites-available/newname.se
```

Paste, then save (Ctrl+O, Enter) and exit (Ctrl+X):

```
server {
    listen 80;
    listen [::]:80;
    server_name newname.se www.newname.se;
    return 301 https://$host$request_uri;
}
```

```
sudo ln -s /etc/nginx/sites-available/newname.se /etc/nginx/sites-enabled/newname.se
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --nginx --cert-name newname.se -d newname.se -d www.newname.se
```

- **Check:** certbot says "Successfully received certificate".

## 5. App settings

```
sudo cp -a /srv/some/shared/.env.production ~/move/env.production.before-move
sudo nano /srv/some/shared/.env.production
```

- `SITE_HOSTS`: add at the end `,newname.se=aiproduktion,www.newname.se=aiproduktion`
- `SITE_SENDERS`: change `aiproduktion=noreply@aiproduktion.se` to `aiproduktion=noreply@newname.se`

```
sudo systemctl restart some.service
systemctl is-active some.service
```

- **Check:** it says `active`.

## 6. WordPress

```
cd ~/move
sudo bash wordpress-setup.sh newname.se
sudo bash wordpress-clone.sh aiproduktion.se newname.se --icon-only
sudo bash wordpress-plugins.sh newname.se
sudo sed -e 's#/srv/wp/aiproduktion.se/#/srv/wp/newname.se/#' -e 's#aiproduktion-se.sock#newname-se.sock#g' /etc/nginx/snippets/wp-aiproduktion-se.conf | sudo tee /etc/nginx/snippets/wp-newname-se.conf >/dev/null
```

- Leave out `--icon-only` for the icon plus the domain name as logo.
- **Check:** the clone ends with `https://newname.se` and five pages; plugins says `mail on, from noreply@newname.se`.

## 7. The site

```
sudo nano /etc/nginx/sites-available/newname.se
```

Add below the first block, then save and exit:

```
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

```
sudo nginx -t && sudo systemctl reload nginx
```

- **Check:** "syntax is ok" and "test is successful".

## 8. Check

- `https://newname.se/` shows the home page with a padlock; Get started opens sign-up.
- `https://newname.se/<community>`: log in with an existing login.
- Sign up with a test email: the code arrives from `noreply@newname.se`.
- `https://newname.se/wp-login.php`: WordPress login works.
- `https://theirl.net/` works as before.
- On the VPS: `sudo bash ~/move/wordpress-check.sh` shows `newname.se` with mail `true`.

## If something goes wrong

- Site broken after step 4 or 7: `sudo rm /etc/nginx/sites-enabled/newname.se && sudo nginx -t && sudo systemctl reload nginx`
- Logins or email broken after step 5: `sudo cp -a ~/move/env.production.before-move /srv/some/shared/.env.production && sudo systemctl restart some.service`
- Last resort: ask the developers to restore the snapshot.

## After the move

- Tell the developers the move is done. They remove aiproduktion.se from the server, and your server
  user.
- Remove the DNS records of aiproduktion.se only after they confirm.
