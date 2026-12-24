/* Neon Vault — sub-stepped 2D pinball physics (pure, no DOM; runs in browser + Node). */
(function (root) {
  'use strict';
  var W = 400, H = 820, BALL_R = 9;
  var SUBSTEPS = 8;
  var GRAVITY = 1150;
  var MAX_SPEED = 2700;
  var REST_X = 373, REST_Y = 776;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function seg(x1, y1, x2, y2, o) {
    o = o || {};
    return { x1: x1, y1: y1, x2: x2, y2: y2, e: o.e == null ? 0.45 : o.e, kind: o.kind || 'wall', ref: o.ref, oneway: !!o.oneway, nx: o.nx, ny: o.ny, active: true };
  }
  function arc(cx, cy, r, a0, a1, n, o) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
      out.push(seg(cx + Math.cos(t0) * r, cy + Math.sin(t0) * r, cx + Math.cos(t1) * r, cy + Math.sin(t1) * r, o));
    }
    return out;
  }

  function buildTable() {
    var T = { segs: [], bumpers: [], slings: [], targets: [], lanes: [], posts: [], spinner: null, vault: null };
    var S = T.segs;
    function add() { for (var i = 0; i < arguments.length; i++) S.push(arguments[i]); }
    var PI = Math.PI;
    // Outer cabinet
    add(seg(6, 204, 6, 816), seg(6, 816, 394, 816), seg(394, 816, 394, 204));
    S.push.apply(S, arc(200, 204, 194, PI, PI * 2, 72, { e: 0.35 }));
    // Plunger lane divider with rounded cap
    add(seg(352, 816, 352, 214));
    S.push.apply(S, arc(358, 214, 6, PI, PI * 2, 5, {}));
    add(seg(364, 214, 364, 236));
    // Inner orbit rail: guides the launched ball left across the top, exits over the left orbit
    S.push.apply(S, arc(200, 204, 160, -0.02, -PI + 0.62, 64, { e: 0.35 }));
    add(seg(66, 290, 52, 330, { e: 0.35 }));
    // Top rollover lanes N-E-O-N (hang from inner rail, open at the bottom)
    var divs = [206, 238, 270, 302, 334];
    divs.forEach(function (x, i) {
      var top = 204 - Math.sqrt(160 * 160 - (x - 200) * (x - 200)) + 2;
      add(seg(x, top, x, 134, { e: 0.5 }));
    });
    ['N', 'E', 'O', 'N'].forEach(function (ch, i) {
      T.lanes.push({ x: (divs[i] + divs[i + 1]) / 2, y: 112, w: 30, h: 24, lit: false, letter: ch });
    });
    // Pop bumpers (triangle)
    T.bumpers.push({ x: 150, y: 330, r: 23, flash: 0 }, { x: 236, y: 330, r: 23, flash: 0 }, { x: 193, y: 402, r: 23, flash: 0 });
    // Vault Lock saucer (right of bumpers)
    T.vault = { x: 312, y: 236, r: 15, flash: 0, busy: false };
    // Upper spinner ramp (left side diagonal channel) + spinner gate
    add(seg(66, 520, 96, 520, { e: 0.35, kind: 'ramp' }));
    T.spinner = { x: 62, y: 412, r: 12, angle: 0, spin: 0, cd: 0 };
    // Drop target banks (left & right), faces angled toward centre
    for (var i = 0; i < 3; i++) {
      T.targets.push({ bank: 0, x: 124 + i * 17, y: 470 + i * 13, w: 17, h: 8, down: false, flash: 0, ang: 0.65 });
      T.targets.push({ bank: 1, x: 318 - i * 17, y: 440 + i * 13, w: 17, h: 8, down: false, flash: 0, ang: -0.65 });
    }
    T.targets.forEach(function (tg) {
      var hx = Math.cos(tg.ang) * tg.w / 2, hy = Math.sin(tg.ang) * tg.w / 2;
      S.push(seg(tg.x - hx, tg.y - hy, tg.x + hx, tg.y + hy, { e: 0.55, kind: 'target', ref: tg }));
    });
    // Left orbit exit ramp: feeds orbiting balls back across the bumpers
    add(seg(8, 384, 116, 440, { e: 0.4, kind: 'ramp' }));
    // Right side rail
    add(seg(344, 300, 344, 640, { e: 0.4 }));
    // Side lane guides + inlane / outlane dividers
    add(seg(60, 640, 60, 726, { e: 0.4 }), seg(308, 640, 308, 726, { e: 0.4 }));
    // Slingshots (triangles)
    T.slings.push({ pts: [[60, 566], [60, 638], [112, 652]], flash: 0 });
    T.slings.push({ pts: [[308, 566], [308, 638], [256, 652]], flash: 0 });
    T.slings.forEach(function (s, idx) {
      var p = s.pts;
      S.push(seg(p[0][0], p[0][1], p[1][0], p[1][1], { e: 0.4, kind: 'slingback', ref: s }));
      S.push(seg(p[1][0], p[1][1], p[2][0], p[2][1], { e: 0.4, kind: 'sling', ref: s }));
      S.push(seg(p[2][0], p[2][1], p[0][0], p[0][1], { e: 0.4, kind: 'sling', ref: s }));
      s.side = idx === 0 ? -1 : 1;
    });
    // Flipper lane guides down to flippers
    add(seg(60, 716, 122, 766, { e: 0.3 }), seg(308, 716, 260, 766, { e: 0.3 }));
    // back walls behind flipper pivots (no pockets)
    add(seg(122, 766, 104, 816, { e: 0.3 }), seg(260, 766, 278, 816, { e: 0.3 }));
    // Rubber posts
    T.posts.push({ x: 262, y: 176, r: 6 }, { x: 112, y: 520, r: 6 }, { x: 258, y: 520, r: 6 });
    return T;
  }

  function Flipper(side) {
    var left = side === 'left';
    return {
      side: side, px: left ? 124 : 258, py: 774, len: 52, r: 8.5,
      rest: left ? 0.5 : Math.PI - 0.5, up: left ? -0.5 : Math.PI + 0.5,
      angle: left ? 0.5 : Math.PI - 0.5, omega: 0, pressed: false
    };
  }

  function createWorld(opts) {
    opts = opts || {};
    var w = {
      table: buildTable(),
      balls: [],
      flippers: [Flipper('left'), Flipper('right')],
      plunger: { power: 0, charging: false, y: 0 },
      events: [],
      rng: mulberry32(opts.seed || 1337),
      time: 0,
      tilt: 0
    };
    return w;
  }

  function spawnBall(w, x, y, vx, vy, tag) {
    var b = { x: x, y: y, vx: vx || 0, vy: vy || 0, r: BALL_R, trail: [], held: false, captured: 0, id: (w.nextId = (w.nextId || 0) + 1), tag: tag || '' };
    w.balls.push(b);
    return b;
  }
  function spawnPlungerBall(w) {
    var b = spawnBall(w, REST_X, REST_Y, 0, 0);
    b.onPlunger = true;
    return b;
  }

  function emit(w, type, data) { data = data || {}; data.type = type; w.events.push(data); }

  // ---- collision helpers ----
  function resolveCircleSeg(w, b, s) {
    if (!s.active) return;
    var dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    var L2 = dx * dx + dy * dy;
    var t = L2 > 0 ? ((b.x - s.x1) * dx + (b.y - s.y1) * dy) / L2 : 0;
    t = clamp(t, 0, 1);
    var cx = s.x1 + dx * t, cy = s.y1 + dy * t;
    var nx = b.x - cx, ny = b.y - cy;
    var d = Math.sqrt(nx * nx + ny * ny);
    var rr = b.r + (s.kind === 'wall' || s.kind === 'ramp' ? 2.5 : 3);
    if (d >= rr) return;
    if (d < 1e-6) { nx = -dy; ny = dx; d = Math.sqrt(nx * nx + ny * ny) || 1; }
    nx /= d; ny /= d;
    if (s.oneway && nx * s.nx + ny * s.ny < 0) return;
    b.x = cx + nx * rr; b.y = cy + ny * rr;
    var vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      var e = s.e;
      var kick = 0;
      if (s.kind === 'sling') { kick = 520; e = 0.5; }
      b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
      // friction
      var tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
      b.vx -= vt * 0.04 * tx; b.vy -= vt * 0.04 * ty;
      if (kick && vn < -60) {
        b.vx += nx * kick; b.vy += ny * kick;
        s.ref.flash = 1;
        emit(w, 'sling', { x: b.x, y: b.y, ref: s.ref });
      } else if (vn < -120) {
        emit(w, 'wall', { x: b.x, y: b.y, speed: -vn });
      }
      if (s.kind === 'target') hitTarget(w, s.ref, b);
    }
  }

  function hitTarget(w, tg, b) {
    if (tg.down) return;
    tg.flash = 1;
    tg.hits = (tg.hits || 0) + 1;
    emit(w, 'target', { x: tg.x, y: tg.y, ref: tg });
  }

  function resolveCircle(w, b, c, kind) {
    var nx = b.x - c.x, ny = b.y - c.y;
    var d = Math.sqrt(nx * nx + ny * ny);
    var rr = b.r + c.r;
    if (d >= rr) return false;
    if (d < 1e-6) { nx = 0; ny = -1; d = 1; }
    nx /= d; ny /= d;
    b.x = c.x + nx * rr; b.y = c.y + ny * rr;
    var vn = b.vx * nx + b.vy * ny;
    if (kind === 'bumper') {
      var kick = 640 + Math.min(260, Math.abs(vn) * 0.35);
      b.vx = nx * kick + (w.rng() - 0.5) * 60; b.vy = ny * kick;
      c.flash = 1;
      emit(w, 'bumper', { x: c.x, y: c.y, ref: c });
    } else if (vn < 0) {
      var e = kind === 'post' ? 0.7 : 0.5;
      b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
      if (vn < -150) emit(w, 'wall', { x: b.x, y: b.y, speed: -vn });
    }
    return true;
  }

  function resolveFlipper(w, b, f) {
    var ex = f.px + Math.cos(f.angle) * f.len, ey = f.py + Math.sin(f.angle) * f.len;
    var dx = ex - f.px, dy = ey - f.py;
    var L2 = dx * dx + dy * dy;
    var t = clamp(((b.x - f.px) * dx + (b.y - f.py) * dy) / L2, 0, 1);
    var cx = f.px + dx * t, cy = f.py + dy * t;
    var nx = b.x - cx, ny = b.y - cy;
    var d = Math.sqrt(nx * nx + ny * ny);
    // tapered radius
    var fr = f.r * (1 - 0.35 * t) + 3;
    var rr = b.r + fr;
    if (d >= rr) return;
    if (d < 1e-6) { nx = 0; ny = -1; d = 1; }
    nx /= d; ny /= d;
    b.x = cx + nx * rr; b.y = cy + ny * rr;
    // surface velocity at contact = omega x r
    var rx = cx - f.px, ry = cy - f.py;
    var svx = -f.omega * ry, svy = f.omega * rx;
    var rvx = b.vx - svx, rvy = b.vy - svy;
    var vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      var moving = Math.abs(f.omega) > 2;
      var e = moving ? 0.55 : 0.25;
      var j = -(1 + e) * vn;
      b.vx += j * nx; b.vy += j * ny;
      if (moving && f.pressed) {
        // extra solenoid kick along normal
        var k = Math.min(520, Math.abs(f.omega) * (18 + 40 * t));
        b.vx += nx * k; b.vy += ny * k;
        emit(w, 'fliphit', { x: b.x, y: b.y });
      }
    }
  }

  function updateFlippers(w, h) {
    w.flippers.forEach(function (f) {
      var target = f.pressed ? f.up : f.rest;
      var speed = f.pressed ? 30 : 17; // rad/s
      var diff = target - f.angle;
      var step = speed * h;
      var prev = f.angle;
      if (Math.abs(diff) <= step) f.angle = target; else f.angle += Math.sign(diff) * step;
      f.omega = (f.angle - prev) / h;
    });
  }

  function stepBall(w, b, h) {
    if (b.held) return;
    if (b.captured > 0) { b.captured -= h; return; }
    if (b.onPlunger) {
      // sits on plunger spring
      b.x = REST_X; b.vx = 0;
      b.vy += GRAVITY * h;
      b.y += b.vy * h;
      var floor = REST_Y + w.plunger.y;
      if (b.y > floor) { b.y = floor; b.vy = 0; }
      if (b.y < REST_Y - 40) b.onPlunger = false;
      return;
    }
    b.vy += GRAVITY * h;
    // top orbit crown: gentle leftward bias so balls never balance on the apex
    if (b.y < 120 && b.x > 120 && b.x < 345 && Math.abs(b.vx) < 420) b.vx -= 520 * h;
    // rolling friction
    b.vx *= (1 - 0.05 * h); b.vy *= (1 - 0.02 * h);
    var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    b.x += b.vx * h; b.y += b.vy * h;

    var T = w.table, i;
    for (i = 0; i < T.segs.length; i++) resolveCircleSeg(w, b, T.segs[i]);
    for (i = 0; i < T.bumpers.length; i++) resolveCircle(w, b, T.bumpers[i], 'bumper');
    for (i = 0; i < T.posts.length; i++) resolveCircle(w, b, T.posts[i], 'post');
    for (i = 0; i < w.flippers.length; i++) resolveFlipper(w, b, w.flippers[i]);

    // Spinner gate
    var sp2 = T.spinner;
    if (sp2.cd > 0) sp2.cd -= h;
    var sdx = b.x - sp2.x, sdy = b.y - sp2.y;
    if (sdx * sdx + sdy * sdy < sp2.r * sp2.r && sp2.cd <= 0 && Math.abs(b.vx) + Math.abs(b.vy) > 150) {
      sp2.cd = 0.18; sp2.spin = 1;
      emit(w, 'spinner', { x: sp2.x, y: sp2.y });
    }
    // Top lanes sensors
    for (i = 0; i < T.lanes.length; i++) {
      var ln = T.lanes[i];
      if (Math.abs(b.x - ln.x) < ln.w / 2 && Math.abs(b.y - ln.y) < ln.h / 2) {
        if (b.lastLane !== i || (b.laneCd || 0) <= 0) { emit(w, 'lane', { x: ln.x, y: ln.y, ref: ln, index: i }); }
        b.lastLane = i; b.laneCd = 0.5;
      }
    }
    if (b.laneCd > 0) b.laneCd -= h;
    // Vault lock
    var v = T.vault;
    var vdx = b.x - v.x, vdy = b.y - v.y;
    if (vdx * vdx + vdy * vdy < (v.r - 2) * (v.r - 2) && v.flash <= -0.0 && !v.busy) {
      v.busy = true; v.flash = 1;
      b.held = true; b.x = v.x; b.y = v.y; b.vx = 0; b.vy = 0;
      b.vaultTimer = 0.9;
      emit(w, 'vault', { x: v.x, y: v.y, ball: b });
    }
    // Hard bounds safety
    if (b.x < 6 + b.r) { b.x = 6 + b.r; if (b.vx < 0) b.vx = -b.vx * 0.5; }
    if (b.x > 394 - b.r) { b.x = 394 - b.r; if (b.vx > 0) b.vx = -b.vx * 0.5; }
    if (b.y < -60) { b.y = -60; if (b.vy < 0) b.vy = -b.vy * 0.5; }
  }

  function updateTargets(w) {
    var T = w.table;
    T.segs.forEach(function (s) {
      if (s.kind === 'target') s.active = !s.ref.down;
    });
  }

  function step(w, dt) {
    var h = dt / SUBSTEPS;
    for (var s = 0; s < SUBSTEPS; s++) {
      updateFlippers(w, h);
      for (var i = 0; i < w.balls.length; i++) {
        var b = w.balls[i];
        stepBall(w, b, h);
        // vault release
        if (b.held && b.vaultTimer != null) {
          b.vaultTimer -= h;
          if (b.vaultTimer <= 0) {
            b.held = false; b.vaultTimer = null;
            b.x = w.table.vault.x - 6; b.y = w.table.vault.y + 26;
            b.vx = -220 - w.rng() * 80; b.vy = 520;
            w.table.vault.busy = false;
            emit(w, 'vaultRelease', { ball: b });
          }
        }
      }
      // ball-ball collisions
      for (var a = 0; a < w.balls.length; a++) {
        for (var c = a + 1; c < w.balls.length; c++) {
          var A = w.balls[a], B = w.balls[c];
          if (A.held || B.held || A.onPlunger || B.onPlunger) continue;
          var dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy), rr = A.r + B.r;
          if (d < rr && d > 1e-6) {
            var nx = dx / d, ny = dy / d, overlap = (rr - d) / 2;
            A.x -= nx * overlap; A.y -= ny * overlap; B.x += nx * overlap; B.y += ny * overlap;
            var rvn = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
            if (rvn < 0) {
              var j = -(1 + 0.85) * rvn / 2;
              A.vx -= j * nx; A.vy -= j * ny; B.vx += j * nx; B.vy += j * ny;
            }
          }
        }
      }
      w.time += h;
    }
    // anti-stuck: nudge balls that sit nearly motionless on the playfield
    w.balls.forEach(function (b) {
      if (b.held || b.onPlunger || b.captured > 0) { b.still = 0; return; }
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp < 22) b.still = (b.still || 0) + dt; else b.still = 0;
      if (b.still > 1.4) {
        b.still = 0;
        b.vy += 260; b.vx += (b.y < 110 ? -1 : (b.x < 191 ? 1 : -1)) * 220;
        emit(w, 'nudge', { x: b.x, y: b.y });
      }
    });
    // trails + decay visuals
    w.balls.forEach(function (b) {
      b.trail.push(b.x, b.y);
      if (b.trail.length > 28) b.trail.splice(0, 2);
    });
    var T = w.table;
    T.bumpers.forEach(function (x) { x.flash = Math.max(0, x.flash - dt * 3.2); });
    T.slings.forEach(function (x) { x.flash = Math.max(0, x.flash - dt * 4); });
    T.targets.forEach(function (x) { x.flash = Math.max(0, x.flash - dt * 3); });
    T.vault.flash = Math.max(0, T.vault.flash - dt * 1.5);
    if (T.spinner.spin > 0) { T.spinner.angle += dt * 30 * T.spinner.spin; T.spinner.spin = Math.max(0, T.spinner.spin - dt * 0.8); }
  }

  function launch(w, power) {
    var launched = null;
    w.balls.forEach(function (b) {
      if (b.onPlunger) {
        b.vy = -(1500 + 1250 * clamp(power, 0.15, 1));
        b.onPlunger = false;
        b.launched = true;
        launched = b;
      }
    });
    w.plunger.power = 0; w.plunger.y = 0; w.plunger.charging = false;
    return launched;
  }

  function setPlungerCharge(w, p) {
    w.plunger.power = clamp(p, 0, 1);
    w.plunger.y = w.plunger.power * 22;
  }

  var api = {
    W: W, H: H, BALL_R: BALL_R, SUBSTEPS: SUBSTEPS, REST_X: REST_X, REST_Y: REST_Y,
    createWorld: createWorld, spawnBall: spawnBall, spawnPlungerBall: spawnPlungerBall,
    step: step, launch: launch, setPlungerCharge: setPlungerCharge, updateTargets: updateTargets,
    mulberry32: mulberry32
  };
  root.PinballPhysics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
