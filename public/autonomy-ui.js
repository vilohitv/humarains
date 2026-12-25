/**
 * autonomy-ui.js — "What your Agent can do on its own".
 *
 * One component, two homes:
 *   Settings > Agent permissions   (#auMount in dashboard.html and leads.html): the on/ask/off switches
 *   Onboarding step 3              (#auOnboard in onboarding.html): the same form, compact, with a Continue button
 *
 * Everything is read from and saved to /api/autonomy (src/routes/autonomy.js), which validates with the same code the
 * Agent's chat tools use. The page never decides what is allowed: the server returns what each action really runs as on
 * this plan ("effectiveMode") and why, and this file only shows it.
 */
(function () {
  'use strict';

  var esc = function (s) { return s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

  function csrf() {
    try { var m = document.cookie.split('; ').find(function (r) { return r.indexOf('bp_csrf=') === 0; }); return m ? decodeURIComponent(m.split('=')[1]) : ''; } catch (_) { return ''; }
  }
  function api(path, opts) {
    opts = opts || {};
    return fetch('/api/autonomy' + path, Object.assign({ credentials: 'include' }, opts, {
      headers: Object.assign({ 'Content-Type': 'application/json', 'x-csrf-token': csrf() }, opts.headers || {}),
    })).then(function (res) {
      if (res.status === 401) { window.location.replace('login.html'); return new Promise(function () {}); }
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.success === false) throw new Error((data && data.message) || 'Something went wrong. Please try again.');
        return data;
      });
    });
  }

  var MODE_LABEL = { off: 'Off', ask: 'Ask me first', auto: 'Automatic' };
  function mount(el, opts) {
    opts = opts || {};
    if (!el) return null;
    var S = null;               // the server's state
    var P = null;               // the policy being edited
    var calling = null;         // WhatsApp calling status from Meta: 'ENABLED' | 'DISABLED' | null
    var busy = false;
    el.classList.add('au');

    function say(text, bad) { var m = el.querySelector('.au-msg'); if (m) { m.textContent = text || ''; m.className = 'au-msg' + (bad ? ' err' : ''); } }

    function load() {
      return api('/').then(function (d) {
        S = d; P = JSON.parse(JSON.stringify(d.policy));
        if (S.channels.whatsapp) api('/whatsapp-calling').then(function (c) { calling = c.status; render(); }).catch(function () {});
        render();
      }).catch(function (e) { el.innerHTML = '<div class="au-empty">' + esc(e.message) + '</div>'; });
    }

    // ── Reading the form back into the policy ──────────────────
    function readForm() {
      var i = el.querySelector('[data-f="discount.percent"]');
      if (i) P.actions.discount.percent = i.value === '' ? 0 : Number(i.value);
    }

    // ── Rendering ──────────────────────────────────────────────
    function field(label, name, val, unit, bound) {
      return '<label>' + esc(label) + ' <input type="number" data-f="' + name + '" value="' + esc(val) + '"' + (bound ? ' min="' + bound[0] + '" max="' + bound[1] + '"' : '') + '> ' + (unit ? esc(unit) : '') + '</label>';
    }

    function detail(a) {
      var b = S.bounds, cfg = P.actions[a.key], cur = S.currency;
      if (a.key === 'discount') {
        var ceil = S.aiDiscountCeiling ? '<div class="au-note warn">AI discounts are capped at ' + S.aiDiscountCeiling + '%.</div>' : '';
        return '<div class="au-row">' + field('Discount', 'discount.percent', cfg.percent, '% off', b.percent) + '</div>' + ceil;
      }
      if (a.key === 'missed_call') {
        var h = '';
        if (!S.channels.whatsapp) h = '<div class="au-note warn">Connect WhatsApp for this to work.</div>';
        else if (calling === 'ENABLED') h = '<div class="au-note">WhatsApp calling is on. <button type="button" class="au-btn sm" data-act="calloff">Turn calling off</button></div>';
        else if (calling === 'DISABLED') h = '<div class="au-note warn">Needs WhatsApp calling turned on. <button type="button" class="au-btn sm" data-act="callon">Turn calling on</button></div>';
        return h;
      }
      return '';
    }

    function card(a) {
      var on = P.actions[a.key].mode;
      var seg = a.modes.map(function (m) { return '<button type="button" data-act="mode" data-key="' + a.key + '" data-mode="' + m + '" class="' + (on === m ? 'on' : '') + '" aria-pressed="' + (on === m) + '">' + MODE_LABEL[m] + '</button>'; }).join('');
      var body = on === 'off' ? '' : detail(a);
      return '<div class="au-card' + (on === 'off' ? ' off' : '') + '"><div class="au-head"><div class="au-title">' + esc(a.label) + '</div>' +
        '<div class="au-seg" role="group" aria-label="' + esc(a.label) + '">' + seg + '</div></div>' +
        (a.lock ? '<div class="au-lock">' + esc(a.lock) + '</div>' : '') +
        (body ? '<div class="au-body">' + body + '</div>' : '') + '</div>';
    }

    function render() {
      if (!S) return;
      var scroll = el.scrollTop;
      var html = S.actions.map(card).join('');
      html += '<div class="au-save"><button type="button" class="au-btn primary" data-act="save"' + (busy ? ' disabled' : '') + '>' + (opts.compact ? 'Continue' : 'Save') + '</button>' +
        (opts.compact ? '' : '<button type="button" class="au-btn" data-act="' + (P.paused ? 'resume' : 'pause') + '">' + (P.paused ? 'Resume' : 'Pause everything') + '</button>') +
        (P.paused ? '<span class="au-note warn">Paused. Nothing runs on its own.</span>' : '') +
        '<span class="au-msg"></span></div><ul class="au-notes" data-notes></ul>';
      el.innerHTML = html;
      el.scrollTop = scroll;
    }

    // ── Actions ────────────────────────────────────────────────
    function save() {
      readForm(); busy = true; say('Saving'); var btn = el.querySelector('[data-act="save"]'); if (btn) btn.disabled = true;
      return api('/', { method: 'PUT', body: JSON.stringify({ actions: P.actions, limits: P.limits }) }).then(function (d) {
        S = d; P = JSON.parse(JSON.stringify(d.policy)); busy = false; render();
        var ul = el.querySelector('[data-notes]');
        if (ul && d.notes && d.notes.length) ul.innerHTML = d.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
        say('Saved.');
        if (opts.onSaved) opts.onSaved(d);
        return d;
      }).catch(function (e) { busy = false; var b = el.querySelector('[data-act="save"]'); if (b) b.disabled = false; say(e.message, true); });
    }

    el.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-act]'); if (!t || !el.contains(t)) return;
      var act = t.getAttribute('data-act');
      if (act === 'mode') { readForm(); P.actions[t.getAttribute('data-key')].mode = t.getAttribute('data-mode'); render(); }
      else if (act === 'save') save();
      else if (act === 'pause' || act === 'resume') api('/' + act, { method: 'POST', body: '{}' }).then(function (d) { S = d; P = JSON.parse(JSON.stringify(d.policy)); render(); }).catch(function (e) { say(e.message, true); });
      else if (act === 'callon' || act === 'calloff') {
        var on = act === 'callon';
        if (on && !window.confirm('Turn on WhatsApp calling for your number?\n\nCustomers will see a call button in your WhatsApp chat. Humarains does not answer calls: someone who rings sees "Not answered" and then receives your text-back.')) return;
        api('/whatsapp-calling', { method: 'POST', body: JSON.stringify({ enabled: on }) }).then(function (d) { calling = d.status; render(); }).catch(function (e) { say(e.message, true); });
      }
    });

    load();
    return { save: save, reload: load };
  }

  window.HumAutonomy = { mount: mount };

  // Settings pages: mount where the section exists.
  document.addEventListener('DOMContentLoaded', function () {
    var el = document.getElementById('auMount');
    if (el) mount(el, { compact: false });
  });
})();
