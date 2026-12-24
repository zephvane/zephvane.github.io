/* Relic Match — Layered Triple-Tile Match (Sunlit Jade & Ivory Sanctuary)
 * Offline-first HTML5 canvas. Guaranteed-solvable constructive reverse-peel generator,
 * 7-slot dock, Zen Combo streaks, 120 hand-ramped levels + Endless Sanctuary,
 * persistent save, Weekly Leagues / Daily Sanctuary Board, compliant AdMob hooks.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'relicMatchSave.v1';
  var MAX_LEVELS = 120;
  var COMBO_WINDOW = 6500;

  // ------------------------------------------------------------------ utils
  function hashStr(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function localDateStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  var audio = window.RelicAudio || { play: function () {}, setEnabled: function () {}, unlock: function () {} };
  var ads = window.AdManager;

  // ------------------------------------------------------------------ save
  var save = {
    level: 1, coins: 0, stars: {}, levelsCleared: 0, bestScore: 0,
    streak: { count: 0, last: '' },
    settings: { sound: true, haptics: true },
    boosters: { undo: 1, magnet: 1, shuffle: 1 },
    run: null
  };
  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) { var p = JSON.parse(raw); Object.keys(p).forEach(function (k) { if (p[k] !== null && typeof p[k] === 'object' && !Array.isArray(p[k]) && save[k]) Object.assign(save[k], p[k]); else save[k] = p[k]; }); }
    } catch (e) {}
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function totalStars() { var n = 0; Object.keys(save.stars || {}).forEach(function (k) { n += save.stars[k] | 0; }); return n; }
  function updateStreak() {
    var today = localDateStr();
    if (save.streak.last !== today) {
      var diff = save.streak.last ? dayDiff(save.streak.last, today) : 99;
      save.streak.count = diff === 1 ? Math.min(7, (save.streak.count || 0) + 1) : 1;
      if (diff === 1 && save.streak.count === 7) save.coins += 150; // weekly streak bonus
      save.streak.last = today;
      persist();
    }
  }
  function haptic(p) { if (save.settings.haptics && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

  // ------------------------------------------------------------------ emblems (14 custom vector illustrations)
  var EMBLEMS = [
    { id: 'lotus', name: 'Lotus' }, { id: 'koi', name: 'Jade Koi' }, { id: 'fan', name: 'Golden Fan' },
    { id: 'sakura', name: 'Sakura Blossom' }, { id: 'lantern', name: 'Moon Lantern' }, { id: 'bamboo', name: 'Bamboo Shoot' },
    { id: 'pagoda', name: 'Ruby Pagoda' }, { id: 'wave', name: 'Indigo Wave' }, { id: 'sun', name: 'Amber Sun' },
    { id: 'bonsai', name: 'Emerald Bonsai' }, { id: 'shell', name: 'Pearl Shell' }, { id: 'tea', name: 'Tea Cup' },
    { id: 'compass', name: 'Star Compass' }, { id: 'feather', name: 'Crane Feather' }
  ];

  function petal(c, cx, cy, ang, len, wid, fill, stroke) {
    c.save(); c.translate(cx, cy); c.rotate(ang);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(wid, -len * 0.55, 0, -len); c.quadraticCurveTo(-wid, -len * 0.55, 0, 0); c.closePath();
    c.fillStyle = fill; c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.2; c.stroke(); }
    c.restore();
  }

  var DRAW = {
    lotus: function (c, s) {
      var u = s / 100;
      c.save(); c.scale(u, u);
      // leaves
      c.fillStyle = '#3f9a6c'; c.beginPath(); c.ellipse(-22, 28, 22, 8, -0.15, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f7f57'; c.beginPath(); c.ellipse(22, 29, 22, 8, 0.15, 0, Math.PI * 2); c.fill();
      petal(c, 0, 24, -1.15, 40, 14, '#f3a6bd', '#c75d7e');
      petal(c, 0, 24, 1.15, 40, 14, '#f3a6bd', '#c75d7e');
      petal(c, 0, 24, -0.55, 50, 15, '#f7b9cb', '#c75d7e');
      petal(c, 0, 24, 0.55, 50, 15, '#f7b9cb', '#c75d7e');
      petal(c, 0, 24, 0, 56, 16, '#fcd3de', '#c75d7e');
      c.fillStyle = '#f6c945'; c.beginPath(); c.arc(0, 14, 6, 0, Math.PI * 2); c.fill();
      c.restore();
    },
    koi: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u); c.rotate(-0.5);
      // tail
      c.fillStyle = '#f28b5b'; c.beginPath(); c.moveTo(-22, 0); c.quadraticCurveTo(-40, -22, -46, -16); c.quadraticCurveTo(-36, 0, -46, 16); c.quadraticCurveTo(-40, 22, -22, 0); c.fill();
      // body
      var g = c.createLinearGradient(0, -20, 0, 20); g.addColorStop(0, '#7fd0a6'); g.addColorStop(1, '#2f8a63');
      c.fillStyle = g; c.beginPath(); c.ellipse(-2, 0, 30, 17, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#1d5e43'; c.lineWidth = 2; c.stroke();
      // patches
      c.fillStyle = '#fff6ea'; c.beginPath(); c.ellipse(8, -6, 9, 6, 0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0533d'; c.beginPath(); c.ellipse(-10, 4, 8, 6, -0.2, 0, Math.PI * 2); c.fill();
      // fins
      c.fillStyle = '#f6a77e'; c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(-4, 30, -16, 26); c.quadraticCurveTo(-8, 18, -8, 12); c.fill();
      c.beginPath(); c.moveTo(0, -12); c.quadraticCurveTo(-4, -30, -16, -26); c.quadraticCurveTo(-8, -18, -8, -12); c.fill();
      // eye
      c.fillStyle = '#fff'; c.beginPath(); c.arc(18, -5, 4.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1b1b1b'; c.beginPath(); c.arc(19, -5, 2.4, 0, Math.PI * 2); c.fill();
      c.restore();
    },
    fan: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      var a0 = -Math.PI * 0.86, a1 = -Math.PI * 0.14, R = 46, px = 0, py = 34;
      var g = c.createRadialGradient(px, py, 4, px, py, R); g.addColorStop(0, '#fff1b8'); g.addColorStop(1, '#d99a25');
      c.beginPath(); c.moveTo(px, py); c.arc(px, py, R, a0, a1); c.closePath();
      c.fillStyle = g; c.fill(); c.strokeStyle = '#8a5a10'; c.lineWidth = 2.2; c.stroke();
      c.strokeStyle = 'rgba(138, 90, 16, 0.7)'; c.lineWidth = 1.3;
      for (var i = 1; i < 8; i++) { var a = a0 + (a1 - a0) * i / 8; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * R, py + Math.sin(a) * R); c.stroke(); }
      c.strokeStyle = '#c0392b'; c.lineWidth = 3; c.beginPath(); c.arc(px, py, R * 0.72, a0 + 0.1, a1 - 0.1); c.stroke();
      c.fillStyle = '#c0392b'; c.beginPath(); c.arc(px, py, 5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c0392b'; c.fillRect(px - 1.5, py + 4, 3, 12);
      c.restore();
    },
    sakura: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        c.save(); c.rotate(a);
        var g = c.createLinearGradient(0, 0, 0, -44); g.addColorStop(0, '#f7a8c4'); g.addColorStop(1, '#fcd9e5');
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(20, -14, 20, -38, 7, -42); c.lineTo(0, -35); c.lineTo(-7, -42); c.bezierCurveTo(-20, -38, -20, -14, 0, 0);
        c.fillStyle = g; c.fill(); c.strokeStyle = '#d46a90'; c.lineWidth = 1.6; c.stroke();
        c.restore();
      }
      c.fillStyle = '#e0456f'; c.beginPath(); c.arc(0, 0, 8, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffe27a'; for (var k = 0; k < 6; k++) { var b = k * Math.PI / 3; c.beginPath(); c.arc(Math.cos(b) * 5, Math.sin(b) * 5, 1.8, 0, Math.PI * 2); c.fill(); }
      c.restore();
    },
    lantern: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      c.strokeStyle = '#5a3a1a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -36); c.stroke();
      c.fillStyle = '#3b2a1a'; roundRect(c, -16, -38, 32, 7, 3); c.fill(); roundRect(c, -16, 24, 32, 7, 3); c.fill();
      var g = c.createRadialGradient(0, -4, 4, 0, -4, 34); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.55, '#f5b642'); g.addColorStop(1, '#d8452f');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, -4, 30, 30, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(120, 30, 20, 0.55)'; c.lineWidth = 1.4;
      [-18, -9, 0, 9, 18].forEach(function (yy) { var w = Math.sqrt(Math.max(0, 900 - (yy + 4) * (yy + 4))) * 0.98; c.beginPath(); c.moveTo(-w, yy); c.lineTo(w, yy); c.stroke(); });
      c.strokeStyle = '#7a2418'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -4, 30, 30, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#f5d36b'; c.beginPath(); c.arc(0, -6, 11, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#c0392b'; c.lineWidth = 2; for (var i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 4, 31); c.lineTo(i * 4.6, 46); c.stroke(); }
      c.restore();
    },
    bamboo: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      var g = c.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, '#7cc46a'); g.addColorStop(0.5, '#b7e39a'); g.addColorStop(1, '#4f9a45');
      c.fillStyle = g; roundRect(c, -11, -30, 22, 74, 6); c.fill(); c.strokeStyle = '#2f6b2a'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#3d7f36'; [-12, 8, 28].forEach(function (y) { c.fillRect(-12, y, 24, 4); });
      // shoot tip
      c.fillStyle = '#8fbf5a'; c.beginPath(); c.moveTo(-11, -28); c.quadraticCurveTo(-6, -50, 2, -50); c.quadraticCurveTo(10, -46, 11, -28); c.closePath(); c.fill(); c.stroke();
      // leaves
      c.fillStyle = '#3f9a4a';
      c.beginPath(); c.moveTo(10, -6); c.quadraticCurveTo(34, -22, 48, -30); c.quadraticCurveTo(34, -8, 10, 2); c.fill();
      c.fillStyle = '#57b35a';
      c.beginPath(); c.moveTo(-10, 12); c.quadraticCurveTo(-34, -2, -48, -12); c.quadraticCurveTo(-32, 12, -10, 20); c.fill();
      c.restore();
    },
    pagoda: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      function roof(y, w) {
        c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(-w * 0.5, y - 4, 0, y - 13); c.quadraticCurveTo(w * 0.5, y - 4, w, y);
        c.quadraticCurveTo(w * 0.6, y + 5, 0, y + 5); c.quadraticCurveTo(-w * 0.6, y + 5, -w, y); c.closePath();
        c.fillStyle = '#8e1f2f'; c.fill(); c.strokeStyle = '#5a0f1c'; c.lineWidth = 1.6; c.stroke();
      }
      c.fillStyle = '#f3e2c0'; c.fillRect(-13, 26, 26, 18); c.fillRect(-17, 2, 34, 16); c.fillRect(-21, -20, 42, 12);
      c.strokeStyle = '#b08a55'; c.lineWidth = 1.4; c.strokeRect(-13, 26, 26, 18);
      roof(28, 26); roof(4, 31); roof(-18, 36);
      c.fillStyle = '#6e3b1f'; c.fillRect(-6, 32, 12, 12);
      c.fillStyle = '#d9a93a'; c.fillRect(-1.8, -46, 3.6, 16); c.beginPath(); c.arc(0, -46, 3.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#7a7a72'; c.fillRect(-34, 44, 68, 5);
      c.restore();
    },
    wave: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      c.fillStyle = '#243f8f'; c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); c.fill();
      c.save(); c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); c.clip();
      c.fillStyle = '#3b63c4'; c.beginPath(); c.moveTo(-48, 10); for (var x = -48; x <= 48; x += 4) c.lineTo(x, 8 + Math.sin(x / 9) * 6); c.lineTo(48, 48); c.lineTo(-48, 48); c.fill();
      c.fillStyle = '#6f97e8'; c.beginPath(); c.moveTo(-48, 26); for (var x2 = -48; x2 <= 48; x2 += 4) c.lineTo(x2, 24 + Math.sin(x2 / 8 + 1) * 5); c.lineTo(48, 48); c.lineTo(-48, 48); c.fill();
      // great wave curl
      c.fillStyle = '#2b4ea8'; c.beginPath(); c.moveTo(-40, 22); c.bezierCurveTo(-36, -30, 20, -44, 34, -16); c.bezierCurveTo(26, -30, 4, -26, 0, -10); c.bezierCurveTo(14, -18, 26, -10, 22, 2); c.bezierCurveTo(14, -6, 4, -2, 6, 8); c.bezierCurveTo(-10, 0, -24, 8, -40, 22); c.fill();
      c.fillStyle = '#f4f7ff';
      [[30, -20, 5], [20, -30, 4], [8, -30, 3.5], [36, -10, 3.5], [-28, -18, 3]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], p[2], 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = '#f4f7ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(-40, 22); c.bezierCurveTo(-36, -30, 20, -44, 34, -16); c.stroke();
      c.restore();
      c.strokeStyle = '#16275e'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); c.stroke();
      c.restore();
    },
    sun: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      c.fillStyle = '#f2a33a';
      for (var i = 0; i < 12; i++) { c.save(); c.rotate(i * Math.PI / 6); c.beginPath(); c.moveTo(-6, -28); c.lineTo(0, -48); c.lineTo(6, -28); c.closePath(); c.fill(); c.restore(); }
      var g = c.createRadialGradient(-8, -8, 4, 0, 0, 30); g.addColorStop(0, '#ffe28a'); g.addColorStop(1, '#ef8c1f');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 29, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#b5600f'; c.lineWidth = 2.2; c.stroke();
      c.strokeStyle = 'rgba(181, 96, 15, 0.55)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.stroke();
      c.restore();
    },
    bonsai: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      c.strokeStyle = '#6b4226'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 26); c.quadraticCurveTo(-4, 8, 4, -4); c.quadraticCurveTo(10, -12, 6, -20); c.stroke();
      c.lineWidth = 4; c.beginPath(); c.moveTo(2, 4); c.quadraticCurveTo(-14, -2, -24, -12); c.stroke();
      c.beginPath(); c.moveTo(4, -6); c.quadraticCurveTo(16, -10, 26, -16); c.stroke();
      function puff(x, y, r, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * 1.25, r * 0.8, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#1f5e38'; c.lineWidth = 1.6; c.stroke(); }
      puff(-26, -18, 16, '#3faa66'); puff(27, -22, 15, '#3faa66'); puff(2, -32, 20, '#4cbf76'); puff(-10, -24, 12, '#5ccf84');
      c.fillStyle = '#b5533a'; roundRect(c, -28, 26, 56, 14, 4); c.fill(); c.strokeStyle = '#6e2c1c'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#8e3d29'; c.fillRect(-24, 40, 8, 6); c.fillRect(16, 40, 8, 6);
      c.fillStyle = '#6b4a2a'; c.fillRect(-26, 24, 52, 4);
      c.restore();
    },
    shell: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      var g = c.createRadialGradient(0, 30, 4, 0, 0, 50); g.addColorStop(0, '#fffdf8'); g.addColorStop(0.6, '#f3e3ef'); g.addColorStop(1, '#d7b8d8');
      c.beginPath(); c.moveTo(0, 34);
      c.bezierCurveTo(-50, 26, -50, -26, -30, -36); c.quadraticCurveTo(-22, -44, -15, -36); c.quadraticCurveTo(-7, -46, 0, -37);
      c.quadraticCurveTo(7, -46, 15, -36); c.quadraticCurveTo(22, -44, 30, -36); c.bezierCurveTo(50, -26, 50, 26, 0, 34); c.closePath();
      c.fillStyle = g; c.fill(); c.strokeStyle = '#9a6f9e'; c.lineWidth = 2; c.stroke();
      c.strokeStyle = 'rgba(154, 111, 158, 0.6)'; c.lineWidth = 1.5;
      [-30, -15, 0, 15, 30].forEach(function (tx) { c.beginPath(); c.moveTo(0, 32); c.quadraticCurveTo(tx * 0.6, -4, tx, -36); c.stroke(); });
      var pg = c.createRadialGradient(-3, 12, 1, 0, 15, 11); pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#cfd8ea');
      c.fillStyle = pg; c.beginPath(); c.arc(0, 15, 10, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#a9b3c9'; c.lineWidth = 1.2; c.stroke();
      c.restore();
    },
    tea: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      c.strokeStyle = 'rgba(120, 140, 130, 0.75)'; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-10, -22); c.bezierCurveTo(-16, -30, -4, -36, -10, -46); c.stroke();
      c.beginPath(); c.moveTo(8, -22); c.bezierCurveTo(2, -30, 14, -36, 8, -46); c.stroke();
      c.strokeStyle = '#3b6ea8'; c.lineWidth = 5; c.beginPath(); c.arc(28, 4, 12, -Math.PI / 2, Math.PI / 2); c.stroke();
      var g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d6e4f2');
      c.fillStyle = g; c.beginPath(); c.moveTo(-30, -16); c.lineTo(30, -16); c.quadraticCurveTo(28, 26, 0, 28); c.quadraticCurveTo(-28, 26, -30, -16); c.closePath(); c.fill();
      c.strokeStyle = '#3b6ea8'; c.lineWidth = 2.2; c.stroke();
      c.fillStyle = '#6fae5a'; c.beginPath(); c.ellipse(0, -16, 30, 6, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#3b6ea8'; c.beginPath(); c.ellipse(0, 2, 9, 7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#d6e4f2'; c.fillRect(-26, 30, 52, 5); c.strokeRect(-26, 30, 52, 5);
      c.restore();
    },
    compass: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u);
      var rg = c.createRadialGradient(-10, -10, 4, 0, 0, 46); rg.addColorStop(0, '#fff1b8'); rg.addColorStop(1, '#c9962f');
      c.fillStyle = rg; c.beginPath(); c.arc(0, 0, 45, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#7a5610'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#fbf6ea'; c.beginPath(); c.arc(0, 0, 34, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#a87a1e'; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = '#7a5610'; c.lineWidth = 2;
      for (var i = 0; i < 8; i++) { c.save(); c.rotate(i * Math.PI / 4); c.beginPath(); c.moveTo(0, -34); c.lineTo(0, -29); c.stroke(); c.restore(); }
      c.save(); c.rotate(Math.PI / 4);
      c.fillStyle = '#d9c27a'; star(c, 0, 0, 4, 26, 9); c.fill();
      c.restore();
      star(c, 0, 0, 4, 31, 10); c.fillStyle = '#2f5fa8'; c.fill();
      c.save(); c.beginPath(); star(c, 0, 0, 4, 31, 10); c.clip(); c.fillStyle = '#d8452f'; c.fillRect(-32, -32, 32, 64); c.restore();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 3.5, 0, Math.PI * 2); c.fill();
      c.restore();
    },
    feather: function (c, s) {
      var u = s / 100; c.save(); c.scale(u, u); c.rotate(0.6);
      var g = c.createLinearGradient(-20, 0, 20, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dfe6ea');
      c.beginPath(); c.moveTo(0, 46); c.bezierCurveTo(-26, 20, -24, -30, 2, -48); c.bezierCurveTo(24, -30, 22, 18, 0, 46); c.closePath();
      c.fillStyle = g; c.fill(); c.strokeStyle = '#8d9aa3'; c.lineWidth = 1.6; c.stroke();
      c.save(); c.clip();
      c.fillStyle = '#2b2f36'; c.beginPath(); c.moveTo(-26, -30); c.quadraticCurveTo(0, -52, 26, -30); c.quadraticCurveTo(0, -40, -26, -30); c.fill();
      c.fillStyle = '#c0392b'; c.beginPath(); c.ellipse(0, -26, 6, 9, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(120, 135, 145, 0.55)'; c.lineWidth = 1;
      for (var y = -22; y < 40; y += 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(-22, y - 12); c.stroke(); c.beginPath(); c.moveTo(0, y); c.lineTo(22, y - 12); c.stroke(); }
      c.restore();
      c.strokeStyle = '#6f7b84'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, 48); c.quadraticCurveTo(1, 0, 2, -46); c.stroke();
      c.restore();
    }
  };
  function star(c, cx, cy, n, R, r) { c.beginPath(); for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n; var rr = i % 2 ? r : R; var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); }

  // ------------------------------------------------------------------ tile sprites (pre-rendered, high-DPI crisp)
  var SPR = {}; // key: type|state -> canvas
  var SPR_PAD = 0.22; // fraction of tile size for shadow/depth padding
  function buildSprites(tileSize, dpr) {
    SPR = { size: tileSize, dpr: dpr };
    var S = Math.ceil(tileSize * dpr);
    for (var t = 0; t < EMBLEMS.length; t++) {
      SPR[t + '|free'] = renderTileSprite(t, S, false);
      SPR[t + '|covered'] = renderTileSprite(t, S, true);
    }
  }
  function renderTileSprite(type, S, covered) {
    var pad = Math.ceil(S * SPR_PAD);
    var cv = document.createElement('canvas');
    cv.width = S + pad * 2; cv.height = S + pad * 2;
    var c = cv.getContext('2d');
    var depth = S * 0.11;           // 3D thickness
    var r = S * 0.16;
    var x = pad, y = pad, w = S, h = S - depth;
    // drop shadow
    c.save();
    c.shadowColor = covered ? 'rgba(20, 30, 25, 0.35)' : 'rgba(25, 35, 25, 0.45)';
    c.shadowBlur = S * 0.14; c.shadowOffsetY = S * 0.1; c.shadowOffsetX = S * 0.04;
    c.fillStyle = '#b9ad90'; roundRect(c, x, y + depth, w, h, r); c.fill();
    c.restore();
    // side / thickness (porcelain edge)
    var sg = c.createLinearGradient(0, y + h * 0.6, 0, y + h + depth);
    sg.addColorStop(0, covered ? '#8d9296' : '#cdbf9d'); sg.addColorStop(1, covered ? '#5f666b' : '#9c8d6a');
    c.fillStyle = sg; roundRect(c, x, y + depth, w, h, r); c.fill();
    // face
    var fg = c.createLinearGradient(x, y, x + w * 0.6, y + h);
    if (covered) { fg.addColorStop(0, '#b4bbbf'); fg.addColorStop(0.5, '#a1a9ae'); fg.addColorStop(1, '#8b949a'); }
    else { fg.addColorStop(0, '#fffefb'); fg.addColorStop(0.45, '#fbf6ea'); fg.addColorStop(1, '#ece1c8'); }
    c.fillStyle = fg; roundRect(c, x, y, w, h, r); c.fill();
    // gold edge trim
    c.lineWidth = Math.max(1.5, S * 0.028);
    c.strokeStyle = covered ? 'rgba(150, 140, 110, 0.7)' : '#c9a24a';
    roundRect(c, x + c.lineWidth, y + c.lineWidth, w - c.lineWidth * 2, h - c.lineWidth * 2, r * 0.85); c.stroke();
    c.lineWidth = Math.max(1, S * 0.012);
    c.strokeStyle = covered ? 'rgba(255,255,255,0.25)' : 'rgba(255, 236, 180, 0.9)';
    roundRect(c, x + S * 0.055, y + S * 0.055, w - S * 0.11, h - S * 0.11, r * 0.7); c.stroke();
    // top gloss
    if (!covered) {
      var gg = c.createLinearGradient(0, y, 0, y + h * 0.45); gg.addColorStop(0, 'rgba(255,255,255,0.75)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gg; roundRect(c, x + S * 0.07, y + S * 0.06, w - S * 0.14, h * 0.4, r * 0.6); c.fill();
    }
    // emblem
    c.save();
    c.translate(x + w / 2, y + h / 2 + S * 0.005);
    if (covered) { c.globalAlpha = 0.5; c.filter = 'grayscale(0.8) brightness(0.85)'; }
    else { c.shadowColor = 'rgba(60, 50, 30, 0.25)'; c.shadowBlur = S * 0.03; c.shadowOffsetY = S * 0.012; }
    try { DRAW[EMBLEMS[type].id](c, S * 0.64); } catch (e) { c.filter = 'none'; DRAW[EMBLEMS[type].id](c, S * 0.64); }
    c.restore();
    if (covered) { c.fillStyle = 'rgba(40, 55, 60, 0.16)'; roundRect(c, x, y, w, h + depth, r); c.fill(); }
    return cv;
  }

  // ------------------------------------------------------------------ level generator
  var PATTERNS = [
    { id: 'garden', name: 'Garden Gate' }, { id: 'diamond', name: 'Diamond Court' }, { id: 'pagoda', name: 'Pagoda Rise' },
    { id: 'lotus', name: 'Lotus Pond' }, { id: 'twin', name: 'Twin Towers' }, { id: 'cross', name: 'Temple Cross' }
  ];

  function levelParams(level, daily) {
    var L = daily ? 40 : level;
    var layers = L <= 2 ? 2 : L <= 6 ? 3 : L <= 14 ? 4 : 5;
    var cols = L <= 2 ? 5 : L <= 5 ? 6 : 6;
    var rows = L <= 2 ? 5 : L <= 5 ? 6 : L <= 12 ? 7 : 8;
    var triples = L <= 1 ? 7 : L <= 2 ? 9 : Math.min(46, 10 + Math.round((L - 2) * 0.55));
    var types = L <= 1 ? 4 : L <= 3 ? 5 : L <= 6 ? 6 : L <= 10 ? 7 : L <= 16 ? 8 : L <= 24 ? 9 : L <= 34 ? 10 : L <= 48 ? 11 : L <= 64 ? 12 : L <= 84 ? 13 : 14;
    var pat;
    if (daily) pat = PATTERNS[(level >>> 3) % PATTERNS.length];
    else if (L <= 2) pat = PATTERNS[0];
    else pat = PATTERNS[(L - 3) % PATTERNS.length];
    if (L > MAX_LEVELS && !daily) { layers = 5; triples = 46; types = 14; }
    return { layers: layers, cols: cols, rows: rows, tiles: triples * 3, types: types, pattern: pat };
  }

  function inShape(pat, c, r, cols, rows, shrink) {
    var cx = (cols - 1) / 2, cy = (rows - 1) / 2;
    var dx = Math.abs(c - cx), dy = Math.abs(r - cy);
    switch (pat) {
      case 'diamond': return dx + dy <= Math.max(cx, cy) + 0.6 - shrink * 0.9;
      case 'pagoda': {
        // tiered: wider at bottom, narrower at top, with a roof step
        var fromBottom = rows - 1 - r;
        var halfW = cx + 0.5 - Math.floor(fromBottom / 2) * 0.0 - shrink * 0.8;
        if (r === 0) halfW = Math.max(1, cx - 1.5 - shrink * 0.5);
        if (r >= 1 && r <= 2) halfW = Math.max(1.5, cx - 0.5 - shrink * 0.6);
        return dx <= halfW;
      }
      case 'lotus': return (dx * dx) / ((cx + 0.6 - shrink * 0.8) * (cx + 0.6 - shrink * 0.8)) + (dy * dy) / ((cy + 0.6 - shrink * 0.8) * (cy + 0.6 - shrink * 0.8)) <= 1.02;
      case 'twin': {
        var gap = dx < 0.6 && cols >= 6;
        return !gap || r >= rows - 1 || r === 0;
      }
      case 'cross': return dx <= 1.1 + (shrink ? 0 : 0.5) || dy <= 1.1 + (shrink ? 0 : 0.5) || (dx <= cx - 1 - shrink && dy <= cy - 1 - shrink);
      default: { // garden: rectangle with clipped corners
        var corner = (c === 0 || c === cols - 1) && (r === 0 || r === rows - 1);
        return !corner;
      }
    }
  }

  function overlaps(a, b) { return Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2; }

  function buildLayout(p, rng) {
    var slots = [];
    for (var z = 0; z < p.layers; z++) {
      var off = z % 2; // odd layers offset by half a tile
      var shrink = z;
      for (var r = 0; r < p.rows - off; r++) {
        for (var c = 0; c < p.cols - off; c++) {
          if (!inShape(p.pattern.id, c + off * 0.5, r + off * 0.5, p.cols, p.rows, shrink)) continue;
          if (z > 0 && rng() < 0.12 + z * 0.06) continue; // organic gaps on upper layers
          slots.push({ x: c * 2 + off, y: r * 2 + off, z: z });
        }
      }
    }
    // Ensure capacity: drop upper layers if far too many, or reduce if shape too small
    var target = p.tiles;
    if (slots.length < 12) return null;
    if (slots.length > target) {
      // trim: prefer removing from edges of the top-most layers first for nicer silhouettes
      var cx = (p.cols - 1), cy = (p.rows - 1);
      slots.sort(function (a, b) {
        var da = Math.abs(a.x - cx) + Math.abs(a.y - cy) + a.z * 0.01, db = Math.abs(b.x - cx) + Math.abs(b.y - cy) + b.z * 0.01;
        return db - da;
      });
      slots = slots.slice(slots.length - target);
    }
    while (slots.length % 3 !== 0) slots.pop();
    // compact layers: renumber z to remove fully-empty layers
    var zs = {}; slots.forEach(function (s) { zs[s.z] = 1; });
    var order = Object.keys(zs).map(Number).sort(function (a, b) { return a - b; });
    slots.forEach(function (s) { s.z = order.indexOf(s.z); });
    return { slots: slots, layers: order.length };
  }

  function coveredBy(slot, list) {
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (o !== slot && o.z > slot.z && overlaps(o, slot)) return true; }
    return false;
  }

  // Constructive reverse-peel: repeatedly "pick" 3 currently-uncovered slots and give them the same emblem.
  // Replaying that pick order is always a valid solution that never holds more than 2 tiles in the dock.
  function assignTypes(slots, typeCount, rng) {
    var remaining = slots.slice();
    var groups = [];
    while (remaining.length) {
      var free = remaining.filter(function (s) { return !coveredBy(s, remaining); });
      if (!free.length) return null;
      var group = [];
      for (var k = 0; k < 3 && remaining.length; k++) {
        free = remaining.filter(function (s) { return !coveredBy(s, remaining); });
        if (!free.length) return null;
        var pick = free[Math.floor(rng() * free.length)];
        remaining.splice(remaining.indexOf(pick), 1);
        group.push(pick);
      }
      groups.push(group);
    }
    // distribute emblems across groups: spread types so counts stay multiples of 3
    var bag = [];
    for (var g = 0; g < groups.length; g++) bag.push(g % typeCount);
    for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp; }
    groups.forEach(function (grp, gi) { grp.forEach(function (s) { s.type = bag[gi]; }); });
    return groups;
  }

  function generateLevel(level, seed, daily) {
    var p = levelParams(level, daily);
    for (var attempt = 0; attempt < 40; attempt++) {
      var rng = mulberry32(hashStr(seed + '|' + attempt));
      var lay = buildLayout(p, rng);
      if (!lay) continue;
      var groups = assignTypes(lay.slots, p.types, rng);
      if (!groups) continue;
      var tiles = lay.slots.map(function (s, i) { return { id: i, x: s.x, y: s.y, z: s.z, type: s.type, state: 'board' }; });
      return { tiles: tiles, layers: lay.layers, pattern: p.pattern, solution: groups.map(function (g) { return g.map(function (s) { return lay.slots.indexOf(s); }); }), params: p };
    }
    // fallback: flat rectangle
    var n = p.tiles, tiles2 = [];
    for (var i = 0; i < n; i++) tiles2.push({ id: i, x: (i % 6) * 2, y: Math.floor(i / 6) * 2, z: 0, type: Math.floor(i / 3) % p.types, state: 'board' });
    return { tiles: tiles2, layers: 1, pattern: p.pattern, solution: [], params: p };
  }

  // ------------------------------------------------------------------ game state
  var G = null;
  var social = null;
  var activeDaily = null;

  function newGame(mode, level, seed, dailyDate) {
    var gen = generateLevel(level, seed, mode === 'daily');
    G = {
      mode: mode, level: level, dailyDate: dailyDate || null,
      tiles: gen.tiles, layers: gen.layers, pattern: gen.pattern, solution: gen.solution,
      dock: [], shelf: [], capacity: 7, history: [],
      score: 0, triples: 0, combo: 0, maxCombo: 1, comboUntil: 0, comboLevel: 1,
      revived: false, slotUnlocked: false, boostersUsed: 0, moves: 0,
      over: false, won: false, startedAt: Date.now(), total: gen.tiles.length,
      undoStack: []
    };
    layout();
    updateHud();
    saveRun();
  }

  function boardTiles() { return G.tiles.filter(function (t) { return t.state === 'board'; }); }
  function isCovered(t) {
    var list = boardTiles();
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (o !== t && o.z > t.z && overlaps(o, t)) return true; }
    return false;
  }
  function tilesLeft() { return G.tiles.filter(function (t) { return t.state !== 'gone'; }).length; }

  function saveRun() {
    if (!G || G.mode !== 'classic') return;
    if (G.over) { save.run = null; persist(); return; }
    save.run = {
      level: G.level, capacity: G.capacity, revived: G.revived, slotUnlocked: G.slotUnlocked, score: G.score, triples: G.triples, boostersUsed: G.boostersUsed,
      tiles: G.tiles.map(function (t) { return [t.type, t.state, t.x, t.y, t.z]; }),
      dock: G.dock.map(function (t) { return t.id; }), shelf: G.shelf.map(function (t) { return t.id; })
    };
    persist();
  }
  function restoreRun() {
    var r = save.run;
    if (!r || !r.tiles) return false;
    var gen = generateLevel(r.level, 'classic|' + r.level, false);
    if (gen.tiles.length !== r.tiles.length) return false;
    var tiles = r.tiles.map(function (a, i) { return { id: i, type: a[0], state: a[1], x: a[2], y: a[3], z: a[4] }; });
    if (tiles.every(function (t) { return t.state === 'gone'; })) return false;
    G = {
      mode: 'classic', level: r.level, dailyDate: null, tiles: tiles, layers: gen.layers, pattern: gen.pattern, solution: gen.solution,
      dock: (r.dock || []).map(function (id) { return tiles[id]; }).filter(Boolean), shelf: (r.shelf || []).map(function (id) { return tiles[id]; }).filter(Boolean),
      capacity: r.capacity || 7, history: [], score: r.score || 0, triples: r.triples || 0, combo: 0, maxCombo: 1, comboUntil: 0, comboLevel: 1,
      revived: !!r.revived, slotUnlocked: !!r.slotUnlocked, boostersUsed: r.boostersUsed || 0, moves: 0, over: false, won: false, startedAt: Date.now(), total: tiles.length, undoStack: []
    };
    layout(); updateHud();
    return true;
  }

  // ------------------------------------------------------------------ layout / rendering geometry
  var canvas = $('game-canvas'), ctx = canvas.getContext('2d');
  var view = { w: 0, h: 0, dpr: 1, tile: 40, ox: 0, oy: 0, dock: null, shelfY: 0 };
  var FX = { particles: [], floats: [], flashes: [], shake: {} };

  function layout() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    view.w = rect.width; view.h = rect.height; view.dpr = dpr;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    if (!G) return;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = 0;
    G.tiles.forEach(function (t) { minX = Math.min(minX, t.x); minY = Math.min(minY, t.y); maxX = Math.max(maxX, t.x + 2); maxY = Math.max(maxY, t.y + 2); maxZ = Math.max(maxZ, t.z); });
    var bw = (maxX - minX) / 2, bh = (maxY - minY) / 2;
    var wide = window.innerWidth >= 620;
    var slots = 8; // reserve for 8th slot
    var dockH = Math.min(view.w / (slots + 0.9), wide ? 70 : 62) ;
    var shelfH = dockH * 0.78 + 8;
    var bottomReserve = dockH * 1.35 + 14 + shelfH;
    var availW = view.w - 16 - maxZ * 4;
    var availH = view.h - bottomReserve - 10 - maxZ * 4;
    var tile = Math.min(availW / (bw + 0.15), availH / (bh + 0.2), wide ? 92 : 74);
    tile = Math.max(22, tile);
    view.tile = tile;
    view.bw = bw; view.bh = bh; view.minX = minX; view.minY = minY;
    var boardPxW = bw * tile, boardPxH = bh * tile;
    view.ox = (view.w - boardPxW) / 2 - maxZ * 1.5;
    view.oy = 8 + Math.max(0, (availH - boardPxH) / 2) + maxZ * 3;
    // dock
    var dSlot = Math.min((view.w - 20) / (slots + 0.6), dockH);
    var dockW = dSlot * slots + dSlot * 0.5;
    view.dock = { slot: dSlot, x: (view.w - dockW) / 2, y: view.h - dockH * 1.28 - 6, w: dockW, h: dSlot * 1.22 };
    view.shelfY = view.dock.y - shelfH + 2;
    view.shelfSlot = dSlot * 0.74;
    if (SPR.size !== Math.round(tile) || SPR.dpr !== dpr) buildSprites(Math.round(tile), dpr);
  }

  function tilePos(t) { return { x: view.ox + (t.x - view.minX) / 2 * view.tile, y: view.oy + (t.y - view.minY) / 2 * view.tile }; }
  function dockSlotPos(i, cap) {
    var d = view.dock; var slots = cap || G.capacity;
    var total = d.slot * 8 + d.slot * 0.5;
    var startX = (view.w - total) / 2 + d.slot * 0.25 + (8 - slots) * d.slot / 2;
    return { x: startX + i * d.slot + d.slot * 0.06, y: d.y + d.slot * 0.12, s: d.slot * 0.88 };
  }
  function shelfPos(i) {
    var n = Math.max(3, G.shelf.length);
    var s = view.shelfSlot;
    var w = n * s * 1.1;
    return { x: (view.w - w) / 2 + i * s * 1.1 + s * 0.05, y: view.shelfY, s: s };
  }

  function drawTileAt(t, x, y, size, covered, alpha, scale) {
    var key = t.type + '|' + (covered ? 'covered' : 'free');
    var spr = SPR[key];
    if (!spr) return;
    var pad = SPR_PAD;
    var s = scale || 1;
    var dw = size * (1 + pad * 2) * s, dh = dw;
    var lift = t.z && t.state === 'board' ? 0 : 0;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var cx = x + size / 2, cy = y + size / 2;
    // layer depth: tiles on higher layers cast a stronger shadow
    if (t.state === 'board' && t.z > 0 && !covered) {
      ctx.save();
      ctx.shadowColor = 'rgba(15, 30, 20, ' + (0.18 + t.z * 0.07) + ')';
      ctx.shadowBlur = size * (0.12 + t.z * 0.05);
      ctx.shadowOffsetX = size * 0.05 * t.z; ctx.shadowOffsetY = size * 0.07 * t.z;
      ctx.fillStyle = 'rgba(0,0,0,0.01)';
      roundRect(ctx, x, y, size, size * 0.95, size * 0.16); ctx.fill();
      ctx.restore();
    }
    ctx.drawImage(spr, cx - dw / 2, cy - dh / 2 - size * 0.02 + lift, dw, dh);
    if (t.shakeUntil && t.shakeUntil > performance.now()) {
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#c0392b'; roundRect(ctx, x, y, size, size * 0.9, size * 0.16); ctx.fill();
    }
    ctx.restore();
  }

  function drawDock() {
    var d = view.dock; if (!d) return;
    var slots = G.capacity;
    var first = dockSlotPos(0), last = dockSlotPos(slots - 1);
    var x0 = first.x - d.slot * 0.2, x1 = last.x + last.s + d.slot * 0.2;
    var y0 = d.y, h = d.h;
    ctx.save();
    ctx.shadowColor = 'rgba(20, 30, 20, 0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    var wg = ctx.createLinearGradient(0, y0, 0, y0 + h);
    wg.addColorStop(0, '#8a5a32'); wg.addColorStop(0.5, '#6e4524'); wg.addColorStop(1, '#4e2f17');
    ctx.fillStyle = wg; roundRect(ctx, x0, y0, x1 - x0, h, 12); ctx.fill();
    ctx.restore();
    // brass rim
    ctx.lineWidth = 3; var bg = ctx.createLinearGradient(x0, y0, x1, y0 + h); bg.addColorStop(0, '#f6e1a0'); bg.addColorStop(0.5, '#c9a24a'); bg.addColorStop(1, '#8a6520');
    ctx.strokeStyle = bg; roundRect(ctx, x0, y0, x1 - x0, h, 12); ctx.stroke();
    // wood grain
    ctx.save(); roundRect(ctx, x0, y0, x1 - x0, h, 12); ctx.clip();
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.16)'; ctx.lineWidth = 1;
    for (var gy = y0 + 5; gy < y0 + h; gy += 6) { ctx.beginPath(); ctx.moveTo(x0, gy); for (var gx = x0; gx < x1; gx += 12) ctx.lineTo(gx, gy + Math.sin(gx / 17 + gy) * 1.5); ctx.stroke(); }
    ctx.restore();
    for (var i = 0; i < slots; i++) {
      var p = dockSlotPos(i);
      ctx.fillStyle = 'rgba(25, 12, 4, 0.42)'; roundRect(ctx, p.x - 1, p.y - 1, p.s + 2, p.s * 1.02 + 2, p.s * 0.16); ctx.fill();
      ctx.strokeStyle = 'rgba(246, 225, 160, 0.35)'; ctx.lineWidth = 1.2; roundRect(ctx, p.x - 1, p.y - 1, p.s + 2, p.s * 1.02 + 2, p.s * 0.16); ctx.stroke();
    }
    if (slots < 8) {
      // locked 8th slot: attached brass-rimmed stub with a small lock glyph
      var lp = dockSlotPos(7, 8);
      var lx = x1 + d.slot * 0.06, lw = Math.min(lp.s * 0.78, view.w - 3 - lx), lh = lp.s * 0.92;
      if (lw > 8) {
        ctx.save();
        ctx.fillStyle = 'rgba(94, 60, 30, 0.92)'; roundRect(ctx, lx, lp.y, lw, lh, 6); ctx.fill();
        ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(246, 225, 160, 0.85)'; ctx.lineWidth = 1.6; roundRect(ctx, lx, lp.y, lw, lh, 6); ctx.stroke();
        ctx.setLineDash([]);
        var cx = lx + lw / 2, cy = lp.y + lh / 2, u = lw / 22;
        ctx.strokeStyle = '#f6e1a0'; ctx.lineWidth = Math.max(1.4, 1.6 * u);
        ctx.beginPath(); ctx.arc(cx, cy - 2.5 * u, 4 * u, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#f6e1a0'; roundRect(ctx, cx - 6 * u, cy - 2.5 * u, 12 * u, 9 * u, 2 * u); ctx.fill();
        ctx.fillStyle = '#5e3c1e'; ctx.beginPath(); ctx.arc(cx, cy + 1.5 * u, 1.6 * u, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    // danger glow when 1 slot left
    if (G.dock.length >= slots - 1 && !G.over) {
      ctx.save(); ctx.strokeStyle = 'rgba(220, 60, 50, ' + (0.45 + 0.35 * Math.sin(performance.now() / 180)) + ')'; ctx.lineWidth = 4;
      roundRect(ctx, x0, y0, x1 - x0, h, 12); ctx.stroke(); ctx.restore();
    }
  }

  function drawShelf() {
    if (!G.shelf.length && !FX.shelfFade) return;
    var n = G.shelf.length;
    ctx.save();
    ctx.font = '800 ' + Math.max(9, view.shelfSlot * 0.26) + 'px sans-serif';
    ctx.fillStyle = 'rgba(29, 60, 44, 0.85)'; ctx.textAlign = 'center';
    var p0 = shelfPos(0);
    ctx.fillStyle = 'rgba(255, 251, 240, 0.8)';
    var label = 'HOLDING SHELF';
    var lw = ctx.measureText(label).width + 14;
    roundRect(ctx, view.w / 2 - lw / 2, p0.y - view.shelfSlot * 0.36, lw, view.shelfSlot * 0.32, 6); ctx.fill();
    ctx.fillStyle = '#1d5e43'; ctx.fillText(label, view.w / 2, p0.y - view.shelfSlot * 0.12);
    ctx.restore();
  }

  var flights = []; // tiles animating from board to dock etc.

  function render(now) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    if (!G) return;
    // board tiles: sort by layer then y then x
    var list = boardTiles().sort(function (a, b) { return a.z - b.z || a.y - b.y || a.x - b.x; });
    var coveredMap = {};
    list.forEach(function (t) { coveredMap[t.id] = isCovered(t); });
    list.forEach(function (t) {
      var p = tilePos(t);
      var sc = t.pressUntil && t.pressUntil > now ? 0.94 : 1;
      var sx = t.shakeUntil && t.shakeUntil > now ? Math.sin(now / 18) * 3 : 0;
      drawTileAt(t, p.x + sx, p.y, view.tile * 0.985, coveredMap[t.id], 1, sc);
    });
    drawShelf();
    G.shelf.forEach(function (t, i) {
      if (t.inFlight) return;
      var p = shelfPos(i);
      var tx = t.sx == null ? p.x : (t.sx += (p.x - t.sx) * 0.25);
      drawTileAt(t, tx, p.y, p.s, false, 1, 1);
    });
    drawDock();
    G.dock.forEach(function (t, i) {
      if (t.inFlight) return;
      var p = dockSlotPos(i);
      if (t.dx == null) { t.dx = p.x; }
      t.dx += (p.x - t.dx) * 0.28;
      var pop = t.popUntil && t.popUntil > now ? 1 + 0.12 * Math.sin((t.popUntil - now) / 160 * Math.PI) : 1;
      drawTileAt(t, t.dx, p.y, p.s, false, 1, pop);
    });
    // flights
    for (var f = flights.length - 1; f >= 0; f--) {
      var fl = flights[f];
      var k = clamp((now - fl.start) / fl.dur, 0, 1);
      var e = easeInOutCubic(k);
      var to = fl.to();
      var x = lerp(fl.fx, to.x, e), y = lerp(fl.fy, to.y, e) - Math.sin(k * Math.PI) * 26;
      var s = lerp(fl.fs, to.s, e) * (1 + Math.sin(k * Math.PI) * 0.12);
      drawTileAt(fl.tile, x, y, s, false, 1, 1);
      if (k >= 1) { fl.tile.inFlight = false; flights.splice(f, 1); if (fl.done) fl.done(); }
    }
    // match flashes
    for (var m = FX.flashes.length - 1; m >= 0; m--) {
      var fl2 = FX.flashes[m];
      var kk = (now - fl2.start) / 420;
      if (kk >= 1) { FX.flashes.splice(m, 1); continue; }
      ctx.save();
      ctx.globalAlpha = (1 - kk) * 0.9;
      var rad = fl2.r * (0.6 + kk * 1.2);
      var rg = ctx.createRadialGradient(fl2.x, fl2.y, 0, fl2.x, fl2.y, rad);
      rg.addColorStop(0, 'rgba(255, 250, 220, 0.95)'); rg.addColorStop(0.5, 'rgba(255, 214, 110, 0.55)'); rg.addColorStop(1, 'rgba(255, 200, 80, 0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(fl2.x, fl2.y, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // particles
    for (var q = FX.particles.length - 1; q >= 0; q--) {
      var pt = FX.particles[q];
      var age = (now - pt.start) / pt.life;
      if (age >= 1) { FX.particles.splice(q, 1); continue; }
      pt.vy += 0.18; pt.x += pt.vx; pt.y += pt.vy; pt.rot += pt.vr;
      ctx.save(); ctx.globalAlpha = 1 - age; ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'shard') { ctx.beginPath(); ctx.moveTo(0, -pt.s); ctx.lineTo(pt.s * 0.8, pt.s * 0.6); ctx.lineTo(-pt.s * 0.7, pt.s * 0.5); ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, pt.s, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    // floating texts
    for (var ft = FX.floats.length - 1; ft >= 0; ft--) {
      var fo = FX.floats[ft];
      var fa = (now - fo.start) / fo.life;
      if (fa >= 1) { FX.floats.splice(ft, 1); continue; }
      ctx.save(); ctx.globalAlpha = fa < 0.15 ? fa / 0.15 : 1 - Math.max(0, fa - 0.6) / 0.4;
      ctx.font = '900 ' + fo.size + 'px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(60, 40, 10, 0.75)';
      ctx.strokeText(fo.text, fo.x, fo.y - fa * 40); ctx.fillStyle = fo.color; ctx.fillText(fo.text, fo.x, fo.y - fa * 40);
      ctx.restore();
    }
  }

  function loop(now) { render(now); updateComboBar(now); requestAnimationFrame(loop); }

  function burst(x, y, big) {
    var colors = ['#fff6d0', '#f3d98b', '#c9a24a', '#f7b9cb', '#7fd0a6', '#ffffff'];
    var n = big ? 34 : 22;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * (big ? 6 : 4.5);
      FX.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, s: 2 + Math.random() * 4.5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, color: colors[i % colors.length], kind: i % 3 ? 'shard' : 'dot', start: performance.now(), life: 650 + Math.random() * 400 });
    }
    FX.flashes.push({ x: x, y: y, r: big ? 70 : 48, start: performance.now() });
  }
  function floatText(text, x, y, color, size) { FX.floats.push({ text: text, x: x, y: y, color: color || '#fff3c4', size: size || 20, start: performance.now(), life: 1100 }); }

  // ------------------------------------------------------------------ core loop
  function dockIndexFor(type) {
    var last = -1;
    G.dock.forEach(function (t, i) { if (t.type === type) last = i; });
    return last >= 0 ? last + 1 : G.dock.length;
  }

  function pickTile(t, source) {
    if (!G || G.over || G.won) return false;
    if (source === 'board') {
      if (t.state !== 'board') return false;
      if (isCovered(t)) { t.shakeUntil = performance.now() + 260; audio.play('blocked'); haptic(8); return false; }
    } else if (source === 'shelf') {
      if (G.shelf.indexOf(t) < 0) return false;
    }
    if (G.dock.length >= G.capacity) return false;
    audio.unlock();
    var from;
    if (source === 'board') { var p = tilePos(t); from = { x: p.x, y: p.y, s: view.tile * 0.985 }; }
    else { var si = G.shelf.indexOf(t); var sp = shelfPos(si); from = { x: t.sx == null ? sp.x : t.sx, y: sp.y, s: sp.s }; G.shelf.splice(si, 1); }
    t.state = 'dock';
    t.sx = null;
    var idx = dockIndexFor(t.type);
    G.dock.splice(idx, 0, t);
    t.dx = null;
    t.inFlight = true;
    G.moves++;
    G.undoStack.push({ tile: t, from: source });
    audio.play('pick'); haptic(10);
    flights.push({
      tile: t, fx: from.x, fy: from.y, fs: from.s, start: performance.now(), dur: 230,
      to: function () { var i = G.dock.indexOf(t); if (i < 0) i = 0; var dp = dockSlotPos(i); return { x: dp.x, y: dp.y, s: dp.s }; },
      done: function () { audio.play('land'); t.dx = null; resolveDock(t); }
    });
    updateHud();
    return true;
  }

  function resolveDock(landed) {
    if (!G) return;
    // resolve triples
    var counts = {};
    G.dock.forEach(function (t) { counts[t.type] = (counts[t.type] || 0) + 1; });
    var matchedType = null;
    Object.keys(counts).forEach(function (k) { if (counts[k] >= 3) matchedType = +k; });
    if (matchedType !== null) {
      var matched = G.dock.filter(function (t) { return t.type === matchedType; }).slice(0, 3);
      var now = Date.now();
      if (now < G.comboUntil) G.combo++; else G.combo = 1;
      G.comboUntil = now + COMBO_WINDOW;
      var mult = G.combo >= 4 ? 5 : G.combo === 3 ? 3 : G.combo === 2 ? 2 : 1;
      G.comboLevel = mult;
      G.maxCombo = Math.max(G.maxCombo, mult);
      var pts = 60 * mult;
      G.score += pts; G.triples++;
      var cx = 0, cy = 0;
      matched.forEach(function (t) {
        var i = G.dock.indexOf(t); var p = dockSlotPos(i);
        cx += p.x + p.s / 2; cy += p.y + p.s / 2;
        t.state = 'gone'; t.inFlight = false;
      });
      cx /= 3; cy /= 3;
      G.dock = G.dock.filter(function (t) { return matched.indexOf(t) < 0; });
      G.undoStack = G.undoStack.filter(function (h) { return matched.indexOf(h.tile) < 0; });
      burst(cx, cy, mult >= 3);
      floatText('+' + pts + (mult > 1 ? '  x' + mult : ''), cx, cy - 10, mult >= 3 ? '#ffe08a' : '#fff6d0', mult >= 3 ? 24 : 19);
      audio.play('match', { combo: G.combo });
      if (mult > 1 && G.combo >= 2) { audio.play('combo', { combo: mult }); floatText(mult >= 5 ? 'ZEN COMBO x5' : 'COMBO x' + mult, view.w / 2, view.oy + view.bh * view.tile * 0.45, '#ffe9a8', 26); }
      haptic(mult > 1 ? [18, 30, 24] : 25);
      G.dock.forEach(function (t) { t.popUntil = performance.now() + 200; });
    }
    updateHud();
    checkEnd();
    saveRun();
  }

  function checkEnd() {
    if (!G || G.over || G.won) return;
    if (tilesLeft() === 0) { setTimeout(levelComplete, 420); G.won = true; return; }
    var flying = flights.length > 0;
    if (!flying && G.dock.length >= G.capacity) {
      var counts = {}; G.dock.forEach(function (t) { counts[t.type] = (counts[t.type] || 0) + 1; });
      var hasTriple = Object.keys(counts).some(function (k) { return counts[k] >= 3; });
      if (!hasTriple) { G.over = true; setTimeout(showLose, 380); }
    }
  }

  // ------------------------------------------------------------------ boosters
  function boosterCostLabel(kind) {
    if (kind === 'slot') return G && G.slotUnlocked ? 'Active' : '▶ Ad';
    var n = save.boosters[kind] || 0;
    return n > 0 ? n + ' Free' : '▶ Ad';
  }
  function refreshBoosters() {
    document.querySelectorAll('[data-cost]').forEach(function (el) {
      var k = el.getAttribute('data-cost');
      el.textContent = boosterCostLabel(k);
      el.classList.toggle('free', k !== 'slot' && (save.boosters[k] || 0) > 0);
    });
    document.querySelectorAll('[data-boost="slot"]').forEach(function (b) { b.classList.toggle('used', !!(G && G.slotUnlocked)); });
  }

  function useBooster(kind) {
    if (!G || G.won) return;
    if (G.over && kind !== 'undo') return;
    audio.play('tap');
    if (kind === 'undo') {
      var h = null;
      for (var i = G.undoStack.length - 1; i >= 0; i--) { if (G.dock.indexOf(G.undoStack[i].tile) >= 0) { h = G.undoStack[i]; break; } }
      // After a reload the undo history is empty: fall back to the most recent dock tile (returns to board).
      if (!h && G.dock.length) h = { tile: G.dock[G.dock.length - 1], from: 'board' };
      if (!h) { showToast('Nothing to undo'); return; }
      grantBooster('undo', 'Undo', function () {
        var idx = G.undoStack.indexOf(h); if (idx >= 0) G.undoStack.splice(idx, 1);
        G.dock.splice(G.dock.indexOf(h.tile), 1);
        if (h.from === 'shelf') { h.tile.state = 'shelf'; G.shelf.push(h.tile); } else h.tile.state = 'board';
        h.tile.dx = null;
        G.over = false;
        audio.play('undo'); updateHud(); saveRun();
      });
    } else if (kind === 'magnet') {
      var target = magnetTarget();
      if (!target) { showToast('No triple available'); return; }
      grantBooster('magnet', 'Magnet Match', function () { doMagnet(target); });
    } else if (kind === 'shuffle') {
      if (!boardTiles().length) return;
      grantBooster('shuffle', 'Shuffle Board', function () { doShuffle(); });
    } else if (kind === 'slot') {
      if (G.slotUnlocked) { showToast('8th slot already unlocked'); return; }
      rewarded('slot_unlock', 'Unlock 8th Dock Slot', function () {
        G.slotUnlocked = true; G.capacity = 8; G.boostersUsed++;
        audio.play('slot'); showToast('8th Dock Slot unlocked!'); layout(); updateHud(); saveRun();
      });
    }
  }

  function grantBooster(kind, label, apply) {
    if ((save.boosters[kind] || 0) > 0) {
      save.boosters[kind]--; persist(); G.boostersUsed++; apply(); refreshBoosters(); return;
    }
    rewarded(kind, label, function () { G.boostersUsed++; apply(); refreshBoosters(); });
  }

  function rewarded(placement, label, apply) {
    if (!ads) { apply(); return; }
    ads.showRewarded(placement, label).then(function (r) {
      if (r && r.rewarded) apply(); else showToast('Ad not completed — no reward');
    }).catch(function () { showToast('Ad unavailable'); });
  }

  function magnetTarget() {
    var counts = {};
    G.dock.forEach(function (t) { counts[t.type] = (counts[t.type] || 0) + 1; });
    var pool = boardTiles().concat(G.shelf);
    var avail = {};
    pool.forEach(function (t) { avail[t.type] = (avail[t.type] || 0) + 1; });
    var best = null, bestIn = -1;
    for (var ty = 0; ty < EMBLEMS.length; ty++) {
      var inDock = counts[ty] || 0;
      var need = 3 - inDock;
      if ((avail[ty] || 0) >= need && inDock > bestIn) { best = ty; bestIn = inDock; }
    }
    if (best === null) {
      for (var t2 = 0; t2 < EMBLEMS.length; t2++) if ((avail[t2] || 0) >= 3) { best = t2; break; }
    }
    return best === null ? null : { type: best };
  }

  function doMagnet(target) {
    var ty = target.type;
    var inDock = G.dock.filter(function (t) { return t.type === ty; }).length;
    var need = 3 - inDock;
    // prefer uncovered board tiles, then covered, then shelf
    var board = boardTiles().filter(function (t) { return t.type === ty; });
    board.sort(function (a, b) { return (isCovered(a) ? 1 : 0) - (isCovered(b) ? 1 : 0) || b.z - a.z; });
    var picks = board.slice(0, need);
    if (picks.length < need) picks = picks.concat(G.shelf.filter(function (t) { return t.type === ty; }).slice(0, need - picks.length));
    picks.forEach(function (t) {
      var si = G.shelf.indexOf(t); if (si >= 0) G.shelf.splice(si, 1);
      t.state = 'dock';
      G.dock.splice(dockIndexFor(ty), 0, t);
      t.dx = null;
    });
    audio.play('magnet'); haptic([20, 30, 20]);
    resolveDock();
  }

  function doShuffle() {
    var rem = boardTiles();
    var rng = mulberry32((Math.random() * 1e9) >>> 0);
    var slots = rem.map(function (t) { return { x: t.x, y: t.y, z: t.z, ref: t }; });
    var typeCounts = {};
    rem.forEach(function (t) { typeCounts[t.type] = (typeCounts[t.type] || 0) + 1; });
    var typeList = Object.keys(typeCounts).map(Number);
    var ok = false;
    for (var attempt = 0; attempt < 20 && !ok; attempt++) {
      var remaining = slots.slice();
      var groups = [];
      var stuck = false;
      while (remaining.length) {
        var grp = [];
        for (var k = 0; k < 3 && remaining.length; k++) {
          var free = remaining.filter(function (s) { return !coveredBy(s, remaining); });
          if (!free.length) { stuck = true; break; }
          var pick = free[Math.floor(rng() * free.length)];
          remaining.splice(remaining.indexOf(pick), 1);
          grp.push(pick);
        }
        if (stuck) break;
        groups.push(grp);
      }
      if (stuck) continue;
      // assign existing emblem multiset by triples (counts are multiples of 3 overall; dock/shelf hold partials)
      var bag = [];
      typeList.forEach(function (ty) { for (var c = 0; c < Math.floor(typeCounts[ty] / 3); c++) bag.push(ty); });
      var leftovers = [];
      typeList.forEach(function (ty) { for (var c = 0; c < typeCounts[ty] % 3; c++) leftovers.push(ty); });
      for (var i = bag.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp; }
      groups.forEach(function (grp, gi) {
        grp.forEach(function (s) { s.ref.type = gi < bag.length ? bag[gi] : leftovers.shift(); });
      });
      ok = true;
    }
    if (!ok) {
      // fallback: permute types among remaining positions
      var types = rem.map(function (t) { return t.type; });
      for (var q = types.length - 1; q > 0; q--) { var w = Math.floor(rng() * (q + 1)); var tt = types[q]; types[q] = types[w]; types[w] = tt; }
      rem.forEach(function (t, i) { t.type = types[i]; });
    }
    audio.play('shuffle'); haptic(20);
    showToast('Board shuffled');
    saveRun();
  }

  function revive() {
    if (!G || !G.over || G.revived) return;
    rewarded('revive', 'Second Chance Revive', function () {
      G.revived = true;
      var moved = G.dock.splice(Math.max(0, G.dock.length - 3), 3);
      moved.forEach(function (t) { t.state = 'shelf'; t.sx = null; G.shelf.push(t); });
      G.undoStack = [];
      G.over = false;
      audio.play('revive'); haptic([20, 40, 20]);
      hideOverlay('lose-overlay');
      showToast('Revived! 3 tiles moved to the holding shelf');
      saveRun();
    });
  }

  // ------------------------------------------------------------------ end states
  function starsFor() {
    var s = 3;
    if (G.boostersUsed >= 1) s = 2;
    if (G.boostersUsed >= 3 || G.revived) s = 1;
    return s;
  }
  var winCoins = 0, doubled = false, lastCompletedLevel = 0;

  function levelComplete() {
    if (!G) return;
    var stars = starsFor();
    var daily = G.mode === 'daily';
    winCoins = 30 + G.level * 2 + stars * 10 + (G.maxCombo >= 5 ? 20 : 0);
    doubled = false;
    save.coins += winCoins;
    save.bestScore = Math.max(save.bestScore, G.score);
    var leagueNote = '';
    if (daily) {
      if (social) { try { var d = social.completeDaily(G.score); if (d && d.league) leagueNote = ' · League #' + d.league.rankAfter; } catch (e) {} }
    } else {
      save.stars[G.level] = Math.max(save.stars[G.level] || 0, stars);
      if (G.level >= save.level) save.level = G.level + 1;
      save.levelsCleared = (save.levelsCleared || 0) + 1;
      lastCompletedLevel = G.level;
      if (social) { try { var l = social.reportScore({ score: G.score, mode: 'classic', points: 20 + stars * 10 + G.level }); if (l) leagueNote = ' · League #' + l.rankAfter; } catch (e) {} }
      save.run = null;
    }
    persist();
    audio.play('win'); haptic([30, 50, 30, 50, 60]);
    $('win-eyebrow').textContent = daily ? ('DAILY SANCTUARY · ' + G.dailyDate) : (G.level > MAX_LEVELS ? 'ENDLESS SANCTUARY' : 'SANCTUARY CLEARED');
    $('win-title').textContent = daily ? 'Daily Board Cleared!' : 'Level ' + G.level + ' Complete!';
    var starEls = $('win-stars').children;
    for (var i = 0; i < 3; i++) starEls[i].classList.toggle('on', i < stars);
    $('win-score').textContent = G.score.toLocaleString();
    $('win-sub').textContent = G.triples + ' Triples · Max x' + G.maxCombo + leagueNote;
    $('win-coins').textContent = '+' + winCoins;
    $('btn-double-coins').classList.remove('hidden');
    $('btn-next-level').textContent = daily ? 'Continue Sanctuary' : 'Next Level';
    updateHud();
    showOverlay('win-overlay');
  }

  function showLose() {
    if (!G || !G.over) return;
    audio.play('lose'); haptic([40, 60, 40]);
    var daily = G.mode === 'daily';
    $('lose-eyebrow').textContent = daily ? ('DAILY SANCTUARY · ' + G.dailyDate) : 'DOCK FULL';
    $('lose-sub').textContent = 'The ' + G.capacity + '-slot dock is full and no triple matched. Score ' + G.score.toLocaleString() + '.';
    $('btn-revive').classList.toggle('hidden', G.revived);
    $('btn-retry').classList.toggle('hidden', daily);
    $('btn-daily-retry').classList.toggle('hidden', !daily);
    if (daily && social) { try { social.completeDaily(G.score); } catch (e) {} }
    showOverlay('lose-overlay');
  }

  async function goNextLevel() {
    audio.play('tap');
    hideOverlay('win-overlay');
    // Interstitial: natural between-level transition ONLY; never after Level 1; >=150s cooldown (enforced in AdManager)
    if (ads && G && G.mode !== 'daily') {
      try { await ads.maybeShowInterstitial({ placement: 'level_transition', completedLevels: lastCompletedLevel }); } catch (e) {}
    }
    if (G && G.mode === 'daily') startLevel(save.level);
    else startLevel(G ? G.level + 1 : save.level);
  }

  function startLevel(level) {
    activeDaily = null;
    newGame('classic', level, 'classic|' + level);
    hideOverlay('home-overlay');
  }
  function startDaily(ch) {
    activeDaily = ch;
    newGame('daily', 30 + (ch.seed32 % 30), 'daily|' + ch.seed, ch.date);
    hideOverlay('home-overlay');
  }

  // ------------------------------------------------------------------ HUD / UI
  var toastTimer = null;
  function showToast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 1800);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }

  function levelName(g) {
    if (!g) return '';
    if (g.mode === 'daily') return 'DAILY · ' + g.pattern.name.toUpperCase();
    return g.pattern.name.toUpperCase() + ' · ' + g.layers + ' LAYERS';
  }

  function updateHud() {
    $('coin-count').textContent = save.coins.toLocaleString();
    $('star-count').textContent = totalStars();
    $('streak-pill').textContent = 'Day Streak ' + (save.streak.count || 1) + '/7';
    if (G) {
      $('level-label').textContent = G.mode === 'daily' ? 'DAILY BOARD' : (G.level > MAX_LEVELS ? 'ENDLESS ' + (G.level - MAX_LEVELS) : 'LEVEL ' + G.level);
      $('pattern-label').textContent = levelName(G);
      $('mode-pill').textContent = G.mode === 'daily' ? 'DAILY' : (G.level > MAX_LEVELS ? 'ENDLESS' : 'SANCTUARY');
      $('mode-pill').classList.toggle('daily', G.mode === 'daily');
      var left = tilesLeft();
      $('tiles-left-label').textContent = 'Tiles left: ' + left + ' · Score ' + G.score.toLocaleString();
      $('level-progress-fill').style.width = Math.round((1 - left / G.total) * 100) + '%';
      var badge = $('combo-badge');
      if (G.comboLevel > 1 && Date.now() < G.comboUntil) { badge.textContent = 'x' + G.comboLevel; badge.classList.remove('hidden'); badge.classList.toggle('zen', G.comboLevel >= 5); }
      else badge.classList.add('hidden');
      $('side-level').textContent = G.mode === 'daily' ? 'Daily' : G.level;
      $('side-score').textContent = G.score.toLocaleString();
      $('side-triples').textContent = G.triples;
      $('side-combo').textContent = 'x' + G.maxCombo;
      $('side-stars').textContent = totalStars();
    }
    $('home-level').textContent = save.level > MAX_LEVELS ? 'E' + (save.level - MAX_LEVELS) : save.level;
    $('home-stars').textContent = totalStars();
    $('home-streak').textContent = (save.streak.count || 1) + '/7';
    $('btn-play').textContent = save.run ? ('Continue Level ' + save.run.level) : ('Play Level ' + save.level);
    refreshBoosters();
  }

  function updateComboBar() {
    if (!G) return;
    var left = Math.max(0, G.comboUntil - Date.now());
    var pct = G.comboLevel > 1 || G.combo >= 1 ? (left / COMBO_WINDOW) * 100 : 0;
    $('combo-fill').style.width = pct.toFixed(1) + '%';
    if (left === 0 && G.combo) { G.combo = 0; G.comboLevel = 1; $('combo-badge').classList.add('hidden'); }
  }

  // ------------------------------------------------------------------ input
  function canvasPoint(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function hitTest(px, py) {
    // shelf first
    for (var i = G.shelf.length - 1; i >= 0; i--) {
      var sp = shelfPos(i); var sx = G.shelf[i].sx == null ? sp.x : G.shelf[i].sx;
      if (px >= sx && px <= sx + sp.s && py >= sp.y && py <= sp.y + sp.s) return { tile: G.shelf[i], source: 'shelf' };
    }
    var list = boardTiles().sort(function (a, b) { return b.z - a.z || b.y - a.y || b.x - a.x; });
    var size = view.tile * 0.985;
    for (var k = 0; k < list.length; k++) {
      var t = list[k]; var p = tilePos(t);
      if (px >= p.x && px <= p.x + size && py >= p.y && py <= p.y + size * 1.02) return { tile: t, source: 'board' };
    }
    return null;
  }
  function anyOverlayOpen() {
    return ['home-overlay', 'win-overlay', 'lose-overlay', 'settings-overlay', 'consent-modal', 'sim-ad'].some(function (id) { return !$(id).classList.contains('hidden'); }) || !!(social && social.isOpen && social.isOpen());
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (!G || anyOverlayOpen()) return;
    audio.unlock();
    var pt = canvasPoint(e);
    var hit = hitTest(pt.x, pt.y);
    if (!hit) return;
    if (hit.source === 'board' && isCovered(hit.tile)) { pickTile(hit.tile, 'board'); return; }
    hit.tile.pressUntil = performance.now() + 120;
    pickTile(hit.tile, hit.source);
  });

  // ------------------------------------------------------------------ wiring
  function syncSettingsUI() {
    [['toggle-sound', save.settings.sound], ['toggle-haptics', save.settings.haptics]].forEach(function (p) {
      var b = $(p[0]); b.classList.toggle('on', p[1]); b.textContent = p[1] ? 'ON' : 'OFF'; b.setAttribute('aria-pressed', p[1] ? 'true' : 'false');
    });
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    social = window.SocialCompetitive.init({
      gameId: 'relic-match',
      gameName: 'Relic Match',
      callsignPrefix: 'RELIC',
      adapter: 'local',
      adManager: ads,
      launcherSelector: '#btn-trophy',
      extraLauncherSelectors: ['#btn-home-league', '#btn-home-friends'],
      dailyModifiers: ['Classic sanctuary', 'Deep 5-layer board', 'Twin Towers layout', 'Lotus Pond layout', 'Pagoda Rise layout'],
      hooks: {
        startDaily: function (ch) { startDaily(ch); showToast('Daily Sanctuary ' + ch.date, 2400); },
        grantReward: function (r) { if (r && r.coins) { save.coins += r.coins; updateHud(); persist(); } },
        getShareScore: function () { return Math.max(save.bestScore || 0, G ? G.score : 0); },
        playSound: function (name) { audio.play(name === 'rankUp' ? 'win' : 'tap'); }
      }
    });
  }

  function shareCurrentScore() {
    if (!social) return;
    var sc = G && G.score ? G.score : save.bestScore;
    social.shareChallenge(sc, G && G.mode === 'daily' ? G.dailyDate : undefined).then(function (r) {
      showToast(r.method === 'copied' ? 'Challenge link copied!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!');
    });
  }

  function buildRail() {
    var rail = $('booster-rail');
    rail.innerHTML = '';
    document.querySelectorAll('#boosters .booster').forEach(function (b) { rail.appendChild(b.cloneNode(true)); });
    document.querySelectorAll('[data-boost]').forEach(function (b) { b.addEventListener('click', function () { useBooster(b.getAttribute('data-boost')); }); });
  }

  function wireEvents() {
    $('btn-home').onclick = function () { audio.play('tap'); saveRun(); updateHud(); showOverlay('home-overlay'); };
    $('btn-play').onclick = function () {
      audio.play('tap');
      if (save.run && restoreRun()) { hideOverlay('home-overlay'); showToast('Welcome back — level restored'); }
      else startLevel(save.level);
    };
    $('btn-home-daily').onclick = function () { audio.play('tap'); hideOverlay('home-overlay'); if (social) social.open('daily'); };
    $('btn-settings').onclick = function () { audio.play('tap'); syncSettingsUI(); showOverlay('settings-overlay'); };
    $('btn-settings-close').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); };
    $('toggle-sound').onclick = function () { save.settings.sound = !save.settings.sound; audio.setEnabled(save.settings.sound); syncSettingsUI(); persist(); if (save.settings.sound) audio.play('tap'); };
    $('toggle-haptics').onclick = function () { save.settings.haptics = !save.settings.haptics; syncSettingsUI(); persist(); if (save.settings.haptics) haptic(15); };
    $('btn-restart-level').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (G && G.mode === 'daily' && activeDaily) startDaily(activeDaily); else startLevel(G ? G.level : save.level); };
    $('btn-privacy').onclick = function () { audio.play('tap'); hideOverlay('settings-overlay'); if (ads) ads.showPrivacyOptions(); };

    $('btn-next-level').onclick = goNextLevel;
    $('btn-double-coins').onclick = function () {
      if (doubled) return;
      rewarded('double_coins', '2× Level Coins', function () { doubled = true; save.coins += winCoins; persist(); $('win-coins').textContent = '+' + (winCoins * 2); $('btn-double-coins').classList.add('hidden'); audio.play('coin'); updateHud(); });
    };
    $('btn-win-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };
    $('btn-win-league').onclick = function () { audio.play('tap'); if (social) social.open('league'); };
    $('btn-revive').onclick = revive;
    $('btn-retry').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); startLevel(G ? G.level : save.level); };
    $('btn-daily-retry').onclick = function () {
      audio.play('tap');
      rewarded('daily_retry', 'Daily Retry', function () { hideOverlay('lose-overlay'); if (activeDaily) { var ch = activeDaily; newGame('daily', 30 + (ch.seed32 % 30), 'daily|' + ch.seed, ch.date); } });
    };
    $('btn-lose-home').onclick = function () { audio.play('tap'); hideOverlay('lose-overlay'); if (G && G.mode !== 'daily') { save.run = null; persist(); } updateHud(); showOverlay('home-overlay'); };
    $('btn-lose-share').onclick = function () { audio.play('tap'); shareCurrentScore(); };

    window.addEventListener('resize', function () { layout(); });
    if (window.ResizeObserver) { try { new ResizeObserver(function () { layout(); }).observe(canvas); } catch (e) {} }
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveRun(); });
  }

  // Debug / QA hooks
  window.RelicMatch = {
    game: function () { return G; },
    save: function () { return save; },
    startLevel: startLevel,
    generateLevel: generateLevel,
    isCovered: isCovered,
    tileScreenPos: function (t) {
      if (t.state === 'dock') { var p = dockSlotPos(G.dock.indexOf(t)); var r = canvas.getBoundingClientRect(); return { x: r.left + p.x + p.s / 2, y: r.top + p.y + p.s / 2 }; }
      if (t.state === 'shelf') { var s = shelfPos(G.shelf.indexOf(t)); var r2 = canvas.getBoundingClientRect(); return { x: r2.left + s.x + s.s / 2, y: r2.top + s.y + s.s / 2 }; }
      var b = tilePos(t); var r3 = canvas.getBoundingClientRect(); return { x: r3.left + b.x + view.tile * 0.49, y: r3.top + b.y + view.tile * 0.47 };
    },
    pick: pickTile,
    useBooster: useBooster,
    view: function () { return view; },
    emblems: EMBLEMS,
    sprite: function (t, s) { return SPR[t + '|' + s]; }
  };

  async function boot() {
    loadSave();
    updateStreak();
    audio.setEnabled(save.settings.sound);
    buildRail();
    wireEvents();
    initSocial();
    // prepare a preview board behind the menu
    if (!(save.run && restoreRun())) newGame('classic', save.level, 'classic|' + save.level);
    updateHud();
    requestAnimationFrame(loop);
    if (ads) {
      try { await ads.init(); } catch (e) {}
      try { await ads.showBanner(); } catch (e) {}
    }
    layout();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
