/* shell.js: the parts of the Humarains shell that every page shares: the date line, the "Ask Humarains anything" bar
   (POST /api/agent/chat), the keyboard shortcut and the notification bell. Today (dashboard.html) and every other
   page (console.html) load this, so the header behaves the same everywhere.
   Pages that want to react to a finished question listen for the "hm:asked" event on window. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var inp = $('askIn'), ans = $('answer'), form = $('askForm'), hist = [];

  function csrf() {
    var m = document.cookie.split('; ').find(function (r) { return r.indexOf('bp_csrf=') === 0; });
    return m ? decodeURIComponent(m.split('=')[1]) : '';
  }
  function api(url, opts) {
    opts = opts || {};
    return fetch(url, Object.assign({ credentials: 'include' }, opts, {
      headers: Object.assign({ 'Content-Type': 'application/json', 'x-csrf-token': csrf() }, opts.headers || {})
    })).then(function (r) {
      if (r.status === 401) { location.href = '/login.html'; throw new Error('auth'); }
      return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok && !(d && d.success === false), status: r.status, d: d || {} }; });
    });
  }

  var dateEl = $('date');
  if (dateEl && !dateEl.textContent) dateEl.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  // Agent replies come back with **bold** markers; show them as real bold without ever using innerHTML.
  function renderText(node, text) {
    node.textContent = '';
    String(text).split(/\*\*([^*\n][^*]*?)\*\*/g).forEach(function (part, i) {
      if (!part) return;
      if (i % 2) { var b = document.createElement('strong'); b.textContent = part; node.appendChild(b); }
      else node.appendChild(document.createTextNode(part));
    });
  }
  window.HmRenderText = renderText;

  // The conversation itself (replies, forms, previews, page changes) lives in agent-panel.js.
  var panel = window.HmAgentPanel({ api: api, csrf: csrf, renderText: renderText, box: ans, form: form, input: inp });
  var ask = panel.ask;

  if (form && inp) {
    var kbd = $('kbd');
    if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = 'Ctrl K';
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key && e.key.toLowerCase() === 'k') { e.preventDefault(); inp.focus(); panel.open(); }
      if (e.key === 'Escape') panel.close();
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); var q = inp.value.trim(); if (q && ask(q)) inp.value = ''; });
    inp.addEventListener('focus', function () { panel.open(); });
    document.addEventListener('click', function (e) {
      // composedPath, not closest(): a button that replaced itself is no longer in the page when the click gets here
      var inside = e.composedPath().some(function (n) { return n.classList && (n.classList.contains('tools') || (n.hasAttribute && n.hasAttribute('data-q'))); });
      if (!inside && e.target.id !== 'talk') panel.close();
    });
  }

  // The bell shows a dot while replies or conversations are waiting for the owner (Today sets it from its own data).
  function bell() {
    var dot = $('bellDot'); if (!dot || !document.body.classList.contains('app')) return;
    api('/api/agent/brief').then(function (x) { if (x.ok) dot.hidden = !(x.d && x.d.waiting > 0); }).catch(function () {});
  }
  bell(); setInterval(function () { if (!document.hidden) bell(); }, 60000);

  // Links between pages (cards on Home, the bell, tabs) switch views in this page: no reload, no waiting.
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank' || !window.showView) return;
    var m = /^(?:\/|\.\/)?(?:console|dashboard)\.html(?:\?view=([a-z\-]+))?$/.exec(a.getAttribute('href') || '');
    if (!m) return;
    var v = m[1] || 'home';
    if (!document.getElementById('view-' + v)) return;
    e.preventDefault(); window.showView(v);
  });

  window.HmShell = { ask: ask, focus: function () { if (inp) inp.focus(); }, api: api };
})();
