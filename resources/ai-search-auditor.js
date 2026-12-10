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
      { key: 'interactive', name: 'Interactive calculators & checkers', urls: 208, clicks28d: 1764, clicksPerPage: 8.48, top5Ctr: 3.06, top5CtrLabel: '3.06%', deltaNum: 12.3, deltaLabel: '+12.3%', tone: 'live', posture: 'Scale aggressively' },
      { key: 'entity', name: 'Official entity & register pages', urls: 22326, clicks28d: 5056, clicksPerPage: 0.23, top5Ctr: 2.77, top5CtrLabel: '2.77%', deltaNum: 30.4, deltaLabel: '+30.4%', tone: 'live', posture: 'Compound moat' },
      { key: 'radar', name: 'Live feeds & expiring radars', urls: 69, clicks28d: 233, clicksPerPage: 3.38, top5Ctr: 0.83, top5CtrLabel: '0.83%', deltaNum: 89.4, deltaLabel: '+89.4%', tone: 'warn', posture: 'Expand selectively' },
      { key: 'homepage', name: 'Homepages & main hubs', urls: 30, clicks28d: 290, clicksPerPage: 9.67, top5Ctr: 2.99, top5CtrLabel: '2.99%', deltaNum: 52.6, deltaLabel: '+52.6%', tone: 'warn', posture: 'Baseline' },
      { key: 'staticGuide', name: 'Static editorial guides', urls: 5514, clicks28d: 3725, clicksPerPage: 0.68, top5Ctr: 1.38, top5CtrLabel: '1.38%', deltaNum: 14, deltaLabel: 'Shrinking', tone: 'stop', posture: 'Stop standalone prose' },
      { key: 'comparison', name: 'Software comparisons & lists', urls: 1111, clicks28d: 651, clicksPerPage: 0.59, top5Ctr: 0.39, top5CtrLabel: '0.39%', deltaNum: 10.3, deltaLabel: '-10.3%', tone: 'stop', posture: 'Kill new listicles' }
    ]
  };

  var PRESETS = {
    'saas-blog': {
      label: 'B2B SaaS Blog',
      staticGuides: 300, comparisonLists: 45, interactiveTools: 3, entityPages: 0, liveRadars: 0, convertCount: 20, addRadars: 5
    },
    'review-hub': {
      label: 'Affiliate & Comparison Site',
      staticGuides: 120, comparisonLists: 180, interactiveTools: 2, entityPages: 0, liveRadars: 0, convertCount: 25, addRadars: 4
    },
    'editorial-media': {
      label: 'Editorial Media Hub',
      staticGuides: 600, comparisonLists: 50, interactiveTools: 8, entityPages: 100, liveRadars: 4, convertCount: 30, addRadars: 10
    },
    'tool-led': {
      label: 'Product-Led Tool Site',
      staticGuides: 40, comparisonLists: 5, interactiveTools: 25, entityPages: 500, liveRadars: 12, convertCount: 10, addRadars: 8
    }
  };

  var CHART_METRICS = {
    cpp: {
      title: 'Google Clicks per Indexed Page (28 Days)',
      max: 10,
      rows: BENCHMARKS.archetypes.map(function (a) {
        return { name: a.name, value: a.clicksPerPage, label: a.clicksPerPage.toFixed(2) + ' / pg', tone: a.tone };
      })
    },
    ctr: {
      title: 'Top-5 Ranking Search Click Rate',
      max: 3.5,
      rows: BENCHMARKS.archetypes.map(function (a) {
        return { name: a.name, value: a.top5Ctr, label: a.top5CtrLabel, tone: a.tone };
      })
    },
    delta: {
      title: '28-Day Search Click Momentum (Magnitude & Direction)',
      max: 95,
      rows: BENCHMARKS.archetypes.map(function (a) {
        return { name: a.name, value: a.deltaNum, label: a.deltaLabel, tone: a.tone };
      })
    }
  };

  function clampInt(val) {
    var n = Math.floor(Number(val));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function tierForScore(score) {
    if (score >= 80) return { label: 'AI-Resilient', cls: 'tier-resilient' };
    if (score >= 60) return { label: 'Balanced', cls: 'tier-balanced' };
    if (score >= 30) return { label: 'Exposed', cls: 'tier-exposed' };
    return { label: 'High Risk', cls: 'tier-risk' };
  }

  function buildRecommendations(inp, res) {
    var recs = [];
    if (inp.comparisonLists > 0) {
      recs.push('Freeze new comparison listicles (' + inp.comparisonLists + ' URLs average 0.59 clicks/page and 0.27% CTR under AI Overviews). Move vendor picks inside interactive calculator verdicts.');
    }
    if (inp.staticGuides > 0) {
      recs.push('Convert top-impression static guides (' + res.convertedFromStatic + ' targeted here) into multi-input calculators and keep statutory answers out of page titles.');
    }
    if (inp.liveRadars + inp.addRadars === 0 || inp.entityPages === 0) {
      recs.push('Pair interactive tools with live expiring-window radars (+89.4% format growth) or joined official register lookups, and embed email capture inside the verdict.');
    } else {
      recs.push('Mount an inline email-my-result bar inside every calculator verdict (up to 11.4% conversion vs 0% for detached footer forms) with structured schema and llms.txt.');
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
    var curExposedRaw = inp.staticGuides * cpp.staticGuide + inp.comparisonLists * cpp.comparison;
    var curResilientRaw = inp.interactiveTools * cpp.interactive + inp.entityPages * cpp.entity + inp.liveRadars * cpp.radar;
    var currentClicksRaw = curExposedRaw + curResilientRaw;
    var resilienceScore = currentClicksRaw > 0 ? Math.round((curResilientRaw / currentClicksRaw) * 100) : 0;

    var convFromComp = Math.min(inp.convertCount, inp.comparisonLists);
    var convFromStatic = Math.min(inp.convertCount - convFromComp, inp.staticGuides);
    var totalConverted = convFromComp + convFromStatic;
    var projStatic = inp.staticGuides - convFromStatic;
    var projComp = inp.comparisonLists - convFromComp;
    var projInteractive = inp.interactiveTools + totalConverted;
    var projRadar = inp.liveRadars + inp.addRadars;
    var projectedUrls = projStatic + projComp + projInteractive + inp.entityPages + projRadar;

    var projExposedRaw = projStatic * cpp.staticGuide + projComp * cpp.comparison;
    var projResilientRaw = projInteractive * cpp.interactive + inp.entityPages * cpp.entity + projRadar * cpp.radar;
    var projectedClicksRaw = projExposedRaw + projResilientRaw;
    var projectedScore = projectedClicksRaw > 0 ? Math.round((projResilientRaw / projectedClicksRaw) * 100) : 0;
    var clickLiftRaw = projectedClicksRaw - currentClicksRaw;
    var clickLiftPct = currentClicksRaw > 0 ? (clickLiftRaw / currentClicksRaw) * 100 : 0;

    var curTier = tierForScore(resilienceScore);
    var projTier = tierForScore(projectedScore);

    var result = {
      inputs: inp,
      currentUrls: currentUrls,
      projectedUrls: projectedUrls,
      currentClicks: Math.round(currentClicksRaw),
      projectedClicks: Math.round(projectedClicksRaw),
      currentExposedClicks: Math.round(curExposedRaw),
      currentResilientClicks: Math.round(curResilientRaw),
      projectedExposedClicks: Math.round(projExposedRaw),
      projectedResilientClicks: Math.round(projResilientRaw),
      maxConvertible: inp.staticGuides + inp.comparisonLists,
      clickLift: Math.round(clickLiftRaw),
      clickLiftPct: Number(clickLiftPct.toFixed(1)),
      currentCpp: currentUrls > 0 ? Number((currentClicksRaw / currentUrls).toFixed(2)) : 0,
      projectedCpp: projectedUrls > 0 ? Number((projectedClicksRaw / projectedUrls).toFixed(2)) : 0,
      resilienceScore: resilienceScore,
      projectedScore: projectedScore,
      tier: curTier.label,
      tierClass: curTier.cls,
      projectedTier: projTier.label,
      projectedTierClass: projTier.cls,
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
    var activePreset = 'saas-blog';
    var trackedAudit = false;
    var timer = null;
    var CIRCUMFERENCE = 2 * Math.PI * 46;
    var byId = function (id) { return document.getElementById(id); };
    var setText = function (id, v) { var el = byId(id); if (el) el.textContent = v; };

    function syncSlidersFromInputs() {
      var sg = clampInt((byId('staticGuides') || {}).value);
      var cl = clampInt((byId('comparisonLists') || {}).value);
      var convRange = byId('convertSlider');
      var convInput = byId('convertCount');
      var radarRange = byId('radarSlider');
      var radarInput = byId('addRadars');
      var maxConv = Math.max(1, Math.min(150, sg + cl));
      if (convRange && convInput) {
        convRange.max = String(maxConv);
        var cVal = clampInt(convInput.value);
        if (cVal > maxConv) { cVal = maxConv; convInput.value = String(cVal); }
        convRange.value = String(cVal);
        setText('pill-convert', cVal + ' pages');
      }
      if (radarRange && radarInput) {
        var rVal = clampInt(radarInput.value);
        radarRange.value = String(Math.min(50, rVal));
        setText('pill-radar', '+' + rVal + ' radars');
      }
    }

    function renderChart(metricKey) {
      var container = byId('viz-bars');
      var titleEl = byId('viz-title');
      var spec = CHART_METRICS[metricKey] || CHART_METRICS.cpp;
      if (titleEl) titleEl.textContent = spec.title;
      if (!container) return;
      container.innerHTML = '';
      spec.rows.forEach(function (row) {
        var wrap = document.createElement('div');
        wrap.className = 'viz-row';
        var lbl = document.createElement('div');
        lbl.className = 'viz-label';
        lbl.textContent = row.name;
        var track = document.createElement('div');
        track.className = 'viz-bar-track';
        var fill = document.createElement('div');
        fill.className = 'viz-bar-fill tone-' + row.tone;
        fill.style.width = Math.max(4, Math.min(100, (row.value / spec.max) * 100)) + '%';
        track.appendChild(fill);
        var val = document.createElement('div');
        val.className = 'viz-val';
        val.textContent = row.label;
        wrap.appendChild(lbl);
        wrap.appendChild(track);
        wrap.appendChild(val);
        container.appendChild(wrap);
      });
    }

    function render(isUserAction) {
      syncSlidersFromInputs();
      var inp = {};
      fieldIds.forEach(function (id) { var el = byId(id); inp[id] = el ? el.value : 0; });
      var res = calculatePortfolioAudit(inp);

      setText('res-score', String(res.resilienceScore));
      var tierEl = byId('res-tier');
      if (tierEl) {
        tierEl.textContent = res.tier;
        tierEl.className = 'tier-badge ' + res.tierClass;
      }
      var ringEl = byId('score-ring-fill');
      if (ringEl) {
        ringEl.style.strokeDasharray = CIRCUMFERENCE.toFixed(2);
        ringEl.style.strokeDashoffset = (CIRCUMFERENCE * (1 - res.resilienceScore / 100)).toFixed(2);
        ringEl.setAttribute('class', 'score-ring-fill ' + res.tierClass);
      }
      setText('res-proj-score', res.projectedScore + '/100 (' + res.projectedTier + ')');
      setText('res-cur-clicks', res.currentClicks.toLocaleString());
      setText('res-proj-clicks', res.projectedClicks.toLocaleString());
      setText('res-lift', (res.clickLift >= 0 ? '+' : '') + res.clickLift.toLocaleString() + ' (' + (res.clickLiftPct >= 0 ? '+' : '') + res.clickLiftPct + '%)');
      setText('res-cpp', res.currentCpp + ' -> ' + res.projectedCpp + ' / pg');

      var scaleMax = Math.max(1, res.currentClicks, res.projectedClicks);
      var setPct = function (id, val) {
        var el = byId(id);
        if (el) el.style.width = ((val / scaleMax) * 100).toFixed(1) + '%';
      };
      setPct('bar-cur-exposed', res.currentExposedClicks);
      setPct('bar-cur-resilient', res.currentResilientClicks);
      setPct('bar-proj-exposed', res.projectedExposedClicks);
      setPct('bar-proj-resilient', res.projectedResilientClicks);
      setText('lbl-cur-total', res.currentClicks.toLocaleString() + ' clicks');
      setText('lbl-proj-total', res.projectedClicks.toLocaleString() + ' clicks');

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
            global.plausible('Calculator Used', { props: { calculator: 'ai-search-portfolio-auditor', preset: activePreset, tier: res.tier } });
          }
        }, 800);
      }
      return res;
    }

    function applyPreset(key, isUserAction) {
      var p = PRESETS[key];
      if (!p) return;
      activePreset = key;
      fieldIds.forEach(function (id) {
        var el = byId(id);
        if (el && p[id] !== undefined) el.value = String(p[id]);
      });
      document.querySelectorAll('.preset-chip[data-preset]').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-preset') === key ? 'true' : 'false');
      });
      render(isUserAction);
    }

    document.querySelectorAll('.preset-chip[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyPreset(btn.getAttribute('data-preset'), true);
      });
    });

    var bindSlider = function (sliderId, inputId) {
      var s = byId(sliderId);
      var i = byId(inputId);
      if (s && i) {
        s.addEventListener('input', function () { i.value = s.value; activePreset = 'custom'; render(true); });
      }
    };
    bindSlider('convertSlider', 'convertCount');
    bindSlider('radarSlider', 'addRadars');

    fieldIds.forEach(function (id) {
      var el = byId(id);
      if (el) {
        var onEdit = function () {
          activePreset = 'custom';
          document.querySelectorAll('.preset-chip[data-preset]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
          render(true);
        };
        el.addEventListener('input', onEdit);
        el.addEventListener('change', onEdit);
      }
    });

    document.querySelectorAll('.viz-tab[data-metric]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var m = tab.getAttribute('data-metric');
        document.querySelectorAll('.viz-tab[data-metric]').forEach(function (t) {
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        renderChart(m);
      });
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
    if (byId('btn-print-brief')) {
      byId('btn-print-brief').addEventListener('click', function () {
        var res = render(false);
        trackExport('print', res.tier);
        if (typeof global.print === 'function') global.print();
      });
    }

    applyPreset('saas-blog', false);
    renderChart('cpp');
  }

  var api = {
    BENCHMARKS: BENCHMARKS,
    PRESETS: PRESETS,
    CHART_METRICS: CHART_METRICS,
    calculatePortfolioAudit: calculatePortfolioAudit,
    buildMarkdownBrief: buildMarkdownBrief
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.AiSearchAuditor = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDom);
    else initDom();
  }
})(typeof window !== 'undefined' ? window : globalThis);
