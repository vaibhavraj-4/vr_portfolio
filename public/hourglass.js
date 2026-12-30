/* ============================================================================
   hourglass.js
   A working sand clock in the Journey heading. The sand level follows the real
   volume of the glass, so the top empties exactly as the bottom fills. It takes
   RUN_S seconds, then turns itself over. A click turns it early.
   Plain canvas, no libraries. Still under reduced motion, paused off screen.
   ============================================================================ */
(function () {
  "use strict";

  var canvas = document.querySelector("[data-hourglass]");
  var ctx = canvas && canvas.getContext && canvas.getContext("2d");
  if (!ctx) return;

  var RUN_S = 30; // time for the sand to run through
  var TURN_S = 1.3; // time to turn over
  var FULL = 0.62; // share of one bulb the sand fills
  var PITCH = 0.3; // how far the camera looks down
  var STEPS = 120;
  var TAU = Math.PI * 2;

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var colors = {};
  var width = 0, height = 0, scale = 1;
  var clock = 0, last = 0, frame = 0, onScreen = false;
  var top = 1; // share of the sand still in the upper bulb
  var turning = -1; // progress of a turn from 0 to 1, or -1

  // Inside radius of a bulb, h = 0 at the neck and 1 at the cap
  function radius(h) {
    var t = Math.max(0, Math.min(1, h / 0.72));
    return 0.035 + 0.5 * t * t * (3 - 2 * t);
  }
  // Volume from the neck up to each height, to turn sand amounts into levels
  var volume = [0];
  for (var i = 1; i <= STEPS; i++) {
    var mid = radius((i - 0.5) / STEPS);
    volume.push(volume[i - 1] + (mid * mid) / STEPS);
  }
  var TOTAL = volume[STEPS];
  function volumeAt(h) {
    var x = Math.max(0, Math.min(1, h)) * STEPS, k = Math.min(STEPS - 1, Math.floor(x));
    return volume[k] + (volume[k + 1] - volume[k]) * (x - k);
  }
  function heightFor(v) {
    if (v <= 0) return 0;
    if (v >= TOTAL) return 1;
    var k = 1;
    while (volume[k] < v) k++;
    return (k - 1 + (v - volume[k - 1]) / (volume[k] - volume[k - 1])) / STEPS;
  }

  function ease(t) { return t * t * (3 - 2 * t); }

  // Everything below is drawn in the clock's own frame: y runs along its axis
  // and "k" is how much the camera sees into each circle (negative = from below).
  function ellipse(y, r, k, from, to) {
    ctx.ellipse(0, -y * scale, Math.max(0, r * scale), Math.abs(r * k * scale), 0, from || 0, to === undefined ? TAU : to);
  }

  function cap(side, k) {
    var y1 = side * 1.02, y2 = side * 1.12, r = 0.66;
    ctx.fillStyle = colors.paper;
    ctx.strokeStyle = colors.gold;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ellipse(y1, r, k);
    ctx.rect(-r * scale, -Math.max(y1, y2) * scale, 2 * r * scale, 0.1 * scale);
    ellipse(y2, r, k);
    ctx.fill("nonzero");
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = colors.gold;
    ctx.fill("nonzero");
    ctx.globalAlpha = 1;
    var face = k > 0 ? Math.max(y1, y2) : Math.min(y1, y2);
    ctx.beginPath();
    ellipse(face, r, k);
    ctx.fillStyle = colors.paper;
    ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = colors.gold;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
  }

  function posts(k, front) {
    for (var n = 0; n < 3; n++) {
      var a = (n / 3) * TAU + clock * 0.35;
      if (Math.sin(a) > 0 !== front) continue;
      var x = Math.cos(a) * 0.6 * scale, dy = Math.sin(a) * 0.6 * k * scale;
      ctx.beginPath();
      ctx.moveTo(x, -1.02 * scale + dy);
      ctx.lineTo(x, 1.02 * scale + dy);
      ctx.strokeStyle = colors.gold;
      ctx.lineWidth = Math.max(1.5, scale * 0.035);
      ctx.globalAlpha = front ? 1 : 0.45;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Sand in one bulb. side: 1 = +y bulb, -1 = -y bulb. slide: 0 = resting on
  // the neck, 1 = resting on the cap.
  function sand(side, amount, slide, k) {
    var v = amount * FULL * TOTAL;
    if (v < 0.0002) return null;
    var a = heightFor(TOTAL - v) * slide;
    var b = heightFor(volumeAt(a) + v);
    var heap = Math.min(1, amount * 5) * slide; // a pile when resting on the cap
    var peak = Math.max(0, a - heap * radius(a) * 0.5);

    ctx.beginPath();
    for (var n = 0; n <= 24; n++) {
      var h = a + ((b - a) * n) / 24;
      ctx.lineTo(radius(h) * 0.94 * scale, -side * h * scale);
    }
    for (n = 24; n >= 0; n--) {
      h = a + ((b - a) * n) / 24;
      ctx.lineTo(-radius(h) * 0.94 * scale, -side * h * scale);
    }
    ctx.closePath();
    ctx.fillStyle = colors.gold;
    ctx.fill();
    ctx.beginPath();
    ellipse(side * b, radius(b) * 0.94, k);
    ctx.fill();
    // The end facing the camera, a little lighter
    var seesB = k * side > 0;
    ctx.beginPath();
    ellipse(side * (seesB ? b : a), radius(seesB ? b : a) * 0.94, k);
    ctx.fillStyle = colors.gold;
    ctx.fill();
    if (seesB && slide < 0.5) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      // The hollow where the sand runs out
      ctx.globalAlpha = 0.3 * Math.min(1, amount * 4);
      ctx.fillStyle = colors.shade;
      ctx.beginPath();
      ctx.ellipse(0, (-side * b + 0.02 * side) * scale, radius(b) * 0.4 * scale, Math.abs(radius(b) * 0.4 * k * scale), 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (heap > 0.01) {
      ctx.beginPath();
      ctx.moveTo(-radius(a) * 0.94 * scale, -side * a * scale);
      ctx.quadraticCurveTo(-radius(a) * 0.25 * scale, -side * (peak + 0.01) * scale, 0, -side * peak * scale);
      ctx.quadraticCurveTo(radius(a) * 0.25 * scale, -side * (peak + 0.01) * scale, radius(a) * 0.94 * scale, -side * a * scale);
      ctx.closePath();
      ctx.fillStyle = colors.gold;
      ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Grains
    ctx.fillStyle = colors.shade;
    ctx.globalAlpha = 0.4;
    for (n = 0; n < 70; n++) {
      h = a + (b - a) * ((n * 0.618) % 1);
      var x = (((n * 0.7549) % 1) * 2 - 1) * radius(h) * 0.86;
      ctx.fillRect(x * scale, -side * h * scale, 1, 1);
    }
    ctx.globalAlpha = 1;
    return peak;
  }

  function glass(k) {
    var y, n, h;
    ctx.beginPath();
    for (y = -1; y <= 1.001; y += 0.04) ctx.lineTo(radius(Math.abs(y)) * scale, -y * scale);
    for (y = 1; y >= -1.001; y -= 0.04) ctx.lineTo(-radius(Math.abs(y)) * scale, -y * scale);
    ctx.closePath();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = colors.accent;
    ctx.fill();
    // Rounded near edge of the glass where it meets the base
    ctx.beginPath();
    if (k > 0) ellipse(-1, radius(1), k, 0, Math.PI);
    else ellipse(1, radius(1), k, Math.PI, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.5;
    [1, -1].forEach(function (edge) {
      ctx.beginPath();
      for (y = -1; y <= 1.001; y += 0.04) ctx.lineTo(edge * radius(Math.abs(y)) * scale, -y * scale);
      ctx.stroke();
    });
    // Lines around and along the glass; the slow turn is what reads as 3D
    ctx.lineWidth = 0.75;
    ctx.globalAlpha = 0.35;
    [-0.8, -0.55, -0.3, 0.3, 0.55, 0.8].forEach(function (at) {
      ctx.beginPath();
      if (k > 0) ellipse(at, radius(Math.abs(at)), k, 0, Math.PI);
      else ellipse(at, radius(Math.abs(at)), k, Math.PI, TAU);
      ctx.stroke();
    });
    for (n = 0; n < 9; n++) {
      var a = (n / 9) * TAU + clock * 0.35;
      ctx.globalAlpha = Math.sin(a) > 0 ? 0.42 : 0.12;
      ctx.beginPath();
      for (h = -1; h <= 1.001; h += 0.05) {
        var r = radius(Math.abs(h));
        ctx.lineTo(r * Math.cos(a) * scale, (-h + r * Math.sin(a) * k) * scale);
      }
      ctx.stroke();
    }
    // Highlight
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    [1, -1].forEach(function (side) {
      ctx.beginPath();
      for (h = 0.5; h <= 0.86; h += 0.04) ctx.lineTo(-radius(h) * 0.78 * scale, -side * h * scale);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function draw() {
    var t = turning < 0 ? 0 : ease(turning);
    var angle = t * Math.PI;
    var k = Math.sin(PITCH) * Math.cos(angle);
    // Once past level, the sand slides to the other end of each bulb
    var slip = ease(Math.max(0, Math.min(1, (t - 0.45) / 0.5)));
    var running = turning < 0 && top > 0;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    var far = k > 0 ? -1 : 1;
    cap(far, k);
    posts(k, false);
    sand(1, top, slip, k);
    var peak = sand(-1, 1 - top, 1 - slip, k);
    if (running) {
      var end = peak === null ? 1 : peak;
      ctx.strokeStyle = colors.gold;
      ctx.lineWidth = Math.max(1.5, scale * 0.032);
      ctx.beginPath();
      ctx.moveTo(0, -0.05 * scale);
      ctx.lineTo(0, end * scale);
      ctx.stroke();
      ctx.fillStyle = colors.gold;
      for (var n = 0; n < 14; n++) {
        var p = (n * 0.618 + clock * 1.5) % 1;
        ctx.fillRect((((n * 0.37) % 1) - 0.5) * 0.09 * scale, p * p * end * scale, 1.5, 1.5);
        // A few grains roll down the pile
        ctx.globalAlpha = 1 - p;
        ctx.fillRect((n % 2 ? 1 : -1) * p * radius(end) * 0.6 * scale, (end + p * p * 0.1 - 0.015) * scale, 1.5, 1.5);
        ctx.globalAlpha = 1;
      }
    }
    glass(k);
    posts(k, true);
    cap(-far, k);
    ctx.restore();
  }

  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (turning >= 0) {
      turning += dt / TURN_S;
      if (turning >= 1) {
        turning = -1;
        top = 1 - top; // the bulbs have changed places
      }
    } else {
      top = Math.max(0, top - dt / RUN_S);
      if (top === 0) turning = 0;
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!width) return;
    if (reduced.matches) {
      top = 0.55;
      turning = -1;
      draw();
    } else if (onScreen && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else {
      draw();
    }
  }

  function readColors() {
    var css = getComputedStyle(canvas);
    ["paper", "accent", "gold"].forEach(function (name) {
      colors[name] = css.getPropertyValue("--" + name).trim();
    });
    colors.shade = "#7a5c1e";
  }

  canvas.addEventListener("click", function () {
    if (!reduced.matches && turning < 0) turning = 0;
  });
  readColors();
  new ResizeObserver(function () {
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scale = Math.min(width, height) / 2.85; // leaves room to turn over
    update();
  }).observe(canvas);
  new IntersectionObserver(function (entries) {
    onScreen = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener("visibilitychange", update);
  if (reduced.addEventListener) reduced.addEventListener("change", update);
  new MutationObserver(function () {
    readColors();
    if (width) draw();
  }).observe(document.querySelector('meta[name="color-scheme"]'), { attributes: true });
})();
