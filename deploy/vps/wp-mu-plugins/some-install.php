<?php
/**
 * Plugin Name: SoMe home-screen install
 * Description: Adding theirl.net/ (or any WordPress page) to an iPhone or Android home screen
 *              installs the app, not a Safari bookmark (client feedback 261210). Installed by
 *              deploy/vps/wordpress-plugins.sh.
 *
 * The WordPress pages share their domain with the app, so they point at the app's own manifest
 * (/manifest.webmanifest, served by the app: start /communities, scope /). Without these tags iOS
 * makes a plain bookmark that opens in Safari with the browser bar. The home-screen icon is the
 * app's icon (/apple-icon.png), so it looks the same wherever it was added from; the browser-tab
 * icons stay WordPress's own.
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'wp_head',
	static function () {
		echo '<link rel="manifest" href="/manifest.webmanifest" />' . "\n";
		echo '<meta name="mobile-web-app-capable" content="yes" />' . "\n";
		echo '<meta name="apple-mobile-web-app-capable" content="yes" />' . "\n";
		echo '<meta name="apple-mobile-web-app-title" content="SoMe" />' . "\n";
		echo '<meta name="apple-mobile-web-app-status-bar-style" content="default" />' . "\n";
	},
	1
);

// The site icon's apple-touch-icon would be WordPress's own; the installed app uses the app's.
add_filter(
	'site_icon_meta_tags',
	static function ( $tags ) {
		$tags   = array_filter(
			(array) $tags,
			static function ( $tag ) {
				return false === strpos( (string) $tag, 'apple-touch-icon' );
			}
		);
		$tags[] = '<link rel="apple-touch-icon" sizes="180x180" href="/apple-icon.png" />';
		return $tags;
	}
);
