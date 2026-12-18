/* how-it-works.js: the interactive walkthrough in the "How it works" section (#how).

   - Five steps: a tab row with live progress lines, a copy column and a scene card.
   - Plays on its own while the section is on screen and the tab is visible, and pauses while a mouse is over it.
   - Any click on a tab, arrow, play button or control inside a scene stops the automatic play for good
     (the play button starts it again).
   - Keyboard: arrow keys, Home and End move between the tabs. Touch: swipe the scene.
   - Mouse only: a soft spotlight follows the pointer and the scene card tilts slightly.
   - "Reduce motion": no automatic play, no tilt, no animation.
   All the content is in index.html, so the page reads correctly without JavaScript. */
(function () {
  'use strict';
  var root = document.getElementById('how');
  if (!root) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || root).querySelectorAll(s)); };

  var tabs = $$('.hiw-tab'), panes = $$('.hiw-pane'), txts = $$('.hiw-txt');
  var tabRow = $('.hiw-tabs'), scene = $('.hiw-scene'), tilt = $('.hiw-tilt');
  var elCount = $('.hiw-count'), btnPrev = $('[data-hiw=prev]'), btnNext = $('[data-hiw=next]'), btnPlay = $('[data-hiw=play]');
  var N = tabs.length;
  if (!N || panes.length !== N) return;

  var DUR = 8500;            // time on each step while playing
  var CH = 2600;             // time on each channel in step 1
  var FLIP = 2800;           // step 3: when the demo customer replies
  var cur = 0, auto = !reduce, inView = false, hovering = false, stepT = 0, last = 0, raf = 0;
  var chanIdx = -1, flipped = false;

  /* ── Step 1: one list, three channels ─────────────────── */
  var VARIANTS = [
    { where: 'Email, just now',        from: 'Tom O.',     msg: 'Hi, my bathroom drain is blocked and the water is not going down. What would it cost to fix?' },
    { where: 'WhatsApp, just now',     from: 'Priya S.',   msg: 'Hi, our water heater has stopped working. Can someone look at it this week, and what would it cost?' },
    { where: 'Added by you, just now', from: 'Phone call', msg: 'Called the office about a leaking tap. Wants a price and the earliest time you can come.' }
  ];
  var chanBtns = $$('.hiw-chan'), listRows = $$('.hiw-list li');
  var elWhere = $('#hiwWhere'), elFrom = $('#hiwFrom'), elMsg = $('#hiwMsg'), elMsgBox = $('#hiwMsgBox');

  function usableChans() { return chanBtns.filter(function (b) { return b.offsetParent !== null; }); }   // WhatsApp may be switched off

  function showChan(btn, animate) {
    var k = +btn.getAttribute('data-k'), v = VARIANTS[k];
    chanBtns.forEach(function (b) {
      var on = b === btn;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on) b.style.removeProperty('--p');
    });
    listRows.forEach(function (r) { r.classList.toggle('hot', +r.getAttribute('data-k') === k); });
    elWhere.textContent = v.where; elFrom.textContent = v.from; elMsg.textContent = v.msg;
    if (animate && !reduce) { elMsgBox.classList.remove('swap'); void elMsgBox.offsetWidth; elMsgBox.classList.add('swap'); }
  }

  chanBtns.forEach(function (b) {
    b.addEventListener('click', function () { stopAuto(); showChan(b, true); });
  });

  /* ── Step 2: pick a time ──────────────────────────────── */
  var slots = $$('.hiw-slot'), pick = $('#hiwPick'), pickMsg = $('#hiwPickMsg');
  slots.forEach(function (s) {
    s.addEventListener('click', function () {
      stopAuto();
      slots.forEach(function (o) { o.setAttribute('aria-pressed', o === s ? 'true' : 'false'); });
      pickMsg.textContent = s.getAttribute('data-say') + ' works for me, thanks.';
      pick.classList.add('show');
    });
  });
  function resetSlots() {
    slots.forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
    pick.classList.remove('show');
  }

  /* ── Step 3: quiet or replies ─────────────────────────── */
  var tl = $('.hiw-tl'), segBtns = $$('.hiw-seg button');
  function setMode(m) {
    tl.setAttribute('data-mode', m);
    segBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === m ? 'true' : 'false'); });
  }
  segBtns.forEach(function (b) {
    b.addEventListener('click', function () { stopAuto(); setMode(b.getAttribute('data-m')); });
  });

  /* ── Step 4: approve a held reply ─────────────────────── */
  var handPane = $('[data-i="3"]'), sendBtn = $('#hiwSend');
  sendBtn.addEventListener('click', function () {
    stopAuto();
    handPane.setAttribute('data-state', 'sent');
    sendBtn.disabled = true; sendBtn.textContent = 'Sent';
  });
  function resetHand() {
    handPane.removeAttribute('data-state');
    sendBtn.disabled = false; sendBtn.textContent = 'Send my reply';
  }

  /* ── Step 5: numbers and a week of bars ───────────────── */
  var counters = $$('[data-count]'), days = $$('.hiw-d'), elRead = $('#hiwRead');
  var READ_DEFAULT = elRead ? elRead.textContent : '';
  var countRaf = 0;
  function countUp() {
    cancelAnimationFrame(countRaf);
    if (reduce) { counters.forEach(function (c) { c.textContent = c.getAttribute('data-count'); }); return; }
    var t0 = performance.now(), D = 1000;
    counters.forEach(function (c) { c.textContent = '0'; });
    (function step(now) {
      var p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
      counters.forEach(function (c) { c.textContent = Math.round(+c.getAttribute('data-count') * e); });
      if (p < 1) countRaf = requestAnimationFrame(step);
    })(t0);
  }
  function selectDay(d) {
    days.forEach(function (x) { x.classList.toggle('sel', x === d); });
    elRead.textContent = d.getAttribute('data-d') + ': ' + d.getAttribute('data-e') + ' enquiries, ' + d.getAttribute('data-b') + ' booked.';
  }
  days.forEach(function (d) {
    d.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') selectDay(d); });
    d.addEventListener('focus', function () { selectDay(d); });
    d.addEventListener('click', function () { stopAuto(); selectDay(d); });
  });
  $('.hiw-bars').addEventListener('pointerleave', function (e) {
    if (e.pointerType !== 'mouse') return;
    days.forEach(function (x) { x.classList.remove('sel'); });
    elRead.textContent = READ_DEFAULT;
  });

  /* ── Moving between steps ─────────────────────────────── */
  function go(n) {
    cur = (n + N) % N; stepT = 0; flipped = false; chanIdx = -1;
    tabs.forEach(function (t, k) {
      var on = k === cur;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      t.style.setProperty('--p', k < cur ? 1 : (on && !auto ? 1 : 0));
    });
    panes.forEach(function (p, k) { p.classList.toggle('on', k === cur); p.inert = k !== cur; });
    txts.forEach(function (t, k) { t.classList.toggle('on', k === cur); });
    if (elCount) elCount.textContent = ('0' + (cur + 1)).slice(-2) + ' / ' + ('0' + N).slice(-2);

    if (cur === 0) { var u = usableChans(); if (u.length) showChan(u[0], false); }
    if (cur === 1) resetSlots();
    if (cur === 2) setMode('quiet');
    if (cur === 3) resetHand();
    if (cur === 4) countUp();

    /* Keep the active tab in view when the tab row scrolls (phones) */
    if (tabRow && tabRow.scrollWidth > tabRow.clientWidth + 2) {
      var t = tabs[cur];
      tabRow.scrollTo({ left: t.offsetLeft - (tabRow.clientWidth - t.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  function setPlayUi() {
    root.classList.toggle('paused', !auto);
    if (btnPlay) btnPlay.setAttribute('aria-label', auto ? 'Pause the walkthrough' : 'Play the walkthrough');
  }
  function stopAuto() {
    if (!auto) return;
    auto = false; setPlayUi();
    tabs[cur].style.setProperty('--p', 1);
    chanBtns.forEach(function (b) { b.style.removeProperty('--p'); });
  }
  function startAuto() {
    auto = true; setPlayUi(); go(cur); loop();
  }

  /* One clock drives the step timer, the progress lines and the small demos inside the steps */
  function frame(now) {
    raf = 0;
    var dt = Math.min(now - last, 100); last = now;
    if (!auto || !inView || document.hidden) return;
    raf = requestAnimationFrame(frame);
    if (hovering) return;
    stepT += dt;
    tabs[cur].style.setProperty('--p', Math.min(1, stepT / DUR));

    if (cur === 0) {
      var u = usableChans();
      if (u.length) {
        var k = Math.floor(stepT / CH) % u.length;
        if (k !== chanIdx) { chanIdx = k; showChan(u[k], k !== 0 || stepT > CH); }
        u[k].style.setProperty('--p', Math.min(1, (stepT % CH) / CH));
      }
    }
    if (cur === 2 && !flipped && stepT > FLIP) { flipped = true; setMode('reply'); }
    if (stepT >= DUR) go(cur + 1);
  }
  function loop() { if (!raf && auto && inView) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /* ── Controls ─────────────────────────────────────────── */
  tabs.forEach(function (t, k) {
    t.addEventListener('click', function () { stopAuto(); if (k !== cur) go(k); else tabs[cur].style.setProperty('--p', 1); });
  });
  tabRow.addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, n = -1;
    if (d) n = (cur + d + N) % N; else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = N - 1;
    if (n < 0) return;
    e.preventDefault(); stopAuto(); go(n); tabs[n].focus();
  });
  if (btnPrev) btnPrev.addEventListener('click', function () { stopAuto(); go(cur - 1); });
  if (btnNext) btnNext.addEventListener('click', function () { stopAuto(); go(cur + 1); });
  if (btnPlay) {
    if (reduce) btnPlay.hidden = true;
    btnPlay.addEventListener('click', function () { if (auto) stopAuto(); else startAuto(); });
  }

  /* Swipe the scene on touch screens */
  var sx = 0, sy = 0;
  scene.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  scene.addEventListener('touchend', function (e) {
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) { stopAuto(); go(cur + (dx < 0 ? 1 : -1)); }
  }, { passive: true });

  /* Pause while a mouse is over the section (touch never pauses it) */
  root.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hovering = true; });
  root.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hovering = false; });

  /* ── Spotlight and tilt (mouse only) ──────────────────── */
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    var tx = 72, ty = 0, cx = 72, cy = 0, sraf = 0;
    function spot() {
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      root.style.setProperty('--mx', cx.toFixed(2) + '%'); root.style.setProperty('--my', cy.toFixed(2) + '%');
      sraf = (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05) ? requestAnimationFrame(spot) : 0;
    }
    root.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = root.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width * 100; ty = (e.clientY - r.top) / r.height * 100;
      if (!sraf) sraf = requestAnimationFrame(spot);
    });
    scene.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = scene.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--ry', (px * 6).toFixed(2) + 'deg');
      tilt.style.setProperty('--rx', (-py * 5).toFixed(2) + 'deg');
    });
    scene.addEventListener('pointerleave', function () { tilt.style.setProperty('--ry', '0deg'); tilt.style.setProperty('--rx', '0deg'); });
  }

  /* ── Start ────────────────────────────────────────────── */
  setPlayUi();
  go(0);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { inView = es[0].isIntersecting; if (inView) loop(); }, { threshold: 0.3 }).observe(root);
  } else { inView = true; loop(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) loop(); });
})();
