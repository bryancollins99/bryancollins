import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wh = require('../resources/stripe-webhook-playground.js');

const ROOT = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'stripe-webhook-playground.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');

assert.match(html, /<link rel="canonical" href="https:\/\/bryancollins\.com\/stripe-webhook-playground">/);
assert.match(html, /data-calculator="stripe-webhook-playground"/);
assert.ok(
  html.indexOf('/resources/calculator-capture.js') < html.indexOf('/resources/subscribe.js'),
  'calculator-capture.js must load before subscribe.js'
);

const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert.ok(ldMatch, 'missing JSON-LD');
const ld = JSON.parse(ldMatch[1]);
assert.equal(Array.isArray(ld) && ld.length === 2, true, 'expected WebApplication + TechArticle JSON-LD');

assert.equal(html.includes('\u2014'), false, 'em dash forbidden in HTML');
assert.equal(html.includes('\u2013'), false, 'en dash forbidden in HTML');
assert.equal(/plink_[A-Za-z0-9]{16,}/.test(html), false, 'real plink IDs forbidden');
assert.equal(/whsec_live_[A-Za-z0-9]+/.test(html), false, 'live secrets forbidden');
assert.equal(/\/Users\/|~\/src|The-Flash-Report/.test(html), false, 'private paths forbidden');
assert.ok(sitemap.includes('https://bryancollins.com/stripe-webhook-playground'), 'sitemap missing playground URL');

const nowSec = 1797160000;
const secret = 'whsec_test_parity_check_secret';
const body = '{"id":"evt_1","type":"checkout.session.completed"}';

// 1. Web Crypto vs node:crypto byte-for-byte parity
const webCryptoHex = await wh.computeHmacSha256Hex(secret, `${nowSec}.${body}`);
const nodeCryptoHex = crypto.createHmac('sha256', secret).update(`${nowSec}.${body}`).digest('hex');
assert.equal(webCryptoHex, nodeCryptoHex, 'Web Crypto HMAC must match node:crypto byte-for-byte');

// 2. Valid signature
const signed = await wh.signPayload(body, secret, nowSec);
const validRes = await wh.verifySignature({ rawBody: body, header: signed.header, secret, nowSec: nowSec + 10, toleranceSec: 300 });
assert.equal(validRes.valid, true);
assert.equal(validRes.code, 'VALID');

// 3. Pretty-printed JSON mutation detection
const prettyPreset = await wh.buildPreset('whitespace', secret, nowSec);
const prettyRes = await wh.verifySignature({ rawBody: prettyPreset.rawBody, header: prettyPreset.header, secret, nowSec: nowSec + 5 });
assert.equal(prettyRes.valid, false);
assert.equal(prettyRes.code, 'RAW_BODY_MUTATED');

// 4. Trailing newline mutation detection
const newlinePreset = await wh.buildPreset('trailing-newline', secret, nowSec);
const newlineRes = await wh.verifySignature({ rawBody: newlinePreset.rawBody, header: newlinePreset.header, secret, nowSec: nowSec + 5 });
assert.equal(newlineRes.valid, false);
assert.equal(newlineRes.code, 'RAW_BODY_MUTATED');

// 5. Expired timestamp (>300s)
const expiredPreset = await wh.buildPreset('expired', secret, nowSec);
const expiredRes = await wh.verifySignature({ rawBody: expiredPreset.rawBody, header: expiredPreset.header, secret, nowSec });
assert.equal(expiredRes.valid, false);
assert.equal(expiredRes.code, 'TIMESTAMP_EXPIRED');

// 6. Wrong secret
const mismatchRes = await wh.verifySignature({ rawBody: body, header: signed.header, secret: 'whsec_test_wrong', nowSec });
assert.equal(mismatchRes.valid, false);
assert.equal(mismatchRes.code, 'SECRET_MISMATCH');

// 7. Multi-v1 secret rotation
const rotPreset = await wh.buildPreset('rotation', secret, nowSec);
const rotRes = await wh.verifySignature({ rawBody: rotPreset.rawBody, header: rotPreset.header, secret, nowSec: nowSec + 2 });
assert.equal(rotRes.valid, true);
assert.equal(rotRes.code, 'VALID');
assert.equal(rotRes.matchedV1Index, 1);

console.log('stripe-webhook-playground-selftest: OK');
