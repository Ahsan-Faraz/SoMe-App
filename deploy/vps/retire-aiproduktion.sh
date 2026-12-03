#!/usr/bin/env bash
# One-time (Dec 2026): removes aiproduktion.se from the server after its site moved to the client's new
# domain (docs/move-domain.md). The site's data stays in the database: it belongs to the site
# `aiproduktion`, which the new domain now uses. Run as root from the folder holding nginx-some.conf:
#   sudo bash retire-aiproduktion.sh
#
#   0. A backup of everything it changes, in /root/pre-retire-<time>.
#   1. App: aiproduktion.se out of SITE_HOSTS, app restarted.
#   2. nginx: the aiproduktion.se block and names out (with a way back if the test fails).
#   3. Certificate: theirl.net's issued again without the aiproduktion.se names (certbot asks to confirm).
#   4. WordPress: aiproduktion.se's site, database, PHP pool, jobs timer, nginx snippet and backups.
#   5. Checks.
# The other domain's own nginx file and certificate are never touched.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "run as root (sudo)" >&2; exit 1; }
here=$(dirname "$(readlink -f "$0")")
[[ -f $here/nginx-some.conf ]] || { echo "missing $here/nginx-some.conf" >&2; exit 1; }
grep -q aiproduktion "$here/nginx-some.conf" && { echo "$here/nginx-some.conf still names aiproduktion.se: wrong file" >&2; exit 1; }
env=/srv/some/shared/.env.production
php=$(php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')

# Safety: the server's main nginx file must still be ours, with only our names in it. If someone put
# another domain into it (instead of that domain's own file), installing our file would drop that
# domain: stop before changing anything.
names=$(grep -oE '^\s*server_name\s+[^;]+' /etc/nginx/sites-available/some | sed -E 's/^\s*server_name\s+//' | tr ' ' '\n' | sort -u | tr '\n' ' ')
for n in $names; do
  case $n in
    _|theirl.net|www.theirl.net|aiproduktion.se|www.aiproduktion.se) ;;
    *) echo "STOP: /etc/nginx/sites-available/some also serves '$n'. Nothing was changed; send this output to the developers." >&2; exit 1 ;;
  esac
done
# The other domains on this server (their own files in sites-enabled), to check they keep working.
others=$(grep -hoE '^\s*server_name\s+[^;]+' $(find /etc/nginx/sites-enabled/ -mindepth 1 ! -name some) 2>/dev/null | sed -E 's/^\s*server_name\s+//' | tr ' ' '\n' | grep -vE '^(_|)$' | sort -u | tr '\n' ' ' || true)
echo "Other domains on this server (left as they are): ${others:-none}"
answers() { # answers <host>: the https status code, 000 if refused
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/" || true
}
declare -A before
for h in $others; do before[$h]=$(answers "$h"); done

# --- 0. Backup ------------------------------------------------------------------------------------------
b=/root/pre-retire-$(date +%Y%m%d-%H%M)
install -d -m 700 "$b"
tar -czf "$b/etc.tar.gz" /etc/nginx /etc/letsencrypt /etc/php /etc/systemd/system /etc/logrotate.d 2>/dev/null
cp -a "$env" "$b/env.production"
if [[ -d /srv/wp/aiproduktion.se ]]; then
  tar -czf "$b/wp-aiproduktion.tar.gz" /srv/wp/aiproduktion.se /srv/wp-backups/aiproduktion.se 2>/dev/null || true
  mysqldump --single-transaction wp_aiproduktion_se | gzip > "$b/wp_aiproduktion_se.sql.gz"
fi
chmod -R go-rwx "$b"
echo "== 0. Backup: $b ($(du -sh "$b" | cut -f1))"

# --- 1. App settings ---------------------------------------------------------------------------------------
echo; echo "== 1. App settings"
sed -i -E '/^SITE_HOSTS=/{ s/,(www\.)?aiproduktion\.se=[a-z0-9-]+//g; s/=(www\.)?aiproduktion\.se=[a-z0-9-]+,?/=/; }' "$env"
line=$(grep '^SITE_HOSTS=' "$env")
if grep -q 'aiproduktion\.se' <<< "$line" || ! grep -q 'theirl\.net=theirl' <<< "$line"; then
  cp -a "$b/env.production" "$env"
  echo "SITE_HOSTS did not come out as expected: the old settings are back, nothing changed" >&2
  exit 1
fi
echo "SITE_HOSTS now: ${line#SITE_HOSTS=}"
systemctl restart some.service
for _ in $(seq 30); do curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3000/login && break; sleep 2; done
echo "app: $(systemctl is-active some.service)"

# --- 2. nginx ------------------------------------------------------------------------------------------------
echo; echo "== 2. nginx"
install -m 644 "$here/nginx-some.conf" /etc/nginx/sites-available/some
if nginx -t; then
  systemctl reload nginx
else
  tar -xzf "$b/etc.tar.gz" -C / etc/nginx/sites-available/some
  echo "nginx test failed: the old config is back, nothing was reloaded" >&2
  exit 1
fi
sleep 2
for h in $others; do
  now=$(answers "$h")
  if [[ ${before[$h]} != 000 && $now == 000 ]]; then
    tar -xzf "$b/etc.tar.gz" -C / etc/nginx/sites-available/some
    nginx -t && systemctl reload nginx
    echo "STOP: $h stopped answering after the nginx change; the old nginx config is back. Send this output to the developers." >&2
    exit 1
  fi
  echo "$h still answers ($now)"
done

# --- 3. Certificate ----------------------------------------------------------------------------------------
echo; echo "== 3. Certificate (answer the question to confirm removing the aiproduktion.se names)"
if certbot certonly --nginx --cert-name theirl.net -d theirl.net -d www.theirl.net; then
  systemctl reload nginx
  cert_ok=yes
else
  cert_ok=no
  echo "The certificate was NOT issued again; the old one (with aiproduktion.se) is still in use." >&2
  echo "Do not remove aiproduktion.se's DNS records yet." >&2
fi

# --- 4. WordPress for aiproduktion.se ------------------------------------------------------------------------
echo; echo "== 4. WordPress"
systemctl disable --now wp-cron-aiproduktion-se.timer 2>/dev/null || true
rm -f /etc/systemd/system/wp-cron-aiproduktion-se.timer /etc/systemd/system/wp-cron-aiproduktion-se.service
systemctl daemon-reload
rm -f "/etc/php/$php/fpm/pool.d/aiproduktion-se.conf"
php-fpm"$php" -t && systemctl reload "php$php-fpm"
rm -f /etc/nginx/snippets/wp-aiproduktion-se.conf /etc/nginx/snippets/wp-aiproduktion-se.conf.bak-*
nginx -t && systemctl reload nginx
mariadb -e "DROP DATABASE IF EXISTS wp_aiproduktion_se; DROP USER IF EXISTS 'wp_aiproduktion_se'@'localhost';"
rm -rf -- /srv/wp/aiproduktion.se /srv/wp-backups/aiproduktion.se
rm -f /etc/logrotate.d/wp-aiproduktion-se
# The pool's last PHP workers may still be stopping after the reload.
sleep 3
if id wp-aiproduktion-se >/dev/null 2>&1; then
  userdel wp-aiproduktion-se || echo "(the system user wp-aiproduktion-se is still in use; remove it later with: sudo userdel wp-aiproduktion-se)"
fi
echo "aiproduktion.se's WordPress removed (a copy is in $b)"

# --- 5. Checks -------------------------------------------------------------------------------------------------
echo; echo "== 5. Checks"
for h in theirl.net www.theirl.net aiproduktion.se; do
  printf '%-22s https: %s\n' "$h" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$h:443:127.0.0.1" "https://$h/" || true)"
done
echo "(theirl.net 200, www 301; aiproduktion.se 000 = refused, as intended)"
for h in $others; do printf '%-22s https: %s (before: %s)\n' "$h" "$(answers "$h")" "${before[$h]}"; done
echo "theirl.net certificate names: $(certbot certificates --cert-name theirl.net 2>/dev/null | sed -n 's/.*Domains: //p')"
echo "WordPress sites left: $(ls /srv/wp)"
echo
[[ $cert_ok == yes ]] && echo "DONE. aiproduktion.se's DNS records can now be removed." || echo "Certificate step failed: keep aiproduktion.se's DNS until it is done."
