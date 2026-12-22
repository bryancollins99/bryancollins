/**
 * Site Analytics for bryancollins.com
 * 1. Preserves Plausible custom event tracking on landing pages
 *    (FormSubmission, Outbound Link, Conversion).
 * 2. Sends cookieless PostHog EU $pageview beacons and exposes window.bcTrack()
 *    for lightweight client-side event tracking without cookies or posthog-js.
 */
(function () {
    var POSTHOG_URL = 'https://eu.i.posthog.com/i/v0/e/';
    // Public PostHog EU project token (shared with resources/subscribe.js).
    var POSTHOG_KEY = 'phc_pBxJ3BtqHYzDS52caeqcRBzEmSd697fSc6BwCfnrLTXR'; // gitleaks:allow
    var SITE = 'bryancollins';
    var HOST = 'bryancollins.com';
    var pageDistinctId = 'ph-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);

    function isProdHost() {
        var h = (typeof location !== 'undefined' && location.hostname) ? location.hostname : '';
        return h === 'bryancollins.com' || h === 'www.bryancollins.com';
    }

    function sendPostHogEvent(eventName, extraProps) {
        if (!isProdHost() || !eventName) return;
        var props = {
            $host: HOST,
            site: SITE,
            $current_url: (typeof location !== 'undefined' && location.href) ? location.href : '',
            $pathname: (typeof location !== 'undefined' && location.pathname) ? location.pathname : '/',
            $referrer: (typeof document !== 'undefined' && document.referrer) ? document.referrer : '',
            $process_person_profile: false
        };
        if (extraProps && typeof extraProps === 'object') {
            var keys = Object.keys(extraProps);
            for (var i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (extraProps[k] !== undefined) props[k] = extraProps[k];
            }
        }
        var payload = JSON.stringify({
            api_key: POSTHOG_KEY,
            event: String(eventName),
            distinct_id: pageDistinctId,
            properties: props
        });
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                if (navigator.sendBeacon(POSTHOG_URL, payload)) return;
            }
        } catch (e) {}
        try {
            if (typeof fetch === 'function') {
                fetch(POSTHOG_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: payload,
                    keepalive: true
                })['catch'](function () {});
            }
        } catch (e) {}
    }

    function sendPlausible(eventName, options) {
        if (typeof window !== 'undefined' && typeof window.plausible === 'function') {
            window.plausible(eventName, options);
        }
    }

    if (typeof window !== 'undefined') {
        window.bcTrack = function (eventName, props) {
            sendPostHogEvent(eventName, props);
        };
    }

    // Track legacy #subscribe-form submissions in Plausible
    function setupFormTracking() {
        var form = document.getElementById ? document.getElementById('subscribe-form') : null;
        if (form && form.addEventListener) {
            form.addEventListener('submit', function () {
                sendPlausible('FormSubmission', {
                    props: {
                        page: document.title,
                        form: location.pathname
                    }
                });
            });
        }
    }

    // Track outbound link clicks in Plausible
    function setupOutboundLinkTracking() {
        if (!document.querySelectorAll) return;
        var links = document.querySelectorAll('a[href^="https://"]');
        for (var i = 0; i < links.length; i++) {
            (function (link) {
                if (link.hostname && link.hostname.indexOf('bryancollins.com') === -1 && link.addEventListener) {
                    link.addEventListener('click', function () {
                        sendPlausible('Outbound Link', {
                            props: {
                                destination: link.hostname
                            }
                        });
                    });
                }
            })(links[i]);
        }
    }

    // Track thank-you page conversions in Plausible
    function trackConversion() {
        var pathname = (typeof location !== 'undefined' && location.pathname) ? location.pathname : '';
        if (pathname.indexOf('thank-you') !== -1) {
            var form = '';
            try { form = new URLSearchParams(location.search).get('form') || ''; } catch (e) {}
            sendPlausible('Conversion', {
                props: {
                    source: document.referrer,
                    form: form
                }
            });
        }
    }

    function init() {
        sendPostHogEvent('$pageview');
        setupFormTracking();
        setupOutboundLinkTracking();
        trackConversion();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }
})();
