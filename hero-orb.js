/* hero-orb.js: keeps the hero's AI orb in step with the example conversation.
   showcase.js moves the conversation through four stages and marks the current stage button with .on.
   This watches those buttons, then updates the orb's mood and the two lines of text under it.
   Without JavaScript the orb simply shows its first state. */
(function () {
  'use strict';
  var root = document.getElementById('heroShow');
  var orb = document.getElementById('heroOrb');
  var title = document.getElementById('orbTitle');
  var sub = document.getElementById('orbSub');
  if (!root || !orb || !title || !sub) return;

  var stages = [].slice.call(root.querySelectorAll('.sc-stage'));
  var copy = [
    ['Reading the enquiry', 'Replies in 11 seconds'],
    ['Waiting for Alex', 'No reply for a day'],
    ['Following up', 'Written in your voice'],
    ['Job booked', 'Friday, 10:00 am']
  ];

  function sync() {
    var n = 0;
    stages.forEach(function (b, k) { if (b.classList.contains('on')) n = k; });
    orb.setAttribute('data-stage', n);
    title.textContent = copy[n][0];
    sub.textContent = copy[n][1];
  }

  if ('MutationObserver' in window) {
    var mo = new MutationObserver(sync);
    stages.forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ['class'] }); });
  }
  sync();

  /* The orb leans a little towards the pointer */
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var panel = orb.parentNode;
  if (!reduce && panel) {
    panel.addEventListener('pointermove', function (e) {
      var r = panel.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      orb.style.transform = 'translate(' + (x * 14).toFixed(1) + 'px,' + (y * 14).toFixed(1) + 'px)';
    });
    panel.addEventListener('pointerleave', function () { orb.style.transform = ''; });
  }
})();
