/* ============================================================================
   hero-surface.js
   3D graphic in the hero: scattered points settle into a loss surface, then a
   gold marker descends to its lowest point. Plain canvas, no libraries.
     Drag   turns the surface
     Click  drops the marker at a new starting point
   Stops while off screen or in a hidden tab. Under reduced motion it draws the
   finished picture once and stays still.
   ============================================================================ */
(function () {
  "use strict";

  var canvas = document.querySelector("[data-surface]");
  var ctx = canvas && canvas.getContext && canvas.getContext("2d");
  if (!ctx) return;

  var N = 24; // cells per side
  var SPAN = 2.4; // the surface covers -SPAN/2 .. SPAN/2 in both directions
  var FORM_S = 2.2; // seconds for the points to settle
  var TILT = 0.62; // camera angle above the surface
  var CAMERA = 5.2;
  var STARTS = [[-0.95, 0.9], [1.0, 0.85], [0.95, -1.0], [-1.0, -0.55], [0.1, 1.05]];

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var width = 0, height = 0, scale = 1;
  var colors = {};
  var clock = 0, last = 0, frame = 0;
  var onScreen = true;
  var spin = 0; // turned by dragging
  var path = [], pathStart = FORM_S, startIndex = 0;

  function surface(x, y) {
    function bump(cx, cy, r, h) {
      var dx = x - cx, dy = y - cy;
      return h * Math.exp(-(dx * dx + dy * dy) / (r * r));
    }
    return (
      0.3 * (x * x + y * y) - 0.28 +
      bump(0.3, -0.2, 0.5, -0.62) + bump(-0.6, 0.5, 0.36, -0.06) +
      bump(-0.4, -0.55, 0.42, 0.42) + bump(0.65, 0.6, 0.38, 0.3)
    );
  }

  // Grid points, each with a random place to start from
  var seed = 7;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  var points = [];
  for (var j = 0; j <= N; j++) {
    for (var i = 0; i <= N; i++) {
      var x = (i / N - 0.5) * SPAN, y = (j / N - 0.5) * SPAN;
      points.push({
        x: x, y: y, z: surface(x, y),
        fx: (random() - 0.5) * 3, fy: (random() - 0.5) * 3, fz: (random() - 0.5) * 2.2,
        delay: random() * 0.35, sx: 0, sy: 0, depth: 0
      });
    }
  }
  var cells = [];
  for (var r = 0; r < N; r++) {
    for (var c = 0; c < N; c++) {
      var a = r * (N + 1) + c;
      cells.push({ p: [points[a], points[a + 1], points[a + N + 2], points[a + N + 1]], depth: 0 });
    }
  }

  // Gradient descent with a little momentum
  function descend(from) {
    var px = from[0], py = from[1], vx = 0, vy = 0, e = 0.001;
    path = [];
    for (var k = 0; k < 170; k++) {
      path.push([px, py, surface(px, py)]);
      var gx = (surface(px + e, py) - surface(px - e, py)) / (2 * e);
      var gy = (surface(px, py + e) - surface(px, py - e)) / (2 * e);
      vx = vx * 0.86 - gx * 0.0075;
      vy = vy * 0.86 - gy * 0.0075;
      px += vx;
      py += vy;
    }
  }

  function readColors() {
    var css = getComputedStyle(canvas);
    ["paper", "accent", "gold", "trace"].forEach(function (name) {
      colors[name] = css.getPropertyValue("--" + name).trim();
    });
  }

  function project(x, y, z, turn) {
    var cos = Math.cos(turn), sin = Math.sin(turn);
    var rx = x * cos - y * sin, ry = x * sin + y * cos;
    var ct = Math.cos(TILT), st = Math.sin(TILT);
    var depth = ry * ct - z * st; // larger is further away
    var k = (CAMERA / (CAMERA + depth)) * scale;
    return [width / 2 + rx * k, height * 0.53 - (ry * st + z * ct) * k, depth];
  }

  function draw() {
    var turn = 0.62 + spin + Math.sin(clock * 0.22) * 0.38;
    var formed = Math.min(1, clock / FORM_S);
    ctx.clearRect(0, 0, width, height);

    points.forEach(function (p) {
      var t = Math.max(0, Math.min(1, (formed - p.delay) / (1 - 0.35)));
      t = 1 - Math.pow(1 - t, 3);
      var s = project(p.fx + (p.x - p.fx) * t, p.fy + (p.y - p.fy) * t, p.fz + (p.z - p.fz) * t, turn);
      p.sx = s[0]; p.sy = s[1]; p.depth = s[2];
    });

    // Points fade out as the mesh fades in
    var mesh = Math.max(0, Math.min(1, (formed - 0.72) / 0.28));
    if (mesh < 1) {
      ctx.globalAlpha = 1 - mesh;
      ctx.fillStyle = colors.trace;
      points.forEach(function (p) { ctx.fillRect(p.sx - 1, p.sy - 1, 2, 2); });
    }
    if (mesh > 0) {
      cells.forEach(function (cell) {
        cell.depth = cell.p[0].depth + cell.p[1].depth + cell.p[2].depth + cell.p[3].depth;
      });
      cells.sort(function (m, n) { return n.depth - m.depth; });
      ctx.lineWidth = 1;
      ctx.lineJoin = "round";
      cells.forEach(function (cell) {
        var q = cell.p;
        var near = Math.max(0, Math.min(1, 0.5 - cell.depth / 11));
        ctx.beginPath();
        ctx.moveTo(q[0].sx, q[0].sy);
        for (var k = 1; k < 4; k++) ctx.lineTo(q[k].sx, q[k].sy);
        ctx.closePath();
        // Page colour first, so nearer cells hide the ones behind them
        ctx.globalAlpha = mesh;
        ctx.fillStyle = colors.paper;
        ctx.fill();
        // Lower ground is greener
        ctx.globalAlpha = mesh * Math.max(0.03, Math.min(0.42, 0.2 - q[0].z * 0.32));
        ctx.fillStyle = colors.accent;
        ctx.fill();
        ctx.globalAlpha = mesh * (0.25 + near * 0.6);
        ctx.strokeStyle = colors.accent;
        ctx.stroke();
      });
    }

    var step = Math.min(path.length - 1, Math.floor((clock - pathStart) * 42));
    if (step >= 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      var s;
      for (var k = 0; k <= step; k++) {
        s = project(path[k][0], path[k][1], path[k][2] + 0.03, turn);
        if (k) ctx.lineTo(s[0], s[1]);
        else ctx.moveTo(s[0], s[1]);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s[0], s[1], 6, 0, Math.PI * 2);
      ctx.fillStyle = colors.gold;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = colors.paper;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    clock += Math.min(0.05, (now - last) / 1000);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!width) return;
    if (reduced.matches) {
      clock = Math.max(clock, pathStart + 10); // the finished picture
      draw();
    } else if (onScreen && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function resize() {
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scale = Math.min(width / 3.5, height / 2.35);
    if (width) draw();
    update();
  }

  // Drag to turn, click to start a new descent
  var dragX = null, moved = 0;
  canvas.addEventListener("pointerdown", function (event) {
    dragX = event.clientX;
    moved = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", function (event) {
    if (dragX === null) return;
    var dx = event.clientX - dragX;
    dragX = event.clientX;
    moved += Math.abs(dx);
    spin += dx * 0.008;
    if (!frame) draw();
  });
  canvas.addEventListener("pointerup", function () {
    if (dragX !== null && moved < 5 && clock > FORM_S) {
      startIndex = (startIndex + 1) % STARTS.length;
      descend(STARTS[startIndex]);
      pathStart = reduced.matches ? clock - 10 : clock;
      if (!frame) draw();
    }
    dragX = null;
  });
  canvas.addEventListener("pointercancel", function () { dragX = null; });

  readColors();
  descend(STARTS[0]);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(function (entries) {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener("visibilitychange", update);
  if (reduced.addEventListener) reduced.addEventListener("change", update);
  // The theme switch changes this tag; pick up the new colours
  new MutationObserver(function () {
    readColors();
    if (width) draw();
  }).observe(document.querySelector('meta[name="color-scheme"]'), { attributes: true });
})();
