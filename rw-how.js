/* Voicebuds "how it works" animation. Animation only: no copy, no step count.
   Mounts a canvas into the empty [data-rw-how-stage] element and scrubs a rendered frame sequence
   with the scroll position of the surrounding [data-rw-how] section, then cross-fades the last frame
   into the line drawing of the same view and leaves it sitting in the stage.

   Hooks (native Webflow elements):
     [data-rw-how]         the section; data-rw-how-run="2.5" = window-heights of scroll the animation takes
     [data-rw-how]         also data-rw-how-delay="100" = px of extra scroll before the animation starts moving
     [data-rw-how-stage]   empty mount; the drawing ends fitted inside this box
   Options, as attributes on the stage (defaults in DEFAULTS):
     data-rw-how-src="…/f%d.webp"  data-rw-how-frames="120"  data-rw-how-line="…/line.webp"
     data-rw-how-fit="0.55"   how much of the stage box the finished drawing fills (0..1); smaller = smaller buds

   Progress: 0 when the section's top edge is PRE window-heights below the top of the window, 1 when
   the section has scrolled data-rw-how-run window-heights past the top of the window. The move takes
   the first 80% of that distance, the change to line drawing the rest. The site script (initHow)
   reads the same attribute and starts sliding the points at that scroll position. This script knows
   nothing about the points: it does not read or mark them.

   What the script sets, for styling in Webflow or CSS:
     .is-live on the section            the animation is running (not set under reduced motion)
     .is-static on the section          reduced motion: the stage holds a plain <img> of the line drawing
     .is-drawn on the section           the line drawing has fully replaced the render
     --rw-how-drawn on the section      0..1, how far the change to line drawing has got
   The canvas is position: fixed inside the stage, so no ancestor of the stage may have a CSS transform
   or filter. */
(function () {
  'use strict';
  var DEFAULTS = { src: 'frames/f%d.webp', frames: 120, line: 'frames/line.webp', fit: 0.55 };
  var PRE = 0.8, MOVE = 0.8;                       // see "Progress" above
  var root = document.querySelector('[data-rw-how]');
  var stage = root && root.querySelector('[data-rw-how-stage]');
  if (!stage || !window.requestAnimationFrame) return;
  var opt = function (k) { return stage.getAttribute('data-rw-how-' + k) || DEFAULTS[k]; };
  var N = parseInt(opt('frames'), 10), SRC = opt('src'), LINE = opt('line'), FIT = parseFloat(opt('fit'));
  var RUN = parseFloat(root.getAttribute('data-rw-how-run')) || 2.5;
  var d = parseFloat(root.getAttribute('data-rw-how-delay')), DELAY = isNaN(d) ? 100 : d;   // px of scroll before the animation starts

  var still = /[?&]motion=off\b/.test(location.search) ||           // preview switch
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (still) {
    var img = new Image();
    img.alt = ''; img.src = LINE;
    img.style.cssText = 'display:block;width:' + Math.round(FIT / 0.78 * 100) + '%;max-width:100%;height:100%;margin:0 auto;object-fit:contain';
    stage.appendChild(img); root.classList.add('is-static');
    return;
  }

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;display:none';
  stage.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  var frames = new Array(N), line = new Image(), queued = false, W = 0, H = 0, dpr = 1, shown = false;

  function pad(i) { return ('00' + i).slice(-3); }
  function load(i) {
    if (frames[i]) return;
    var im = new Image();
    im.onload = function () { im.ok = true; request(); };
    im.src = SRC.replace('%d', pad(i));
    frames[i] = im;
  }
  function nearest(i) {                              // closest frame that has arrived
    for (var d = 0; d < N; d++) {
      if (frames[i - d] && frames[i - d].ok) return frames[i - d];
      if (frames[i + d] && frames[i + d].ok) return frames[i + d];
    }
    return null;
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function show(on) { if (on !== shown) { shown = on; canvas.style.display = on ? 'block' : 'none'; } }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    request();
  }

  function draw() {
    queued = false;
    var sr = root.getBoundingClientRect();
    if (sr.bottom < -0.2 * H || sr.top > 1.3 * H) { show(false); return; }
    show(true);
    var phone = W < 768, mr = stage.getBoundingClientRect();

    // progress from the section's scroll position (see header)
    var s = -sr.top, from = -PRE * H + DELAY, to = RUN * H;
    var t = clamp((s - from) / (to - from));
    var p = clamp(t / MOVE), k = clamp((t - MOVE) / (1 - MOVE)), e = ease(p);

    // the square frame: starts huge and partly off screen, ends fitted in the stage.
    // In the last frame the pair of buds fills the middle 78% x 56% of the frame.
    var s0 = phone ? Math.max(W * 2.3, H * 1.2) : H * 1.6;
    var x0 = W * 0.66, y0 = Math.max(sr.top, 0) + H * (phone ? 0.60 : 0.64);
    var s1 = Math.min(mr.width * FIT / 0.78, mr.height * FIT / 0.56);
    var x1 = mr.left + mr.width / 2, y1 = mr.top + mr.height / 2;
    var size = s0 * Math.pow(s1 / s0, e), x = x0 + (x1 - x0) * e - size / 2, y = y0 + (y1 - y0) * e - size / 2;

    var im = nearest(Math.round(p * (N - 1)));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    var lineIn = line.ok ? clamp(k / 0.5) : 0, renderOut = line.ok ? clamp((k - 0.3) / 0.7) : 0;
    if (im && renderOut < 1) { ctx.globalAlpha = 1 - renderOut; ctx.drawImage(im, x, y, size, size); }
    if (lineIn > 0) { ctx.globalAlpha = lineIn; ctx.drawImage(line, x, y, size, size); }
    ctx.globalAlpha = 1;

    // state for the page to style
    root.classList.toggle('is-drawn', k >= 1);
    root.style.setProperty('--rw-how-drawn', k.toFixed(3));
  }
  function request() { if (!queued) { queued = true; requestAnimationFrame(draw); } }

  root.classList.add('is-live');
  line.onload = function () { line.ok = true; request(); };
  load(0);
  // the rest of the frames, and the drawing, once the section is within about two windows
  var all = function () { line.src = LINE; for (var i = 0; i < N; i++) load(i); };
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); all(); } }, { rootMargin: '200% 0px' });
    io.observe(root);
  } else all();
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', resize);
  resize();
})();
