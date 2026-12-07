/* exploded-view.js: the agent pulled apart, driven by scroll.

   The section is tall and its inner stage is pinned (position: sticky). How far the section has scrolled sets a target
   between 0 (stacked) and 1 (pulled apart). Every frame the shown value eases toward that target, so the layers glide
   instead of following the scrollbar step by step, whatever the input device does.

   Each layer is a real 3D plate (CSS 3D transforms, no library). Labels are placed from the on-screen position of the
   plate's right-most corner, so the leader lines always leave the plate cleanly to the right.
   "Reduce motion": no pinning, the object is shown pulled apart and nothing animates. */
(function () {
  'use strict';
  var root = document.getElementById('inside');
  if (!root) return;
  var stage = document.getElementById('xvStage'), scene = document.getElementById('xvScene');
  var labelsEl = document.getElementById('xvLabels'), svg = document.getElementById('xvLinks');
  var title = root.querySelector('.xv-title');
  var layers = [].slice.call(scene.querySelectorAll('.xv-layer'));
  var labels = [].slice.call(labelsEl.children);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var N = layers.length, MID = (N - 1) / 2, NS = 'http://www.w3.org/2000/svg';

  var clamp = function (v, a, b) { return Math.min(Math.max(v, a), b); };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };   /* in-out cubic */

  /* Four corner markers on each labelled plate; the browser projects them for us */
  var corners = layers.slice(0, labels.length).map(function (layer) {
    return [[0, 0], [1, 0], [1, 1], [0, 1]].map(function (c) {
      var i = document.createElement('i');
      i.className = 'xv-anchor'; i.style.left = (c[0] * 100) + '%'; i.style.top = (c[1] * 100) + '%';
      layer.appendChild(i); return i;
    });
  });
  var ticks = labels.map(function () {
    var l = document.createElementNS(NS, 'line'), d = document.createElementNS(NS, 'circle');
    d.setAttribute('r', '3'); svg.appendChild(l); svg.appendChild(d); return { l: l, d: d };
  });

  var RX = 64;
  var G = { W: 0, H: 0, s: 1, gap: 112, cx1: 0, cy: 0, labelX: 0, lh: [] };

  function layout() {
    G.W = stage.clientWidth; G.H = stage.clientHeight;
    var mobile = G.W < 720;
    G.gap = mobile ? 150 : 112;
    var span = (N - 1) * G.gap * Math.sin(RX * Math.PI / 180) + 200;      /* tallest the object gets, in px at scale 1 */
    G.s = clamp(Math.min(G.H / (span + 96), G.W / (mobile ? 780 : 1000)), .45, 1.05);
    G.cx1 = G.W * (mobile ? .33 : .4);                                      /* resting place once pulled apart */
    G.cy = G.H * (mobile ? .46 : .42) - 8;
    G.lh = labels.map(function (li) { return li.offsetHeight; });
  }

  function place(e) {
    if (title) title.style.transform = 'translate3d(0,' + (-36 * e).toFixed(1) + 'px,0)';
    var rz = -22 - 12 * e, cx = G.W / 2 + (G.cx1 - G.W / 2) * e;           /* centred while stacked, makes room for labels */
    scene.style.transform = 'translate3d(' + cx + 'px,' + G.cy + 'px,0) scale(' + G.s + ') rotateX(' + RX + 'deg) rotateZ(' + rz + 'deg)';
    for (var k = 0; k < N; k++) layers[k].style.transform = 'translateZ(' + ((MID - k) * (5 + G.gap * e)).toFixed(2) + 'px)';
  }

  function rightmost(list) {
    var best = null;
    for (var j = 0; j < list.length; j++) {
      var r = list[j].getBoundingClientRect(), x = r.left + r.width / 2;
      if (!best || x > best.x) best = { x: x, y: r.top + r.height / 2 };
    }
    return best;
  }

  function render(e) {
    place(e);
    var sr = stage.getBoundingClientRect(), maxW = Math.max(120, G.W - G.labelX - 6);
    for (var i = 0; i < labels.length; i++) {
      var p = rightmost(corners[i]), ax = p.x - sr.left, ay = p.y - sr.top;
      var r = clamp((e - .5 - .07 * i) / .2, 0, 1), re = 1 - Math.pow(1 - r, 3);
      var li = labels[i];
      li.style.maxWidth = maxW + 'px';
      li.style.opacity = re.toFixed(3);
      li.style.transform = 'translate3d(' + (G.labelX - 16 * (1 - re)).toFixed(1) + 'px,' + (ay - (G.lh[i] || 44) / 2).toFixed(1) + 'px,0)';
      var x2 = ax + Math.max(0, G.labelX - 14 - ax) * re;
      ticks[i].l.setAttribute('x1', ax.toFixed(1)); ticks[i].l.setAttribute('y1', ay.toFixed(1));
      ticks[i].l.setAttribute('x2', x2.toFixed(1)); ticks[i].l.setAttribute('y2', ay.toFixed(1));
      ticks[i].d.setAttribute('cx', ax.toFixed(1)); ticks[i].d.setAttribute('cy', ay.toFixed(1));
      ticks[i].d.style.opacity = re.toFixed(3); ticks[i].l.style.opacity = re.toFixed(3);
    }
  }

  /* Fixed label column: just right of the widest the object gets (fully pulled apart) */
  function measure() {
    layout(); place(1);
    var sr = stage.getBoundingClientRect(), maxX = 0;
    for (var i = 0; i < corners.length; i++) maxX = Math.max(maxX, rightmost(corners[i]).x - sr.left);
    G.labelX = Math.min(maxX + (G.W < 720 ? 22 : 56), G.W - 120);
  }

  function target() {
    var r = root.getBoundingClientRect(), total = r.height - window.innerHeight;
    var p = total > 0 ? clamp(-r.top / total, 0, 1) : 1;
    return ease(clamp((p - .05) / .65, 0, 1));   /* hold stacked, pull apart, hold apart */
  }

  var cur = 0, goal = 0, raf = 0, last = 0, onScreen = true;
  function frame(now) {
    var dt = Math.min((now - last) / 16.667, 3) || 1; last = now;
    cur += (goal - cur) * (1 - Math.pow(1 - .085, dt));
    if (Math.abs(goal - cur) < .0004) cur = goal;
    render(cur);
    raf = cur !== goal ? requestAnimationFrame(frame) : 0;
  }
  function kick() { goal = target(); if (!raf && cur !== goal) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  if (reduce) {
    root.classList.add('xv-static');
    measure(); render(1);
    window.addEventListener('resize', function () { measure(); render(1); });
    return;
  }
  measure(); goal = cur = target(); render(cur);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { onScreen = en[0].isIntersecting; if (onScreen) kick(); }, { rootMargin: '200px 0px' }).observe(root);
  window.addEventListener('scroll', function () { if (onScreen) kick(); }, { passive: true });
  window.addEventListener('resize', function () { measure(); goal = target(); cur = goal; render(cur); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); render(cur); });
})();
