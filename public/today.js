/* today.js: the Humarains home. Runs on dashboard.html (the full console with every view is console.html) and reads the same session-cookie API as dashboard.html.
   GET  /api/users/setup-status, /api/agent/brief, /api/agent/approvals, /api/leads, /api/leads/performance,
        /api/leads/followups/pending, /api/leads/calendar/status, /api/leads/calendar/events
   POST /api/leads/consent-queue/:id/approve, /api/agent/chat */
(function () {
  'use strict';
  if (location.search.length > 1) return; // dashboard.html forwards query-string visits to console.html
  var $ = function (id) { return document.getElementById(id); };
  var S = { brief: {}, drafts: [], leads: [], perf: null, prev: null, jobs: [], cal: null, idx: 0, review: false };
  var DAY = 864e5;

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
  function get(url) { return api(url).then(function (x) { return x.ok ? x.d : null; }).catch(function () { return null; }); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clip(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : b); }
  function hhmm(d) { return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function leadName(l) { return l.customerName || l.fromName || l.fromEmail || l.fromPhone || 'Unknown'; }

  // ── 5x7 dot-matrix digits ──
  var F = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100', '-': '00000000000000011111000000000000000' };
  function digits(id, val) {
    var box = $(id), str = val == null ? '--' : String(Math.min(99, Math.max(0, val)));
    if (str.length < 2) str = '0' + str;
    box.textContent = ''; box.setAttribute('aria-label', val == null ? 'No data yet' : String(val));
    str.split('').forEach(function (c) {
      var g = el('div', 'dg');
      F[c].split('').forEach(function (b) { g.appendChild(el('i', b === '1' ? 'on' : '')); });
      box.appendChild(g);
    });
  }
  function meta(id, pill, text) { var m = $(id); m.textContent = ''; m.appendChild(el('span', 'pill', pill)); m.appendChild(el('span', '', text)); }

  // ── header, brief ──
  function renderHead() {
    var b = S.brief, h = new Date().getHours();
    $('greet').textContent = 'Good ' + (h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening') + (b.firstName ? ', ' + b.firstName : '');
    $('date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    $('me').textContent = (b.firstName || b.business || 'H').charAt(0).toUpperCase();
    $('briefMeta').textContent = (b.business ? b.business + ' · ' : '') + 'Updated ' + hhmm(new Date());
    $('bellDot').hidden = !(b.waiting > 0);
  }
  function renderBrief() {
    var since = Date.now() - DAY, L = S.leads;
    var fresh = L.filter(function (l) { return new Date(l.createdAt).getTime() >= since; });
    var answered = fresh.filter(function (l) { return l.sentAt || l.status === 'replied' || l.status === 'pending_followup' || l.status === 'closed'; }).length;
    var waiting = S.brief.waiting || 0, parts = [];
    if (!L.length) { $('briefText').textContent = S.brief.hasChannel ? 'No enquiries yet. Your Agent is watching your inbox and will answer the first one in seconds.' : 'Connect your email or WhatsApp and your Agent will start answering enquiries for you.'; return; }
    parts.push(fresh.length ? plural(fresh.length, 'new enquiry', 'new enquiries') + ' came in over the last 24 hours and ' + answered + ' ' + (answered === 1 ? 'was' : 'were') + ' answered.' : 'No new enquiries in the last 24 hours.');
    parts.push(waiting ? plural(waiting, 'conversation needs', 'conversations need') + ' you.' : 'Nothing is waiting on you.');
    $('briefText').textContent = parts.join(' ');
  }

  // ── stat cards ──
  function renderStats() {
    var p = S.perf; if (!p || !p.totalLeads) { digits('dgA', p ? 0 : null); digits('dgB', null); meta('metaA', 'No data', 'yet this week'); meta('metaB', 'No data', 'yet'); return; }
    digits('dgA', p.repliedCount);
    var prev = S.prev ? Math.max(0, (S.prev.repliedCount || 0) - p.repliedCount) : null, d = prev == null ? null : p.repliedCount - prev;
    meta('metaA', d == null ? 'This week' : d >= 0 ? 'On track' : 'Slower', d == null ? 'replied' : (d >= 0 ? '+' : '') + d + ' vs last week');
    var s = p.avgResponseSeconds;
    if (s == null) { digits('dgB', null); meta('metaB', 'No data', 'yet'); return; }
    var mins = s >= 100; digits('dgB', mins ? Math.round(s / 60) : s);
    meta('metaB', s <= 60 ? 'Fast' : s <= 600 ? 'Good' : 'Slow', mins ? 'minutes on average' : 'seconds on average');
  }

  // ── approvals ──
  function leadById(id) { return S.leads.find(function (l) { return String(l.id) === String(id); }); }
  function renderApprovals() {
    var box = $('apBody'), D = S.drafts, n = Math.max(S.brief.drafts || 0, D.length);
    $('apN').textContent = n; box.textContent = '';
    if (!D.length) { box.appendChild(el('div', 'empty', n ? 'Drafts are being prepared.' : 'No replies waiting. Your Agent sends routine replies on its own.')); return; }
    if (S.idx >= D.length) S.idx = 0;
    var d = D[S.idx], lead = leadById(d.id), cur = (S.brief.currencySymbol || '$');
    var ap = el('div', 'ap'), top = el('div', 'ap-top'), sq = el('div', 'sq'); sq.style.background = 'linear-gradient(135deg,#a58be8,#6d4fd6)'; sq.textContent = '✉';
    var t = el('div'); t.appendChild(el('b', '', 'Reply to ' + d.name));
    t.appendChild(el('span', 'sub', clip(d.subject || d.theirMessage, 44)));
    top.appendChild(sq); top.appendChild(t); ap.appendChild(top);
    var ins = el('div', 'insight'); ins.appendChild(el('span', '', '✦'));
    var q = lead && lead.quote, qv = q && (q.total != null ? q.total : q.amount != null ? q.amount : q.price);
    ins.appendChild(el('span', '', qv != null && !isNaN(qv) ? 'Quote ' + cur + qv + ' · drafted from your price list' : clip(d.theirMessage || 'Drafted from your business details', 60)));
    ap.appendChild(ins);
    var ta = null;
    if (S.review) { ta = el('textarea'); ta.value = d.body; ta.setAttribute('aria-label', 'Edit reply'); ap.appendChild(ta); }
    var btns = el('div', 'ap-btns'), ok = el('button', 'btn dark', 'Approve'), rv = el('button', 'btn', S.review ? 'Hide' : 'Review');
    ok.type = rv.type = 'button'; if (!d.canSend) { ok.disabled = true; ok.title = 'No email address on this lead. Reply from the Inbox.'; }
    rv.onclick = function () { S.review = !S.review; renderApprovals(); };
    ok.onclick = function () {
      ok.disabled = true; ok.textContent = 'Sending…';
      var body = ta && ta.value.trim() !== d.body.trim() ? { body: ta.value.trim() } : {};
      api('/api/leads/consent-queue/' + encodeURIComponent(d.id) + '/approve', { method: 'POST', body: JSON.stringify(body) }).then(function (x) {
        if (!x.ok) { ok.disabled = false; ok.textContent = 'Approve'; var e = el('div', 'err', (x.d && x.d.message) || 'Could not send this reply.'); e.setAttribute('role', 'alert'); ap.appendChild(e); return; }
        S.drafts = S.drafts.filter(function (z) { return z.id !== d.id; }); S.brief.waiting = Math.max(0, (S.brief.waiting || 1) - 1); S.brief.drafts = Math.max(0, (S.brief.drafts || 1) - 1); S.review = false;
        renderApprovals(); renderPriorities(); load();
      }).catch(function () { ok.disabled = false; ok.textContent = 'Approve'; });
    };
    btns.appendChild(ok); btns.appendChild(rv); ap.appendChild(btns); box.appendChild(ap);
    var more = el('div', 'more2'), left = D.length - 1;
    more.appendChild(el('span', '', left > 0 ? '+' + left + ' more · ' + clip(D.filter(function (z) { return z.id !== d.id; }).map(function (z) { return z.name; }).join(', '), 34) : 'That’s the last one'));
    if (left > 0) { var nx = el('button', '', 'Next →'); nx.type = 'button'; nx.setAttribute('aria-label', 'Show next reply'); nx.onclick = function () { S.idx = (S.idx + 1) % D.length; S.review = false; renderApprovals(); }; more.appendChild(nx); }
    box.appendChild(more);
  }

  // ── schedule ──
  function when(x) { var v = x && (x.dateTime || x.date || x); return v ? new Date(v) : null; }
  function renderSchedule() {
    var tl = $('tl'), next = $('next'); tl.textContent = ''; next.textContent = '';
    if (!S.cal || !S.cal.connected) {
      $('schedSub').textContent = 'Calendar not connected'; tl.style.height = 'auto';
      var e = el('div', 'empty'); e.appendChild(document.createTextNode('Connect Google Calendar and your booked jobs show up here. '));
      var a = el('a', '', 'Connect calendar'); a.href = 'console.html?view=integrations'; e.appendChild(a); tl.appendChild(e); next.hidden = true; return;
    }
    tl.style.height = ''; next.hidden = false;
    var now = new Date(), start = new Date(now); start.setHours(0, 0, 0, 0); var end = start.getTime() + DAY;
    var ev = (S.cal.events || []).map(function (e) { return { t: e.summary || e.title || 'Event', s: when(e.start), e: when(e.end) }; })
      .filter(function (e) { return e.s && e.s.getTime() >= start.getTime() && e.s.getTime() < end && e.s.getHours() + e.s.getMinutes() > 0 || (e.s && e.s.getTime() >= start.getTime() && e.s.getTime() < end && e.s.getHours() === 0 && e.s.getMinutes() === 0 && e.e && e.e - e.s < DAY); })
      .sort(function (a, b) { return a.s - b.s; });
    var done = ev.filter(function (e) { return (e.e || e.s) < now; }).length;
    $('schedSub').textContent = 'Today · ' + plural(ev.length, 'event', 'events') + ' · ' + done + ' done';
    var lo = 8, hi = 18; ev.forEach(function (e) { lo = Math.min(lo, Math.floor(e.s.getHours())); hi = Math.max(hi, Math.ceil((e.e || e.s).getHours() + ((e.e || e.s).getMinutes() ? 1 : 0))); }); hi = Math.min(24, hi); if (hi - lo < 4) hi = lo + 4;
    var pc = function (h) { return Math.max(0, Math.min(100, (h - lo) / (hi - lo) * 100)); }, fh = function (d) { return d.getHours() + d.getMinutes() / 60; };
    tl.appendChild(el('div', 'ax'));
    var step = hi - lo > 12 ? 4 : 2;
    for (var h = lo; h <= hi; h += step) { var lb = el('span', 'lab', (h % 12 || 12) + (h < 12 || h === 24 ? ' AM' : ' PM')); lb.style.left = pc(h) + '%'; tl.appendChild(lb); }
    var cls = ['p', 'g', 'y'];
    ev.forEach(function (e, i) { var l = pc(fh(e.s)), r = pc(e.e ? fh(e.e) : fh(e.s) + 1), d = el('div', 'ev ' + cls[i % 3]); d.style.left = l + '%'; d.style.width = Math.max(8, r - l) + '%'; d.title = e.t + ' · ' + hhmm(e.s); d.appendChild(el('b')); d.appendChild(el('span', 'et', e.t)); tl.appendChild(d); });
    var nowH = fh(now); if (nowH >= lo && nowH <= hi) { var nw = el('div', 'now'); nw.style.left = pc(nowH) + '%'; nw.appendChild(el('span', '', 'Now ' + hhmm(now))); tl.appendChild(nw); }
    var up = ev.filter(function (e) { return e.s > now; })[0];
    if (!up) { next.appendChild(el('div', 'sub', ev.length ? 'Nothing else booked today.' : 'Nothing booked today.')); return; }
    var mins = Math.round((up.s - now) / 6e4);
    next.appendChild(el('span', 't', hhmm(up.s)));
    var tx = el('div'); tx.appendChild(el('b', '', 'Next: ' + clip(up.t, 30))); tx.lastChild.style.fontWeight = 500;
    tx.appendChild(el('div', 'sub', 'In ' + (mins >= 60 ? Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min' : mins + ' min'))); next.appendChild(tx);
    var go = el('a', 'go', '→'); go.href = 'console.html?view=calendar'; go.style.marginLeft = 'auto'; go.style.textDecoration = 'none'; go.setAttribute('aria-label', 'Open calendar'); next.appendChild(go);
  }

  // ── priorities & team (derived from live counts) ──
  function counts() {
    var L = S.leads, today = new Date(); today.setHours(0, 0, 0, 0);
    return {
      fresh: L.filter(function (l) { return l.status === 'new' || l.status === 'processing'; }).length,
      review: S.brief.handed != null ? S.brief.handed : L.filter(function (l) { return l.needsHumanReview; }).length,
      drafts: Math.max(S.brief.drafts || 0, S.drafts.length),
      follow: S.jobs.filter(function (j) { return j.status === 'pending' || j.status === 'scheduled'; }).length || S.jobs.length,
      repliedToday: L.filter(function (l) { return l.sentAt && new Date(l.sentAt) >= today; }).length,
      booked: S.perf ? S.perf.bookedCount || 0 : 0
    };
  }
  function renderPriorities() {
    var c = counts(), box = $('prList'); box.textContent = '';
    var items = [];
    if (c.repliedToday) items.push({ done: true, t: 'Answer new enquiries', s: plural(c.repliedToday, 'reply', 'replies') + ' sent today', tag: 'Done', k: 't-done' });
    if (c.drafts) items.push({ t: 'Approve ' + plural(c.drafts, 'drafted reply', 'drafted replies'), s: 'Replies Agent · waiting on you', tag: 'Review', k: 't-rev', btn: 'Open', href: '#apBody', dark: true });
    if (c.review) items.push({ t: 'Take over ' + plural(c.review, 'conversation', 'conversations'), s: 'The Agent handed these to you', tag: 'Decision', k: 't-dec', btn: 'Decide', href: 'console.html?view=humanreview' });
    if (c.fresh) items.push({ t: 'Reply to ' + plural(c.fresh, 'new lead', 'new leads'), s: 'Replies Agent · in progress', tag: 'Working', k: 't-work', btn: 'Open', href: 'console.html?view=leads' });
    if (c.follow) items.push({ t: 'Follow-ups scheduled for ' + plural(c.follow, 'lead', 'leads'), s: 'Follow-up Agent · automatic', tag: 'Working', k: 't-work', btn: 'Open', href: 'console.html?view=workflows' });
    var dn = items.filter(function (i) { return i.done; }).length; items = items.slice(0, 4);
    $('prSub').textContent = items.length ? dn + ' of ' + items.length + ' done · picked from your queue' : 'All clear';
    if (!items.length) { box.appendChild(el('div', 'empty', S.leads.length ? 'Nothing needs you right now.' : 'Priorities appear here once your first enquiry arrives.')); return; }
    items.forEach(function (i) {
      var r = el('div', 'pr'), ck = el('span', 'ck' + (i.done ? ' d' : '')); ck.setAttribute('aria-hidden', 'true'); if (i.done) ck.textContent = '✓', ck.style.cssText = 'color:#fff;font-size:10px';
      var tx = el('div', 'tx' + (i.done ? ' done' : '')); tx.appendChild(el('b', '', i.t)); tx.appendChild(el('span', 'sub', i.s));
      r.appendChild(ck); r.appendChild(tx); r.appendChild(el('span', 'tag ' + i.k, i.tag));
      if (i.btn) { var a = el('a', 'sm' + (i.dark ? ' dark' : ''), i.btn); a.href = i.href; r.appendChild(a); }
      box.appendChild(r);
    });
  }
  function renderTeam() {
    var c = counts(), g = $('tmGrid'); g.textContent = '';
    var T = [
      { n: 'Enquiries', c: 'linear-gradient(135deg,#8fd18a,#4aa75a)', i: '✉', w: c.fresh > 0, s: c.fresh ? 'Answering ' + plural(c.fresh, 'lead', 'leads') : 'Watching your inbox', href: 'console.html?view=leads' },
      { n: 'Bookings', c: 'linear-gradient(135deg,#a58be8,#6d4fd6)', i: '▦', ap: c.drafts + c.review > 0, w: false, s: c.drafts + c.review ? 'Waiting on you' : plural(c.booked, 'job', 'jobs') + ' booked', href: 'console.html?view=calendar' },
      { n: 'Follow-ups', c: 'linear-gradient(135deg,#ffb27a,#ee7a31)', i: '↻', w: c.follow > 0, s: c.follow ? 'Nudging ' + plural(c.follow, 'lead', 'leads') : 'No follow-ups due', href: 'console.html?view=workflows' }
    ];
    var working = T.filter(function (t) { return t.w; }).length, needs = T.filter(function (t) { return t.ap; }).length;
    $('tmSub').textContent = working + ' of ' + T.length + ' working · ' + needs + (needs === 1 ? ' needs' : ' need') + ' you';
    T.forEach(function (t) {
      var a = el('a', 'tm'); a.href = t.href; var tp = el('div', 'tp'), sq = el('div', 'sq', t.i); sq.style.background = t.c;
      tp.appendChild(sq); tp.appendChild(el('span', 'tag ' + (t.ap ? 't-dec' : t.w ? 't-work' : 't-done'), t.ap ? 'Approval' : t.w ? 'Working' : 'Idle'));
      a.appendChild(tp); a.appendChild(el('b', '', t.n)); a.appendChild(el('span', '', t.s)); g.appendChild(a);
    });
  }
  function renderAll() { renderHead(); renderBrief(); renderStats(); renderApprovals(); renderSchedule(); renderPriorities(); renderTeam(); }

  // ── data ──
  var loading = false;
  function load() {
    if (loading) return Promise.resolve(); loading = true;
    var s0 = new Date(); s0.setHours(0, 0, 0, 0);
    return Promise.all([
      get('/api/agent/brief'), get('/api/agent/approvals'), get('/api/leads'), get('/api/leads/performance?range=7'), get('/api/leads/performance?range=14'),
      get('/api/leads/followups/pending'), get('/api/leads/calendar/status')
    ]).then(function (r) {
      S.brief = r[0] || S.brief; S.drafts = (r[1] && r[1].drafts) || []; S.leads = (r[2] && r[2].leads) || [];
      S.perf = r[3] && r[3].stats; S.prev = r[4] && r[4].stats; S.jobs = (r[5] && r[5].jobs) || []; S.cal = r[6] || { connected: false };
      if (S.cal.connected) return get('/api/leads/calendar/events?maxResults=50&timeMin=' + encodeURIComponent(s0.toISOString())).then(function (c) { S.cal.events = (c && c.events) || []; });
    }).catch(function () {}).then(function () { loading = false; renderAll(); });
  }

  // ── Agent bar: the bar itself lives in shell.js (shared with every page); Today adds its chips and refresh ──
  document.querySelectorAll('[data-q]').forEach(function (b) { b.addEventListener('click', function () { window.HmShell.ask(b.dataset.q); }); });
  $('talk').addEventListener('click', function () { window.HmShell.focus(); });
  window.addEventListener('hm:asked', load);

  // ── boot: same onboarding gate as dashboard.html, then load and keep fresh ──
  document.documentElement.style.visibility = 'hidden';
  var reveal = function () { document.documentElement.style.visibility = ''; }, fail = setTimeout(reveal, 4000);
  renderHead();
  get('/api/users/setup-status').then(function (st) {
    clearTimeout(fail);
    if (st && st.onboarding_required) { location.replace('onboarding.html'); return; }
    reveal(); return load();
  }).catch(reveal);
  setInterval(function () { if (!document.hidden) load(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
})();
