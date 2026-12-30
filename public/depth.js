/* ============================================================================
   depth.js
   Two 3D details, plain JavaScript, no libraries:
     1. Tilt       covers and certificates lean towards the pointer (mouse only)
     2. Gyroscope  drawn in the contact band. Drag turns it, a click knocks it
                   and it steadies itself again
   Both are off or still under reduced motion.
   ============================================================================ */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  initTilt();
  initGyro();

  /* 1. Tilt: sets custom properties, global.css does the drawing */
  function initTilt() {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document
      .querySelectorAll(".project-cover, .card-cover, .compact-thumb, .credential-thumb")
      .forEach(function (el) {
        var max = el.classList.contains("project-cover") ? 11 : 9; // degrees
        el.addEventListener("pointermove", function (event) {
          if (reduced.matches) return;
          var box = el.getBoundingClientRect();
          var x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
          var y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
          el.classList.add("is-tilting");
          el.style.setProperty("--tilt-x", ((0.5 - y) * 2 * max).toFixed(2) + "deg");
          el.style.setProperty("--tilt-y", ((x - 0.5) * 2 * max).toFixed(2) + "deg");
          el.style.setProperty("--light-x", (x * 100).toFixed(1) + "%");
          el.style.setProperty("--light-y", (y * 100).toFixed(1) + "%");
        });
        el.addEventListener("pointerleave", function () {
          el.classList.remove("is-tilting");
        });
      });
  }

  /* 2. Gyroscope */
  function initGyro() {
    var canvas = document.querySelector("[data-gyro]");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;

    var CAMERA = 6;
    var width = 0, height = 0, scale = 1;
    var colors = {};
    var clock = 0, last = 0, frame = 0, onScreen = false;
    var turn = 0, kick = 0, kickAt = 0;

    // Rotations return a function that turns a point
    function rotX(a) {
      var c = Math.cos(a), s = Math.sin(a);
      return function (p) { return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
    }
    function rotY(a) {
      var c = Math.cos(a), s = Math.sin(a);
      return function (p) { return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
    }
    function chain(steps) {
      return function (p) {
        for (var i = 0; i < steps.length; i++) p = steps[i](p);
        return p;
      };
    }
    function project(p) {
      var k = (CAMERA / (CAMERA + p[2])) * scale;
      return [width / 2 + p[0] * k, height / 2 - p[1] * k, p[2]];
    }

    // A flat-walled ring in the local XY plane, as separate pieces to sort by depth
    function ring(list, place, radius, wall, count, color, marks) {
      var previous = null;
      for (var i = 0; i <= count; i++) {
        var a = (i / count) * Math.PI * 2;
        var x = Math.cos(a) * radius, y = Math.sin(a) * radius;
        var edge = [project(place([x, y, -wall])), project(place([x, y, wall]))];
        if (previous) {
          list.push({
            q: [previous[0], previous[1], edge[1], edge[0]],
            color: color,
            mark: marks && i % marks === 0,
            depth: (previous[0][2] + previous[1][2] + edge[0][2] + edge[1][2]) / 4
          });
        }
        previous = edge;
      }
    }
    function bar(list, place, from, to, color, size) {
      var a = project(place(from)), b = project(place(to));
      list.push({ q: [a, b], color: color, size: size, depth: (a[2] + b[2]) / 2 });
    }

    function draw() {
      var since = clock - kickAt;
      var shake = kick * Math.exp(-since * 0.9) * Math.sin(since * 7);
      var view = [rotY(turn + clock * 0.16), rotX(-0.34)];
      var outer = chain([rotY(shake * 0.5)].concat(view));
      var middle = chain([rotX(0.95 + Math.sin(clock * 0.5) * 0.35 + shake), outer]);
      var inner = chain([rotY(0.8 + Math.sin(clock * 0.37) * 0.45 - shake), middle]);
      var spin = rotX(clock * 2.6);
      var rotor = chain([rotY(Math.PI / 2), spin, inner]);

      var list = [];
      ring(list, outer, 1.3, 0.07, 72, colors.gold, 6);
      ring(list, middle, 1.08, 0.06, 60, colors.accent, 0);
      ring(list, inner, 0.87, 0.05, 48, colors.accent, 0);
      ring(list, rotor, 0.58, 0.13, 40, colors.accent, 5);
      bar(list, outer, [-1.3, 0, 0], [-1.08, 0, 0], colors.gold, 3);
      bar(list, outer, [1.08, 0, 0], [1.3, 0, 0], colors.gold, 3);
      bar(list, middle, [0, -1.08, 0], [0, -0.87, 0], colors.gold, 3);
      bar(list, middle, [0, 0.87, 0], [0, 1.08, 0], colors.gold, 3);
      bar(list, inner, [-0.87, 0, 0], [0, 0, 0], colors.gold, 2.5);
      bar(list, inner, [0, 0, 0], [0.87, 0, 0], colors.gold, 2.5);
      for (var s = 0; s < 6; s++) {
        var a = (s / 6) * Math.PI * 2;
        bar(list, rotor, [0, 0, 0], [Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0], colors.accent, 1.25);
      }
      list.sort(function (m, n) { return n.depth - m.depth; });

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      list.forEach(function (piece) {
        var near = Math.max(0, Math.min(1, 0.5 - piece.depth / 2.7)); // 1 = closest
        var q = piece.q;
        ctx.beginPath();
        ctx.moveTo(q[0][0], q[0][1]);
        for (var i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1]);
        ctx.strokeStyle = piece.color;
        if (q.length === 2) {
          ctx.globalAlpha = 0.35 + near * 0.65;
          ctx.lineWidth = piece.size;
          ctx.stroke();
          return;
        }
        ctx.closePath();
        // Background first, so nearer pieces hide the ones behind them
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.paper;
        ctx.fill();
        ctx.globalAlpha = 0.14 + near * 0.5;
        ctx.fillStyle = piece.color;
        ctx.fill();
        // Long edges only; cross lines just where there is a measuring mark
        ctx.globalAlpha = 0.3 + near * 0.7;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(q[0][0], q[0][1]);
        ctx.lineTo(q[3][0], q[3][1]);
        ctx.moveTo(q[1][0], q[1][1]);
        ctx.lineTo(q[2][0], q[2][1]);
        if (piece.mark) {
          ctx.moveTo(q[2][0], q[2][1]);
          ctx.lineTo(q[3][0], q[3][1]);
        }
        ctx.stroke();
      });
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
      if (!reduced.matches && onScreen && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else {
        draw();
      }
    }

    new ResizeObserver(function () {
      var ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      scale = Math.min(width, height) / 3.3;
      update();
    }).observe(canvas);
    new IntersectionObserver(function (entries) {
      onScreen = entries[entries.length - 1].isIntersecting;
      update();
    }).observe(canvas);
    document.addEventListener("visibilitychange", update);
    if (reduced.addEventListener) reduced.addEventListener("change", update);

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
      turn -= dx * 0.01;
      if (!frame) draw();
    });
    canvas.addEventListener("pointerup", function () {
      if (dragX !== null && moved < 5 && !reduced.matches) {
        kick = 0.9;
        kickAt = clock;
      }
      dragX = null;
    });
    canvas.addEventListener("pointercancel", function () { dragX = null; });

    function readColors() {
      var css = getComputedStyle(canvas);
      ["paper", "accent", "gold"].forEach(function (name) {
        colors[name] = css.getPropertyValue("--" + name).trim();
      });
    }
    readColors();
    new MutationObserver(function () {
      readColors();
      if (width) draw();
    }).observe(document.querySelector('meta[name="color-scheme"]'), { attributes: true });
  }
})();
