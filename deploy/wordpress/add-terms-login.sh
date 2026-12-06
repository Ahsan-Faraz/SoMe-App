#!/usr/bin/env bash
# Client feedback 261204, on a WordPress that apply-content.sh set up already: adds the page
# "Terms of use" (/terms, from deploy/wordpress/<slug>/terms.html, only when it doesn't exist yet),
# "Log in" in the header menu and "Terms of use" in the footer menu. Nothing else changes: the pages
# and menus Peter edited stay as they are, and running it twice adds nothing twice. Run as root:
#   sudo bash add-terms-login.sh theirl.net
# nginx must send /terms to WordPress (deploy/vps/nginx-wp-<slug>.conf).
set -euo pipefail

domain=${1:-}
[[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo "usage: add-terms-login.sh <domain>" >&2; exit 2; }
[[ $EUID -eq 0 ]] || { echo "run as root (sudo)" >&2; exit 1; }
slug=${domain//./-}
here=$(dirname "$(readlink -f "$0")")/$slug
root=/srv/wp/$domain
[[ -f $here/terms.html ]] || { echo "missing $here/terms.html" >&2; exit 1; }
w() { sudo -u "wp-$slug" -- env HOME="$root/tmp" WP_CLI_CACHE_DIR="$root/tmp/wp-cli" wp --path="$root/public" "$@"; }

backup=$root/backup-before-terms-$(date +%Y%m%d%H%M%S).sql
w db export "$backup" --quiet
chmod 600 "$backup"
echo "Database backup: $backup"

# --- The page, only when missing --------------------------------------------------------------------
terms=$(w post list --post_type=page --name=terms --post_status=any --field=ID | head -1)
if [[ -z $terms ]]; then
  install -d -o "wp-$slug" -g "wp-$slug" -m 700 "$root/tmp/content"
  install -o "wp-$slug" -g "wp-$slug" -m 600 "$here/terms.html" "$root/tmp/content/terms.html"
  terms=$(w post create "$root/tmp/content/terms.html" --post_type=page --post_name=terms --post_title="Terms of use" --post_status=publish --porcelain)
  echo "Created the page Terms of use ($terms)"
else
  echo "The page /terms exists already ($terms): left as it is"
fi

# --- Menu items, only when missing ------------------------------------------------------------------
# The id of the menu at a theme location ("primary" = header, "footer").
menu_at() { w menu list --fields=term_id,locations --format=csv | awk -F, -v loc="$1" 'NR > 1 && index($0, loc) { print $1; exit }'; }
# Does that menu have an item with this title?
has_item() { w menu item list "$1" --fields=title --format=csv | grep -qixF "$2"; }

main=$(menu_at primary)
if [[ -n $main ]] && ! has_item "$main" 'Log in'; then
  w menu item add-custom "$main" "Log in" /login >/dev/null
  echo "Added Log in to the header menu"
fi
footer=$(menu_at footer)
if [[ -n $footer ]] && ! has_item "$footer" 'Terms of use'; then
  w menu item add-post "$footer" "$terms" --title="Terms of use" >/dev/null
  echo "Added Terms of use to the footer menu"
fi

w transient delete --all >/dev/null
w rewrite flush
echo; echo "== Header menu"; [[ -n $main ]] && w menu item list "$main" --fields=title,link
echo; echo "== Footer menu"; [[ -n $footer ]] && w menu item list "$footer" --fields=title,link
