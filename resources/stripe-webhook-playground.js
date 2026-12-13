(function (root) {
  'use strict';

  var DEFAULT_SECRET = 'whsec_test_example_secret_for_browser_verification_only';
  var DEFAULT_BODY = JSON.stringify({
    id: 'evt_1SampleCheckoutSession',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_live_sample_session_id',
        mode: 'subscription',
        payment_link: 'plink_example_product_a',
        customer: 'cus_example_123',
        customer_details: { email: 'buyer@example.com' },
        metadata: { site: 'product_a', tier: 'pro' }
      }
    }
  });

  var SNIPPETS = {
    node: {
      filename: 'verify-stripe-webhook.mjs',
      code: [
        "import { createHmac, timingSafeEqual } from 'node:crypto';",
        '',
        'const TOLERANCE_MS = 5 * 60 * 1000;',
        '',
        'export function verifyStripeSignature(rawBody, header, secret, nowMs = Date.now()) {',
        '  if (!header || !secret) return false;',
        '  let timestamp = null;',
        '  const v1List = [];',
        '',
        "  for (const part of header.split(',')) {",
        "    const idx = part.indexOf('=');",
        '    if (idx < 0) continue;',
        '    const key = part.slice(0, idx).trim();',
        '    const val = part.slice(idx + 1).trim();',
        "    if (key === 't') timestamp = val;",
        "    else if (key === 'v1') v1List.push(val);",
        '  }',
        '  if (!timestamp || v1List.length === 0) return false;',
        '',
        '  const ts = Number.parseInt(timestamp, 10);',
        '  if (!Number.isFinite(ts) || Math.abs(nowMs - ts * 1000) > TOLERANCE_MS) {',
        '    return false;',
        '  }',
        '',
        "  const expectedHex = createHmac('sha256', secret)",
        '    .update(`${timestamp}.${rawBody}`)',
        "    .digest('hex');",
        "  const expectedBuf = Buffer.from(expectedHex, 'utf8');",
        '',
        '  for (const sig of v1List) {',
        "    const sigBuf = Buffer.from(sig, 'utf8');",
        '    if (sigBuf.length !== expectedBuf.length) continue;',
        '    if (timingSafeEqual(sigBuf, expectedBuf)) return true;',
        '  }',
        '  return false;',
        '}',
        '',
        '// Fail-closed multi-product router for one shared Stripe account',
        'export function matchProductTarget(event, allowlistedPaymentLinks) {',
        "  if (event.type !== 'checkout.session.completed') return null;",
        '  const obj = event.data && event.data.object;',
        "  if (!obj || obj.mode !== 'subscription') return null;",
        '  if (obj.payment_link && allowlistedPaymentLinks.has(obj.payment_link)) return "pro";',
        "  if (obj.metadata && obj.metadata.site === 'product_a' && obj.metadata.tier === 'pro') return \"pro\";",
        '  return null; // Caller returns HTTP 200 { ignored: true } so Stripe stops retrying',
        '}'
      ].join('\n')
    },
    python: {
      filename: 'verify_stripe_webhook.py',
      code: [
        'import hmac',
        'import hashlib',
        'import time',
        '',
        'TOLERANCE_SECONDS = 300',
        '',
        'def verify_stripe_signature(raw_body: str, header: str, secret: str, now_sec: int | None = None) -> bool:',
        '    if not header or not secret:',
        '        return False',
        '    timestamp = None',
        '    v1_list = []',
        "    for part in header.split(','):",
        "        if '=' not in part:",
        '            continue',
        "        k, v = part.split('=', 1)",
        '        k, v = k.strip(), v.strip()',
        "        if k == 't':",
        '            timestamp = v',
        "        elif k == 'v1':",
        '            v1_list.append(v)',
        '    if not timestamp or not v1_list:',
        '        return False',
        '    try:',
        '        ts = int(timestamp)',
        '    except ValueError:',
        '        return False',
        '    now = int(time.time()) if now_sec is None else now_sec',
        '    if abs(now - ts) > TOLERANCE_SECONDS:',
        '        return False',
        '',
        "    signed_payload = f'{timestamp}.{raw_body}'.encode('utf-8')",
        "    expected = hmac.new(secret.encode('utf-8'), signed_payload, hashlib.sha256).hexdigest()",
        '    return any(hmac.compare_digest(sig, expected) for sig in v1_list)',
        '',
        'def route_shared_account_checkout(event: dict, allowlisted_links: set[str]) -> bool:',
        "    if event.get('type') != 'checkout.session.completed':",
        '        return False',
        "    obj = event.get('data', {}).get('object', {})",
        "    if obj.get('mode') != 'subscription':",
        '        return False',
        "    meta = obj.get('metadata') or {}",
        "    return obj.get('payment_link') in allowlisted_links or (meta.get('site') == 'product_a' and meta.get('tier') == 'pro')"
      ].join('\n')
    },
    curl: {
      filename: 'test-stripe-webhook.sh',
      code: [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        '',
        'WEBHOOK_URL="${1:-http://localhost:8888/.netlify/functions/stripe-webhook}"',
        'SECRET="${STRIPE_WEBHOOK_SECRET:-whsec_test_example_secret}"',
        "PAYLOAD='{\"id\":\"evt_1Test\",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"mode\":\"subscription\",\"metadata\":{\"site\":\"product_a\",\"tier\":\"pro\"}}}}'",
        'TS=$(date +%s)',
        'SIG=$(printf "%s.%s" "$TS" "$PAYLOAD" | openssl dgst -sha256 -hmac "$SECRET" -hex | awk \'{print $NF}\')',
        '',
        'curl -sS -i -X POST "$WEBHOOK_URL" \\',
        '  -H "Content-Type: application/json" \\',
        '  -H "Stripe-Signature: t=${TS},v1=${SIG}" \\',
        '  --data-raw "$PAYLOAD"'
      ].join('\n')
    }
  };

  function getSubtleCrypto() {
    if (root.crypto && root.crypto.subtle) return root.crypto.subtle;
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto.subtle;
    }
    throw new Error('Web Crypto subtle API is unavailable');
  }

  function toHex(buffer) {
    var bytes = new Uint8Array(buffer);
    var out = [];
    for (var i = 0; i < bytes.length; i++) {
      out.push(bytes[i].toString(16).padStart(2, '0'));
    }
    return out.join('');
  }

  function computeHmacSha256Hex(secret, message) {
    var subtle = getSubtleCrypto();
    var enc = new TextEncoder();
    return subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    ).then(function (key) {
      return subtle.sign('HMAC', key, enc.encode(message));
    }).then(toHex);
  }

  function parseSignatureHeader(header) {
    if (!header || typeof header !== 'string' || !header.trim()) {
      return { ok: false, timestamp: null, timestampNum: null, v1: [], error: 'Stripe-Signature header is empty.' };
    }
    var timestamp = null;
    var v1 = [];
    var parts = header.split(',');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var idx = part.indexOf('=');
      if (idx < 0) continue;
      var key = part.slice(0, idx).trim();
      var val = part.slice(idx + 1).trim();
      if (key === 't') timestamp = val;
      else if (key === 'v1' && val) v1.push(val);
    }
    if (!timestamp) {
      return { ok: false, timestamp: null, timestampNum: null, v1: v1, error: 'Missing t=<timestamp> field in Stripe-Signature header.' };
    }
    if (v1.length === 0) {
      return { ok: false, timestamp: timestamp, timestampNum: null, v1: [], error: 'Missing v1=<signature> field in Stripe-Signature header.' };
    }
    var tsNum = Number.parseInt(timestamp, 10);
    if (!/^\d+$/.test(timestamp) || !Number.isFinite(tsNum)) {
      return { ok: false, timestamp: timestamp, timestampNum: null, v1: v1, error: 'Timestamp t= must be an integer Unix epoch in seconds.' };
    }
    return { ok: true, timestamp: timestamp, timestampNum: tsNum, v1: v1, error: null };
  }

  function timingSafeEqualHex(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    var normA = a.toLowerCase();
    var normB = b.toLowerCase();
    if (normA.length === 0 || normA.length !== normB.length) return false;
    var diff = 0;
    for (var i = 0; i < normA.length; i++) {
      diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
    }
    return diff === 0;
  }

  function signPayload(rawBody, secret, timestampSec) {
    var ts = typeof timestampSec === 'number' ? Math.floor(timestampSec) : Math.floor(Date.now() / 1000);
    var signedPayload = String(ts) + '.' + String(rawBody || '');
    return computeHmacSha256Hex(String(secret || ''), signedPayload).then(function (sig) {
      return {
        timestamp: ts,
        signature: sig,
        header: 't=' + ts + ',v1=' + sig,
        signedPayload: signedPayload
      };
    });
  }

  function findMatchedIndex(expectedHex, candidates) {
    for (var i = 0; i < candidates.length; i++) {
      if (timingSafeEqualHex(expectedHex, candidates[i])) return i;
    }
    return -1;
  }

  function detectRawBodyMutation(rawBody, timestampStr, secret, v1List) {
    var candidates = [];
    var trimmed = rawBody.trim();
    if (trimmed !== rawBody) {
      candidates.push({ kind: 'trimmed_whitespace', body: trimmed, label: 'Trimmed leading or trailing whitespace' });
    }
    if (!rawBody.endsWith('\n')) {
      candidates.push({ kind: 'added_newline', body: rawBody + '\n', label: 'Payload originally had a trailing newline' });
    } else {
      candidates.push({ kind: 'removed_newline', body: rawBody.slice(0, -1), label: 'Payload originally had no trailing newline' });
    }
    try {
      var parsed = JSON.parse(rawBody);
      var minified = JSON.stringify(parsed);
      if (minified !== rawBody) {
        candidates.push({ kind: 'minified_json', body: minified, label: 'Signature matches minified JSON (body was pretty-printed or re-serialized)' });
      }
      var pretty2 = JSON.stringify(parsed, null, 2);
      if (pretty2 !== rawBody) {
        candidates.push({ kind: 'pretty_json', body: pretty2, label: 'Signature matches 2-space pretty-printed JSON (body was minified or altered)' });
      }
    } catch (e) {}

    return Promise.all(candidates.map(function (c) {
      return computeHmacSha256Hex(secret, timestampStr + '.' + c.body).then(function (hex) {
        return { kind: c.kind, label: c.label, matched: findMatchedIndex(hex, v1List) !== -1 };
      });
    })).then(function (results) {
      for (var i = 0; i < results.length; i++) {
        if (results[i].matched) return results[i];
      }
      return null;
    });
  }

  function verifySignature(opts) {
    var rawBody = typeof opts.rawBody === 'string' ? opts.rawBody : '';
    var header = typeof opts.header === 'string' ? opts.header : '';
    var secret = typeof opts.secret === 'string' ? opts.secret : '';
    var nowSec = typeof opts.nowSec === 'number' ? opts.nowSec : Math.floor(Date.now() / 1000);
    var toleranceSec = typeof opts.toleranceSec === 'number' && Number.isFinite(opts.toleranceSec) ? opts.toleranceSec : 300;

    var liveSecretWarning = secret.trim().indexOf('whsec_live_') === 0;
    var parsed = parseSignatureHeader(header);

    if (!secret) {
      return Promise.resolve({
        valid: false,
        code: 'MISSING_SECRET',
        summary: 'Signing secret is empty. Enter a whsec_test_ secret to verify HMAC-SHA256.',
        liveSecretWarning: liveSecretWarning,
        checks: [{ label: 'Signing secret', ok: false, detail: 'Missing webhook signing secret.' }],
        expectedV1: null,
        matchedV1Index: -1,
        ageSeconds: null,
        mutation: null
      });
    }

    if (!parsed.ok) {
      return Promise.resolve({
        valid: false,
        code: header.trim() ? 'MALFORMED_HEADER' : 'MISSING_HEADER',
        summary: parsed.error,
        liveSecretWarning: liveSecretWarning,
        checks: [{ label: 'Header format', ok: false, detail: parsed.error }],
        expectedV1: null,
        matchedV1Index: -1,
        ageSeconds: null,
        mutation: null
      });
    }

    var ageSeconds = nowSec - parsed.timestampNum;
    var withinTolerance = Math.abs(ageSeconds) <= toleranceSec;
    var signedPayload = parsed.timestamp + '.' + rawBody;

    return computeHmacSha256Hex(secret, signedPayload).then(function (expectedV1) {
      var matchedIdx = findMatchedIndex(expectedV1, parsed.v1);
      if (matchedIdx !== -1) {
        var checksOk = [
          { label: 'Header format', ok: true, detail: 'Parsed t=' + parsed.timestamp + ' and ' + parsed.v1.length + ' v1 signature(s).' },
          { label: 'HMAC-SHA256 match', ok: true, detail: 'Matched v1[' + matchedIdx + '] via constant-time compare.' },
          {
            label: 'Replay window (' + toleranceSec + 's)',
            ok: withinTolerance,
            detail: withinTolerance
              ? 'Timestamp age is ' + ageSeconds + 's (within +-' + toleranceSec + 's tolerance).'
              : 'Timestamp drift is ' + ageSeconds + 's (exceeds +-' + toleranceSec + 's tolerance).'
          }
        ];
        if (!withinTolerance) {
          return {
            valid: false,
            code: ageSeconds > 0 ? 'TIMESTAMP_EXPIRED' : 'TIMESTAMP_FUTURE',
            summary: 'HMAC signature matches, but timestamp drift (' + ageSeconds + 's) exceeds the ' + toleranceSec + 's replay window.',
            liveSecretWarning: liveSecretWarning,
            checks: checksOk,
            expectedV1: expectedV1,
            matchedV1Index: matchedIdx,
            ageSeconds: ageSeconds,
            mutation: null
          };
        }
        return {
          valid: true,
          code: 'VALID',
          summary: 'Verified: constant-time v1 HMAC matched and timestamp is inside the ' + toleranceSec + 's replay window.',
          liveSecretWarning: liveSecretWarning,
          checks: checksOk,
          expectedV1: expectedV1,
          matchedV1Index: matchedIdx,
          ageSeconds: ageSeconds,
          mutation: null
        };
      }

      return detectRawBodyMutation(rawBody, parsed.timestamp, secret, parsed.v1).then(function (mutation) {
        if (mutation) {
          return {
            valid: false,
            code: 'RAW_BODY_MUTATED',
            summary: 'Raw-body mismatch: ' + mutation.label + '. Pass the unparsed raw request bytes directly to HMAC.',
            liveSecretWarning: liveSecretWarning,
            checks: [
              { label: 'Header format', ok: true, detail: 'Parsed t=' + parsed.timestamp + ' and ' + parsed.v1.length + ' v1 signature(s).' },
              { label: 'HMAC-SHA256 match', ok: false, detail: mutation.label + '.' },
              { label: 'Replay window (' + toleranceSec + 's)', ok: withinTolerance, detail: 'Timestamp age: ' + ageSeconds + 's.' }
            ],
            expectedV1: expectedV1,
            matchedV1Index: -1,
            ageSeconds: ageSeconds,
            mutation: mutation
          };
        }

        return {
          valid: false,
          code: 'SECRET_MISMATCH',
          summary: 'Signature mismatch: expected v1=' + expectedV1.slice(0, 16) + '... did not match header v1 entries. Check signing secret or raw body bytes.',
          liveSecretWarning: liveSecretWarning,
          checks: [
            { label: 'Header format', ok: true, detail: 'Parsed t=' + parsed.timestamp + ' and ' + parsed.v1.length + ' v1 signature(s).' },
            { label: 'HMAC-SHA256 match', ok: false, detail: 'No v1 entry matched expected digest for this secret and raw body.' },
            { label: 'Replay window (' + toleranceSec + 's)', ok: withinTolerance, detail: 'Timestamp age: ' + ageSeconds + 's.' }
          ],
          expectedV1: expectedV1,
          matchedV1Index: -1,
          ageSeconds: ageSeconds,
          mutation: null
        };
      });
    });
  }

  function buildPreset(name, secret, nowSec) {
    var sec = secret || DEFAULT_SECRET;
    var now = typeof nowSec === 'number' ? nowSec : Math.floor(Date.now() / 1000);
    if (name === 'whitespace') {
      return signPayload(DEFAULT_BODY, sec, now).then(function (res) {
        return {
          rawBody: JSON.stringify(JSON.parse(DEFAULT_BODY), null, 2),
          header: res.header,
          secret: sec
        };
      });
    }
    if (name === 'trailing-newline') {
      return signPayload(DEFAULT_BODY, sec, now).then(function (res) {
        return {
          rawBody: DEFAULT_BODY + '\n',
          header: res.header,
          secret: sec
        };
      });
    }
    if (name === 'expired') {
      return signPayload(DEFAULT_BODY, sec, now - 420).then(function (res) {
        return {
          rawBody: DEFAULT_BODY,
          header: res.header,
          secret: sec
        };
      });
    }
    if (name === 'rotation') {
      return signPayload(DEFAULT_BODY, sec, now).then(function (res) {
        var fakeOld = '0'.repeat(64);
        return {
          rawBody: DEFAULT_BODY,
          header: 't=' + res.timestamp + ',v1=' + fakeOld + ',v1=' + res.signature,
          secret: sec
        };
      });
    }
    return signPayload(DEFAULT_BODY, sec, now).then(function (res) {
      return {
        rawBody: DEFAULT_BODY,
        header: res.header,
        secret: sec
      };
    });
  }

  function initPlayground() {
    var doc = root.document;
    if (!doc) return;
    var secretEl = doc.getElementById('whSecret');
    var bodyEl = doc.getElementById('whRawBody');
    var headerEl = doc.getElementById('whSigHeader');
    var tolEl = doc.getElementById('whTolerance');
    if (!secretEl || !bodyEl || !headerEl || !tolEl) return;

    var liveWarnEl = doc.getElementById('whLiveWarning');
    var byteCountEl = doc.getElementById('whByteCount');
    var resultBox = doc.getElementById('whResultBox');
    var resultTitle = doc.getElementById('whResultTitle');
    var resultCode = doc.getElementById('whResultCode');
    var checksList = doc.getElementById('whChecksList');
    var expectedDigestEl = doc.getElementById('whExpectedDigest');
    var snippetCodeEl = doc.getElementById('whSnippetCode');
    var activeLang = 'node';

    function updateByteCount() {
      var len = new TextEncoder().encode(bodyEl.value || '').length;
      if (byteCountEl) byteCountEl.textContent = len + ' bytes';
    }

    function renderResult(res) {
      if (liveWarnEl) liveWarnEl.hidden = !res.liveSecretWarning;
      resultBox.className = 'wh-result ' + (res.valid ? 'is-valid' : (res.code === 'RAW_BODY_MUTATED' || res.code.indexOf('TIMESTAMP_') === 0 ? 'is-warn' : 'is-fail'));
      resultCode.textContent = res.code;
      resultTitle.textContent = res.summary;
      checksList.innerHTML = res.checks.map(function (c) {
        var mark = c.ok ? 'PASS' : 'FAIL';
        return '<li><strong>[' + mark + '] ' + c.label + ':</strong> ' + c.detail + '</li>';
      }).join('');
      expectedDigestEl.textContent = res.expectedV1
        ? 'Expected v1 HMAC-SHA256: ' + res.expectedV1
        : 'Expected v1 HMAC-SHA256: (unavailable until header and secret are valid)';
    }

    function runVerify(trackEvent) {
      updateByteCount();
      var tol = Number.parseInt(tolEl.value, 10);
      verifySignature({
        rawBody: bodyEl.value,
        header: headerEl.value,
        secret: secretEl.value,
        toleranceSec: Number.isFinite(tol) ? tol : 300
      }).then(function (res) {
        renderResult(res);
        if (trackEvent && typeof root.plausible === 'function') {
          root.plausible('Webhook Verified', {
            props: { result: res.valid ? 'valid' : 'invalid', code: res.code }
          });
        }
      });
    }

    function loadPreset(name) {
      var sec = secretEl.value || DEFAULT_SECRET;
      buildPreset(name, sec).then(function (p) {
        secretEl.value = p.secret;
        bodyEl.value = p.rawBody;
        headerEl.value = p.header;
        var btns = doc.querySelectorAll('[data-wh-preset]');
        for (var i = 0; i < btns.length; i++) {
          btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-wh-preset') === name ? 'true' : 'false');
        }
        runVerify(true);
      });
    }

    function renderSnippet(lang) {
      activeLang = SNIPPETS[lang] ? lang : 'node';
      if (snippetCodeEl) snippetCodeEl.textContent = SNIPPETS[activeLang].code;
      var tabs = doc.querySelectorAll('[data-lang-tab]');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-lang-tab') === activeLang ? 'true' : 'false');
      }
    }

    doc.getElementById('whSignBtn').addEventListener('click', function () {
      signPayload(bodyEl.value, secretEl.value || DEFAULT_SECRET).then(function (res) {
        headerEl.value = res.header;
        runVerify(false);
        if (typeof root.plausible === 'function') {
          root.plausible('Webhook Generated', { props: { tool: 'stripe-webhook-playground' } });
        }
      });
    });

    doc.getElementById('whVerifyBtn').addEventListener('click', function () {
      runVerify(true);
    });

    var presetBtns = doc.querySelectorAll('[data-wh-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener('click', function () {
        loadPreset(this.getAttribute('data-wh-preset'));
      });
    }

    var langTabs = doc.querySelectorAll('[data-lang-tab]');
    for (var j = 0; j < langTabs.length; j++) {
      langTabs[j].addEventListener('click', function () {
        renderSnippet(this.getAttribute('data-lang-tab'));
      });
    }

    doc.getElementById('whCopySnippetBtn').addEventListener('click', function () {
      var btn = this;
      var code = SNIPPETS[activeLang].code;
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(code).then(function () {
          btn.textContent = 'Copied ' + SNIPPETS[activeLang].filename;
          setTimeout(function () { btn.textContent = 'Copy code'; }, 2000);
          if (typeof root.plausible === 'function') {
            root.plausible('Snippet Copied', { props: { lang: activeLang } });
          }
        })['catch'](function () {});
      }
    });

    doc.getElementById('whDownloadSnippetBtn').addEventListener('click', function () {
      var sn = SNIPPETS[activeLang];
      var blob = new Blob([sn.code + '\n'], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = sn.filename;
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (typeof root.plausible === 'function') {
        root.plausible('Snippet Copied', { props: { lang: activeLang, action: 'download' } });
      }
    });

    bodyEl.addEventListener('input', function () { runVerify(false); });
    headerEl.addEventListener('input', function () { runVerify(false); });
    secretEl.addEventListener('input', function () { runVerify(false); });
    tolEl.addEventListener('input', function () { runVerify(false); });

    renderSnippet('node');
    loadPreset('valid');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      DEFAULT_SECRET: DEFAULT_SECRET,
      DEFAULT_BODY: DEFAULT_BODY,
      SNIPPETS: SNIPPETS,
      computeHmacSha256Hex: computeHmacSha256Hex,
      parseSignatureHeader: parseSignatureHeader,
      timingSafeEqualHex: timingSafeEqualHex,
      signPayload: signPayload,
      verifySignature: verifySignature,
      buildPreset: buildPreset
    };
  }

  if (typeof root.document !== 'undefined') {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', initPlayground);
    } else {
      initPlayground();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
