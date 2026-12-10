(function (global) {
  'use strict';

  var BENCHMARKS = {
    totalUrls: 29258,
    totalClicks28d: 11719,
    impressions28d: 1380000,
    humanVisits28d: 64425,
    toolCompletions28d: 4531,
    aioChecks: 18,
    clicksPerPage: { interactive: 8.48, entity: 0.23, radar: 3.38, homepage: 9.67, staticGuide: 0.68, comparison: 0.59 },
    archetypes: [
      { key: 'interactive', name: 'Interactive calculators and checkers', urls: 208, clicks28d: 1764, clicksPerPage: 8.48, top5Ctr: '3.06%', delta28d: '+12.3%', posture: 'Scale aggressively' },
      { key: 'entity', name: 'Official entity and register pages', urls: 22326, clicks28d: 5056, clicksPerPage: 0.23, top5Ctr: '2.77%', delta28d: '+30.4%', posture: 'Compound moat' },
      { key: 'radar', name: 'Live feeds and expiring-window radars', urls: 69, clicks28d: 233, clicksPerPage: 3.38, top5Ctr: '0.83%', delta28d: '+89.4%', posture: 'Expand selectively' },
      { key: 'homepage', name: 'Homepages and main hubs', urls: 30, clicks28d: 290, clicksPerPage: 9.67, top5Ctr: '2.99%', delta28d: '+52.6%', posture: 'Baseline' },
      { key: 'staticGuide', name: 'Static informational and editorial guides', urls: 5514, clicks28d: 3725, clicksPerPage: 0.68, top5Ctr: '1.38%', delta28d: 'Shrinking on core sites', posture: 'Stop standalone prose' },
      { key: 'comparison', name: 'Software comparisons and best-of lists', urls: 1111, clicks28d: 651, clicksPerPage: 0.59, top5Ctr: '0.39%', delta28d: '-10.3%', posture: 'Kill new listicles' }
    ]
  };

  function clampInt(val) {
    var n = Math.floor(Number(val));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function tierForScore(score) {
    if (score >= 80) return 'AI-Resilient';
    if (score >= 60) return 'Balanced';
    if (score >= 30) return 'Exposed';
    return 'High Risk';
  }

  function buildRecommendations(inp, res) {
    var recs = [];
    if (inp.comparisonLists > 0) {
      recs.push('Freeze new comparison listicles (' + inp.comparisonLists + ' current URLs average 0.59 clicks/page and 0.27% CTR under AI Overviews). Move vendor picks inside interactive calculator verdicts.');
    }
    if (inp.staticGuides > 0) {
      recs.push('Convert top-impression static guides (' + res.convertedFromStatic + ' targeted here) into multi-input calculators with personal variables and omit statutory answer numbers from page titles.');
    }
    if (inp.liveRadars + inp.addRadars === 0 || inp.entityPages === 0) {
      recs.push('Pair interactive tools with live expiring-window radars (fastest +89.4% format growth) or joined official register lookups, and mount email-my-result capture inside the verdict.');
    } else {
      recs.push('Mount an inline email-my-result bar inside every calculator verdict (up to 11.4% capture vs 0% for detached footer forms) and publish a root llms.txt index.');
    }
    while (recs.length < 3) {
      recs.push('Publish structured application and dataset schema on top tool pages and frame titles around everyday buyer wording rather than jargon.');
    }
    return recs.slice(0, 3);
  }

  function calculatePortfolioAudit(raw) {
    var src = raw || {};
    var inp = {
      staticGuides: clampInt(src.staticGuides),
      comparisonLists: clampInt(src.comparisonLists),
      interactiveTools: clampInt(src.interactiveTools),
      entityPages: clampInt(src.entityPages),
      liveRadars: clampInt(src.liveRadars),
      convertCount: clampInt(src.convertCount),
      addRadars: clampInt(src.addRadars)
    };
    var cpp = BENCHMARKS.clicksPerPage;
    var currentUrls = inp.staticGuides + inp.comparisonLists + inp.interactiveTools + inp.entityPages + inp.liveRadars;
    var resilientClicks = inp.interactiveTools * cpp.interactive + inp.entityPages * cpp.entity + inp.liveRadars * cpp.radar;
    var currentClicks = inp.staticGuides * cpp.staticGuide + inp.comparisonLists * cpp.comparison + resilientClicks;
    var resilienceScore = currentClicks > 0 ? Math.round((resilientClicks / currentClicks) * 100) : 0;

    var convFromComp = Math.min(inp.convertCount, inp.comparisonLists);
    var convFromStatic = Math.min(inp.convertCount - convFromComp, inp.staticGuides);
    var totalConverted = convFromComp + convFromStatic;
    var projStatic = inp.staticGuides - convFromStatic;
    var projComp = inp.comparisonLists - convFromComp;
    var projInteractive = inp.interactiveTools + totalConverted;
    var projRadar = inp.liveRadars + inp.addRadars;
    var projectedUrls = projStatic + projComp + projInteractive + inp.entityPages + projRadar;
    var projResilient = projInteractive * cpp.interactive + inp.entityPages * cpp.entity + projRadar * cpp.radar;
    var projectedClicks = projStatic * cpp.staticGuide + projComp * cpp.comparison + projResilient;
    var projectedScore = projectedClicks > 0 ? Math.round((projResilient / projectedClicks) * 100) : 0;
    var clickLift = projectedClicks - currentClicks;
    var clickLiftPct = currentClicks > 0 ? (clickLift / currentClicks) * 100 : 0;

    var result = {
      inputs: inp,
      currentUrls: currentUrls,
      projectedUrls: projectedUrls,
      currentClicks: Math.round(currentClicks),
      projectedClicks: Math.round(projectedClicks),
      clickLift: Math.round(clickLift),
      clickLiftPct: Number(clickLiftPct.toFixed(1)),
      currentCpp: currentUrls > 0 ? Number((currentClicks / currentUrls).toFixed(2)) : 0,
      projectedCpp: projectedUrls > 0 ? Number((projectedClicks / projectedUrls).toFixed(2)) : 0,
      resilienceScore: resilienceScore,
      projectedScore: projectedScore,
      tier: tierForScore(resilienceScore),
      projectedTier: tierForScore(projectedScore),
      convertedFromComparison: convFromComp,
      convertedFromStatic: convFromStatic,
      totalConverted: totalConverted
    };
    result.recommendations = buildRecommendations(inp, result);
    return result;
  }

  function buildMarkdownBrief(raw, precomputed) {
    var res = precomputed || calculatePortfolioAudit(raw);
    var inp = res.inputs;
    return [
      '# AI-Search Content Portfolio Audit Brief',
      '',
      'Modelled against 29,258 indexed URLs and 11,719 verified 28-day search clicks across 12 live sites.',
      '',
      '## Current Mix vs 90-Day Shift',
      '- Current AI-Resilience Score: ' + res.resilienceScore + '/100 (' + res.tier + ')',
      '- Projected AI-Resilience Score: ' + res.projectedScore + '/100 (' + res.projectedTier + ')',
      '- Current URLs: ' + res.currentUrls + ' (' + inp.staticGuides + ' static guides, ' + inp.comparisonLists + ' comparisons, ' + inp.interactiveTools + ' interactive tools, ' + inp.entityPages + ' entity records, ' + inp.liveRadars + ' live radars)',
      '- Modelled 28-day clicks: ' + res.currentClicks + ' current -> ' + res.projectedClicks + ' projected (' + (res.clickLift >= 0 ? '+' : '') + res.clickLift + ' clicks, ' + (res.clickLiftPct >= 0 ? '+' : '') + res.clickLiftPct + '%)',
      '- Clicks per page: ' + res.currentCpp + ' current -> ' + res.projectedCpp + ' projected',
      '- Planned shift: convert ' + res.totalConverted + ' prose/list pages (' + res.convertedFromComparison + ' comparisons, ' + res.convertedFromStatic + ' guides) to interactive calculators and add ' + inp.addRadars + ' live radars',
      '',
      '## Priority Actions',
      '1. ' + res.recommendations[0],
      '2. ' + res.recommendations[1],
      '3. ' + res.recommendations[2],
      '',
      'Source benchmark: https://bryancollins.com'
    ].join('\n');
  }

  function copyText(text, done) {
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(done)['catch'](done);
      return;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    done();
  }

  function initDom() {
    if (typeof document === 'undefined' || !document.getElementById('auditor-app')) return;
    var fieldIds = ['staticGuides', 'comparisonLists', 'interactiveTools', 'entityPages', 'liveRadars', 'convertCount', 'addRadars'];
    var trackedAudit = false;
    var timer = null;
    var byId = function (id) { return document.getElementById(id); };
    var setText = function (id, v) { var el = byId(id); if (el) el.textContent = v; };

    function render(isUserAction) {
      var inp = {};
      fieldIds.forEach(function (id) { var el = byId(id); inp[id] = el ? el.value : 0; });
      var res = calculatePortfolioAudit(inp);
      setText('res-score', res.resilienceScore + '/100');
      setText('res-tier', res.tier);
      setText('res-proj-score', res.projectedScore + '/100 (' + res.projectedTier + ')');
      setText('res-cur-clicks', res.currentClicks.toLocaleString());
      setText('res-proj-clicks', res.projectedClicks.toLocaleString());
      setText('res-lift', (res.clickLift >= 0 ? '+' : '') + res.clickLift.toLocaleString() + ' clicks (' + (res.clickLiftPct >= 0 ? '+' : '') + res.clickLiftPct + '%)');
      setText('res-cpp', res.currentCpp + ' -> ' + res.projectedCpp + ' clicks/page');
      var bar = byId('res-meter-fill');
      if (bar) bar.style.width = res.resilienceScore + '%';
      var list = byId('res-recs');
      if (list) {
        list.innerHTML = '';
        res.recommendations.forEach(function (text) {
          var li = document.createElement('li');
          li.textContent = text;
          list.appendChild(li);
        });
      }
      if (isUserAction && !trackedAudit) {
        clearTimeout(timer);
        timer = setTimeout(function () {
          trackedAudit = true;
          if (typeof global.plausible === 'function') {
            global.plausible('Calculator Used', { props: { calculator: 'ai-search-portfolio-auditor', tier: res.tier } });
          }
        }, 800);
      }
      return res;
    }

    fieldIds.forEach(function (id) {
      var el = byId(id);
      if (el) {
        el.addEventListener('input', function () { render(true); });
        el.addEventListener('change', function () { render(true); });
      }
    });

    var statusEl = byId('brief-status');
    var trackExport = function (fmt, tier) {
      if (typeof global.plausible === 'function') {
        global.plausible('Benchmark Brief Exported', { props: { format: fmt, tier: tier } });
      }
    };

    if (byId('btn-copy-brief')) {
      byId('btn-copy-brief').addEventListener('click', function () {
        var res = render(false);
        copyText(buildMarkdownBrief(res.inputs, res), function () {
          if (statusEl) statusEl.textContent = 'Markdown brief copied to clipboard.';
          trackExport('copy', res.tier);
        });
      });
    }
    if (byId('btn-dl-brief')) {
      byId('btn-dl-brief').addEventListener('click', function () {
        var res = render(false);
        var blob = new Blob([buildMarkdownBrief(res.inputs, res)], { type: 'text/markdown;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'ai-search-portfolio-audit.md';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (statusEl) statusEl.textContent = 'Downloaded ai-search-portfolio-audit.md.';
        trackExport('download', res.tier);
      });
    }
    render(false);
  }

  var api = { BENCHMARKS: BENCHMARKS, calculatePortfolioAudit: calculatePortfolioAudit, buildMarkdownBrief: buildMarkdownBrief };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AiSearchAuditor = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDom);
    else initDom();
  }
})(typeof window !== 'undefined' ? window : globalThis);
