/* Brick Nova — sub-stepped swipe brick-breaker physics (pure, no DOM; browser + Node).
 * World units: 420 wide. Grid: 7 columns x 9 rows of CELL-sized cells.
 * Balls fly at constant speed; 4 sub-steps per rendered frame; circle-vs-AABB,
 * circle-vs-triangle and circle-vs-convex-hex collisions; anti-horizontal-stall clamp. */
(function (root) {
  'use strict';
  var COLS = 7, ROWS = 9, CELL = 60;
  var W = COLS * CELL;            // 420
  var GRID_TOP = 8;
  var FLOOR = GRID_TOP + ROWS * CELL; // 548
  var H = FLOOR + 62;             // 610
  var BALL_R = 8.5;
  var SPEED = 900;
  var SUBSTEPS = 4;
  var GAP = 3;
  var MIN_ANGLE = 14 * Math.PI / 180; // min |angle| from horizontal
  var MIN_AIM = 16 * Math.PI / 180;   // min aim elevation from horizontal

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  function cellX(c) { return c * CELL; }
  function cellY(r) { return GRID_TOP + r * CELL; }

  // Brick geometry. shape: 'sq' | 'tri' (tri = 0..3 corner index of the right angle: 0 TL,1 TR,2 BR,3 BL) | 'hex' (2x2 boss)
  function brickPoly(b) {
    var x = cellX(b.c) + GAP, y = cellY(b.r) + GAP, s = CELL - 2 * GAP;
    if (b.shape === 'tri') {
      var x1 = x + s, y1 = y + s;
      if (b.tri === 0) return [[x, y], [x1, y], [x, y1]];
      if (b.tri === 1) return [[x, y], [x1, y], [x1, y1]];
      if (b.tri === 2) return [[x1, y], [x1, y1], [x, y1]];
      return [[x, y], [x1, y1], [x, y1]];
    }
    if (b.shape === 'hex') {
      var w = 2 * CELL - 2 * GAP, cx = x + w / 2, cy = y + w / 2, rx = w / 2, ry = w / 2;
      var pts = [];
      for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a) * 0.98]); }
      return pts;
    }
    return [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
  }
  function brickCenter(b) {
    var p = brickPoly(b), cx = 0, cy = 0;
    for (var i = 0; i < p.length; i++) { cx += p[i][0]; cy += p[i][1]; }
    return [cx / p.length, cy / p.length];
  }
  function brickAABB(b) {
    var x = cellX(b.c), y = cellY(b.r), n = b.shape === 'hex' ? 2 : 1;
    return [x, y, x + n * CELL, y + n * CELL];
  }

  function pointInPoly(px, py, p) {
    var inside = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      var xi = p[i][0], yi = p[i][1], xj = p[j][0], yj = p[j][1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  // Returns contact {nx, ny, depth} or null. Normal points from shape toward circle.
  function circlePoly(cx, cy, r, p) {
    var best = Infinity, bx = 0, by = 0, bi = 0, bt = 0;
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length];
      var ex = b[0] - a[0], ey = b[1] - a[1];
      var t = ((cx - a[0]) * ex + (cy - a[1]) * ey) / (ex * ex + ey * ey);
      t = clamp(t, 0, 1);
      var qx = a[0] + ex * t, qy = a[1] + ey * t;
      var d = Math.hypot(cx - qx, cy - qy);
      if (d < best) { best = d; bx = qx; by = qy; bi = i; bt = t; }
    }
    var inside = pointInPoly(cx, cy, p);
    if (!inside && best >= r) return null;
    var nx, ny;
    if (best < 1e-6) {
      var e0 = p[bi], e1 = p[(bi + 1) % p.length];
      nx = e1[1] - e0[1]; ny = e0[0] - e1[0];
      var L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      // orient outward: polygon is CCW in screen coords? compute centroid side
      var c = [0, 0]; for (var k = 0; k < p.length; k++) { c[0] += p[k][0]; c[1] += p[k][1]; }
      c[0] /= p.length; c[1] /= p.length;
      if ((bx - c[0]) * nx + (by - c[1]) * ny < 0) { nx = -nx; ny = -ny; }
      return { nx: nx, ny: ny, depth: r + best };
    }
    nx = (cx - bx) / best; ny = (cy - by) / best;
    if (inside) return { nx: -nx, ny: -ny, depth: r + best };
    return { nx: nx, ny: ny, depth: r - best };
  }

  function createWorld(opts) {
    opts = opts || {};
    return {
      bricks: [], orbs: [], balls: [], events: [],
      rng: mulberry32(opts.seed || 1),
      launchX: W / 2,
      nextLaunchX: null,
      toLaunch: 0, launchTimer: 0, dirX: 0, dirY: -1, launchCount: 0,
      flying: false, time: 0, hits: 0, shattered: 0, nanCount: 0
    };
  }

  function addBrick(w, c, r, hp, shape, tri, extra) {
    var b = { c: c, r: r, hp: hp, maxHp: hp, shape: shape || 'sq', tri: tri || 0, boss: false, shield: 0, flash: 0, dead: false };
    if (extra) for (var k in extra) b[k] = extra[k];
    w.bricks.push(b);
    return b;
  }
  function brickAt(w, c, r) {
    for (var i = 0; i < w.bricks.length; i++) {
      var b = w.bricks[i]; if (b.dead) continue;
      var n = b.shape === 'hex' ? 2 : 1;
      if (c >= b.c && c < b.c + n && r >= b.r && r < b.r + n) return b;
    }
    return null;
  }
  function orbAt(w, c, r) {
    for (var i = 0; i < w.orbs.length; i++) { var o = w.orbs[i]; if (!o.taken && o.c === c && o.r === r) return o; }
    return null;
  }

  function clampAngle(vx, vy, minA) {
    var sp = Math.hypot(vx, vy);
    if (!(sp > 0)) return [0, -SPEED];
    var s = Math.sin(minA) * sp;
    if (Math.abs(vy) < s) {
      vy = (vy < 0 ? -1 : 1) * s;
      var ax = Math.sqrt(Math.max(0, sp * sp - vy * vy));
      vx = (vx < 0 ? -1 : 1) * ax;
    }
    // also avoid perfectly vertical ping-pong between side walls? fine.
    return [vx, vy];
  }

  function launch(w, dx, dy, count, stagger) {
    var L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    if (dy > -Math.sin(MIN_AIM)) { dy = -Math.sin(MIN_AIM); dx = (dx < 0 ? -1 : 1) * Math.cos(MIN_AIM); }
    w.dirX = dx; w.dirY = dy;
    w.toLaunch = count; w.launchCount = count;
    w.launchTimer = 0; w.stagger = stagger == null ? 0.045 : stagger;
    w.flying = true; w.nextLaunchX = null; w.landed = 0;
    w.launchFromX = w.launchX;
  }
  function spawnBall(w) {
    var b = { x: w.launchFromX, y: FLOOR - BALL_R - 0.5, vx: w.dirX * SPEED, vy: w.dirY * SPEED, r: BALL_R, trail: [], splitCd: 0 };
    w.balls.push(b);
    w.events.push({ type: 'launch' });
    return b;
  }

  function damage(w, b, dmg, src) {
    if (b.dead) return;
    if (b.boss && b.shield > 0 && src !== 'laser') {
      b.shield -= 1; b.flash = 1;
      w.events.push({ type: 'shield', brick: b });
      if (b.shield > 0) return;
      w.events.push({ type: 'shieldBreak', brick: b });
      return;
    }
    if (b.boss && b.shield > 0 && src === 'laser') { b.shield = Math.max(0, b.shield - dmg); if (b.shield > 0) { w.events.push({ type: 'shield', brick: b }); return; } w.events.push({ type: 'shieldBreak', brick: b }); return; }
    b.hp -= dmg; b.flash = 1;
    w.events.push({ type: 'hit', brick: b });
    if (b.hp <= 0) {
      b.hp = 0; b.dead = true; w.shattered++;
      w.events.push({ type: b.boss ? 'bossBreak' : 'shatter', brick: b });
    }
  }

  function collectOrb(w, o, ball) {
    o.taken = true;
    if (o.type === 'plus') { w.events.push({ type: 'plus', orb: o }); }
    else if (o.type === 'laserH' || o.type === 'laserV') {
      w.events.push({ type: 'laser', orb: o, horiz: o.type === 'laserH' });
      var dmg = o.dmg || 1;
      for (var i = 0; i < w.bricks.length; i++) {
        var b = w.bricks[i]; if (b.dead) continue;
        var n = b.shape === 'hex' ? 2 : 1;
        if (o.type === 'laserH' ? (o.r >= b.r && o.r < b.r + n) : (o.c >= b.c && o.c < b.c + n)) damage(w, b, dmg, 'laser');
      }
    } else if (o.type === 'split') {
      w.events.push({ type: 'split', orb: o });
      if (ball) redirectUp(w, ball);
    }
  }
  function redirectUp(w, ball) {
    var a = -Math.PI / 2 + (w.rng() - 0.5) * 1.9; // upward fan
    ball.vx = Math.cos(a) * SPEED; ball.vy = Math.sin(a) * SPEED;
    var c = clampAngle(ball.vx, ball.vy, MIN_ANGLE); ball.vx = c[0]; ball.vy = c[1];
    ball.splitCd = 0.25;
  }

  function collideBall(w, ball) {
    for (var i = 0; i < w.bricks.length; i++) {
      var b = w.bricks[i]; if (b.dead) continue;
      var bb = brickAABB(b);
      if (ball.x + ball.r < bb[0] || ball.x - ball.r > bb[2] || ball.y + ball.r < bb[1] || ball.y - ball.r > bb[3]) continue;
      var hit = circlePoly(ball.x, ball.y, ball.r, brickPoly(b));
      if (!hit) continue;
      ball.x += hit.nx * (hit.depth + 0.01);
      ball.y += hit.ny * (hit.depth + 0.01);
      var vn = ball.vx * hit.nx + ball.vy * hit.ny;
      if (vn < 0) { ball.vx -= 2 * vn * hit.nx; ball.vy -= 2 * vn * hit.ny; }
      var c = clampAngle(ball.vx, ball.vy, MIN_ANGLE); ball.vx = c[0]; ball.vy = c[1];
      w.hits++;
      damage(w, b, 1, 'ball');
    }
    for (var j = 0; j < w.orbs.length; j++) {
      var o = w.orbs[j]; if (o.taken) continue;
      var ox = cellX(o.c) + CELL / 2, oy = cellY(o.r) + CELL / 2;
      if (Math.hypot(ball.x - ox, ball.y - oy) < ball.r + 15) collectOrb(w, o, ball);
    }
  }

  function substep(w, h) {
    // launch queue
    if (w.toLaunch > 0) {
      w.launchTimer -= h;
      while (w.toLaunch > 0 && w.launchTimer <= 0) { spawnBall(w); w.toLaunch--; w.launchTimer += w.stagger; }
    }
    for (var i = 0; i < w.balls.length; i++) {
      var ball = w.balls[i];
      if (ball.splitCd > 0) ball.splitCd -= h;
      ball.x += ball.vx * h; ball.y += ball.vy * h;
      if (ball.x < ball.r) { ball.x = ball.r; if (ball.vx < 0) ball.vx = -ball.vx; w.events.push({ type: 'wall' }); }
      if (ball.x > W - ball.r) { ball.x = W - ball.r; if (ball.vx > 0) ball.vx = -ball.vx; w.events.push({ type: 'wall' }); }
      if (ball.y < ball.r) { ball.y = ball.r; if (ball.vy < 0) ball.vy = -ball.vy; w.events.push({ type: 'wall' }); }
      collideBall(w, ball);
      // safety clamp in bounds
      ball.x = clamp(ball.x, ball.r, W - ball.r);
      if (ball.y < ball.r) ball.y = ball.r;
      if (ball.y >= FLOOR - ball.r && ball.vy > 0) {
        ball.landed = true;
        if (w.nextLaunchX == null) w.nextLaunchX = clamp(ball.x, ball.r + 2, W - ball.r - 2);
        w.landed++;
      }
      if (!isFinite(ball.x) || !isFinite(ball.y) || !isFinite(ball.vx) || !isFinite(ball.vy)) w.nanCount++;
    }
    if (w.balls.some(function (b) { return b.landed; })) w.balls = w.balls.filter(function (b) { return !b.landed; });
  }

  // step one frame (dt seconds). Returns true when volley finished this frame.
  function step(w, dt) {
    if (!w.flying) return false;
    w.time += dt;
    var h = dt / SUBSTEPS;
    for (var s = 0; s < SUBSTEPS; s++) substep(w, h);
    for (var i = 0; i < w.bricks.length; i++) if (w.bricks[i].flash > 0) w.bricks[i].flash = Math.max(0, w.bricks[i].flash - dt * 6);
    if (w.toLaunch === 0 && w.balls.length === 0) {
      w.flying = false;
      if (w.nextLaunchX != null) w.launchX = w.nextLaunchX;
      return true;
    }
    return false;
  }

  function recall(w) {
    if (!w.flying) return;
    if (w.nextLaunchX == null) {
      var lowest = null;
      for (var i = 0; i < w.balls.length; i++) if (!lowest || w.balls[i].y > lowest.y) lowest = w.balls[i];
      w.nextLaunchX = lowest ? clamp(lowest.x, BALL_R + 2, W - BALL_R - 2) : w.launchFromX;
    }
    w.toLaunch = 0; w.balls = [];
    w.flying = false;
    w.launchX = w.nextLaunchX;
  }

  // Aim preview: dotted path with wall + first brick reflection.
  function traceAim(w, dx, dy, maxLen) {
    var L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    if (dy > -Math.sin(MIN_AIM)) { dy = -Math.sin(MIN_AIM); dx = (dx < 0 ? -1 : 1) * Math.cos(MIN_AIM); }
    var x = w.launchX, y = FLOOR - BALL_R - 0.5;
    var pts = [[x, y]], left = maxLen || 900, bounced = 0, stepLen = 3;
    var polys = [];
    for (var i = 0; i < w.bricks.length; i++) if (!w.bricks[i].dead) polys.push({ b: w.bricks[i], p: brickPoly(w.bricks[i]), bb: brickAABB(w.bricks[i]) });
    while (left > 0 && bounced < 2) {
      var nx = x + dx * stepLen, ny = y + dy * stepLen;
      if (nx < BALL_R) { nx = BALL_R + (BALL_R - nx); dx = -dx; bounced++; pts.push([nx, ny]); }
      if (nx > W - BALL_R) { nx = (W - BALL_R) - (nx - (W - BALL_R)); dx = -dx; bounced++; pts.push([nx, ny]); }
      if (ny < BALL_R) { ny = BALL_R + (BALL_R - ny); dy = -dy; bounced++; pts.push([nx, ny]); }
      var hitAny = false;
      for (var k = 0; k < polys.length; k++) {
        var q = polys[k];
        if (nx + BALL_R < q.bb[0] || nx - BALL_R > q.bb[2] || ny + BALL_R < q.bb[1] || ny - BALL_R > q.bb[3]) continue;
        var hit = circlePoly(nx, ny, BALL_R, q.p);
        if (hit) {
          var vn = dx * hit.nx + dy * hit.ny;
          if (vn < 0) { dx -= 2 * vn * hit.nx; dy -= 2 * vn * hit.ny; }
          nx += hit.nx * 1.5; ny += hit.ny * 1.5;
          bounced++; pts.push([nx, ny]); hitAny = true; break;
        }
      }
      x = nx; y = ny; left -= stepLen;
      if (ny > FLOOR) break;
      if (hitAny && bounced >= 2) break;
    }
    pts.push([x, y]);
    return { pts: pts, dx: dx, dy: dy };
  }

  // ---------------- Level / wave generation ----------------
  // Stages: deterministic patterned formations. Returns {bricks:[{c,r,hp,shape,tri,boss,shield}], orbs:[...]}
  function stageData(n) {
    var rng = mulberry32(hashStr('brick-nova-stage-' + n));
    var boss = n % 5 === 0;
    var baseHp = Math.max(1, Math.round(1 + n * 0.85));
    var pattern = (n - 1) % 8;
    var rowsUsed = Math.min(5, 2 + Math.floor(n / 6));
    var bricks = [], orbs = [];
    var occ = {};
    function put(c, r, hp, shape, tri) {
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS - 2) return;
      if (occ[c + ',' + r]) return;
      occ[c + ',' + r] = 1;
      bricks.push({ c: c, r: r, hp: hp, shape: shape || 'sq', tri: tri || 0, boss: false, shield: 0 });
    }
    var bc = 2 + Math.floor(rng() * 2), br = 0; // boss origin (2x2) cols bc..bc+1
    function blockedByBoss(c, r) { return boss && c >= bc && c <= bc + 1 && r >= br && r <= br + 1; }
    for (var r = 0; r < rowsUsed; r++) {
      for (var c = 0; c < COLS; c++) {
        if (blockedByBoss(c, r)) continue;
        var on = false, tri = false, tk = 0;
        var mid = 3;
        switch (pattern) {
          case 0: on = true; break;                                   // solid wall
          case 1: on = Math.abs(c - mid) <= r + 1 && r < 4; if ((c + r) % 2 === 1 && n > 3) tri = true; break; // pyramid
          case 2: on = (c + r) % 2 === 0; break;                       // checker
          case 3: on = c === r || c === COLS - 1 - r || r === 0; break;  // V
          case 4: on = r === 0 || r === rowsUsed - 1 || c === 0 || c === COLS - 1; break; // frame
          case 5: on = Math.abs(c - mid) + Math.abs(r - 1) <= 2; if (Math.abs(c - mid) + Math.abs(r - 1) === 2) { tri = true; tk = (c < mid ? (r < 1 ? 0 : 3) : (r < 1 ? 1 : 2)); } break; // diamond
          case 6: on = (c + r) % 3 !== 0 || r === 1; if (c % 3 === 2) tri = true; break; // stripes
          default: on = rng() < 0.7; if (rng() < 0.25) tri = true;
        }
        if (!on) continue;
        var hp = Math.max(1, Math.round(baseHp * (0.7 + rng() * 0.6)));
        if (tri && !tk) tk = Math.floor(rng() * 4);
        put(c, r, hp, tri ? 'tri' : 'sq', tk);
      }
    }
    if (boss) {
      var bhp = Math.round(baseHp * 4 + 6);
      bricks.push({ c: bc, r: br, hp: bhp, shape: 'hex', tri: 0, boss: true, shield: 2 + Math.floor(n / 10) });
      occ[bc + ',' + br] = occ[(bc + 1) + ',' + br] = occ[bc + ',' + (br + 1)] = occ[(bc + 1) + ',' + (br + 1)] = 2;
    }
    // ensure some bricks exist
    if (!bricks.length) put(3, 0, baseHp);
    // orbs in empty cells in rows 0..rowsUsed
    var orbCount = 1 + (rng() < 0.55 ? 1 : 0) + (n > 12 && rng() < 0.4 ? 1 : 0);
    var types = ['plus', 'plus', 'laserH', 'laserV', 'split'];
    for (var t = 0; t < orbCount; t++) {
      for (var tries = 0; tries < 30; tries++) {
        var oc = Math.floor(rng() * COLS), orr = Math.floor(rng() * (rowsUsed + 1));
        if (occ[oc + ',' + orr] || orbs.some(function (o) { return o.c === oc && o.r === orr; })) continue;
        orbs.push({ c: oc, r: orr, type: types[Math.floor(rng() * types.length)] });
        break;
      }
    }
    if (!orbs.some(function (o) { return o.type === 'plus'; }) && n % 2 === 1) {
      for (var c2 = 0; c2 < COLS; c2++) { var rr = rowsUsed; if (!occ[c2 + ',' + rr] && !orbs.some(function (o) { return o.c === c2 && o.r === rr; })) { orbs.push({ c: c2, r: rr, type: 'plus' }); break; } }
    }
    var balls = 2 + Math.floor(n * 0.9);
    return { bricks: bricks, orbs: orbs, balls: balls, boss: boss, baseHp: baseHp };
  }

  // Endless / daily wave row. wave starts at 1.
  function waveRow(rng, wave, hpScale) {
    var bricks = [], orbs = [];
    var hp = Math.max(1, Math.round(wave * (hpScale || 1)));
    var fill = Math.min(0.8, 0.45 + wave * 0.015);
    var count = 0;
    for (var c = 0; c < COLS; c++) {
      if (rng() < fill) {
        var tri = rng() < 0.18;
        bricks.push({ c: c, r: 0, hp: Math.max(1, Math.round(hp * (0.75 + rng() * 0.5))), shape: tri ? 'tri' : 'sq', tri: Math.floor(rng() * 4), boss: false, shield: 0 });
        count++;
      }
    }
    if (!count) bricks.push({ c: Math.floor(rng() * COLS), r: 0, hp: hp, shape: 'sq', tri: 0, boss: false, shield: 0 });
    if (wave % 7 === 0) { // boss hex in endless every 7th wave
      var bc = Math.floor(rng() * (COLS - 1));
      bricks = bricks.filter(function (b) { return !(b.c === bc || b.c === bc + 1); });
      bricks.push({ c: bc, r: 0, hp: hp * 3, shape: 'hex', tri: 0, boss: true, shield: 2 });
    }
    var empty = [];
    for (var c2 = 0; c2 < COLS; c2++) {
      var used = bricks.some(function (b) { var n = b.shape === 'hex' ? 2 : 1; return c2 >= b.c && c2 < b.c + n; });
      if (!used) empty.push(c2);
    }
    if (empty.length) {
      var pick = empty[Math.floor(rng() * empty.length)];
      var types = wave % 3 === 0 ? ['plus'] : ['plus', 'plus', 'laserH', 'laserV', 'split'];
      orbs.push({ c: pick, r: 0, type: types[Math.floor(rng() * types.length)] });
      if (empty.length > 2 && rng() < 0.3) {
        var pick2 = empty[Math.floor(rng() * empty.length)];
        if (pick2 !== pick) orbs.push({ c: pick2, r: 0, type: ['laserH', 'laserV', 'split'][Math.floor(rng() * 3)] });
      }
    }
    return { bricks: bricks, orbs: orbs };
  }

  var api = {
    COLS: COLS, ROWS: ROWS, CELL: CELL, W: W, H: H, GRID_TOP: GRID_TOP, FLOOR: FLOOR, BALL_R: BALL_R, SPEED: SPEED,
    SUBSTEPS: SUBSTEPS, MIN_ANGLE: MIN_ANGLE, GAP: GAP,
    mulberry32: mulberry32, hashStr: hashStr, clamp: clamp, clampAngle: clampAngle,
    createWorld: createWorld, addBrick: addBrick, brickAt: brickAt, orbAt: orbAt, brickPoly: brickPoly, brickCenter: brickCenter,
    launch: launch, step: step, recall: recall, traceAim: traceAim, damage: damage, collectOrb: collectOrb,
    stageData: stageData, waveRow: waveRow, circlePoly: circlePoly, pointInPoly: pointInPoly
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickPhysics = api;
})(typeof window !== 'undefined' ? window : globalThis);
