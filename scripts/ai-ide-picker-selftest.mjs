#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const engine = require(path.join(ROOT, 'assets/ai-ide-picker.js'));

// 1. Recommendation matrix reaches all 4 tools across the 27 answer combinations.
const COMFORTS = ['no-code', 'ai-beginner', 'terminal'];
const GOALS = ['ship-app', 'edit-site', 'automate'];
const CONTROLS = ['visual-builder', 'visual-editor', 'terminal-agent'];

const counts = { cursor: 0, vscode: 0, 'claude-code': 0, lovable: 0 };
for (const comfort of COMFORTS) {
  for (const goal of GOALS) {
    for (const control of CONTROLS) {
      const rec = engine.recommendIde({ comfort, goal, control });
      assert.ok(rec.id in counts, `unexpected tool id: ${rec.id}`);
      counts[rec.id] += 1;
      assert.ok(rec.name && rec.tagline && rec.reason, 'missing recommendation copy');
      assert.ok(rec.runnerUp && rec.runnerUp.id !== rec.id, 'runnerUp must differ from primary');
      assert.ok(rec.cursorRules.includes('## Communication style'), 'cursorRules missing header');
      assert.ok(rec.claudeMd.includes('# CLAUDE.md'), 'claudeMd missing header');
      assert.equal(rec.cursorRules.includes('\u2014'), false, 'em dash in cursorRules');
      assert.equal(rec.claudeMd.includes('\u2014'), false, 'em dash in claudeMd');
    }
  }
}

for (const id of Object.keys(counts)) {
  assert.ok(counts[id] > 0, `tool ${id} is unreachable in matrix: ${JSON.stringify(counts)}`);
}

// Sanity checks for flagship combinations.
assert.equal(engine.recommendIde({ comfort: 'no-code', goal: 'ship-app', control: 'visual-builder' }).id, 'lovable');
assert.equal(engine.recommendIde({ comfort: 'terminal', goal: 'automate', control: 'terminal-agent' }).id, 'claude-code');
assert.equal(engine.recommendIde({ comfort: 'ai-beginner', goal: 'edit-site', control: 'visual-editor' }).id, 'vscode');
assert.equal(engine.recommendIde({ comfort: 'ai-beginner', goal: 'ship-app', control: 'visual-editor' }).id, 'cursor');
console.log('PASS (matrix): counts =', JSON.stringify(counts));

// 2. CSP allows PostHog EU ingestion endpoint inside connect-src.
const netlifyToml = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
const connectMatch = netlifyToml.match(/connect-src ([^;]+);/);
assert.ok(connectMatch, 'missing connect-src directive in netlify.toml');
assert.ok(
  connectMatch[1].split(/\s+/).includes('https://eu.i.posthog.com'),
  'connect-src must include https://eu.i.posthog.com'
);
console.log('PASS (csp): connect-src includes https://eu.i.posthog.com');

// 3. btc-dca-calculator.html has zero retired newsletter.bryancollins.com links and 3 /#newsletter links.
const btcHtml = fs.readFileSync(path.join(ROOT, 'btc-dca-calculator.html'), 'utf8');
assert.equal(btcHtml.includes('newsletter.bryancollins.com'), false, 'retired newsletter subdomain remains in btc-dca-calculator.html');
const nlMatches = btcHtml.match(/href="\/#newsletter"/g) || [];
assert.equal(nlMatches.length, 3, `expected 3 /#newsletter links in btc-dca-calculator.html, got ${nlMatches.length}`);
console.log('PASS (btc-links): 0 retired subdomain links, 3 /#newsletter links');

// 4. HTML, starter pack, CSS, JS hygiene (no em/en dashes, no private paths).
const pickerHtml = fs.readFileSync(path.join(ROOT, 'ai-ide-picker.html'), 'utf8');
const starterPack = fs.readFileSync(path.join(ROOT, 'downloads/ai-ide-starter-pack.md'), 'utf8');
for (const [label, text] of [['ai-ide-picker.html', pickerHtml], ['downloads/ai-ide-starter-pack.md', starterPack]]) {
  assert.equal(text.includes('\u2014'), false, `em dash forbidden in ${label}`);
  assert.equal(text.includes('\u2013'), false, `en dash forbidden in ${label}`);
  assert.equal(/\/Users\/|~\/src|The-Flash-Report/.test(text), false, `private path forbidden in ${label}`);
}
assert.match(pickerHtml, /<link rel="canonical" href="https:\/\/bryancollins\.com\/ai-ide-picker">/);
assert.match(pickerHtml, /name="lane"\s+value="ai-ide-picker"/);
assert.match(pickerHtml, /data-form="ai-ide-picker-result"/);
assert.match(pickerHtml, /name="website"/);
assert.match(pickerHtml, /name="elapsed"/);
assert.match(pickerHtml, /src="\/resources\/subscribe\.js"/);
assert.match(pickerHtml, /src="\/resources\/analytics\.js"/);
console.log('PASS (hygiene): picker HTML + starter pack clean');

// 5. All 10 required pages load /resources/analytics.js.
const requiredPages = [
  'index.html',
  'videos.html',
  'projects.html',
  'books.html',
  'work/index.html',
  'skills/index.html',
  'btc-dca-calculator.html',
  'ai-ide-picker.html',
  'ai-support-roi-calculator.html',
  'stripe-webhook-playground.html',
];
for (const rel of requiredPages) {
  const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  assert.ok(txt.includes('/resources/analytics.js'), `${rel} missing /resources/analytics.js`);
}
console.log('PASS (analytics wiring): all 10 pages include /resources/analytics.js');

// 6. Sitemap and /videos banner wiring.
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
assert.ok(sitemap.includes('<loc>https://bryancollins.com/ai-ide-picker</loc>'), 'sitemap missing /ai-ide-picker');
const videosHtml = fs.readFileSync(path.join(ROOT, 'videos.html'), 'utf8');
assert.ok(videosHtml.includes('href="/ai-ide-picker"'), 'videos.html missing link to /ai-ide-picker');
console.log('PASS (links): sitemap + videos.html banner point to /ai-ide-picker');

// 7. resources/analytics.js runtime check: fires cookieless $pageview on prod host only,
// exposes window.bcTrack, and preserves Plausible Conversion hook.
{
  const analyticsCode = fs.readFileSync(path.join(ROOT, 'resources/analytics.js'), 'utf8');
  function runAnalytics(hostname, pathname, search = '') {
    const beacons = [];
    const plausibleCalls = [];
    const sandbox = {
      Date, Math, String, Object, JSON, URLSearchParams,
      location: { hostname, pathname, search, href: `https://${hostname}${pathname}${search}` },
      navigator: {
        sendBeacon(url, payload) {
          beacons.push({ url, payload: JSON.parse(payload) });
          return true;
        },
      },
      window: {
        plausible(name, opts) { plausibleCalls.push({ name, opts }); },
      },
      document: {
        readyState: 'complete',
        title: 'Test Page',
        referrer: 'https://www.youtube.com/',
        addEventListener() {},
        getElementById() { return null; },
        querySelectorAll() { return []; },
      },
    };
    vm.runInNewContext(analyticsCode, sandbox);
    return { beacons, plausibleCalls, window: sandbox.window };
  }

  // Non-prod host -> zero PostHog beacons
  const devRun = runAnalytics('localhost', '/ai-ide-picker');
  assert.equal(devRun.beacons.length, 0, 'localhost must not send PostHog beacons');

  // Prod host -> 1 $pageview beacon + bcTrack works
  const prodRun = runAnalytics('bryancollins.com', '/ai-ide-picker');
  assert.equal(prodRun.beacons.length, 1, 'expected 1 $pageview beacon');
  assert.equal(prodRun.beacons[0].url, 'https://eu.i.posthog.com/i/v0/e/');
  assert.equal(prodRun.beacons[0].payload.event, '$pageview');
  assert.equal(prodRun.beacons[0].payload.properties.$host, 'bryancollins.com');
  assert.equal(prodRun.beacons[0].payload.properties.$process_person_profile, false);
  assert.equal(typeof prodRun.window.bcTrack, 'function');
  prodRun.window.bcTrack('AI IDE Picker Completed', { recommended_ide: 'cursor' });
  assert.equal(prodRun.beacons.length, 2);
  assert.equal(prodRun.beacons[1].payload.event, 'AI IDE Picker Completed');
  assert.equal(prodRun.beacons[1].payload.properties.recommended_ide, 'cursor');

  // Thank-you page preserves Plausible Conversion event
  const tyRun = runAnalytics('bryancollins.com', '/thank-you', '?lane=ai-ide-picker&form=bryancollins%40ai-ide-picker-result');
  assert.ok(tyRun.plausibleCalls.some((c) => c.name === 'Conversion'), 'Plausible Conversion hook must stay intact');
  console.log('PASS (analytics runtime): prod $pageview, bcTrack, localhost guard, Plausible Conversion intact');
}

console.log('ai-ide-picker-selftest: OK');
