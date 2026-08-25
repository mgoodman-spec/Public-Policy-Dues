<?php
/**
 * ORA dues widget — WordPress shortcode.
 *
 * Drop this in the active theme's functions.php (or a small site plugin), put
 * dist/ora-dues-widget.js and assets/ora-logo.png in an `ora-dues` folder
 * inside the theme, and the sheet renders anywhere you write:
 *
 *     [ora_dues_sheet]
 *     [ora_dues_sheet year="2027"]
 *
 * The widget renders into a shadow root, so no theme styles reach into it and
 * none of its styles leak out — there is nothing to enqueue but the script.
 */

add_shortcode( 'ora_dues_sheet', function ( $atts ) {
	$atts = shortcode_atts(
		array(
			'year'       => '',   // fiscal year start, e.g. 2027. Defaults to the build's own.
			'recipients' => '',   // comma-separated; defaults to the three ORA addresses.
			'endpoint'   => '',   // optional REST route for server-side delivery.
		),
		$atts,
		'ora_dues_sheet'
	);

	$base = get_stylesheet_directory_uri() . '/ora-dues';

	wp_enqueue_script(
		'ora-dues-widget',
		$base . '/ora-dues-widget.js',
		array(),
		'1.0.0',
		true
	);

	$attributes = array( 'logo-src' => $base . '/ora-logo.png' );

	if ( $atts['year'] ) {
		$attributes['fiscal-year-start-year'] = $atts['year'];
	}
	if ( $atts['recipients'] ) {
		$attributes['recipients'] = $atts['recipients'];
	}
	if ( $atts['endpoint'] ) {
		$attributes['submit-endpoint'] = $atts['endpoint'];
	}

	$rendered = '';
	foreach ( $attributes as $name => $value ) {
		$rendered .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $value ) );
	}

	return '<ora-dues-widget' . $rendered . '></ora-dues-widget>';
} );
