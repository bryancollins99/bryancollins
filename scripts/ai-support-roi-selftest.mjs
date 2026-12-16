import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const roi = require('../resources/ai-support-roi.js');

const ROOT = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'ai-support-roi-calculator.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');

assert.match(html, /<link rel="canonical" href="https:\/\/bryancollins\.com\/ai-support-roi-calculator">/);
assert.match(html, /data-calculator="ai-support-roi-calculator"/);
assert.ok(
  html.indexOf('/resources/calculator-capture.js') < html.indexOf('/resources/subscribe.js'),
  'calculator-capture.js must load before subscribe.js'
);

const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert.ok(ldMatch, 'missing WebApplication JSON-LD');
const ld = JSON.parse(ldMatch[1]);
assert.equal(ld['@type'], 'WebApplication');

assert.equal(html.includes('\u2014'), false, 'em dash forbidden in HTML');
assert.equal(html.includes('\u2013'), false, 'en dash forbidden in HTML');
assert.equal(/\/Users\/|~\/src|The-Flash-Report/.test(html), false, 'private paths forbidden');

assert.ok(sitemap.includes('https://bryancollins.com/ai-support-roi-calculator'), 'sitemap missing calculator URL');

// 1. Standalone Fin 50-resolution monthly floor ($49.50)
const lowVol = roi.calculateModel({
  monthlyTickets: 100,
  agents: 2,
  deflectionPct: 20,
  finMode: 'standalone',
  finRate: 0.99
});
assert.equal(lowVol.aiResolutions, 20);
assert.equal(lowVol.fin.floorApplied, true);
assert.equal(lowVol.fin.billedResolutions, 50);
assert.ok(Math.abs(lowVol.fin.softwareMonthly - 49.5) < 0.001);

// 2. Growth SaaS baseline: 12,000 tickets, 15 agents, 50% deflection -> 6,000 AR
const growth = roi.calculateModel(roi.PRESETS.growth);
assert.equal(growth.aiResolutions, 6000);
assert.ok(Math.abs(growth.fin.softwareMonthly - 5940) < 0.01); // 6000 * 0.99
// Zendesk: 15 * (115 + 50) = 2475 seat tax; included 150 AR -> 5850 overage * 1.50 = 8775 -> 11250
assert.equal(growth.zendesk.seatTax, 2475);
assert.equal(growth.zendesk.includedPool, 150);
assert.equal(growth.zendesk.overageRes, 5850);
assert.ok(Math.abs(growth.zendesk.softwareMonthly - 11250) < 0.01);
// Assumed resolution stress test: 20% assumed * 25% false = 5% effective loss -> 0.99 / 0.95 = 1.0421...
assert.ok(growth.fin.effectivePerVerifiedRes > 1.04 && growth.fin.effectivePerVerifiedRes < 1.05);

// 3. Bundled Fin seats + Zendesk $2.00 pay-as-you-go overage
const bundled = roi.calculateModel({
  monthlyTickets: 10000,
  agents: 10,
  deflectionPct: 50,
  finMode: 'bundled',
  finRate: 0.99,
  intercomSeatRate: 85,
  zendeskSeatRate: 115,
  includeCopilot: false,
  zendeskIncludedPerSeat: 10,
  zendeskOverageRate: 2.0
});
assert.ok(Math.abs(bundled.fin.softwareMonthly - (5000 * 0.99 + 10 * 85)) < 0.01);
assert.ok(Math.abs(bundled.zendesk.softwareMonthly - (10 * 115 + 4900 * 2.0)) < 0.01);

// 4. HubSpot onboarding + credit overages
assert.ok(growth.hubspot.onboardingMonthly === 1500 / 12);
assert.ok(growth.hubspot.extraCredits === 6000 * 100 - 3000);

// 5. Break-even curve
const curve = roi.computeBreakEvenCurve(roi.PRESETS.growth);
assert.equal(curve.points.length, 7);
assert.equal(curve.points[0].deflectionPct, 20);
assert.equal(curve.points[6].deflectionPct, 80);

const brief = roi.buildMarkdownBrief(growth, curve);
assert.match(brief, /AI Customer Support Pricing/);
assert.equal(brief.includes('\u2014'), false, 'em dash forbidden in brief');

console.log('ai-support-roi-selftest: OK');
