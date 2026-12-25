/* showcase.js: the hero story panel on the landing page. (How it works lives in how-it-works.js.)

   1. Hero story (#heroShow): one conversation told in four stages (Asked, Went quiet, Followed up, Booked).
      The messages arrive one by one, then the next stage starts. The stage bar under the chat shows progress
      and can be clicked to jump to any stage.

   The full content is in index.html, so the page reads correctly without JavaScript.
   - Plays only while the section is on screen and the tab is visible, and pauses while the pointer is over it.
   - Any click on a stage or an accordion item stops the automatic play for good.
   - "Reduce motion": no automatic play and no animation; the visitor moves through it themselves. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function watch(el, cb) {
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { cb(es[0].isIntersecting); }, { threshold: 0.35 }).observe(el);
    else cb(true);
  }

  /* ── 1. Hero story ───────────────────────────────────────── */
  (function () {
    var root = document.getElementById('heroShow');
    if (!root) return;
    var chat = root.querySelector('.sc-chat');
    var items = [].slice.call(chat.querySelectorAll('.sc-item'));
    var stages = [].slice.call(root.querySelectorAll('.sc-stage'));
    var N = stages.length;
    var STEP = 1300, HOLD = 2600;               // ms between messages; ms to linger before the next stage
    var cur = 0, timers = [], auto = !reduce, visible = false, hover = false, started = false;

    function clear() { timers.forEach(clearTimeout); timers = []; }
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

    /* Keep the chat the same height in every stage, so nothing below it jumps */
    function lock() {
      chat.style.minHeight = '';
      chat.classList.add('measure');
      var h = chat.offsetHeight;
      chat.classList.remove('measure');
      if (h) chat.style.minHeight = h + 'px';
    }

    function paint(n, play) {
      cur = n;
      stages.forEach(function (b, k) {
        b.classList.toggle('done', k < n);
        b.classList.toggle('on', k === n);
        if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      var mine = [];
      items.forEach(function (it) {
        var s = +it.getAttribute('data-s');
        it.classList.remove('pop');
        if (s < n) it.classList.add('on');
        else if (s === n) { if (play) it.classList.remove('on'); else it.classList.add('on'); mine.push(it); }
        else it.classList.remove('on');
      });
      if (!play) { root.classList.remove('sc-run'); return; }
      var total = 250 + (mine.length - 1) * STEP + HOLD;
      root.style.setProperty('--dur', total + 'ms');
      root.classList.remove('sc-run'); void root.offsetWidth; root.classList.add('sc-run');
      mine.forEach(function (it, k) {
        later(function () { it.classList.add('on', 'pop'); }, 250 + k * STEP);
      });
      later(next, total);
    }

    function next() {
      if (!auto) return;
      if (!visible || hover || document.hidden) { later(next, 500); return; }
      paint((cur + 1) % N, true);
    }

    function stop() { auto = false; clear(); root.classList.remove('sc-run'); }

    stages.forEach(function (b, k) {
      b.addEventListener('click', function () { stop(); paint(k, false); });
    });
    root.addEventListener('mouseenter', function () { hover = true; });
    root.addEventListener('mouseleave', function () { hover = false; });

    lock();
    if ('ResizeObserver' in window) new ResizeObserver(function () { lock(); }).observe(root); else window.addEventListener('resize', lock);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(lock);

    if (reduce) { paint(N - 1, false); return; }
    paint(0, false);
    watch(root, function (v) {
      visible = v;
      if (v && !started && auto) {
        // First view: the opening messages are already on screen, so just let them sit before moving on
        started = true; clear(); paint(0, false);
        var first = HOLD + 1200;
        root.style.setProperty('--dur', first + 'ms'); root.classList.add('sc-run');
        later(next, first);
      }
    });
  })();
})();
