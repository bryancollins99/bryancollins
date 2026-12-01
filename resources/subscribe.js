// Stamps the time-on-page and signup attribution inputs into every newsletter
// form before it submits, and sends anonymous form-funnel counts (Form Viewed,
// Form Started, Form Submitted) to PostHog without cookies or posthog-js.
// Forms still work without this script: a missing `elapsed` is not checked and
// the server falls back to `bryancollins@<lane>` for `source_surface`.
(function () {
  var loaded = Date.now();
  var POSTHOG_URL = 'https://eu.i.posthog.com/i/v0/e/';
  // Public PostHog EU project token (ships in every site's client snippet).
  var POSTHOG_KEY = 'phc_pBxJ3BtqHYzDS52caeqcRBzEmSd697fSc6BwCfnrLTXR'; // gitleaks:allow
  var SITE = 'bryancollins';
  var HOST = 'bryancollins.com';
  var phId = 'ph-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);

  function isProdHost() {
    var h = (typeof location !== 'undefined' && location.hostname) ? location.hostname : '';
    return h === 'bryancollins.com' || h === 'www.bryancollins.com';
  }

  function isSubscribeForm(f) {
    return Boolean(f && f.matches && f.matches('form.bc-subscribe'));
  }

  function isContactForm(f) {
    return Boolean(f && f.matches && f.matches('form[name="contact"]'));
  }

  function isTrackedForm(f) {
    return isSubscribeForm(f) || isContactForm(f);
  }

  function findSectionId(f) {
    if (f.closest) {
      var s = f.closest('section[id]');
      return s && s.id ? s.id : '';
    }
    var cur = f.parentElement || f.parentNode;
    while (cur) {
      if (cur.tagName && String(cur.tagName).toUpperCase() === 'SECTION' && cur.id) {
        return cur.id;
      }
      cur = cur.parentElement || cur.parentNode;
    }
    return '';
  }

  function deriveFormSlug(f) {
    var explicit = (f.dataset && f.dataset.form) || (f.getAttribute && f.getAttribute('data-form'));
    if (explicit) return String(explicit).toLowerCase();
    if (isContactForm(f)) return 'contact';
    var laneEl = f.querySelector ? f.querySelector('input[name="lane"]') : null;
    var lane = (laneEl && laneEl.value) ? laneEl.value : 'hub';
    var secId = findSectionId(f);
    return String(lane + '-' + (secId || 'inline')).toLowerCase();
  }

  function parseUtms() {
    var out = { utm_source: '', utm_medium: '', utm_campaign: '' };
    var search = (typeof location !== 'undefined' && location.search) ? location.search : '';
    if (!search) return out;
    var q = search.charAt(0) === '?' ? search.slice(1) : search;
    var parts = q.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var k = eq === -1 ? parts[i] : parts[i].slice(0, eq);
      var v = eq === -1 ? '' : parts[i].slice(eq + 1);
      try {
        k = decodeURIComponent(k.replace(/\+/g, ' '));
        v = decodeURIComponent(v.replace(/\+/g, ' '));
      } catch (e) {}
      if (k === 'utm_source' || k === 'utm_medium' || k === 'utm_campaign') {
        out[k] = v;
      }
    }
    return out;
  }

  function getReferrerHost() {
    var ref = (typeof document !== 'undefined' && document.referrer) ? document.referrer : '';
    if (!ref) return '';
    try {
      return (new URL(ref).hostname || '').toLowerCase();
    } catch (e) {
      return '';
    }
  }

  function getPagePath() {
    var p = (typeof location !== 'undefined' && location.pathname) ? location.pathname : '/';
    return p.slice(0, 120);
  }

  function setHiddenInput(f, name, value) {
    var input = f.querySelector ? f.querySelector('input[name="' + name + '"]') : null;
    if (!input && typeof document !== 'undefined' && document.createElement && f.appendChild) {
      input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      f.appendChild(input);
    }
    if (input) input.value = value;
  }

  function sendPostHog(eventName, f) {
    if (!isProdHost()) return;
    var slug = deriveFormSlug(f);
    var utms = parseUtms();
    var refHost = getReferrerHost();
    var props = {
      $host: HOST,
      site: SITE,
      form_id: SITE + '@' + slug,
      signup_page: getPagePath(),
      utm_source: utms.utm_source,
      utm_medium: utms.utm_medium,
      utm_campaign: utms.utm_campaign,
      signup_referrer: refHost,
      $process_person_profile: false
    };
    var payload = JSON.stringify({
      api_key: POSTHOG_KEY,
      event: eventName,
      distinct_id: phId,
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

  function findAncestorForm(node) {
    if (!node) return null;
    if (node.closest) return node.closest('form.bc-subscribe, form[name="contact"]');
    var cur = node;
    while (cur) {
      if (isTrackedForm(cur)) return cur;
      cur = cur.parentElement || cur.parentNode;
    }
    return null;
  }

  document.addEventListener('focusin', function (e) {
    var f = findAncestorForm(e && e.target);
    if (!f || f.__bcStarted) return;
    f.__bcStarted = true;
    sendPostHog('Form Started', f);
  }, true);

  document.addEventListener('submit', function (e) {
    var f = e && e.target;
    if (!isTrackedForm(f)) return;
    var slug = deriveFormSlug(f);
    var utms = parseUtms();
    var refHost = getReferrerHost();

    if (isSubscribeForm(f)) {
      var el = f.querySelector('input[name="elapsed"]');
      if (el) el.value = String(Date.now() - loaded);
      setHiddenInput(f, 'form', slug);
      setHiddenInput(f, 'signup_utm_source', utms.utm_source);
      setHiddenInput(f, 'signup_utm_medium', utms.utm_medium);
      setHiddenInput(f, 'signup_utm_campaign', utms.utm_campaign);
      setHiddenInput(f, 'signup_referrer', refHost);
      setHiddenInput(f, 'ph_id', phId);
      if (typeof window !== 'undefined' && window.plausible) {
        window.plausible('Newsletter Signup', { props: { page: location.pathname } });
      }
    } else if (isContactForm(f)) {
      setHiddenInput(f, 'form_id', SITE + '@' + slug);
      setHiddenInput(f, 'signup_page', getPagePath());
    }

    sendPostHog('Form Submitted', f);

    if (isSubscribeForm(f) && f.dataset) {
      if (f.dataset.bcSubmitting === '1') {
        if (e.preventDefault) e.preventDefault();
        return;
      }
      var box = f.querySelector ? f.querySelector('[data-bc-turnstile]') : null;
      if (box) {
        var btn = f.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
        var tokenInput = f.querySelector('input[name="cf-turnstile-response"]');
        var hasToken = Boolean(tokenInput && tokenInput.value && tokenInput.value.trim());
        if (btn && btn.dataset && !btn.dataset.origText) btn.dataset.origText = btn.textContent || '';
        if (!hasToken && (!box.dataset || box.dataset.tsState !== 'error') && f.dataset.bcWaitedTurnstile !== '1') {
          if (e.preventDefault) e.preventDefault();
          f.dataset.bcSubmitting = '1';
          if (btn) {
            btn.disabled = true;
            btn.textContent = 'Verifying...';
          }
          if (box.dataset && box.dataset.tsState === 'expired' && typeof window !== 'undefined' && window.turnstile && box.dataset.widgetId) {
            box.dataset.tsState = 'pending';
            window.turnstile.reset(box.dataset.widgetId);
          }
          var done = false;
          var finishSubmit = function () {
            if (done) return;
            done = true;
            f.__bcPendingSubmit = null;
            f.dataset.bcWaitedTurnstile = '1';
            if (btn) btn.textContent = 'Subscribing...';
            if (typeof HTMLFormElement !== 'undefined' && HTMLFormElement.prototype && HTMLFormElement.prototype.submit) {
              HTMLFormElement.prototype.submit.call(f);
            } else if (f.submit) {
              f.submit();
            }
          };
          f.__bcPendingSubmit = finishSubmit;
          if (typeof setTimeout === 'function') setTimeout(finishSubmit, 4000);
          return;
        }
        f.dataset.bcSubmitting = '1';
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Subscribing...';
        }
      }
    }
  }, true);

  function renderTurnstileWidgets(sitekey) {
    if (!sitekey || typeof window === 'undefined' || !window.turnstile || !document.querySelectorAll) return;
    var boxes = document.querySelectorAll('[data-bc-turnstile]');
    for (var i = 0; i < boxes.length; i++) {
      (function (box) {
        if (box.dataset && box.dataset.rendered) return;
        if (box.dataset) box.dataset.rendered = '1';
        var form = box.closest ? box.closest('form') : null;
        var widgetId = window.turnstile.render(box, {
          sitekey: sitekey,
          action: 'signup',
          callback: function () {
            if (box.dataset) box.dataset.tsState = 'ready';
            if (form && typeof form.__bcPendingSubmit === 'function') {
              form.__bcPendingSubmit();
            }
          },
          'expired-callback': function () {
            if (box.dataset) box.dataset.tsState = 'expired';
          },
          'error-callback': function () {
            if (box.dataset) box.dataset.tsState = 'error';
            if (form && typeof form.__bcPendingSubmit === 'function') {
              form.__bcPendingSubmit();
            }
          }
        });
        if (box.dataset) box.dataset.widgetId = widgetId;
      })(boxes[i]);
    }
  }

  function injectTurnstile(sitekey) {
    if (!sitekey || typeof document === 'undefined' || !document.querySelectorAll || !document.createElement) return;
    var forms = document.querySelectorAll('form.bc-subscribe');
    if (!forms || !forms.length) return;
    for (var i = 0; i < forms.length; i++) {
      var f = forms[i];
      var existing = f.querySelector ? f.querySelector('[data-bc-turnstile]') : null;
      if (!existing && f.appendChild) {
        var box = document.createElement('div');
        box.className = 'cf-turnstile';
        if (box.setAttribute) box.setAttribute('data-bc-turnstile', '1');
        box.dataset = box.dataset || {};
        box.dataset.bcTurnstile = '1';
        box.dataset.tsState = 'pending';
        f.appendChild(box);
      }
    }
    if (typeof window !== 'undefined') {
      window.__bcTurnstileSitekey = sitekey;
      window.onloadBcTurnstile = function () {
        renderTurnstileWidgets(sitekey);
      };
      if (window.turnstile) {
        renderTurnstileWidgets(sitekey);
      }
      if (!window.__bcTurnstileScriptLoaded) {
        window.__bcTurnstileScriptLoaded = true;
        var parent = document.head || document.body || document.documentElement;
        if (parent && parent.appendChild) {
          var s = document.createElement('script');
          s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onloadBcTurnstile';
          s.async = true;
          s.defer = true;
          parent.appendChild(s);
        }
      }
    }
  }

  function initTurnstile() {
    var cached = '';
    if (typeof window !== 'undefined' && typeof window.__BC_TURNSTILE_SITEKEY === 'string' && window.__BC_TURNSTILE_SITEKEY.trim()) {
      cached = window.__BC_TURNSTILE_SITEKEY.trim();
    } else if (typeof sessionStorage !== 'undefined') {
      try { cached = (sessionStorage.getItem('bc_ts_sitekey') || '').trim(); } catch (e) {}
    }
    if (cached) {
      injectTurnstile(cached);
      return;
    }
    if (typeof fetch !== 'function') return;
    try {
      fetch('/.netlify/functions/subscribe')
        .then(function (r) { return r && r.ok ? r.json() : null; })
        .then(function (data) {
          var key = data && typeof data.sitekey === 'string' ? data.sitekey.trim() : '';
          if (!key) return;
          if (typeof sessionStorage !== 'undefined') {
            try { sessionStorage.setItem('bc_ts_sitekey', key); } catch (e) {}
          }
          injectTurnstile(key);
        })['catch'](function () {});
    } catch (e) {}
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pageshow', function (e) {
      if (!e || !e.persisted || !document.querySelectorAll) return;
      var forms = document.querySelectorAll('form.bc-subscribe');
      for (var i = 0; i < forms.length; i++) {
        var f = forms[i];
        if (f.dataset) {
          delete f.dataset.bcSubmitting;
          delete f.dataset.bcWaitedTurnstile;
        }
        f.__bcPendingSubmit = null;
        var btn = f.querySelector ? f.querySelector('button[type="submit"], button:not([type]), input[type="submit"]') : null;
        if (btn) {
          btn.disabled = false;
          if (btn.dataset && btn.dataset.origText) btn.textContent = btn.dataset.origText;
        }
      }
      if (!window.turnstile) return;
      var boxes = document.querySelectorAll('[data-bc-turnstile]');
      for (var j = 0; j < boxes.length; j++) {
        var box = boxes[j];
        if (box.dataset) box.dataset.tsState = 'pending';
        if (box.dataset && box.dataset.widgetId) window.turnstile.reset(box.dataset.widgetId);
      }
    });
  }

  function observeForms() {
    if (typeof IntersectionObserver === 'undefined' || !document.querySelectorAll) return;
    var forms = document.querySelectorAll('form.bc-subscribe, form[name="contact"]');
    if (!forms || !forms.length) return;
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          var f = entry.target;
          if (!f.__bcViewed) {
            f.__bcViewed = true;
            sendPostHog('Form Viewed', f);
          }
          io.unobserve(f);
        }
      }
    }, { threshold: 0.5 });
    for (var j = 0; j < forms.length; j++) {
      if (!forms[j].__bcObserved) {
        forms[j].__bcObserved = true;
        io.observe(forms[j]);
      }
    }
  }

  function onReady() {
    observeForms();
    initTurnstile();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();
