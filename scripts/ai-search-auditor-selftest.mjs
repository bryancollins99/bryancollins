#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const auditor = require(path.join(ROOT, 'resources/ai-search-auditor.js'));

const totalUrls = auditor.BENCHMARKS.archetypes.reduce((s, a) => s + a.urls, 0);
const totalClicks = auditor.BENCHMARKS.archetypes.reduce((s, a) => s + a.clicks28d, 0);
assert.equal(totalUrls, 29258);
assert.equal(totalClicks, 11719);
assert.equal((8.48 / 0.68).toFixed(1), '12.5');
assert.equal((8.48 / 0.59).toFixed(1), '14.4');

const zeros = auditor.calculatePortfolioAudit({});
assert.equal(zeros.resilienceScore, 0);
assert.equal(zeros.currentClicks, 0);
assert.equal(zeros.tier, 'High Risk');

const staticOnly = auditor.calculatePortfolioAudit({ staticGuides: 100 });
assert.equal(staticOnly.resilienceScore, 0);
assert.equal(staticOnly.tier, 'High Risk');

const toolsOnly = auditor.calculatePortfolioAudit({ interactiveTools: 10 });
assert.equal(toolsOnly.resilienceScore, 100);
assert.equal(toolsOnly.tier, 'AI-Resilient');

const def = auditor.calculatePortfolioAudit({
  staticGuides: 200, comparisonLists: 40, interactiveTools: 5, convertCount: 15, addRadars: 5
});
assert.ok(def.clickLift > 0);
assert.ok(def.projectedScore > def.resilienceScore);
assert.equal(def.convertedFromComparison, 15);
assert.equal(def.convertedFromStatic, 0);

const brief = auditor.buildMarkdownBrief(def.inputs, def);
assert.ok(brief.includes('AI-Search Content Portfolio Audit Brief'));
assert.ok(!brief.includes('\u2014'));

const html = fs.readFileSync(path.join(ROOT, 'research/ai-search-benchmark-7k4m9x2.html'), 'utf8');
assert.ok(html.includes('noindex, nofollow, noarchive'));
assert.ok(html.includes('data-form="ai-search-benchmark"'));
assert.ok(!html.includes('\u2014'));
for (const forbidden of ['EUR 490', 'Stripe', 'MRR', 'ARR']) {
  assert.ok(!html.includes(forbidden), `Forbidden private string found: ${forbidden}`);
}
for (const pubFile of ['index.html', 'data/hub.json', 'sitemap.xml', 'llms.txt', 'robots.txt']) {
  const txt = fs.readFileSync(path.join(ROOT, pubFile), 'utf8');
  assert.ok(!txt.includes('7k4m9x2'), `Token leaked in ${pubFile}`);
}
console.log('ai-search-auditor-selftest: all assertions passed');
