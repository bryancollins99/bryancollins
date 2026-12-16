(function (root) {
  'use strict';

  var VALID_TRACKS = ['all', 'pmm', 'devdocs', 'ai'];
  var TRACK_LABELS = {
    all: 'Showing all three role tracks.',
    pmm: 'Showing Product Marketing, Editorial & AI Search Moat.',
    devdocs: 'Showing Developer Docs, Payments & Regulated Data.',
    ai: 'Showing Applied AI Systems, MCP & Technical Education.'
  };

  function normalizeTrack(raw) {
    if (!raw || typeof raw !== 'string') return 'all';
    var cleaned = raw.trim().toLowerCase().replace(/^#?track-/, '');
    return VALID_TRACKS.indexOf(cleaned) !== -1 ? cleaned : 'all';
  }

  function resolveInitialTrack(search, hash) {
    if (search && typeof search === 'string') {
      try {
        var params = new URLSearchParams(search);
        var fromQuery = params.get('track');
        if (fromQuery) return normalizeTrack(fromQuery);
      } catch (e) {}
    }
    if (hash && typeof hash === 'string' && hash.indexOf('#track-') === 0) {
      return normalizeTrack(hash);
    }
    return 'all';
  }

  function buildTrackUrl(pathname, search, track) {
    var params;
    try {
      params = new URLSearchParams(search || '');
    } catch (e) {
      params = new URLSearchParams();
    }
    if (track === 'all') {
      params.delete('track');
    } else {
      params.set('track', track);
    }
    var qs = params.toString();
    return pathname + (qs ? '?' + qs : '');
  }

  function applyTrackSelection(doc, track) {
    var selected = normalizeTrack(track);
    var tabs = doc.querySelectorAll('[role="tab"][data-track]');
    var panels = doc.querySelectorAll('[data-track-panel]');

    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      var isActive = tab.getAttribute('data-track') === selected;
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
    for (var j = 0; j < panels.length; j++) {
      var panel = panels[j];
      var pid = panel.getAttribute('data-track-panel');
      var show = selected === 'all' || pid === selected;
      if (show) {
        panel.removeAttribute('hidden');
      } else {
        panel.setAttribute('hidden', '');
      }
    }

    var status = doc.getElementById('work-filter-status');
    if (status) {
      status.textContent = TRACK_LABELS[selected] || TRACK_LABELS.all;
    }
    return selected;
  }

  function trackPlausible(eventName, props) {
    if (typeof root.plausible === 'function') {
      root.plausible(eventName, { props: props });
    }
  }

  function initWorkHub() {
    var doc = root.document;
    if (!doc) return;
    var tablist = doc.querySelector('.work-tabs[role="tablist"]');
    if (!tablist) return;

    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"][data-track]'));
    var initial = resolveInitialTrack(root.location.search, root.location.hash);
    applyTrackSelection(doc, initial);

    function selectTrack(track, emitEvent) {
      var next = applyTrackSelection(doc, track);
      if (root.history && typeof root.history.replaceState === 'function') {
        var nextUrl = buildTrackUrl(root.location.pathname, root.location.search, next);
        root.history.replaceState(null, '', nextUrl);
      }
      if (emitEvent) {
        trackPlausible('Work Track Selected', { track: next });
      }
    }

    tablist.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[role="tab"][data-track]') : null;
      if (!btn) return;
      selectTrack(btn.getAttribute('data-track'), true);
    });

    tablist.addEventListener('keydown', function (ev) {
      var idx = tabs.indexOf(doc.activeElement);
      if (idx === -1) return;
      var targetIdx = -1;
      if (ev.key === 'ArrowRight') targetIdx = (idx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') targetIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') targetIdx = 0;
      else if (ev.key === 'End') targetIdx = tabs.length - 1;
      if (targetIdx === -1) return;
      ev.preventDefault();
      tabs[targetIdx].focus();
      selectTrack(tabs[targetIdx].getAttribute('data-track'), true);
    });

    doc.addEventListener('click', function (ev) {
      var link = ev.target && ev.target.closest ? ev.target.closest('[data-proof-link]') : null;
      if (!link) return;
      var href = link.getAttribute('href') || '';
      var dest = href;
      try {
        dest = new URL(href, root.location.href).hostname;
      } catch (e) {}
      trackPlausible('Work Proof Click', {
        track: link.getAttribute('data-proof-track') || '',
        card: link.getAttribute('data-proof-card') || '',
        destination: dest
      });
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      VALID_TRACKS: VALID_TRACKS,
      normalizeTrack: normalizeTrack,
      resolveInitialTrack: resolveInitialTrack,
      buildTrackUrl: buildTrackUrl,
      applyTrackSelection: applyTrackSelection
    };
  }

  if (typeof root.document !== 'undefined') {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', initWorkHub);
    } else {
      initWorkHub();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
