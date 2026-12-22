/**
 * Interactive AI Coding IDE & Stack Picker (R636)
 * Pure deterministic recommendation engine + browser UI wiring.
 * Zero paid AI calls, zero external dependencies.
 */
(function (root) {
  var TOOLS = {
    cursor: {
      id: 'cursor',
      name: 'Cursor',
      tagline: 'Best visual editor for AI-first coding with clear diffs',
      bestFor: 'Building and editing sites with side-by-side AI diffs',
      curve: 'Low to medium',
      cost: 'Free tier + monthly plan',
      control: 'Full local repo and Git',
      defaultTab: 'cursorrules',
      defaultFile: '.cursorrules'
    },
    vscode: {
      id: 'vscode',
      name: 'VS Code',
      tagline: 'Best lightweight setup with low lock-in and full control',
      bestFor: 'Maintaining existing sites with minimal editor overhead',
      curve: 'Low to medium',
      cost: 'Free editor + optional AI add-on',
      control: 'Full local repo and Git',
      defaultTab: 'cursorrules',
      defaultFile: '.cursorrules'
    },
    'claude-code': {
      id: 'claude-code',
      name: 'Claude Code',
      tagline: 'Best terminal agent for multi-file builds and repeatable workflows',
      bestFor: 'Multi-file refactors, automation, tests, and PR pipelines',
      curve: 'Medium',
      cost: 'Claude plan or usage-based',
      control: 'Full repo, shell, and Git',
      defaultTab: 'claudemd',
      defaultFile: 'CLAUDE.md'
    },
    lovable: {
      id: 'lovable',
      name: 'Lovable',
      tagline: 'Fastest way to go from plain English to a live web app',
      bestFor: 'No-code MVPs, landing pages, and hosted prototypes',
      curve: 'Very low',
      cost: 'Free tier + credit plans',
      control: 'Managed builder with GitHub sync',
      defaultTab: 'cursorrules',
      defaultFile: 'lovable-instructions.md'
    }
  };

  var TOOL_ORDER = ['cursor', 'vscode', 'claude-code', 'lovable'];

  var VALID_COMFORT = { 'no-code': true, 'ai-beginner': true, terminal: true };
  var VALID_GOAL = { 'ship-app': true, 'edit-site': true, automate: true };
  var VALID_CONTROL = { 'visual-builder': true, 'visual-editor': true, 'terminal-agent': true };

  function normalizeAnswers(input) {
    var a = input || {};
    return {
      comfort: VALID_COMFORT[a.comfort] ? a.comfort : 'ai-beginner',
      goal: VALID_GOAL[a.goal] ? a.goal : 'edit-site',
      control: VALID_CONTROL[a.control] ? a.control : 'visual-editor'
    };
  }

  function scoreTools(rawAnswers) {
    var a = normalizeAnswers(rawAnswers);
    var scores = { cursor: 0, vscode: 0, 'claude-code': 0, lovable: 0 };

    // 1. Coding comfort
    if (a.comfort === 'no-code') {
      scores.lovable += 5;
      scores.cursor += 2;
      scores.vscode += 0;
      scores['claude-code'] += 0;
    } else if (a.comfort === 'ai-beginner') {
      scores.cursor += 4;
      scores.vscode += 3;
      scores.lovable += 2;
      scores['claude-code'] += 1;
    } else {
      scores['claude-code'] += 4;
      scores.vscode += 3;
      scores.cursor += 3;
      scores.lovable += 0;
    }

    // 2. Primary project goal
    if (a.goal === 'ship-app') {
      scores.lovable += 3;
      scores.cursor += 3;
      scores['claude-code'] += 2;
      scores.vscode += 1;
    } else if (a.goal === 'edit-site') {
      scores.vscode += 4;
      scores.cursor += 3;
      scores['claude-code'] += 2;
      scores.lovable += 0;
    } else {
      scores['claude-code'] += 4;
      scores.cursor += 2;
      scores.vscode += 1;
      scores.lovable += 0;
    }

    // 3. Control and workflow preference
    if (a.control === 'visual-builder') {
      scores.lovable += 6;
      scores.cursor += 1;
      scores.vscode += 0;
      scores['claude-code'] += 0;
    } else if (a.control === 'visual-editor') {
      scores.cursor += 4;
      scores.vscode += 4;
      scores['claude-code'] += 1;
      scores.lovable += 0;
    } else {
      scores['claude-code'] += 6;
      scores.cursor += 2;
      scores.vscode += 2;
      scores.lovable += 0;
    }

    return scores;
  }

  function buildReason(primaryId, a) {
    if (primaryId === 'lovable') {
      return 'You want to ship a web app visually without fighting a terminal or local build setup. Lovable handles the UI preview and hosting fast, and you can sync to GitHub once the idea works.';
    }
    if (primaryId === 'claude-code') {
      return 'You want full repository control and multi-file automation from the terminal. Claude Code can read the repo, edit several files consistently, run self-tests, and keep changes on a clean branch.';
    }
    if (primaryId === 'vscode') {
      return 'You are maintaining an existing site and prefer a fast, free editor with minimal lock-in. VS Code keeps your files, extensions, and diffs familiar while letting you plug in AI only where it helps.';
    }
    return 'You want visual control over files and diffs while getting fast inline AI edits. Cursor gives beginners and solo builders the shortest path from prompt to working change without leaving the editor.';
  }

  function buildRunnerUpNote(runnerUpId) {
    if (runnerUpId === 'lovable') return 'Pick this if you want zero local setup and instant hosted previews.';
    if (runnerUpId === 'vscode') return 'Pick this if you want the lightest free editor with no new subscription.';
    if (runnerUpId === 'claude-code') return 'Switch here once edits span multiple files, scripts, and automated tests.';
    return 'Switch here if you want deeper inline AI edits across files inside a visual IDE.';
  }

  function buildCursorRules(rawAnswers, toolId) {
    var a = normalizeAnswers(rawAnswers);
    var comfortLine = a.comfort === 'no-code'
      ? 'Explain every step in plain English and avoid terminal jargon unless asked.'
      : a.comfort === 'ai-beginner'
        ? 'Explain why each edit is needed in 1 or 2 short sentences and give exact commands to copy.'
        : 'Keep explanations terse. Lead with the diff, test command, and any edge cases.';

    var goalBlock = a.goal === 'ship-app'
      ? '- Focus on shipping one working screen and one clear user action first.\n- Keep styling mobile responsive and accessible from the first pass.\n- Avoid adding auth, databases, or paid APIs until the core flow works.'
      : a.goal === 'edit-site'
        ? '- Match the existing layout, CSS variables, and naming conventions in this repo.\n- Edit source templates or generator scripts instead of hand-editing generated HTML.\n- Check internal links, meta tags, and mobile wrapping before finishing.'
        : '- Separate pure logic from DOM or network calls so every change is testable.\n- Keep functions small, deterministic, and dependency-free where possible.\n- Update or add a focused self-test covering normal and edge inputs.';

    var header = toolId === 'lovable'
      ? '# Lovable Project Instructions (and .cursorrules backup)'
      : '# .cursorrules (' + TOOLS[toolId].name + ' Starter)';

    return [
      header,
      '',
      '## Communication style',
      '- ' + comfortLine,
      '- Before editing, list the exact files you plan to touch in 3 bullets or fewer.',
      '',
      '## Project priorities',
      goalBlock,
      '',
      '## Safety and verification',
      '- Never overwrite user content, secrets, or unrelated files.',
      '- Do not add paid AI calls or new external services without asking.',
      '- Run the build or check command after editing and report the exact result.',
      '- Show a short plain-English summary of what changed and how to undo it.'
    ].join('\n');
  }

  function buildClaudeMd(rawAnswers, toolId) {
    var a = normalizeAnswers(rawAnswers);
    var goalLine = a.goal === 'ship-app'
      ? 'Ship a clean first version quickly with minimal moving parts.'
      : a.goal === 'edit-site'
        ? 'Maintain and improve an existing site safely without breaking live pages.'
        : 'Automate multi-file changes, checks, and repeatable repo workflows.';

    var verifyLine = a.comfort === 'no-code'
      ? 'Confirm the preview URL renders cleanly on desktop and mobile with zero console errors.'
      : 'Run the local build and self-test suite, then report pass or fail output verbatim.';

    return [
      '# CLAUDE.md (' + TOOLS[toolId].name + ' Companion)',
      '',
      '## Goal',
      '- ' + goalLine,
      '',
      '## Stack (edit to match your repo)',
      '- Framework: [Static HTML / Astro / Next.js / Python CLI]',
      '- Hosting: [Netlify / Cloudflare Pages / Vercel]',
      '- Checks: [build command] && [test command]',
      '',
      '## Working rules',
      '- Read existing files before editing and follow current repo conventions.',
      '- Work on a feature branch for multi-file changes; never force-push main.',
      '- Never add paid APIs, new dependencies, or external trackers without approval.',
      '- Keep diffs minimal and never commit secrets or local machine paths.',
      '',
      '## Done means',
      '- ' + verifyLine,
      '- Summarize what changed from a visitor point of view in plain English.'
    ].join('\n');
  }

  function recommendIde(rawAnswers) {
    var a = normalizeAnswers(rawAnswers);
    var scores = scoreTools(a);
    // Deterministic ranking with explicit tie-break order.
    var tieOrder = a.goal === 'edit-site'
      ? ['vscode', 'cursor', 'claude-code', 'lovable']
      : ['cursor', 'claude-code', 'vscode', 'lovable'];

    var ranked = tieOrder.slice().sort(function (x, y) {
      if (scores[y] !== scores[x]) return scores[y] - scores[x];
      return tieOrder.indexOf(x) - tieOrder.indexOf(y);
    });

    var primary = TOOLS[ranked[0]];
    var runnerUp = TOOLS[ranked[1]];

    return {
      id: primary.id,
      name: primary.name,
      tagline: primary.tagline,
      reason: buildReason(primary.id, a),
      runnerUp: {
        id: runnerUp.id,
        name: runnerUp.name,
        note: buildRunnerUpNote(runnerUp.id)
      },
      scores: scores,
      answers: a,
      defaultTab: primary.defaultTab,
      cursorRules: buildCursorRules(a, primary.id),
      claudeMd: buildClaudeMd(a, primary.id)
    };
  }

  var api = {
    TOOLS: TOOLS,
    TOOL_ORDER: TOOL_ORDER,
    recommendIde: recommendIde,
    buildCursorRules: buildCursorRules,
    buildClaudeMd: buildClaudeMd
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.aiIdePickerEngine = api;
  }

  // Browser DOM wiring
  if (typeof document === 'undefined' || !document.getElementById) return;

  var state = { comfort: null, goal: null, control: null, activeTab: 'cursorrules' };
  var COMPLETED_KEY = 'bc_ai_ide_picker_completed';
  var lastCompletedTracked = false;

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function answeredCount() {
    return (state.comfort ? 1 : 0) + (state.goal ? 1 : 0) + (state.control ? 1 : 0);
  }

  function trackCompletedOnce(rec) {
    if (lastCompletedTracked) return;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(COMPLETED_KEY) === '1') {
        lastCompletedTracked = true;
        return;
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(COMPLETED_KEY, '1');
      }
    } catch (e) {}
    lastCompletedTracked = true;
    if (typeof window !== 'undefined' && typeof window.bcTrack === 'function') {
      window.bcTrack('AI IDE Picker Completed', { recommended_ide: rec.id });
    }
  }

  function renderComparisonRows(recommendedId) {
    var tbody = document.getElementById('picker-compare-body');
    if (!tbody) return;
    tbody.innerHTML = '';
    for (var i = 0; i < TOOL_ORDER.length; i++) {
      var id = TOOL_ORDER[i];
      var t = TOOLS[id];
      var tr = document.createElement('tr');
      if (id === recommendedId) tr.className = 'is-recommended';
      var cells = [
        t.name + (id === recommendedId ? ' (Recommended)' : ''),
        t.bestFor,
        t.curve,
        t.cost,
        t.control
      ];
      for (var c = 0; c < cells.length; c++) {
        var td = document.createElement('td');
        td.textContent = cells[c];
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  }

  function getActiveCode(rec) {
    if (state.activeTab === 'claudemd') {
      return { filename: 'CLAUDE.md', text: rec.claudeMd };
    }
    var fname = rec.id === 'lovable' ? 'lovable-instructions.md' : '.cursorrules';
    return { filename: fname, text: rec.cursorRules };
  }

  function render() {
    var count = answeredCount();
    var complete = count === 3;
    var rec = recommendIde(state);

    var pill = document.getElementById('picker-progress-pill');
    if (pill) {
      pill.textContent = complete ? '3 of 3 answered: recommendation ready' : count + ' of 3 answered';
      pill.className = complete ? 'picker-progress-pill is-done' : 'picker-progress-pill';
    }

    var cards = document.querySelectorAll('[data-q-card]');
    for (var i = 0; i < cards.length; i++) {
      var qName = cards[i].getAttribute('data-q-card');
      if (state[qName]) cards[i].classList.add('is-answered');
      else cards[i].classList.remove('is-answered');
    }

    var buttons = document.querySelectorAll('.picker-option');
    for (var j = 0; j < buttons.length; j++) {
      var btn = buttons[j];
      var q = btn.getAttribute('data-q');
      var val = btn.getAttribute('data-val');
      btn.setAttribute('aria-pressed', state[q] === val ? 'true' : 'false');
    }

    setText('picker-badge', complete ? 'Your recommended setup' : 'Preview setup (pick all 3 to tailor)');
    setText('picker-result-title', rec.name + ': ' + rec.tagline);
    setText('picker-result-reason', rec.reason);
    setText('picker-runner-up-title', 'Runner-up: ' + rec.runnerUp.name);
    setText('picker-runner-up-note', rec.runnerUp.note);

    renderComparisonRows(rec.id);

    var tabs = document.querySelectorAll('.picker-tab');
    for (var k = 0; k < tabs.length; k++) {
      var t = tabs[k];
      t.setAttribute('aria-selected', t.getAttribute('data-tab') === state.activeTab ? 'true' : 'false');
    }

    var active = getActiveCode(rec);
    setText('picker-rules-preview', active.text);

    if (complete) {
      trackCompletedOnce(rec);
    }
  }

  function initDom() {
    if (!document.getElementById('picker-result-title')) return;

    var options = document.querySelectorAll('.picker-option');
    for (var i = 0; i < options.length; i++) {
      options[i].addEventListener('click', function () {
        var q = this.getAttribute('data-q');
        var val = this.getAttribute('data-val');
        state[q] = val;
        if (answeredCount() === 3) {
          var rec = recommendIde(state);
          state.activeTab = rec.defaultTab;
        }
        render();
      });
    }

    var tabs = document.querySelectorAll('.picker-tab');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].addEventListener('click', function () {
        state.activeTab = this.getAttribute('data-tab') || 'cursorrules';
        render();
      });
    }

    var resetBtn = document.getElementById('picker-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.comfort = null;
        state.goal = null;
        state.control = null;
        state.activeTab = 'cursorrules';
        setText('picker-copy-status', '');
        render();
      });
    }

    var copyBtn = document.getElementById('picker-copy-rules');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        var rec = recommendIde(state);
        var active = getActiveCode(rec);
        var done = function () {
          setText('picker-copy-status', 'Copied ' + active.filename + ' to clipboard.');
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(active.text).then(done, function () {
            setText('picker-copy-status', 'Copy blocked by browser. Select the code block and copy manually.');
          });
        } else {
          setText('picker-copy-status', 'Select the code block and copy manually.');
        }
      });
    }

    var downloadBtn = document.getElementById('picker-download-rules');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', function () {
        var rec = recommendIde(state);
        var active = getActiveCode(rec);
        var blob = new Blob([active.text + '\n'], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = active.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setText('picker-copy-status', 'Downloaded ' + active.filename + '.');
      });
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDom);
  } else {
    initDom();
  }
})(typeof window !== 'undefined' ? window : globalThis);
