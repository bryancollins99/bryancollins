(function (root) {
  'use strict';

  var PRESETS = {
    seed: {
      label: 'Seed SaaS',
      monthlyTickets: 3000,
      agents: 5,
      humanCostPerTicket: 8.0,
      avgHandleMins: 12,
      loadedHourlyRate: 40.0,
      deflectionPct: 45,
      assumedSharePct: 20,
      falseAssumedPct: 25,
      finMode: 'standalone',
      finRate: 0.99,
      intercomSeatRate: 85,
      zendeskSeatRate: 115,
      includeCopilot: true,
      copilotSeatRate: 50,
      zendeskIncludedPerSeat: 10,
      zendeskOverageRate: 1.5,
      hubspotTier: 'pro',
      hubspotCreditsPerRes: 100,
      hubspotOveragePer1k: 10
    },
    growth: {
      label: 'Growth SaaS',
      monthlyTickets: 12000,
      agents: 15,
      humanCostPerTicket: 7.5,
      avgHandleMins: 12,
      loadedHourlyRate: 37.5,
      deflectionPct: 50,
      assumedSharePct: 20,
      falseAssumedPct: 25,
      finMode: 'standalone',
      finRate: 0.99,
      intercomSeatRate: 85,
      zendeskSeatRate: 115,
      includeCopilot: true,
      copilotSeatRate: 50,
      zendeskIncludedPerSeat: 10,
      zendeskOverageRate: 1.5,
      hubspotTier: 'pro',
      hubspotCreditsPerRes: 100,
      hubspotOveragePer1k: 10
    },
    scale: {
      label: 'Scale-Up',
      monthlyTickets: 50000,
      agents: 45,
      humanCostPerTicket: 7.0,
      avgHandleMins: 10,
      loadedHourlyRate: 42.0,
      deflectionPct: 60,
      assumedSharePct: 25,
      falseAssumedPct: 25,
      finMode: 'bundled',
      finRate: 0.99,
      intercomSeatRate: 85,
      zendeskSeatRate: 115,
      includeCopilot: true,
      copilotSeatRate: 50,
      zendeskIncludedPerSeat: 10,
      zendeskOverageRate: 2.0,
      hubspotTier: 'enterprise',
      hubspotCreditsPerRes: 100,
      hubspotOveragePer1k: 10
    }
  };

  var HUBSPOT_TIERS = {
    pro: { label: 'Service Hub Professional', seatRate: 100, onboarding: 1500, credits: 3000 },
    enterprise: { label: 'Service Hub Enterprise', seatRate: 150, onboarding: 3500, credits: 5000 }
  };

  function num(val, fallback, minVal, maxVal) {
    var n = Number(val);
    if (!Number.isFinite(n)) n = fallback;
    if (typeof minVal === 'number' && n < minVal) n = minVal;
    if (typeof maxVal === 'number' && n > maxVal) n = maxVal;
    return n;
  }

  function normalizeInputs(raw) {
    var r = raw || {};
    var tierKey = r.hubspotTier === 'enterprise' ? 'enterprise' : 'pro';
    return {
      monthlyTickets: Math.round(num(r.monthlyTickets, 12000, 50, 1000000)),
      agents: Math.round(num(r.agents, 15, 1, 2000)),
      humanCostPerTicket: num(r.humanCostPerTicket, 7.5, 0.5, 500),
      avgHandleMins: num(r.avgHandleMins, 12, 1, 180),
      loadedHourlyRate: num(r.loadedHourlyRate, 37.5, 5, 500),
      deflectionPct: num(r.deflectionPct, 50, 0, 95),
      assumedSharePct: num(r.assumedSharePct, 20, 0, 80),
      falseAssumedPct: num(r.falseAssumedPct, 25, 0, 80),
      finMode: r.finMode === 'bundled' ? 'bundled' : 'standalone',
      finRate: num(r.finRate, 0.99, 0.05, 50),
      intercomSeatRate: num(r.intercomSeatRate, 85, 0, 500),
      zendeskSeatRate: num(r.zendeskSeatRate, 115, 0, 500),
      includeCopilot: r.includeCopilot !== false,
      copilotSeatRate: num(r.copilotSeatRate, 50, 0, 500),
      zendeskIncludedPerSeat: num(r.zendeskIncludedPerSeat, 10, 0, 500),
      zendeskOverageRate: num(r.zendeskOverageRate, 1.5, 0, 50),
      hubspotTier: tierKey,
      hubspotCreditsPerRes: num(r.hubspotCreditsPerRes, 100, 1, 2000),
      hubspotOveragePer1k: num(r.hubspotOveragePer1k, 10, 0, 500)
    };
  }

  function calculateModel(rawInputs) {
    var inp = normalizeInputs(rawInputs);
    var aiResolutions = Math.round(inp.monthlyTickets * (inp.deflectionPct / 100));
    var humanTicketsAfterAI = inp.monthlyTickets - aiResolutions;
    var humanOnlyMonthly = inp.monthlyTickets * inp.humanCostPerTicket;
    var remainingHumanMonthly = humanTicketsAfterAI * inp.humanCostPerTicket;

    // Intercom Fin
    var finFloorApplied = inp.finMode === 'standalone' && aiResolutions < 50;
    var finBilledResolutions = inp.finMode === 'standalone' ? Math.max(50, aiResolutions) : aiResolutions;
    var finAiFee = finBilledResolutions * inp.finRate;
    var finSeatFee = inp.finMode === 'bundled' ? inp.agents * inp.intercomSeatRate : 0;
    var finSoftwareMonthly = finAiFee + finSeatFee;
    var finTotalMonthly = finSoftwareMonthly + remainingHumanMonthly;

    var assumedLossFraction = (inp.assumedSharePct / 100) * (inp.falseAssumedPct / 100);
    var verifiedFraction = Math.max(0.1, 1 - assumedLossFraction);
    var effectivePerVerifiedRes = inp.finRate / verifiedFraction;
    var assumedCount = Math.round(finBilledResolutions * (inp.assumedSharePct / 100));
    var falseAssumedCount = Math.round(assumedCount * (inp.falseAssumedPct / 100));

    // Zendesk Suite + Copilot + Overage
    var zendeskSeatUnit = inp.zendeskSeatRate + (inp.includeCopilot ? inp.copilotSeatRate : 0);
    var zendeskSeatTax = inp.agents * zendeskSeatUnit;
    var zendeskIncludedPool = inp.agents * inp.zendeskIncludedPerSeat;
    var zendeskOverageRes = Math.max(0, aiResolutions - zendeskIncludedPool);
    var zendeskOverageFee = zendeskOverageRes * inp.zendeskOverageRate;
    var zendeskSoftwareMonthly = zendeskSeatTax + zendeskOverageFee;
    var zendeskTotalMonthly = zendeskSoftwareMonthly + remainingHumanMonthly;

    // HubSpot Service Hub
    var hsTier = HUBSPOT_TIERS[inp.hubspotTier] || HUBSPOT_TIERS.pro;
    var hubspotSeatFee = inp.agents * hsTier.seatRate;
    var hubspotOnboardingMonthly = hsTier.onboarding / 12;
    var hubspotCreditsNeeded = aiResolutions * inp.hubspotCreditsPerRes;
    var hubspotExtraCredits = Math.max(0, hubspotCreditsNeeded - hsTier.credits);
    var hubspotOverageFee = Math.ceil(hubspotExtraCredits / 1000) * inp.hubspotOveragePer1k;
    var hubspotSoftwareMonthly = hubspotSeatFee + hubspotOnboardingMonthly + hubspotOverageFee;
    var hubspotTotalMonthly = hubspotSoftwareMonthly + remainingHumanMonthly;

    var softwareSavingsMonthly = zendeskSoftwareMonthly - finSoftwareMonthly;
    var softwareSavingsAnnual = softwareSavingsMonthly * 12;
    var finVsHumanNetMonthly = humanOnlyMonthly - finTotalMonthly;

    var models = [
      { key: 'fin', name: inp.finMode === 'standalone' ? 'Intercom Fin (Standalone)' : 'Intercom Fin + Seats', monthly: finSoftwareMonthly },
      { key: 'zendesk', name: inp.includeCopilot ? 'Zendesk Suite + Copilot' : 'Zendesk Suite', monthly: zendeskSoftwareMonthly },
      { key: 'hubspot', name: 'HubSpot ' + hsTier.label, monthly: hubspotSoftwareMonthly }
    ];
    models.sort(function (a, b) { return a.monthly - b.monthly; });

    return {
      inputs: inp,
      aiResolutions: aiResolutions,
      humanTicketsAfterAI: humanTicketsAfterAI,
      humanOnlyMonthly: humanOnlyMonthly,
      remainingHumanMonthly: remainingHumanMonthly,
      fin: {
        mode: inp.finMode,
        floorApplied: finFloorApplied,
        billedResolutions: finBilledResolutions,
        aiFee: finAiFee,
        seatFee: finSeatFee,
        softwareMonthly: finSoftwareMonthly,
        totalMonthly: finTotalMonthly,
        effectivePerVerifiedRes: effectivePerVerifiedRes,
        assumedCount: assumedCount,
        falseAssumedCount: falseAssumedCount
      },
      zendesk: {
        seatTax: zendeskSeatTax,
        includedPool: zendeskIncludedPool,
        overageRes: zendeskOverageRes,
        overageFee: zendeskOverageFee,
        softwareMonthly: zendeskSoftwareMonthly,
        totalMonthly: zendeskTotalMonthly
      },
      hubspot: {
        tierLabel: hsTier.label,
        seatFee: hubspotSeatFee,
        onboardingMonthly: hubspotOnboardingMonthly,
        includedCredits: hsTier.credits,
        creditsNeeded: hubspotCreditsNeeded,
        extraCredits: hubspotExtraCredits,
        overageFee: hubspotOverageFee,
        softwareMonthly: hubspotSoftwareMonthly,
        totalMonthly: hubspotTotalMonthly
      },
      winner: models[0],
      runnerUp: models[1],
      softwareSavingsMonthly: softwareSavingsMonthly,
      softwareSavingsAnnual: softwareSavingsAnnual,
      finVsHumanNetMonthly: finVsHumanNetMonthly
    };
  }

  function computeBreakEvenCurve(rawInputs) {
    var base = normalizeInputs(rawInputs);
    var points = [];
    for (var pct = 20; pct <= 80; pct += 10) {
      var res = calculateModel(Object.assign({}, base, { deflectionPct: pct }));
      points.push({
        deflectionPct: pct,
        aiResolutions: res.aiResolutions,
        finSoftwareMonthly: res.fin.softwareMonthly,
        zendeskSoftwareMonthly: res.zendesk.softwareMonthly,
        hubspotSoftwareMonthly: res.hubspot.softwareMonthly
      });
    }
    // Find approximate crossover between Fin and Zendesk across 0..100%
    var crossoverPct = null;
    var prevDiff = null;
    for (var p = 0; p <= 100; p += 1) {
      var m = calculateModel(Object.assign({}, base, { deflectionPct: p }));
      var diff = m.fin.softwareMonthly - m.zendesk.softwareMonthly;
      if (prevDiff !== null && ((prevDiff <= 0 && diff >= 0) || (prevDiff >= 0 && diff <= 0))) {
        crossoverPct = p;
        break;
      }
      prevDiff = diff;
    }
    return { points: points, crossoverPct: crossoverPct };
  }

  function fmtMoney(n) {
    var abs = Math.abs(Math.round(n));
    var str = '$' + abs.toLocaleString('en-US');
    return n < 0 ? '-' + str : str;
  }

  function fmtMoneyCents(n) {
    return '$' + Number(n).toFixed(2);
  }

  function fmtInt(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function buildCfoSummaryText(res, curve) {
    var inp = res.inputs;
    var lines = [];
    if (res.softwareSavingsMonthly >= 0) {
      lines.push(
        'At ' + fmtInt(inp.monthlyTickets) + ' monthly tickets, ' + fmtInt(inp.agents) + ' agents, and ' +
        inp.deflectionPct + '% AI deflection (' + fmtInt(res.aiResolutions) + ' resolutions), ' +
        (inp.finMode === 'standalone' ? 'Intercom Fin Standalone' : 'Intercom Fin + Seats') +
        ' costs ' + fmtMoney(res.fin.softwareMonthly) + '/mo in AI and seat software versus ' +
        fmtMoney(res.zendesk.softwareMonthly) + '/mo on Zendesk Suite' +
        (inp.includeCopilot ? ' + Copilot' : '') + ' + overages, saving ' +
        fmtMoney(res.softwareSavingsMonthly) + '/mo (' + fmtMoney(res.softwareSavingsAnnual) + '/yr).'
      );
    } else {
      lines.push(
        'At ' + fmtInt(inp.monthlyTickets) + ' monthly tickets, ' + fmtInt(inp.agents) + ' agents, and ' +
        inp.deflectionPct + '% AI deflection (' + fmtInt(res.aiResolutions) + ' resolutions), Zendesk Suite' +
        (inp.includeCopilot ? ' + Copilot' : '') + ' + overages (' + fmtMoney(res.zendesk.softwareMonthly) +
        '/mo) undercuts ' + (inp.finMode === 'standalone' ? 'Intercom Fin Standalone' : 'Intercom Fin + Seats') +
        ' (' + fmtMoney(res.fin.softwareMonthly) + '/mo) by ' + fmtMoney(Math.abs(res.softwareSavingsMonthly)) +
        '/mo (' + fmtMoney(Math.abs(res.softwareSavingsAnnual)) + '/yr).'
      );
    }
    lines.push(
      'Including human handling on the remaining ' + fmtInt(res.humanTicketsAfterAI) + ' tickets (' +
      fmtMoney(res.remainingHumanMonthly) + '/mo), total support operating cost drops from ' +
      fmtMoney(res.humanOnlyMonthly) + '/mo to ' + fmtMoney(res.fin.totalMonthly) + '/mo with Fin.'
    );
    if (inp.assumedSharePct > 0) {
      lines.push(
        'Stress test: if ' + inp.assumedSharePct + '% of billed resolutions are assumed (customer went quiet) and ' +
        inp.falseAssumedPct + '% of those re-open or fail silently, your effective cost per verified resolution rises from ' +
        fmtMoneyCents(inp.finRate) + ' to ' + fmtMoneyCents(res.fin.effectivePerVerifiedRes) + '.'
      );
    }
    if (curve && curve.crossoverPct !== null) {
      lines.push('Fin and Zendesk software curves cross near ' + curve.crossoverPct + '% deflection for this seat-to-ticket ratio.');
    }
    return lines.join(' ');
  }

  function buildMarkdownBrief(res, curve) {
    var inp = res.inputs;
    return [
      '# AI Customer Support Pricing & Seat-Tax Brief',
      '',
      'Generated via https://bryancollins.com/ai-support-roi-calculator',
      '',
      '## Operating Inputs',
      '- Monthly support tickets: ' + fmtInt(inp.monthlyTickets),
      '- Support agents: ' + fmtInt(inp.agents),
      '- Human cost per ticket: ' + fmtMoneyCents(inp.humanCostPerTicket),
      '- Expected AI deflection rate: ' + inp.deflectionPct + '% (' + fmtInt(res.aiResolutions) + ' resolutions/mo)',
      '- Assumed-resolution share: ' + inp.assumedSharePct + '% (' + inp.falseAssumedPct + '% silent re-open penalty)',
      '',
      '## Monthly Software Cost Comparison',
      '- ' + (inp.finMode === 'standalone' ? 'Intercom Fin (Standalone)' : 'Intercom Fin + Seats') + ': ' + fmtMoney(res.fin.softwareMonthly) + '/mo (Total w/ human team: ' + fmtMoney(res.fin.totalMonthly) + '/mo)',
      '- Zendesk Suite' + (inp.includeCopilot ? ' + Copilot' : '') + ' + AR overage: ' + fmtMoney(res.zendesk.softwareMonthly) + '/mo (Total w/ human team: ' + fmtMoney(res.zendesk.totalMonthly) + '/mo)',
      '- HubSpot ' + res.hubspot.tierLabel + ': ' + fmtMoney(res.hubspot.softwareMonthly) + '/mo (Total w/ human team: ' + fmtMoney(res.hubspot.totalMonthly) + '/mo)',
      '- Human-only baseline: ' + fmtMoney(res.humanOnlyMonthly) + '/mo',
      '',
      '## Executive Summary',
      buildCfoSummaryText(res, curve),
      ''
    ].join('\n');
  }

  function renderBreakEvenSvg(svgEl, curve, currentDeflectionPct) {
    if (!svgEl || !curve || !curve.points.length) return;
    var pts = curve.points;
    var W = 640;
    var H = 260;
    var padL = 64;
    var padR = 20;
    var padT = 22;
    var padB = 38;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;

    var maxY = 100;
    pts.forEach(function (p) {
      maxY = Math.max(maxY, p.finSoftwareMonthly, p.zendeskSoftwareMonthly, p.hubspotSoftwareMonthly);
    });
    maxY = Math.ceil(maxY / 500) * 500 || 500;

    function xFor(pct) {
      return padL + ((pct - 20) / 60) * plotW;
    }
    function yFor(val) {
      return padT + plotH - (val / maxY) * plotH;
    }
    function polyline(key) {
      return pts.map(function (p) {
        return xFor(p.deflectionPct).toFixed(1) + ',' + yFor(p[key]).toFixed(1);
      }).join(' ');
    }

    var grid = '';
    for (var i = 0; i <= 4; i++) {
      var yVal = (maxY / 4) * i;
      var y = yFor(yVal).toFixed(1);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="currentColor" stroke-opacity="0.12" />';
      grid += '<text x="' + (padL - 8) + '" y="' + (Number(y) + 4) + '" text-anchor="end" font-size="11" fill="currentColor" fill-opacity="0.65">' + fmtMoney(yVal) + '</text>';
    }
    pts.forEach(function (p) {
      var x = xFor(p.deflectionPct).toFixed(1);
      grid += '<text x="' + x + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity="0.7">' + p.deflectionPct + '%</text>';
    });

    var clampedDef = Math.max(20, Math.min(80, currentDeflectionPct));
    var markerX = xFor(clampedDef).toFixed(1);
    var marker = '<line x1="' + markerX + '" y1="' + padT + '" x2="' + markerX + '" y2="' + (padT + plotH) + '" stroke="#d97706" stroke-width="1.5" stroke-dasharray="4 3" />';

    var finLine = '<polyline fill="none" stroke="#f59e0b" stroke-width="3" points="' + polyline('finSoftwareMonthly') + '" />';
    var zenLine = '<polyline fill="none" stroke="#2563eb" stroke-width="3" points="' + polyline('zendeskSoftwareMonthly') + '" />';
    var hsLine = '<polyline fill="none" stroke="#10b981" stroke-width="2.5" stroke-dasharray="6 4" points="' + polyline('hubspotSoftwareMonthly') + '" />';

    var dots = pts.map(function (p) {
      var cx = xFor(p.deflectionPct).toFixed(1);
      return '<circle cx="' + cx + '" cy="' + yFor(p.finSoftwareMonthly).toFixed(1) + '" r="3.5" fill="#f59e0b" />' +
             '<circle cx="' + cx + '" cy="' + yFor(p.zendeskSoftwareMonthly).toFixed(1) + '" r="3.5" fill="#2563eb" />';
    }).join('');

    svgEl.innerHTML = grid + marker + hsLine + zenLine + finLine + dots;
  }

  function initCalculator() {
    var doc = root.document;
    if (!doc) return;
    var form = doc.getElementById('support-roi-form');
    if (!form) return;

    var interacted = false;
    var trackTimer = null;

    function el(id) { return doc.getElementById(id); }

    function readInputs() {
      return {
        monthlyTickets: el('monthlyTickets').value,
        agents: el('agents').value,
        humanCostPerTicket: el('humanCostPerTicket').value,
        avgHandleMins: el('avgHandleMins').value,
        loadedHourlyRate: el('loadedHourlyRate').value,
        deflectionPct: el('deflectionPct').value,
        assumedSharePct: el('assumedSharePct').value,
        falseAssumedPct: el('falseAssumedPct').value,
        finMode: el('finMode').value,
        finRate: el('finRate').value,
        intercomSeatRate: el('intercomSeatRate').value,
        zendeskSeatRate: el('zendeskSeatRate').value,
        includeCopilot: el('includeCopilot').checked,
        copilotSeatRate: el('copilotSeatRate').value,
        zendeskIncludedPerSeat: el('zendeskIncludedPerSeat').value,
        zendeskOverageRate: el('zendeskOverageRate').value,
        hubspotTier: el('hubspotTier').value,
        hubspotCreditsPerRes: el('hubspotCreditsPerRes').value,
        hubspotOveragePer1k: el('hubspotOveragePer1k').value
      };
    }

    function applyPreset(key) {
      var p = PRESETS[key];
      if (!p) return;
      el('monthlyTickets').value = p.monthlyTickets;
      el('agents').value = p.agents;
      el('humanCostPerTicket').value = p.humanCostPerTicket.toFixed(2);
      el('avgHandleMins').value = p.avgHandleMins;
      el('loadedHourlyRate').value = p.loadedHourlyRate.toFixed(2);
      el('deflectionPct').value = p.deflectionPct;
      el('assumedSharePct').value = p.assumedSharePct;
      el('falseAssumedPct').value = p.falseAssumedPct;
      el('finMode').value = p.finMode;
      el('finRate').value = p.finRate.toFixed(2);
      el('intercomSeatRate').value = p.intercomSeatRate;
      el('zendeskSeatRate').value = p.zendeskSeatRate;
      el('includeCopilot').checked = p.includeCopilot;
      el('copilotSeatRate').value = p.copilotSeatRate;
      el('zendeskIncludedPerSeat').value = p.zendeskIncludedPerSeat;
      el('zendeskOverageRate').value = String(p.zendeskOverageRate);
      el('hubspotTier').value = p.hubspotTier;
      el('hubspotCreditsPerRes').value = p.hubspotCreditsPerRes;
      el('hubspotOveragePer1k').value = p.hubspotOveragePer1k;

      var btns = doc.querySelectorAll('[data-preset]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-preset') === key ? 'true' : 'false');
      }
      update();
    }

    function update() {
      var res = calculateModel(readInputs());
      var curve = computeBreakEvenCurve(res.inputs);

      el('deflectionValue').textContent = res.inputs.deflectionPct + '% (' + fmtInt(res.aiResolutions) + ' resolutions)';
      el('assumedValue').textContent = res.inputs.assumedSharePct + '% (' + fmtInt(res.fin.assumedCount) + ' billed)';
      el('intercomSeatWrap').hidden = res.inputs.finMode !== 'bundled';

      el('summaryWinner').textContent = res.winner.name;
      el('annualSoftwareDelta').textContent = (res.softwareSavingsAnnual >= 0 ? 'Save ' : 'Zendesk saves ') + fmtMoney(Math.abs(res.softwareSavingsAnnual)) + '/yr';
      el('netVsHumanMonthly').textContent = fmtMoney(res.finVsHumanNetMonthly) + '/mo';
      el('effectiveResCost').textContent = fmtMoneyCents(res.fin.effectivePerVerifiedRes);

      el('finSoftwareMonthly').textContent = fmtMoney(res.fin.softwareMonthly);
      el('finDetailLine').textContent = fmtInt(res.fin.billedResolutions) + ' billed x ' + fmtMoneyCents(res.inputs.finRate) +
        (res.fin.seatFee > 0 ? ' + ' + fmtMoney(res.fin.seatFee) + ' seats' : ' (standalone)') +
        (res.fin.floorApplied ? ' · 50-res minimum applied' : '');
      el('finTotalMonthly').textContent = 'Total w/ human agents: ' + fmtMoney(res.fin.totalMonthly) + '/mo';

      el('zendeskSoftwareMonthly').textContent = fmtMoney(res.zendesk.softwareMonthly);
      el('zendeskDetailLine').textContent = fmtMoney(res.zendesk.seatTax) + ' seats + ' +
        fmtInt(res.zendesk.overageRes) + ' overage res (' + fmtMoney(res.zendesk.overageFee) + ')';
      el('zendeskTotalMonthly').textContent = 'Total w/ human agents: ' + fmtMoney(res.zendesk.totalMonthly) + '/mo';

      el('hubspotSoftwareMonthly').textContent = fmtMoney(res.hubspot.softwareMonthly);
      el('hubspotDetailLine').textContent = fmtMoney(res.hubspot.seatFee) + ' seats + ' +
        fmtMoney(res.hubspot.onboardingMonthly) + ' onboarding/mo + ' + fmtMoney(res.hubspot.overageFee) + ' credits';
      el('hubspotTotalMonthly').textContent = 'Total w/ human agents: ' + fmtMoney(res.hubspot.totalMonthly) + '/mo';

      el('cfoSummaryText').textContent = buildCfoSummaryText(res, curve);
      el('assumedNote').textContent = 'Assuming ' + res.inputs.falseAssumedPct + '% of assumed-silent resolutions re-open or fail (' +
        fmtInt(res.fin.falseAssumedCount) + ' tickets/mo), true verified resolution cost is ' +
        fmtMoneyCents(res.fin.effectivePerVerifiedRes) + ' vs ' + fmtMoneyCents(res.inputs.finRate) + ' headline.';

      renderBreakEvenSvg(el('breakEvenSvg'), curve, res.inputs.deflectionPct);

      var rootCapture = el('calculator-capture-root');
      if (rootCapture) {
        rootCapture.dispatchEvent(new CustomEvent('calculator:updated', { detail: res }));
      }
      doc.dispatchEvent(new Event('calculator:recalculated'));

      if (interacted && typeof root.plausible === 'function') {
        clearTimeout(trackTimer);
        trackTimer = setTimeout(function () {
          root.plausible('Calculator Run', {
            props: { tool: 'ai-support-roi', mode: res.inputs.finMode }
          });
        }, 700);
      }
    }

    function syncHandleToTicketCost() {
      var mins = num(el('avgHandleMins').value, 12, 1, 180);
      var rate = num(el('loadedHourlyRate').value, 37.5, 5, 500);
      el('humanCostPerTicket').value = ((mins / 60) * rate).toFixed(2);
      interacted = true;
      update();
    }

    el('avgHandleMins').addEventListener('input', syncHandleToTicketCost);
    el('loadedHourlyRate').addEventListener('input', syncHandleToTicketCost);

    form.addEventListener('input', function (ev) {
      if (ev.target.id === 'avgHandleMins' || ev.target.id === 'loadedHourlyRate') return;
      interacted = true;
      update();
    });
    form.addEventListener('change', function () {
      interacted = true;
      update();
    });

    var presetBtns = doc.querySelectorAll('[data-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener('click', function () {
        interacted = true;
        applyPreset(this.getAttribute('data-preset'));
      });
    }

    el('copyBriefBtn').addEventListener('click', function () {
      var res = calculateModel(readInputs());
      var curve = computeBreakEvenCurve(res.inputs);
      var md = buildMarkdownBrief(res, curve);
      var btn = this;
      function done() {
        el('briefStatus').textContent = 'Copied CFO brief to clipboard.';
        btn.textContent = 'Copied brief';
        setTimeout(function () { btn.textContent = 'Copy Markdown CFO brief'; }, 2000);
        if (typeof root.plausible === 'function') {
          root.plausible('Brief Copied', { props: { tool: 'ai-support-roi' } });
        }
      }
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(md).then(done)['catch'](function () {});
      }
    });

    el('downloadBriefBtn').addEventListener('click', function () {
      var res = calculateModel(readInputs());
      var curve = computeBreakEvenCurve(res.inputs);
      var md = buildMarkdownBrief(res, curve);
      var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = 'ai-support-pricing-brief.md';
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      URL.revokeObjectURL(url);
      el('briefStatus').textContent = 'Downloaded ai-support-pricing-brief.md.';
      if (typeof root.plausible === 'function') {
        root.plausible('Brief Downloaded', { props: { tool: 'ai-support-roi' } });
      }
    });

    el('printBriefBtn').addEventListener('click', function () {
      root.print();
    });

    update();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      PRESETS: PRESETS,
      HUBSPOT_TIERS: HUBSPOT_TIERS,
      normalizeInputs: normalizeInputs,
      calculateModel: calculateModel,
      computeBreakEvenCurve: computeBreakEvenCurve,
      buildCfoSummaryText: buildCfoSummaryText,
      buildMarkdownBrief: buildMarkdownBrief
    };
  }

  if (typeof root.document !== 'undefined') {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', initCalculator);
    } else {
      initCalculator();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
