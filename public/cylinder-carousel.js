/* Cylinder carousel on the landing page.
   Cards sit around a vertical axis; the ring turns on drag, swipe, arrow buttons, arrow keys
   and slowly by itself. It stops when hovered, focused, dragged or off screen, and it does not
   autoplay for people who prefer reduced motion. */
(function () {
  var root = document.getElementById('cylinder');
  if (!root) return;
  var stage = root.querySelector('.cyl-stage');
  var ring = root.querySelector('.cyl-ring');
  var prev = root.querySelector('[data-cyl-prev]');
  var next = root.querySelector('[data-cyl-next]');
  var dotsBox = root.querySelector('.cyl-dots');
  var cards = [];
  var dots = [];
  var n = 0, step = 0, radius = 0;
  var rot = 0, target = 0;          // degrees; rot follows target while snapping
  var snapping = false, dragging = false, hovering = false, focused = false, visible = true;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lastT = 0, front = -1;
  var AUTO_MS = 4200, lastAdvance = 0;

  function mod360(a) { a = a % 360; return a < 0 ? a + 360 : a; }

  function build() {
    cards = Array.prototype.slice.call(ring.querySelectorAll('.cyl-card'));
    n = cards.length;
    step = 360 / n;
    dotsBox.innerHTML = '';
    dots = cards.map(function (card, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cyl-dot';
      b.setAttribute('aria-label', 'Show ' + (card.querySelector('h3') ? card.querySelector('h3').textContent : 'card ' + (i + 1)));
      b.addEventListener('click', function () { goTo(i); });
      dotsBox.appendChild(b);
      return b;
    });
    layout();
  }

  function layout() {
    if (!n) return;
    var cw = cards[0].offsetWidth || 288;
    radius = (cw / 2) / Math.tan(Math.PI / n) + (cw < 260 ? 40 : 150);
    cards.forEach(function (card, i) {
      card.style.transform = 'rotateY(' + (i * step) + 'deg) translateZ(' + radius + 'px)';
    });
    render();
  }

  function render() {
    ring.style.transform = 'translateZ(' + (-radius) + 'px) rotateY(' + rot + 'deg)';
    var best = 0, bestC = -2;
    for (var i = 0; i < n; i++) {
      var a = mod360(i * step + rot);          // 0 means facing the viewer
      var c = Math.cos(a * Math.PI / 180);
      if (c > bestC) { bestC = c; best = i; }
      // Fade the sides, keep the face cards crisp
      var o = c <= -0.05 ? 0 : Math.pow(Math.max(0, (c + 0.05) / 1.05), 1.1);
      cards[i].style.opacity = (0.28 + 0.72 * o).toFixed(3);
      cards[i].style.pointerEvents = c > 0.7 ? 'auto' : 'none';
    }
    if (best !== front) {
      front = best;
      cards.forEach(function (card, i) {
        if (i === best) { card.setAttribute('data-front', ''); card.removeAttribute('aria-hidden'); }
        else { card.removeAttribute('data-front'); card.setAttribute('aria-hidden', 'true'); }
      });
      dots.forEach(function (d, i) { d.setAttribute('aria-current', i === best ? 'true' : 'false'); });
    }
  }

  // Which card index faces the viewer for a given rotation (rot of -i*step shows card i)
  function goTo(i) {
    var want = -i * step;
    var delta = ((want - rot) % 360 + 540) % 360 - 180;   // shortest way round
    target = rot + delta;
    snapping = true;
  }
  function nudge(dir) {
    var base = Math.round(rot / step) * step;
    target = base + dir * step;
    snapping = true;
  }

  function frame(t) {
    var dt = Math.min(0.05, (t - (lastT || t)) / 1000);
    lastT = t;
    if (n) {
      if (snapping && !dragging) {
        var d = target - rot;
        if (reduce || Math.abs(d) < 0.05) { rot = target; snapping = false; }
        else { rot += d * Math.min(1, dt * 7); }
        render();
      } else if (!dragging && !reduce && !hovering && !focused && visible && !document.hidden) {
        // Advance one card at a time so the front card stays centred
        if (!lastAdvance) lastAdvance = t;
        if (t - lastAdvance > AUTO_MS) { lastAdvance = t; nudge(-1); }
      } else {
        lastAdvance = t;   // restart the wait after any interaction
      }
    }
    requestAnimationFrame(frame);
  }

  // Drag / swipe
  var startX = 0, startRot = 0, moved = 0, lastX = 0, lastMoveT = 0, vel = 0;
  stage.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true; snapping = false; moved = 0;
    startX = lastX = e.clientX; startRot = rot; vel = 0; lastMoveT = performance.now();
    stage.classList.add('drag');
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    rot = startRot + dx * 0.32;
    var now = performance.now();
    if (now > lastMoveT) vel = (e.clientX - lastX) / (now - lastMoveT);   // px per ms
    lastX = e.clientX; lastMoveT = now;
    render();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('drag');
    // A little throw, then settle on the nearest card
    var throwDeg = Math.max(-90, Math.min(90, vel * 0.32 * 140));
    target = Math.round((rot + throwDeg) / step) * step;
    snapping = true;
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('lostpointercapture', endDrag);

  // Hover / focus pause
  stage.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hovering = true; });
  stage.addEventListener('pointerleave', function (e) {
    if (e.pointerType !== 'mouse') return;
    hovering = false;
    if (!dragging && !snapping) { target = Math.round(rot / step) * step; snapping = true; }
  });
  root.addEventListener('focusin', function (e) {
    // Pause for keyboard focus only; a tapped or clicked button should not stop autoplay for good
    try { focused = e.target.matches(':focus-visible'); } catch (_) { focused = true; }
  });
  root.addEventListener('focusout', function () {
    focused = false;
    if (!dragging && !snapping) { target = Math.round(rot / step) * step; snapping = true; }
  });

  // Buttons and keys
  if (prev) prev.addEventListener('click', function () { nudge(1); });    // turn so the previous card comes round
  if (next) next.addEventListener('click', function () { nudge(-1); });
  stage.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); nudge(-1); }
  });

  // Only animate while on screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
    }, { threshold: 0.05 }).observe(root);
  }

  var rz;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(layout, 120); });

  // Same switch as the rest of the page: drop the WhatsApp card if the server has WhatsApp off
  fetch('/api/settings/public')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d && d.features && d.features.whatsapp === false) {
        var w = ring.querySelector('[data-cyl-whatsapp]');
        if (w) { w.parentNode.removeChild(w); front = -1; build(); }
      }
    })
    .catch(function () { /* fail open: keep every card */ });

  build();
  root.classList.add('cyl-on');
  layout();   // measure again now the 3D styles apply
  requestAnimationFrame(frame);
})();
