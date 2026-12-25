/* agent-panel.js: the conversation under the "Ask Humarains anything" bar, on Home and every console page.
   It renders replies, forms, campaign previews and links, and carries out the page changes the Agent asks for.
   The thread is kept in sessionStorage so it survives moving from Home (dashboard.html) to console.html. */
window.HmAgentPanel = function (o) {
  'use strict';
  var box = o.box, form = o.form, input = o.input, api = o.api;
  var none = { ask: function () { return false; }, open: function () {}, close: function () {} };
  if (!box || !form || !input) return none;

  var KEY = 'hm_agent_v1', busy = false, thread = [];
  // The CSRF token changes at every sign-in, so another account in the same tab never sees this conversation.
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (saved && saved.who === o.csrf()) thread = saved.thread || [];
  } catch (_) {}
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ who: o.csrf(), thread: thread.slice(-30), open: !box.hidden })); } catch (_) {}
  }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function button(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }

  box.classList.add('hm-panel');
  box.removeAttribute('role'); box.removeAttribute('aria-live');
  box.textContent = '';
  var head = el('div', 'hm-head');
  head.appendChild(el('b', null, 'Humarains Agent'));
  head.appendChild(button('hm-link', 'Clear', function () { if (!busy) { thread = []; render(); save(); input.focus(); } }));
  head.appendChild(button('hm-link', 'Close', function () { close(); }));
  var log = el('div', 'hm-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
  box.appendChild(head); box.appendChild(log);

  function open() { if (thread.length) { box.hidden = false; scroll(); save(); } }
  function close() { if (!box.hidden) { box.hidden = true; save(); } }
  function scroll() { log.scrollTop = log.scrollHeight; }

  // ── Page changes ─────────────────────────────────────────────
  function currentView() {
    var v = document.querySelector('.lc-view.active');
    return v ? v.id.replace('view-', '') : 'home';
  }
  function go(page) {
    if (window.showView && document.getElementById('view-' + page)) { if (currentView() !== page) window.showView(page); return; }
    if (page === 'home') { if (!/dashboard\.html$/.test(location.pathname)) location.href = 'dashboard.html'; return; }
    save(); location.href = 'console.html?view=' + encodeURIComponent(page);
  }
  function goLead(id) {
    if (window.openLeadById && window.showView) { window.showView('leads'); window.openLeadById(id); return; }
    save(); location.href = 'console.html?lead=' + encodeURIComponent(id);
  }
  // After the Agent changes something, what is on screen behind the panel must show it.
  function refresh() {
    window.dispatchEvent(new CustomEvent('hm:asked'));
    if (!window.refreshFromServer) return;
    window.refreshFromServer().catch(function () {}).then(function () {
      var v = currentView();
      // Settings and the add-lead form may hold unsaved typing, so they are left alone.
      if (v !== 'settings' && v !== 'ingest' && v !== 'account' && window.showView) window.showView(v);
    });
  }

  // ── Rendering ────────────────────────────────────────────────
  function render() {
    log.textContent = '';
    thread.forEach(function (m) { log.appendChild(m.role === 'user' ? el('div', 'hm-you', m.text) : agentNode(m)); });
    if (!thread.length) box.hidden = true;
    scroll();
  }

  function agentNode(m) {
    var d = m.data, node = el('div', 'hm-agent');
    var text = el('div', 'hm-text'); o.renderText(text, d.reply || ''); node.appendChild(text);
    if (d.actions && d.actions.length) {
      var acts = el('ul', 'hm-done');
      d.actions.forEach(function (a) { acts.appendChild(el('li', null, a)); });
      node.appendChild(acts);
    }
    (d.leads || []).slice(0, 6).forEach(function (l) {
      var row = button('hm-lead', null, function () { goLead(l.id); });
      row.appendChild(el('b', null, l.name || 'Unknown'));
      row.appendChild(el('span', null, l.summary || l.service || l.contact || ''));
      node.appendChild(row);
    });
    var links = el('div', 'hm-row');
    (d.ui || []).forEach(function (u) {
      if (u.type === 'form' && u.form) node.appendChild(formCard(m, u.form));
      else if (u.type === 'confirm' && u.confirm) node.appendChild(confirmCard(m, u.confirm));
      else if (u.type === 'approvals') links.appendChild(button('hm-btn', 'Open Review', function () { go('humanreview'); }));
      else if (u.type === 'link') links.appendChild(button('hm-btn', u.label, function () { go(u.page); }));
      else if (u.type === 'lead-link') links.appendChild(button('hm-btn', u.label, function () { goLead(u.id); }));
    });
    if (links.childNodes.length) node.appendChild(links);
    return node;
  }

  function finish(m, key, text) { m.done = m.done || {}; m.done[key] = text; save(); render(); }

  // The details the Agent asked for (request_input).
  function formCard(m, f) {
    if (m.done && m.done[f.id]) return el('p', 'hm-note', m.done[f.id]);
    var card = el('form', 'hm-card'), fields = [];
    card.appendChild(el('h3', null, f.title));
    if (f.description) card.appendChild(el('p', 'hm-note', f.description));
    f.fields.forEach(function (fd) {
      var wrap = el('label', 'hm-field', fd.label), c;
      if (fd.type === 'textarea') { c = el('textarea'); c.rows = 3; }
      else if (fd.type === 'select') {
        c = el('select');
        [''].concat(fd.options || []).forEach(function (v) { var op = el('option', null, v || 'Choose'); op.value = v; c.appendChild(op); });
      } else { c = el('input'); c.type = fd.type; if (fd.type === 'number') c.step = 'any'; }
      c.required = !!fd.required; c.value = fd.default || '';
      if (fd.placeholder) c.placeholder = fd.placeholder;
      wrap.appendChild(c);
      if (fd.help) wrap.appendChild(el('small', null, fd.help));
      card.appendChild(wrap); fields.push({ fd: fd, c: c });
    });
    var row = el('div', 'hm-row'), go_ = el('button', 'hm-btn dark', f.submitLabel || 'Continue'); go_.type = 'submit';
    row.appendChild(go_);
    row.appendChild(button('hm-btn', 'Not now', function () { finish(m, f.id, 'Dismissed.'); }));
    card.appendChild(row);
    card.addEventListener('submit', function (e) {
      e.preventDefault();
      var lines = fields.filter(function (x) { return x.c.value.trim(); }).map(function (x) { return x.fd.label + ': ' + x.c.value.trim(); });
      if (ask('Details provided for "' + f.title + '":\n' + (lines.join('\n') || '(no details given)'), lines.join('\n') || f.title)) finish(m, f.id, 'Details sent.');
    });
    return card;
  }

  // A campaign the Agent prepared: nothing is sent until the owner presses Launch.
  function confirmCard(m, c) {
    if (m.done && m.done[c.workflowId]) return el('p', 'hm-note', m.done[c.workflowId]);
    var card = el('div', 'hm-card'), ta = null, note = el('p', 'hm-note');
    card.appendChild(el('h3', null, c.title));
    card.appendChild(el('p', 'hm-note', c.summary));
    if (c.message) {
      ta = el('textarea'); ta.value = c.message; ta.rows = 5; ta.maxLength = 4000; ta.readOnly = !c.editable;
      ta.setAttribute('aria-label', 'Message');
      ta.addEventListener('input', function () { c.message = ta.value; save(); });
      card.appendChild(ta);
    }
    var row = el('div', 'hm-row'), url = '/api/agent/campaigns/' + encodeURIComponent(c.workflowId);
    function post(kind, btn, then) {
      if (c.editable && ta && !ta.value.trim()) { note.textContent = 'The message cannot be empty.'; return; }
      btn.disabled = true; note.textContent = '';
      api(url + kind, { method: 'POST', body: JSON.stringify(c.editable && ta ? { message: ta.value.trim() } : {}) }).then(function (x) {
        if (!x.ok) throw new Error(x.d.message);
        then(x.d);
      }).catch(function (e) { note.textContent = e.message || 'That did not work. Try again.'; })
        .then(function () { btn.disabled = false; });
    }
    var launch = button('hm-btn dark', c.confirmLabel || 'Launch', function () {
      post('/launch', launch, function (d) { finish(m, c.workflowId, c.title + ' started for ' + d.recipients + (d.recipients === 1 ? ' lead.' : ' leads.')); refresh(); });
    });
    row.appendChild(launch);
    if (c.canTest) {
      var test = button('hm-btn', 'Send me a test', function () { post('/test', test, function (d) { note.textContent = 'Test sent to ' + d.sentTo + '.'; }); });
      row.appendChild(test);
    }
    card.appendChild(row); card.appendChild(note);
    return card;
  }

  // ── Sending ──────────────────────────────────────────────────
  function history() {
    return thread.map(function (m) { return { role: m.role, content: m.role === 'user' ? m.sent : (m.data.reply || '') }; })
      .filter(function (m) { return m.content; }).slice(-10);
  }

  function ask(q, shown) {
    if (!q || busy) { if (busy) open(); return false; }
    busy = true; form.classList.add('busy');
    var past = history();
    thread.push({ role: 'user', text: shown || q, sent: q });
    box.hidden = false; render(); save();
    var wait = el('div', 'hm-agent hm-wait', 'Working on it'); log.appendChild(wait); scroll();

    function answer(data) {
      thread.push({ role: 'assistant', data: data });
      render(); save();
    }
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 120000);
    api('/api/agent/chat', { method: 'POST', body: JSON.stringify({ message: q, history: past }), signal: ctl && ctl.signal }).then(function (x) {
      var d = x.d || {};
      if (!x.ok) { answer({ reply: d.message || 'Something went wrong. Try again in a moment.' }); return; }
      answer({ reply: d.reply, actions: d.actions, leads: d.leads, ui: d.ui });
      if ((d.actions && d.actions.length) || d.profileUpdated) refresh();
      // Move the screen once the reply is readable. A form or preview stays put: the owner has to act on it here.
      var ui = d.ui || [];
      if (ui.some(function (u) { return u.type === 'form' || u.type === 'confirm'; })) return;
      var moves = ui.filter(function (u) { return u.type === 'open' || u.type === 'lead'; });
      var move = moves[moves.length - 1];
      if (move) setTimeout(function () {
        if (window.innerWidth <= 900) close();
        if (move.type === 'lead') goLead(move.id); else go(move.page);
      }, 600);
    }).catch(function () {
      answer({ reply: 'I did not get an answer back. Check whether the change was made before asking again.' });
    }).then(function () { clearTimeout(timer); busy = false; form.classList.remove('busy'); });
    return true;
  }

  // Restore after a page load. A question left unanswered means the page changed while the Agent was working.
  if (thread.length) {
    if (thread[thread.length - 1].role === 'user') {
      thread.push({ role: 'assistant', data: { reply: 'The page changed before I could answer. Check whether the change was made before asking again.' } });
    }
    var wasOpen = false;
    try { wasOpen = !!JSON.parse(sessionStorage.getItem(KEY)).open; } catch (_) {}
    box.hidden = !(wasOpen && window.innerWidth > 900);
    render();
  }

  return { ask: ask, open: open, close: close };
};
