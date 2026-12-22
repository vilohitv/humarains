/* hero-orb.js: the free-floating AI orb in the landing page hero.

   1. Mood: showcase.js moves the example conversation through four stages and marks the current stage
      button with .on. This watches those buttons and eases the orb between moods: lively while it answers,
      calm while it waits, brightest (and a touch greener) once the job is booked. Two lines of text under
      the orb follow along.
   2. Look: a small WebGL shader draws a glass sphere filled with slowly flowing colour, a soft rim light, a
      highlight and an outer glow. It leans its light towards the pointer.
   - If WebGL is not available (or is lost later), the CSS orb in the markup is shown instead.
   - Draws only while the orb is on screen and the tab is visible.
   - "Reduce motion": one still frame, no animation. */
(function () {
  'use strict';
  var root = document.getElementById('heroShow');
  var orb = document.getElementById('heroOrb');
  var title = document.getElementById('orbTitle');
  var sub = document.getElementById('orbSub');
  if (!orb) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Mood per stage ─────────────────────────────────────── */
  var copy = [
    ['Reading the enquiry', 'Replies in 11 seconds'],
    ['Waiting for Alex', 'No reply for a day'],
    ['', ''],
    ['Job booked', 'Friday, 10:00 am']
  ];
  var mood = [
    { energy: 0.85, hue: 0 },
    { energy: 0.22, hue: 0 },
    { energy: 0.6, hue: 0 },
    { energy: 0.88, hue: 1 }
  ];
  var target = mood[0], cur = { energy: mood[0].energy, hue: 0 };
  var onChange = function () {};

  function sync() {
    var n = 0;
    if (root) [].slice.call(root.querySelectorAll('.sc-stage')).forEach(function (b, k) { if (b.classList.contains('on')) n = k; });
    orb.setAttribute('data-stage', n);
    if (title) title.textContent = copy[n][0];
    if (sub) sub.textContent = copy[n][1];
    target = mood[n];
    onChange();
  }
  if (root && 'MutationObserver' in window) {
    var mo = new MutationObserver(sync);
    [].slice.call(root.querySelectorAll('.sc-stage')).forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ['class'] }); });
  }

  /* ── WebGL orb ──────────────────────────────────────────── */
  var canvas = orb.querySelector('.orb-gl');
  var gl = null;
  if (canvas) {
    try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }) || canvas.getContext('experimental-webgl'); } catch (e) { gl = null; }
  }

  var VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}';
  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 v;',
    'uniform float t,energy,hue,px;',
    'uniform vec2 mouse;',
    'float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
    'float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);',
    ' return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),',
    '            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}',
    'float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}',
    'void main(){',
    ' vec2 p=v;float R=.72;float r=length(p)/R;',
    ' vec3 deep=vec3(.025,.04,.24),indigo=vec3(.16,.21,.70),violet=vec3(.52,.42,1.),teal=vec3(.07,.55,.62),cyan=vec3(.16,.86,.92),mint=vec3(.34,.94,.80);',
    ' cyan=mix(cyan,mint*.85,hue*.6);violet=mix(violet,vec3(.28,.78,.86),hue*.55);indigo=mix(indigo,vec3(.06,.26,.52),hue*.45);',
    ' float ang=atan(p.y,p.x);',
    ' float d=max(r-1.,0.);',
    ' float fade=1.-smoothstep(0.,.38,d);',
    ' float ga=(exp(-d*6.)*.55+exp(-d*2.2)*.16)*fade*(.35+.65*energy);',
    ' vec3 gc=mix(teal*1.3,violet,.5+.5*sin(ang*2.+t*.35));',
    ' vec3 outc=gc*ga;float outa=ga;',
    ' if(r<1.){',
    '  vec3 n=vec3(p/R,sqrt(max(0.,1.-r*r)));',
    '  vec3 L=normalize(vec3(-.45+mouse.x*.35,.62-mouse.y*.35,.72));',
    '  float tt=t*(.55+.6*energy);',
    '  vec3 q=n*.78;q.xy+=mouse*.12;',
    '  vec3 w=vec3(fbm(q+vec3(0.,0.,tt*.25)),fbm(q+vec3(5.2,1.3,-tt*.2)),fbm(q+vec3(2.7,8.1,tt*.15)));',
    '  float f=fbm(q*1.1+(w-.5)*1.8+vec3(0.,0.,tt*.14));',
    '  float rib=sin((f*3.4+w.x*2.2)*3.14159+tt*.5);',
    '  float band=smoothstep(-1.,.95,rib);',
    '  float band2=smoothstep(-.8,1.,sin((w.y*2.6+f*1.6)*3.14159-tt*.4));',
    '  vec3 col=mix(deep,indigo,smoothstep(.22,.78,f));',
    '  col=mix(col,teal,band*.62);',
    '  col=mix(col,violet,band2*.72*(1.-band*.35));',
    '  col=mix(col,cyan,pow(band,2.5)*.42*(1.-hue*.4));',
    '  col+=mint*pow(max(0.,rib),4.)*.10;',
    '  col+=teal*smoothstep(.95,0.,length(p/R-vec2(.05,-.28)))*.30;',
    '  float ndv=n.z;',
    '  col*=.7+.5*pow(ndv,.5);',
    '  float fres=pow(1.-ndv,2.7);',
    '  col+=mix(cyan,vec3(.85,.93,1.),.55)*fres*.7;',
    '  float bounce=smoothstep(.05,1.,-n.y)*(1.-ndv*.35);',
    '  col+=teal*bounce*.5;',
    '  vec3 hv=normalize(L+vec3(0.,0.,1.));',
    '  float nh=max(dot(n,hv),0.);',
    '  col+=vec3(1.)*pow(nh,110.)*.55+vec3(.7,.85,1.)*pow(nh,10.)*.12;',
    '  col+=smoothstep(.7,0.,length(p/R-vec2(-.34,.52)))*.13;',
    '  float lum=dot(col,vec3(.299,.587,.114));',
    '  col=mix(vec3(lum),col,.55+.6*energy);col*=.8+.2*energy;',
    '  col+=(hash(vec3(gl_FragCoord.xy,t*30.))-.5)/110.;',
    '  float aa=1.6*px/R;float a=1.-smoothstep(1.-aa,1.,r);',
    '  outc=col*a+outc*(1.-a);outa=a+outa*(1.-a);',
    ' }',
    ' gl_FragColor=vec4(outc,outa);',
    '}'
  ].join('\n');

  function build() {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return {
      t: gl.getUniformLocation(prog, 't'),
      energy: gl.getUniformLocation(prog, 'energy'),
      hue: gl.getUniformLocation(prog, 'hue'),
      px: gl.getUniformLocation(prog, 'px'),
      mouse: gl.getUniformLocation(prog, 'mouse')
    };
  }

  var U = null;
  if (gl) {
    try { U = build(); } catch (err) { gl = null; }
  }

  if (gl) {
    orb.classList.add('gl');
    var visible = true, raf = 0, last = 0, clock = 3.2;
    var mx = 0, my = 0, tx = 0, ty = 0, size = 0;

    var resize = function () {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = Math.max(2, Math.round(canvas.clientWidth * dpr));
      if (w !== size) { size = w; canvas.width = w; canvas.height = w; }
      gl.viewport(0, 0, w, w);
      gl.uniform1f(U.px, 2 / w);
    };

    var draw = function () {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(U.t, clock);
      gl.uniform1f(U.energy, cur.energy);
      gl.uniform1f(U.hue, cur.hue);
      gl.uniform2f(U.mouse, mx, my);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    var frame = function (now) {
      raf = 0;
      if (!visible || document.hidden) return;
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      clock += dt;
      var k = 1 - Math.pow(0.04, dt);           // frame-rate independent easing
      cur.energy += (target.energy - cur.energy) * k * 0.9;
      cur.hue += (target.hue - cur.hue) * k * 0.9;
      mx += (tx - mx) * k * 1.6;
      my += (ty - my) * k * 1.6;
      draw();
      raf = requestAnimationFrame(frame);
    };
    var kick = function () { if (!raf && !reduce) { last = 0; raf = requestAnimationFrame(frame); } };

    resize();
    if ('ResizeObserver' in window) new ResizeObserver(function () { resize(); if (reduce) draw(); }).observe(canvas);
    else window.addEventListener('resize', function () { resize(); if (reduce) draw(); });

    if (reduce) {
      onChange = function () { cur.energy = target.energy; cur.hue = target.hue; draw(); };
      sync();
    } else {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) kick(); }, { threshold: 0.05 }).observe(orb);
      }
      document.addEventListener('visibilitychange', kick);
      var panel = orb.parentNode;
      panel.addEventListener('pointermove', function (e) {
        var r = orb.getBoundingClientRect();
        tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
        ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      });
      panel.addEventListener('pointerleave', function () { tx = 0; ty = 0; });
      sync();
      kick();
    }

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      orb.classList.remove('gl');       // show the CSS orb again
    });
  } else {
    sync();
  }
})();
