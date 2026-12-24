/* Bolt Jam — deterministic level generator, rules engine + solver (browser + Node).
 *
 * Board: plates stacked on layers (0 = bottom). Each plate carries 1–4 bolts.
 * A bolt is BLOCKED while any still-present plate on a higher layer overlaps its position.
 * Unscrewing a free bolt sends it to a matching open Color Toolbox (capacity 3); otherwise it goes
 * into the Holding Tray (5 holes, 6 with the rewarded extra hole). When a toolbox fills it closes and
 * the next queued toolbox slides into its slot; tray bolts matching an open toolbox auto-feed into it.
 * A plate falls once all its bolts are gone. The tray overflowing (no free hole, no matching box) loses.
 *
 * Generation (constructive guarantee): plates/layers are laid out first, a legal removal order is
 * produced by always picking a currently free bolt, then bolt colours are assigned ALONG that order so
 * every bolt in it matches an open toolbox at the moment it is removed (tray never needed). Replaying
 * that order therefore always clears the board. An independent memoised DFS solver re-verifies.
 */
(function (root) {
  'use strict';

  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rnd(rng, n) { return Math.floor(rng() * n); }
  function shuffle(a, rng) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(rng, i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function r2(v) { return Math.round(v * 1000) / 1000; }

  var COLOR_NAMES = ['Ruby', 'Amber', 'Emerald', 'Cyan', 'Violet', 'Cobalt'];
  var MAX_LEVELS = 120;
  var BW = 1, BH = 1.18; // logical board size

  // ------------------------------------------------------------ difficulty ramp
  function levelParams(level) {
    var colors, layers, plates;
    if (level <= 3) { colors = 3; layers = 2; plates = 3; }
    else if (level <= 8) { colors = 3; layers = 2; plates = 4; }
    else if (level <= 16) { colors = 4; layers = 3; plates = 5; }
    else if (level <= 28) { colors = 4; layers = 3; plates = 6 + (level > 22 ? 1 : 0); }
    else if (level <= 45) { colors = 5; layers = 3; plates = 7 + (level > 36 ? 1 : 0); }
    else if (level <= 70) { colors = 5; layers = 4; plates = 9; }
    else if (level <= 95) { colors = 6; layers = 4; plates = 10; }
    else { colors = 6; layers = 4; plates = 11 + (level > 108 ? 1 : 0); }
    if (level > MAX_LEVELS) { colors = 6; layers = 4; plates = 12; }
    return { level: level, colors: colors, layers: layers, plates: plates, endless: level > MAX_LEVELS };
  }
  function dailyParams(dateStr) {
    var h = hashStr('boltjam-daily|' + dateStr);
    return { level: 0, colors: 5 + (h % 2), layers: 4, plates: 9 + (h % 3), daily: true, date: dateStr };
  }

  // ------------------------------------------------------------ geometry
  // plate: { shape:'r'|'c', x, y, w, h, rot, layer, bolts:[ids] }  (x,y centre; for 'c' w = diameter)
  function insidePlate(p, x, y, m) {
    m = m || 0;
    var dx = x - p.x, dy = y - p.y;
    if (p.rot) { var c = Math.cos(-p.rot), s = Math.sin(-p.rot); var tx = dx * c - dy * s; dy = dx * s + dy * c; dx = tx; }
    if (p.shape === 'c') return dx * dx + dy * dy <= (p.w / 2 + m) * (p.w / 2 + m);
    return Math.abs(dx) <= p.w / 2 + m && Math.abs(dy) <= p.h / 2 + m;
  }
  function corners(p) {
    var hw = p.w / 2, hh = (p.shape === 'c' ? p.w : p.h) / 2, c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(function (q) { return [p.x + q[0] * c - q[1] * s, p.y + q[0] * s + q[1] * c]; });
  }
  function overlap(a, b) { // separating axis test on (rotated) rectangles / circles approximated by bounds
    if (a.shape === 'c' || b.shape === 'c') {
      var ra = a.shape === 'c' ? a.w / 2 : Math.hypot(a.w, a.h) / 2 * 0.8, rb = b.shape === 'c' ? b.w / 2 : Math.hypot(b.w, b.h) / 2 * 0.8;
      return Math.hypot(a.x - b.x, a.y - b.y) < ra + rb;
    }
    var ca = corners(a), cb = corners(b);
    var axes = [];
    [a, b].forEach(function (p) { var r = p.rot || 0; axes.push([Math.cos(r), Math.sin(r)], [-Math.sin(r), Math.cos(r)]); });
    for (var i = 0; i < axes.length; i++) {
      var ax = axes[i], mn1 = 1e9, mx1 = -1e9, mn2 = 1e9, mx2 = -1e9;
      ca.forEach(function (q) { var d = q[0] * ax[0] + q[1] * ax[1]; mn1 = Math.min(mn1, d); mx1 = Math.max(mx1, d); });
      cb.forEach(function (q) { var d = q[0] * ax[0] + q[1] * ax[1]; mn2 = Math.min(mn2, d); mx2 = Math.max(mx2, d); });
      if (mx1 < mn2 - 0.005 || mx2 < mn1 - 0.005) return false;
    }
    return true;
  }

  var SHAPES = [
    { shape: 'r', w: 0.36, h: 0.15, n: 2, kind: 'bar2' },
    { shape: 'r', w: 0.50, h: 0.15, n: 3, kind: 'bar3' },
    { shape: 'r', w: 0.30, h: 0.30, n: 4, kind: 'square' },
    { shape: 'c', w: 0.27, h: 0.27, n: 3, kind: 'disc' },
    { shape: 'r', w: 0.32, h: 0.21, n: 2, kind: 'plate2' },
    { shape: 'r', w: 0.42, h: 0.22, n: 3, kind: 'plate3' }
  ];
  function boltSpots(p, kind) {
    var pts = [];
    if (kind === 'bar2' || kind === 'plate2') pts = [[-p.w / 2 + 0.07, 0], [p.w / 2 - 0.07, 0]];
    else if (kind === 'bar3') pts = [[-p.w / 2 + 0.065, 0], [0, 0], [p.w / 2 - 0.065, 0]];
    else if (kind === 'plate3') pts = [[-p.w / 2 + 0.07, -p.h / 2 + 0.065], [p.w / 2 - 0.07, -p.h / 2 + 0.065], [0, p.h / 2 - 0.065]];
    else if (kind === 'square') pts = [[-0.082, -0.082], [0.082, -0.082], [-0.082, 0.082], [0.082, 0.082]];
    else if (kind === 'disc') pts = [[0, -0.066], [-0.06, 0.04], [0.06, 0.04]];
    var c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
    return pts.map(function (q) { return [p.x + q[0] * c - q[1] * s, p.y + q[0] * s + q[1] * c]; });
  }

  function layout(p, rng) {
    var plates = [], bolts = [];
    var perLayer = [];
    var base = Math.ceil(p.plates / p.layers);
    var left = p.plates;
    for (var l = 0; l < p.layers; l++) { var n = Math.min(left, l === 0 ? Math.max(base, 2) : base); if (l === p.layers - 1) n = left; perLayer.push(n); left -= n; }
    for (var L = 0; L < p.layers; L++) {
      var placedHere = [];
      for (var k = 0; k < perLayer[L]; k++) {
        var ok = null;
        for (var t = 0; t < 220 && !ok; t++) {
          var sd = SHAPES[rnd(rng, SHAPES.length)];
          if (p.plates <= 4 && sd.kind === 'square') sd = SHAPES[0];
          var rot = sd.shape === 'c' ? 0 : (rng() < 0.45 ? (rng() < 0.5 ? Math.PI / 2 : 0) : (rng() - 0.5) * 0.9);
          var cand = { shape: sd.shape, w: sd.w, h: sd.h, rot: rot, kind: sd.kind, layer: L };
          var cs = corners(Object.assign({}, cand, { x: 0, y: 0 }));
          var minX = Math.min.apply(null, cs.map(function (q) { return q[0]; })), maxX = Math.max.apply(null, cs.map(function (q) { return q[0]; }));
          var minY = Math.min.apply(null, cs.map(function (q) { return q[1]; })), maxY = Math.max.apply(null, cs.map(function (q) { return q[1]; }));
          var ew = maxX - minX, eh = maxY - minY;
          if (ew > BW - 0.06 || eh > BH - 0.06) continue;
          cand.x = 0.03 + ew / 2 - minX + rng() * (BW - 0.06 - ew);
          cand.y = 0.03 + eh / 2 - minY + rng() * (BH - 0.06 - eh);
          if (placedHere.some(function (q) { return overlap(q, cand); })) continue;
          if (L > 0 && t < 170) { // encourage covering lower bolts
            var covers = bolts.some(function (b) { return b.layer < L && insidePlate(cand, b.x, b.y, 0.035); });
            if (!covers) continue;
          }
          // keep bolt spots away from bolts on the same or lower layers that are too close
          var spots = boltSpots(cand, sd.kind);
          var clash = spots.some(function (s) { return bolts.some(function (b) { return Math.hypot(b.x - s[0], b.y - s[1]) < 0.075; }); });
          if (clash && t < 200) continue;
          cand.spots = spots;
          ok = cand;
        }
        if (!ok) continue;
        ok.id = plates.length; ok.bolts = [];
        ok.spots.forEach(function (s) { var id = bolts.length; bolts.push({ id: id, x: r2(s[0]), y: r2(s[1]), plate: ok.id, layer: L, color: 0 }); ok.bolts.push(id); });
        delete ok.spots;
        plates.push(ok); placedHere.push(ok);
      }
    }
    return { plates: plates, bolts: bolts };
  }

  // ------------------------------------------------------------ rules engine (pure)
  function makeRules(board) {
    var bolts = board.bolts, plates = board.plates;
    var cover = bolts.map(function (b) { // plates that block this bolt
      var out = [];
      plates.forEach(function (p) { if (p.layer > b.layer && insidePlate(p, b.x, b.y, 0.028)) out.push(p.id); });
      return out;
    });
    return { cover: cover };
  }
  function initialState(board, opts) {
    opts = opts || {};
    var nSlots = opts.slots || 2;
    var q = board.queue.slice();
    var boxes = [];
    for (var i = 0; i < nSlots; i++) boxes.push(q.length ? { color: q.shift(), fill: 0 } : null);
    return { removed: board.bolts.map(function () { return 0; }), fallen: board.plates.map(function () { return 0; }), boxes: boxes, queue: q, tray: [], shelf: [], cap: opts.cap || 5, slots: nSlots, lost: false, won: false };
  }
  function cloneState(s) { return { removed: s.removed.slice(), fallen: s.fallen.slice(), boxes: s.boxes.map(function (b) { return b ? { color: b.color, fill: b.fill } : null; }), queue: s.queue.slice(), tray: s.tray.slice(), shelf: s.shelf.slice(), cap: s.cap, slots: s.slots, lost: s.lost, won: s.won }; }
  function platePresent(s, pid) { return !s.fallen[pid]; }
  function isBlocked(board, rules, s, bid) {
    var c = rules.cover[bid];
    for (var i = 0; i < c.length; i++) if (!s.fallen[c[i]]) return true;
    return false;
  }
  function remainingOnPlate(board, s, pid) { var p = board.plates[pid], n = 0; for (var i = 0; i < p.bolts.length; i++) if (!s.removed[p.bolts[i]]) n++; return n; }
  function boxFor(s, color) { for (var i = 0; i < s.boxes.length; i++) { var b = s.boxes[i]; if (b && b.color === color && b.fill < 3) return i; } return -1; }
  function refill(s, i, events) {
    if (s.queue.length) { s.boxes[i] = { color: s.queue.shift(), fill: 0 }; events.push({ t: 'newbox', slot: i, color: s.boxes[i].color }); }
    else s.boxes[i] = null;
  }
  function autoFeed(s, events) {
    var moved = true, guard = 0;
    while (moved && guard++ < 60) {
      moved = false;
      var pools = ['tray', 'shelf'];
      for (var pi = 0; pi < pools.length && !moved; pi++) {
        var pool = s[pools[pi]];
        for (var k = 0; k < pool.length; k++) {
          var bi = boxFor(s, pool[k].color);
          if (bi >= 0) {
            var item = pool.splice(k, 1)[0];
            s.boxes[bi].fill++;
            events.push({ t: 'feed', from: pools[pi], idx: k, bolt: item.id, color: item.color, slot: bi });
            if (s.boxes[bi].fill >= 3) { events.push({ t: 'close', slot: bi, color: s.boxes[bi].color }); refill(s, bi, events); }
            moved = true; break;
          }
        }
      }
    }
  }
  function settlePlates(board, s, events) {
    var changed = true, guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (var p = 0; p < board.plates.length; p++) {
        if (!s.fallen[p] && remainingOnPlate(board, s, p) === 0) { s.fallen[p] = 1; events.push({ t: 'fall', plate: p }); changed = true; }
      }
    }
  }
  function checkEnd(board, s) {
    s.won = s.removed.every(function (r) { return r; });
    if (!s.won) {
      // lose when tray is full and no free bolt can go to an open toolbox (next tap would overflow)
      if (s.tray.length >= s.cap) s.stuck = true; else s.stuck = false;
    }
  }
  // returns { ok, reason, events }
  function unscrew(board, rules, s, bid) {
    var events = [];
    if (s.removed[bid]) return { ok: false, reason: 'gone', events: events };
    if (isBlocked(board, rules, s, bid)) return { ok: false, reason: 'blocked', events: events };
    var color = board.bolts[bid].color;
    var bi = boxFor(s, color);
    if (bi < 0 && s.tray.length >= s.cap) return { ok: false, reason: 'trayfull', events: events };
    s.removed[bid] = 1;
    if (bi >= 0) {
      s.boxes[bi].fill++;
      events.push({ t: 'box', bolt: bid, color: color, slot: bi });
      if (s.boxes[bi].fill >= 3) { events.push({ t: 'close', slot: bi, color: color }); refill(s, bi, events); autoFeed(s, events); }
    } else {
      s.tray.push({ id: bid, color: color });
      events.push({ t: 'tray', bolt: bid, color: color, idx: s.tray.length - 1 });
    }
    settlePlates(board, s, events);
    checkEnd(board, s);
    return { ok: true, events: events };
  }
  function canLose(board, rules, s) { // tray full AND no accessible bolt matches an open box
    if (s.tray.length < s.cap) return false;
    for (var i = 0; i < board.bolts.length; i++) {
      if (s.removed[i] || isBlocked(board, rules, s, i)) continue;
      if (boxFor(s, board.bolts[i].color) >= 0) return false;
    }
    return true;
  }
  function freeBolts(board, rules, s) {
    var out = [];
    for (var i = 0; i < board.bolts.length; i++) if (!s.removed[i] && !isBlocked(board, rules, s, i)) out.push(i);
    return out;
  }

  // boosters (pure)
  function addHole(s) { if (s.cap >= 6) return false; s.cap = 6; return true; }
  function addToolbox(s, events) {
    events = events || [];
    if (s.slots >= 3 || !s.queue.length) return false;
    s.slots = 3; s.boxes.push({ color: s.queue.shift(), fill: 0 });
    events.push({ t: 'newbox', slot: 2, color: s.boxes[2].color });
    autoFeed(s, events);
    return true;
  }
  function revive(s, events) { // move up to 3 tray bolts onto the magnetic shelf
    events = events || [];
    var n = Math.min(3, s.tray.length);
    for (var i = 0; i < n; i++) { var it = s.tray.pop(); s.shelf.push(it); events.push({ t: 'shelf', bolt: it.id, color: it.color }); }
    autoFeed(s, events);
    return n;
  }

  // ------------------------------------------------------------ generation
  function removalOrder(board, rules, rng) {
    var s = initialState(board);
    var order = [];
    while (order.length < board.bolts.length) {
      var free = freeBolts(board, rules, s);
      if (!free.length) return null;
      var b = free[rnd(rng, free.length)];
      s.removed[b] = 1; order.push(b);
      settlePlates(board, s, []);
    }
    return order;
  }
  function assignColors(board, order, rng) {
    var total = order.length, groups = total / 3, C = board.colors;
    var per = []; for (var c = 0; c < C; c++) per.push(1);
    for (var g = C; g < groups; g++) per[rnd(rng, C)]++;
    var queue = []; for (var c2 = 0; c2 < C; c2++) for (var k = 0; k < per[c2]; k++) queue.push(c2);
    shuffle(queue, rng);
    board.queue = queue;
    var s = initialState(board);
    // replay the order, choosing for each bolt an open toolbox colour (simulate exact box dynamics)
    for (var i = 0; i < order.length; i++) {
      var open = [];
      s.boxes.forEach(function (b, idx) { if (b && b.fill < 3) open.push(idx); });
      // weight: prefer continuing a partially filled box sometimes, to create runs
      var pick = open[rnd(rng, open.length)];
      if (rng() < 0.35) { var part = open.filter(function (ix) { return s.boxes[ix].fill > 0; }); if (part.length) pick = part[0]; }
      var color = s.boxes[pick].color;
      board.bolts[order[i]].color = color;
      var dest = boxFor(s, color); // same routing rule as gameplay: first matching open toolbox
      s.boxes[dest].fill++;
      if (s.boxes[dest].fill >= 3) refill(s, dest, []);
      s.removed[order[i]] = 1;
      settlePlates(board, s, []);
    }
  }

  function build(p, seedStr) {
    for (var attempt = 0; attempt < 60; attempt++) {
      var rng = mulberry32(hashStr(seedStr + '|' + attempt));
      var lay = layout(p, rng);
      if (lay.plates.length < Math.min(p.plates, 3)) continue;
      // trim bolts so total is a multiple of 3 (remove bolts from plates with >1 bolt)
      var guard = 0;
      while (lay.bolts.length % 3 !== 0 && guard++ < 10) {
        var cands = lay.plates.filter(function (pl) { return pl.bolts.length > 1; });
        if (!cands.length) break;
        var pl = cands[rnd(rng, cands.length)];
        var bid = pl.bolts.pop();
        lay.bolts[bid].dead = true;
      }
      if (lay.bolts.length % 3 !== 0) continue;
      // compact dead bolts
      var map = {}, bolts = [];
      lay.bolts.forEach(function (b) { if (!b.dead) { map[b.id] = bolts.length; b.id = bolts.length; bolts.push(b); } });
      lay.plates.forEach(function (pl) { pl.bolts = pl.bolts.map(function (id) { return map[id]; }); });
      lay.plates = lay.plates.filter(function (pl) { return pl.bolts.length; });
      lay.plates.forEach(function (pl, i) { pl.bolts.forEach(function (id) { bolts[id].plate = i; }); pl.id = i; });
      if (bolts.length < p.colors * 3) continue;
      // centre the assembly on the pegboard and scale it up (uniformly) to fill the board nicely
      (function () {
        var xs = [], ys = [];
        lay.plates.forEach(function (pl) { corners(pl).forEach(function (q) { xs.push(q[0]); ys.push(q[1]); }); });
        if (!xs.length) return;
        var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
        var k = Math.min((BW - 0.06) / Math.max(0.01, maxX - minX), (BH - 0.06) / Math.max(0.01, maxY - minY), 1.45);
        k = Math.max(1, k);
        var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
        lay.plates.forEach(function (pl) { pl.x = BW / 2 + (pl.x - cx) * k; pl.y = BH / 2 + (pl.y - cy) * k; pl.w *= k; pl.h *= k; });
        bolts.forEach(function (b) { b.x = r2(BW / 2 + (b.x - cx) * k); b.y = r2(BH / 2 + (b.y - cy) * k); });
      })();
      var board = {
        colors: p.colors, layers: p.layers, params: p, seed: seedStr,
        plates: lay.plates.map(function (pl) { return { id: pl.id, shape: pl.shape, kind: pl.kind, x: r2(pl.x), y: r2(pl.y), w: pl.w, h: pl.h, rot: r2(pl.rot), layer: pl.layer, bolts: pl.bolts.slice(), mat: 0 }; }),
        bolts: bolts.map(function (b) { return { id: b.id, x: b.x, y: b.y, plate: b.plate, layer: b.layer, color: 0 }; }),
        queue: []
      };
      var rules = makeRules(board);
      var order = removalOrder(board, rules, rng);
      if (!order) continue;
      assignColors(board, order, rng);
      board.plates.forEach(function (pl, i) { pl.mat = (i + Math.floor(rng() * 6)) % 6; });
      board.solution = order;
      var v = validate(board);
      if (v.length) continue;
      var rep = replay(board, order);
      if (!rep.ok) continue;
      if (attempt < 50) { // insist on real layering: enough bolts hidden under higher plates
        var cov = 0; rules.cover.forEach(function (c) { if (c.length) cov++; });
        if (cov < (p.layers >= 3 ? 2 : 1)) continue;
      }
      return board;
    }
    return null;
  }
  function levelFor(level) { return build(levelParams(level), 'classic|' + level); }
  function dailyFor(dateStr) { return build(dailyParams(dateStr), 'daily|' + dateStr); }

  // ------------------------------------------------------------ validation / solvers
  function validate(board) {
    var errs = [], counts = {};
    board.bolts.forEach(function (b) { counts[b.color] = (counts[b.color] || 0) + 1; });
    for (var c = 0; c < board.colors; c++) if (!counts[c] || counts[c] % 3 !== 0) errs.push('colour ' + c + ' count ' + (counts[c] || 0) + ' not a positive multiple of 3');
    Object.keys(counts).forEach(function (c) { if (+c >= board.colors) errs.push('unexpected colour ' + c); });
    var q = {}; board.queue.forEach(function (c) { q[c] = (q[c] || 0) + 3; });
    for (var c2 = 0; c2 < board.colors; c2++) if ((q[c2] || 0) !== (counts[c2] || 0)) errs.push('queue mismatch colour ' + c2);
    var seen = {};
    board.plates.forEach(function (p) { p.bolts.forEach(function (id) { seen[id] = (seen[id] || 0) + 1; }); });
    board.bolts.forEach(function (b) { if (seen[b.id] !== 1) errs.push('bolt ' + b.id + ' plate membership'); });
    return errs;
  }
  function replay(board, order, opts) {
    var rules = makeRules(board), s = initialState(board, opts);
    var trayPeak = 0, fell = 0;
    for (var i = 0; i < order.length; i++) {
      var r = unscrew(board, rules, s, order[i]);
      if (!r.ok) return { ok: false, at: i, reason: r.reason };
      trayPeak = Math.max(trayPeak, s.tray.length);
      r.events.forEach(function (e) { if (e.t === 'fall') fell++; });
    }
    return { ok: s.removed.every(function (x) { return x; }) && s.fallen.every(function (x) { return x; }), trayPeak: trayPeak, platesFallen: fell, moves: order.length };
  }
  // Independent DFS solver with memoisation on (removed-set, tray, boxes, queue ptr). Finds SOME solution.
  function solve(board, opts) {
    opts = opts || {};
    var maxNodes = opts.maxNodes || 300000;
    var rules = makeRules(board);
    var seen = new Set(), nodes = 0, path = [];
    var N = board.bolts.length;
    function key(s) {
      var m = '';
      for (var i = 0; i < N; i++) m += s.removed[i];
      return m + '|' + s.tray.map(function (t) { return t.color; }).sort().join('') + '|' + s.boxes.map(function (b) { return b ? b.color + '.' + b.fill : 'x'; }).join(',') + '|' + s.queue.join('');
    }
    function dfs(s) {
      if (s.removed.every(function (x) { return x; })) return true;
      if (++nodes > maxNodes) return false;
      var k = key(s); if (seen.has(k)) return false; seen.add(k);
      var free = freeBolts(board, rules, s);
      // move ordering: bolts that go straight into a box first; prefer completing boxes; then tray with most free holes
      free.sort(function (a, b) {
        return score(s, b) - score(s, a);
      });
      for (var i = 0; i < free.length; i++) {
        var t = cloneState(s);
        var r = unscrew(board, rules, t, free[i]);
        if (!r.ok) continue;
        path.push(free[i]);
        if (dfs(t)) return true;
        path.pop();
        if (nodes > maxNodes) return false;
      }
      return false;
    }
    function score(s, b) {
      var c = board.bolts[b].color, bi = boxFor(s, c);
      var sc = 0;
      if (bi >= 0) sc += 10 + s.boxes[bi].fill * 3;
      else sc -= s.tray.length * 2;
      // prefer bolts on plates that are nearly released
      var rem = remainingOnPlate(board, s, board.bolts[b].plate);
      if (rem === 1) sc += 2;
      return sc;
    }
    var ok = dfs(initialState(board, opts));
    return { solved: ok, solution: ok ? path.slice() : null, nodes: nodes };
  }
  // Hint: a free bolt that goes straight into an open toolbox, preferring one that releases a plate.
  function hint(board, rules, s) {
    var free = freeBolts(board, rules, s);
    var best = -1, bs = -1e9;
    free.forEach(function (b) {
      var c = board.bolts[b].color, bi = boxFor(s, c), sc = 0;
      if (bi >= 0) sc += 10 + s.boxes[bi].fill * 2; else sc -= 5 + s.tray.length;
      if (remainingOnPlate(board, s, board.bolts[b].plate) === 1) sc += 3;
      if (sc > bs) { bs = sc; best = b; }
    });
    return best;
  }

  var api = {
    COLOR_NAMES: COLOR_NAMES, MAX_LEVELS: MAX_LEVELS, BW: BW, BH: BH,
    hashStr: hashStr, mulberry32: mulberry32,
    levelParams: levelParams, dailyParams: dailyParams, levelFor: levelFor, dailyFor: dailyFor, build: build,
    makeRules: makeRules, initialState: initialState, cloneState: cloneState, isBlocked: isBlocked, insidePlate: insidePlate,
    unscrew: unscrew, freeBolts: freeBolts, boxFor: boxFor, remainingOnPlate: remainingOnPlate, canLose: canLose, autoFeed: autoFeed,
    addHole: addHole, addToolbox: addToolbox, revive: revive, settlePlates: settlePlates,
    validate: validate, replay: replay, solve: solve, hint: hint
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BoltLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
