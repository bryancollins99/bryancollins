import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const workHub = require('../resources/work-hub.js');

const ROOT = path.resolve(import.meta.dirname, '..');
const workHtml = fs.readFileSync(path.join(ROOT, 'work/index.html'), 'utf8');
const redirects = fs.readFileSync(path.join(ROOT, '_redirects'), 'utf8');
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');

assert.equal(fs.existsSync(path.join(ROOT, 'work-with-me.html')), false, 'work-with-me.html must be removed');
assert.match(workHtml, /<link rel="canonical" href="https:\/\/bryancollins\.com\/work\/">/, 'canonical URL must be /work/');

for (const trackId of ['pmm', 'devdocs', 'ai']) {
  const panelRe = new RegExp(`data-track-panel="${trackId}"`);
  assert.match(workHtml, panelRe, `missing panel for track ${trackId}`);
  const sectionMatch = workHtml.match(new RegExp(`data-track-panel="${trackId}"[\\s\\S]*?</section>`));
  assert.ok(sectionMatch, `unclosed section for ${trackId}`);
  const cards = sectionMatch[0].match(/class="card proof-card"/g) || [];
  assert.ok(cards.length >= 3, `track ${trackId} needs >= 3 proof cards, found ${cards.length}`);
}

const ldMatches = [...workHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
assert.equal(ldMatches.length, 2, 'expected ProfilePage and ItemList JSON-LD blocks');
for (const m of ldMatches) {
  JSON.parse(m[1]);
}

assert.equal(workHtml.includes('\u2014'), false, 'em dash forbidden in generated HTML');
assert.equal(workHtml.includes('\u2013'), false, 'en dash forbidden in generated HTML');
assert.equal(/\bMRR\b/i.test(workHtml), false, 'private MRR forbidden in generated HTML');
assert.equal(/\/Users\/|~\/src/.test(workHtml), false, 'local paths forbidden in generated HTML');
assert.equal(/The-Flash-Report\/(?!ai-model-deprecation-check\b)/.test(workHtml), false, 'private org references forbidden');

const redirectPos = redirects.indexOf('/work-with-me /work/ 301!');
const fallbackPos = redirects.indexOf('/* /index.html 404');
assert.ok(redirectPos !== -1, 'missing /work-with-me redirect rule');
assert.ok(fallbackPos !== -1 && redirectPos < fallbackPos, '/work-with-me redirect must precede fallback 404');

assert.ok(sitemap.includes('<loc>https://bryancollins.com/work/</loc>'), 'sitemap missing /work/');
assert.equal(sitemap.includes('/work-with-me'), false, 'sitemap must not include /work-with-me');

assert.equal(workHub.normalizeTrack('pmm'), 'pmm');
assert.equal(workHub.normalizeTrack('#track-devdocs'), 'devdocs');
assert.equal(workHub.normalizeTrack('AI'), 'ai');
assert.equal(workHub.normalizeTrack('invalid-track'), 'all');
assert.equal(workHub.resolveInitialTrack('?track=devdocs', ''), 'devdocs');
assert.equal(workHub.resolveInitialTrack('', '#track-ai'), 'ai');
assert.equal(workHub.resolveInitialTrack('?track=bogus', ''), 'all');
assert.equal(workHub.buildTrackUrl('/work/', '?utm_source=test', 'pmm'), '/work/?utm_source=test&track=pmm');
assert.equal(workHub.buildTrackUrl('/work/', '?track=pmm', 'all'), '/work/');

const fakeTabs = ['all', 'pmm', 'devdocs', 'ai'].map((t) => {
  const attrs = { 'data-track': t, 'aria-selected': 'false' };
  return {
    getAttribute: (k) => attrs[k],
    setAttribute: (k, v) => { attrs[k] = v; }
  };
});
const fakePanels = ['pmm', 'devdocs', 'ai'].map((t) => {
  const attrs = { 'data-track-panel': t };
  return {
    getAttribute: (k) => attrs[k],
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
    isHidden: () => Object.prototype.hasOwnProperty.call(attrs, 'hidden')
  };
});
const fakeStatus = { textContent: '' };
const fakeDoc = {
  querySelectorAll: (sel) => (sel.includes('role="tab"') ? fakeTabs : fakePanels),
  getElementById: (id) => (id === 'work-filter-status' ? fakeStatus : null)
};

workHub.applyTrackSelection(fakeDoc, 'devdocs');
assert.equal(fakeTabs[2].getAttribute('aria-selected'), 'true');
assert.equal(fakeTabs[0].getAttribute('aria-selected'), 'false');
assert.equal(fakePanels[0].isHidden(), true);
assert.equal(fakePanels[1].isHidden(), false);
assert.equal(fakePanels[2].isHidden(), true);
assert.match(fakeStatus.textContent, /Developer Docs/);

workHub.applyTrackSelection(fakeDoc, 'all');
assert.equal(fakePanels.every((p) => !p.isHidden()), true);

console.log('work-hub-selftest: OK');
