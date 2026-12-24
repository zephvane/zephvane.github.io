/* Bastion Pulse — Sci-Fi Turret-Merge Tower Defense + Roguelite Wave Perks */
(function () {
  'use strict';

  var SAVE_KEY = 'bastionPulseSave_v1';
  var LOGICAL_W = 600;
  var LOGICAL_H = 760;

  // Winding orbital energy conduit path
  var WAYPOINTS = [
    { x: 76,  y: 82  },
    { x: 500, y: 82  },
    { x: 500, y: 258 },
    { x: 100, y: 258 },
    { x: 100, y: 434 },
    { x: 500, y: 434 },
    { x: 500, y: 610 },
    { x: 112, y: 610 }
  ];

  // 16 symmetric hexagonal build pads with generous clearance from the 44px conduit lane
  var PAD_COORDS = [
    { x: 110, y: 170 }, { x: 205, y: 170 }, { x: 300, y: 170 }, { x: 395, y: 170 },
    { x: 205, y: 346 }, { x: 300, y: 346 }, { x: 395, y: 346 }, { x: 490, y: 346 },
    { x: 110, y: 522 }, { x: 205, y: 522 }, { x: 300, y: 522 }, { x: 395, y: 522 },
    { x: 205, y: 696 }, { x: 300, y: 696 }, { x: 395, y: 696 }, { x: 490, y: 696 }
  ];

  var TURRET_TYPES = {
    pulse: {
      id: 'pulse', name: 'Pulse Laser', shortName: 'Pulse',
      color: '#2ef2ff', glow: 'rgba(46, 242, 255, 0.55)',
      cost: 50, dmg: 18, fireRate: 0.36, range: 178, splash: 0, slow: 0, chains: 0
    },
    mortar: {
      id: 'mortar', name: 'Nova Mortar', shortName: 'Mortar',
      color: '#ffb830', glow: 'rgba(255, 184, 48, 0.55)',
      cost: 65, dmg: 44, fireRate: 1.32, range: 215, splash: 84, slow: 0, chains: 0
    },
    cryo: {
      id: 'cryo', name: 'Cryo Spire', shortName: 'Cryo',
      color: '#88f0ff', glow: 'rgba(136, 240, 255, 0.55)',
      cost: 60, dmg: 13, fireRate: 0.85, range: 168, splash: 78, slow: 0.42, chains: 0
    },
    tesla: {
      id: 'tesla', name: 'Tesla Coil', shortName: 'Tesla',
      color: '#b968ff', glow: 'rgba(185, 104, 255, 0.58)',
      cost: 75, dmg: 22, fireRate: 0.72, range: 186, splash: 0, slow: 0, chains: 3
    }
  };

  var PERK_POOL = [
    { id: 'fire_rate', name: 'Overclock Capacitors', ico: '⚡', rarity: 'common', desc: '+25% Fire Rate for all turrets', apply: function (m) { m.fireRateMul *= 1.25; } },
    { id: 'damage', name: 'Plasma Overcharge', ico: '🔥', rarity: 'common', desc: '+25% Damage for all turrets', apply: function (m) { m.dmgMul *= 1.25; } },
    { id: 'tesla_chain', name: 'Arc Conduit', ico: '🌩', rarity: 'rare', desc: 'Tesla Coils chain to +2 extra targets', apply: function (m) { m.extraChains += 2; } },
    { id: 'cryo_shatter', name: 'Cryo Shatter', ico: '❄️', rarity: 'rare', desc: 'Slowed enemies take +40% bonus damage', apply: function (m) { m.cryoShatter += 0.40; } },
    { id: 'nova_blast', name: 'Nova Blast Radius', ico: '💥', rarity: 'rare', desc: '+35% Mortar splash radius & +20% blast DMG', apply: function (m) { m.splashMul *= 1.35; m.mortarDmgMul *= 1.20; } },
    { id: 'core_shield', name: 'Bastion Shielding', ico: '🛡️', rarity: 'common', desc: 'Restore +5 Core HP & gain +3 Max Core HP', apply: function (m, g) { g.maxHp += 3; g.hp = Math.min(g.maxHp, g.hp + 5); } },
    { id: 'interest', name: 'Orbital Interest', ico: '💰', rarity: 'rare', desc: '+15% bonus Energy Credits after each wave', apply: function (m) { m.interestPct += 0.15; } },
    { id: 'crit', name: 'Critical Optics', ico: '🎯', rarity: 'common', desc: '+15% Crit Chance & +50% Crit Damage', apply: function (m) { m.critChance += 0.15; m.critMul += 0.5; } },
    { id: 'range', name: 'Long-Range Sensors', ico: '📡', rarity: 'common', desc: '+20% Range for all turrets', apply: function (m) { m.rangeMul *= 1.20; } },
    { id: 'scrap', name: 'Scrap Recycler', ico: '⚙️', rarity: 'common', desc: '+20% Credits dropped by defeated enemies', apply: function (m) { m.goldDropMul *= 1.20; } },
    { id: 'twin_pulse', name: 'Twin Pulse Array', ico: '✨', rarity: 'epic', desc: 'Pulse Lasers deal +35% damage with twin beams', apply: function (m) { m.pulseTwin = true; m.pulseDmgMul *= 1.35; } },
    { id: 'supply_t2', name: 'Orbital T2 Drop', ico: '📦', rarity: 'epic', desc: 'Deploy a free Tier-2 turret onto an open pad', apply: function (m, g) { deploySupplyTurret(2); } }
  ];

  var META_UPGRADES = [
    { id: 'startGold', name: 'Starting Credits', desc: '+25 starting credits per level', baseCost: 15, step: 15, max: 10 },
    { id: 'dmgBonus',  name: 'Weapon Calibration', desc: '+8% global turret damage per level', baseCost: 20, step: 20, max: 10 },
    { id: 'coreHp',    name: 'Core Hull Plating', desc: '+3 Max Core HP per level', baseCost: 18, step: 18, max: 10 },
    { id: 'critBase',  name: 'Targeting Matrix', desc: '+4% Base Crit Chance per level', baseCost: 22, step: 22, max: 10 }
  ];

  // Precompute path lengths
  var pathSegments = [];
  var totalPathLen = 0;
  for (var i = 0; i < WAYPOINTS.length - 1; i++) {
    var a = WAYPOINTS[i], b = WAYPOINTS[i + 1];
    var len = Math.hypot(b.x - a.x, b.y - a.y);
    pathSegments.push({ a: a, b: b, len: len, start: totalPathLen });
    totalPathLen += len;
  }

  function pointOnPath(dist) {
    if (dist <= 0) return { x: WAYPOINTS[0].x, y: WAYPOINTS[0].y, angle: 0 };
    if (dist >= totalPathLen) {
      var last = WAYPOINTS[WAYPOINTS.length - 1];
      return { x: last.x, y: last.y, angle: Math.PI };
    }
    for (var s = 0; s < pathSegments.length; s++) {
      var seg = pathSegments[s];
      if (dist <= seg.start + seg.len) {
        var t = (dist - seg.start) / seg.len;
        return {
          x: seg.a.x + (seg.b.x - seg.a.x) * t,
          y: seg.a.y + (seg.b.y - seg.a.y) * t,
          angle: Math.atan2(seg.b.y - seg.a.y, seg.b.x - seg.a.x)
        };
      }
    }
    var end = WAYPOINTS[WAYPOINTS.length - 1];
    return { x: end.x, y: end.y, angle: 0 };
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Persistent save
  var save = {
    blueprints: 0,
    bestScore: 0,
    bestWave: 0,
    completedRuns: 0,
    sfx: true,
    autoWave: false,
    meta: { startGold: 0, dmgBonus: 0, coreHp: 0, critBase: 0 }
  };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          save.blueprints = Number(parsed.blueprints) || 0;
          save.bestScore = Number(parsed.bestScore) || 0;
          save.bestWave = Number(parsed.bestWave) || 0;
          save.completedRuns = Number(parsed.completedRuns) || 0;
          if (typeof parsed.sfx === 'boolean') save.sfx = parsed.sfx;
          if (typeof parsed.autoWave === 'boolean') save.autoWave = parsed.autoWave;
          if (parsed.meta) {
            save.meta.startGold = Number(parsed.meta.startGold) || 0;
            save.meta.dmgBonus = Number(parsed.meta.dmgBonus) || 0;
            save.meta.coreHp = Number(parsed.meta.coreHp) || 0;
            save.meta.critBase = Number(parsed.meta.critBase) || 0;
          }
        }
      }
    } catch (e) {}
    if (window.BastionAudio) window.BastionAudio.setEnabled(save.sfx);
  }

  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  // Runtime game state
  var G = null;
  var sc = null;
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  var view = { w: 390, h: 520, dpr: 1, scale: 1, ox: 0, oy: 0 };
  var animTime = 0;
  var lastFrame = performance.now();
  var toastTimer = null;
  var bannerTimer = null;

  // Pointer drag state
  var drag = {
    active: false,
    padIdx: -1,
    startX: 0,
    startY: 0,
    currX: 0,
    currY: 0,
    moved: false,
    pointerId: null
  };

  function createRunState(mode, dailySeed) {
    var rng = (mode === 'daily' && dailySeed) ? mulberry32(dailySeed) : Math.random;
    var maxHp = 20 + save.meta.coreHp * 3;
    var startGold = 160 + save.meta.startGold * 25;
    var state = {
      mode: mode || 'classic',
      dailySeed: dailySeed || 0,
      rng: rng,
      wave: 1,
      waveActive: false,
      waveClearedPendingPerk: false,
      gameOver: false,
      revivedOnce: false,
      bpDoubled: false,
      runBpEarned: 0,
      gold: startGold,
      hp: maxHp,
      maxHp: maxHp,
      score: 0,
      kills: 0,
      selectedType: 'pulse',
      selectedPad: -1,
      speed2xRemaining: 0,
      pads: PAD_COORDS.map(function (c, idx) { return { idx: idx, x: c.x, y: c.y, turret: null }; }),
      enemies: [],
      spawnQueue: [],
      spawnTimer: 0,
      projectiles: [],
      beams: [],
      rings: [],
      particles: [],
      floats: [],
      orbitalBeamTime: 0,
      shake: 0,
      perks: [],
      mods: {
        fireRateMul: 1,
        dmgMul: 1 + save.meta.dmgBonus * 0.08,
        mortarDmgMul: 1,
        pulseDmgMul: 1,
        pulseTwin: false,
        splashMul: 1,
        rangeMul: 1,
        extraChains: 0,
        cryoShatter: 0,
        interestPct: 0,
        goldDropMul: 1,
        critChance: 0.08 + save.meta.critBase * 0.04,
        critMul: 1.75
      }
    };
    // Deploy a starter Pulse Laser on Pad 1 so players immediately have defense & can merge quickly
    state.pads[1].turret = makeTurret('pulse', 1);
    return state;
  }

  function makeTurret(type, tier) {
    return {
      type: type,
      tier: tier || 1,
      angle: 0,
      cooldown: 0,
      recoil: 0,
      kills: 0,
      pulsePhase: Math.random() * Math.PI * 2
    };
  }

  function turretStats(t) {
    var def = TURRET_TYPES[t.type];
    var tierScale = Math.pow(2.12, t.tier - 1);
    var dmg = def.dmg * tierScale * G.mods.dmgMul;
    if (t.type === 'mortar') dmg *= G.mods.mortarDmgMul;
    if (t.type === 'pulse') dmg *= G.mods.pulseDmgMul;
    var fireRate = def.fireRate / (G.mods.fireRateMul * (1 + (t.tier - 1) * 0.1));
    var range = (def.range + (t.tier - 1) * 14) * G.mods.rangeMul;
    var splash = def.splash ? (def.splash + (t.tier - 1) * 10) * G.mods.splashMul : 0;
    var slow = def.slow ? Math.min(0.72, def.slow + (t.tier - 1) * 0.06) : 0;
    var chains = def.chains ? def.chains + (t.tier - 1) + G.mods.extraChains : 0;
    return { dmg: dmg, fireRate: fireRate, range: range, splash: splash, slow: slow, chains: chains };
  }

  function turretTotalCost(t) {
    var base = TURRET_TYPES[t.type].cost;
    return base * Math.pow(2, t.tier - 1);
  }

  function rand() { return G ? G.rng() : Math.random(); }

  // ---------------- Wave Generator ----------------
  function buildWaveQueue(waveNum) {
    var q = [];
    var isBossWave = (waveNum % 5 === 0);
    var count = 9 + waveNum * 3;
    var hpScale = Math.pow(1.24, waveNum - 1);

    for (var i = 0; i < count; i++) {
      var r = rand();
      var kind = 'swarmer';
      if (waveNum >= 3 && r > 0.72) kind = 'shielded';
      else if (waveNum >= 2 && r > 0.45) kind = 'armored';

      var baseHp = kind === 'armored' ? 88 : (kind === 'shielded' ? 68 : 42);
      var speed = kind === 'swarmer' ? 78 : (kind === 'shielded' ? 62 : 46);
      var reward = kind === 'armored' ? 14 : (kind === 'shielded' ? 13 : 9);

      q.push({
        kind: kind,
        hp: Math.round(baseHp * hpScale),
        maxHp: Math.round(baseHp * hpScale),
        speed: speed + Math.min(34, waveNum * 1.4),
        reward: Math.round(reward * (1 + waveNum * 0.06)),
        radius: kind === 'armored' ? 16 : (kind === 'shielded' ? 15 : 12),
        coreDmg: 1,
        delay: Math.max(0.28, 0.85 - waveNum * 0.025)
      });
    }

    if (isBossWave) {
      var bossHp = Math.round(620 * Math.pow(1.36, waveNum - 1));
      q.push({
        kind: 'boss',
        hp: bossHp,
        maxHp: bossHp,
        speed: 36 + Math.min(18, waveNum * 0.7),
        reward: 90 + waveNum * 15,
        radius: 26,
        coreDmg: 5,
        delay: 1.4
      });
    }
    return q;
  }

  function startWave() {
    if (!G || G.gameOver || G.waveActive || G.waveClearedPendingPerk) return;
    if (window.BastionAudio) window.BastionAudio.unlock();
    G.spawnQueue = buildWaveQueue(G.wave);
    G.spawnTimer = 0.2;
    G.waveActive = true;
    var isBoss = (G.wave % 5 === 0);
    if (isBoss) {
      if (window.BastionAudio) window.BastionAudio.bossAlert();
      showWaveBanner('WAVE ' + G.wave + ' — DREADNOUGHT BOSS INCOMING');
    } else {
      showWaveBanner('WAVE ' + G.wave + ' — ENGAGE');
    }
    updateHUD();
  }

  // ---------------- Turret Placement & Merging ----------------
  function deployTurretAtPad(padIdx, type, forcedTier, free) {
    var pad = G.pads[padIdx];
    if (!pad || pad.turret) return false;
    var def = TURRET_TYPES[type];
    if (!def) return false;
    if (!free && G.gold < def.cost) {
      showToast('Need ' + def.cost + ' Credits');
      return false;
    }
    if (!free) G.gold -= def.cost;
    pad.turret = makeTurret(type, forcedTier || 1);
    spawnRing(pad.x, pad.y, 10, 44, def.color, 0.32);
    spawnBurst(pad.x, pad.y, def.color, 10);
    if (window.BastionAudio) window.BastionAudio.place();
    updateHUD();
    return true;
  }

  function deployOnFirstOpenPad(type, tier, free) {
    // Prefer center pads first for better coverage
    var order = [5, 6, 1, 2, 9, 10, 4, 7, 0, 3, 8, 11, 12, 13, 14, 15];
    for (var i = 0; i < order.length; i++) {
      var idx = order[i];
      if (!G.pads[idx].turret) return deployTurretAtPad(idx, type, tier, free);
    }
    showToast('All 16 pads full — Drag matching turrets to MERGE!');
    return false;
  }

  function deploySupplyTurret(tier) {
    var types = ['pulse', 'mortar', 'cryo', 'tesla'];
    var pick = types[Math.floor(rand() * types.length)];
    var ok = deployOnFirstOpenPad(pick, tier || 2, true);
    if (ok) showToast('Supply Drop: Tier-' + (tier || 2) + ' ' + TURRET_TYPES[pick].name + '!');
    return ok;
  }

  function attemptMergeOrMove(fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return false;
    var src = G.pads[fromIdx];
    var dst = G.pads[toIdx];
    if (!src.turret) return false;

    if (!dst.turret) {
      dst.turret = src.turret;
      src.turret = null;
      G.selectedPad = toIdx;
      spawnRing(dst.x, dst.y, 8, 36, TURRET_TYPES[dst.turret.type].color, 0.25);
      if (window.BastionAudio) window.BastionAudio.click();
      updateInspector();
      return true;
    }

    if (dst.turret.type === src.turret.type && dst.turret.tier === src.turret.tier && dst.turret.tier < 5) {
      var newTier = dst.turret.tier + 1;
      var combinedKills = dst.turret.kills + src.turret.kills;
      dst.turret = makeTurret(dst.turret.type, newTier);
      dst.turret.kills = combinedKills;
      src.turret = null;
      G.selectedPad = toIdx;
      G.score += newTier * 60;
      var col = TURRET_TYPES[dst.turret.type].color;
      spawnRing(dst.x, dst.y, 12, 72, '#ffc845', 0.45);
      spawnRing(dst.x, dst.y, 8, 56, col, 0.38);
      spawnBurst(dst.x, dst.y, '#ffc845', 18);
      spawnFloat(dst.x, dst.y - 26, 'TIER ' + roman(newTier) + (newTier === 5 ? ' MAX!' : '!'), '#ffc845', 16);
      if (window.BastionAudio) window.BastionAudio.merge(newTier);
      updateHUD();
      updateInspector();
      return true;
    }

    // Swap positions
    var tmp = dst.turret;
    dst.turret = src.turret;
    src.turret = tmp;
    G.selectedPad = toIdx;
    if (window.BastionAudio) window.BastionAudio.click();
    updateInspector();
    return true;
  }

  function roman(n) {
    return ['', 'I', 'II', 'III', 'IV', 'V'][n] || String(n);
  }

  // ---------------- Combat Simulation ----------------
  function damageEnemy(e, rawDmg, sourceTurret, isCryoHit) {
    if (!e || e.dead) return;
    var dmg = rawDmg;
    if (e.slowTimer > 0 && G.mods.cryoShatter > 0) {
      dmg *= (1 + G.mods.cryoShatter);
    }
    if (e.kind === 'shielded' && sourceTurret && (sourceTurret.type === 'tesla' || sourceTurret.type === 'pulse')) {
      dmg *= 1.25;
    }
    var isCrit = rand() < G.mods.critChance;
    if (isCrit) dmg *= G.mods.critMul;

    e.hp -= dmg;
    e.hitFlash = 0.11;
    if (isCrit && rand() < 0.45) {
      spawnFloat(e.x, e.y - 16, Math.round(dmg) + '!', '#ffc845', 12);
    }

    if (e.hp <= 0) {
      e.dead = true;
      var goldGain = Math.max(1, Math.round(e.reward * G.mods.goldDropMul));
      G.gold += goldGain;
      G.kills++;
      if (sourceTurret) sourceTurret.kills++;
      var pts = e.kind === 'boss' ? 800 : (e.kind === 'armored' ? 40 : 25);
      G.score += pts;
      spawnBurst(e.x, e.y, e.kind === 'boss' ? '#ffc845' : '#ff5577', e.kind === 'boss' ? 32 : 11);
      if (e.kind === 'boss') {
        spawnRing(e.x, e.y, 16, 110, '#ffc845', 0.55);
        G.shake = 10;
        spawnFloat(e.x, e.y - 20, 'BOSS SLAIN +' + goldGain, '#ffc845', 17);
      } else if (rand() < 0.45) {
        spawnFloat(e.x, e.y - 12, '+' + goldGain, '#ffd978', 11);
      }
      if (window.BastionAudio) window.BastionAudio.enemyDie();
    }
  }

  function triggerOrbitalStrike() {
    if (!G || G.gameOver) return;
    G.orbitalBeamTime = 0.85;
    G.shake = 12;
    if (window.BastionAudio) window.BastionAudio.orbitalStrike();
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.dead) continue;
      var strikeDmg = e.kind === 'boss' ? e.maxHp * 0.45 : e.maxHp * 1.5;
      damageEnemy(e, strikeDmg, null, false);
      spawnRing(e.x, e.y, 8, 52, '#2ef2ff', 0.4);
    }
    showToast('ORBITAL ION STRIKE DEPLOYED!');
    updateHUD();
  }

  function stepSimulation(rawDt) {
    if (!G || G.gameOver) return;
    var mult = G.speed2xRemaining > 0 ? 2 : 1;
    if (G.speed2xRemaining > 0) {
      G.speed2xRemaining = Math.max(0, G.speed2xRemaining - rawDt);
      updateSpeedLabel();
    }
    var dt = Math.min(0.05, rawDt) * mult;

    if (G.orbitalBeamTime > 0) G.orbitalBeamTime = Math.max(0, G.orbitalBeamTime - rawDt);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - rawDt * 24);

    // Spawn enemies
    if (G.waveActive && G.spawnQueue.length > 0) {
      G.spawnTimer -= dt;
      if (G.spawnTimer <= 0) {
        var spec = G.spawnQueue.shift();
        var p0 = pointOnPath(0);
        G.enemies.push({
          kind: spec.kind,
          hp: spec.hp,
          maxHp: spec.maxHp,
          speed: spec.speed,
          reward: spec.reward,
          radius: spec.radius,
          coreDmg: spec.coreDmg,
          dist: 0,
          x: p0.x,
          y: p0.y,
          angle: p0.angle,
          slowTimer: 0,
          slowAmt: 0,
          hitFlash: 0,
          dead: false
        });
        G.spawnTimer = spec.delay;
      }
    }

    // Move enemies
    for (var i = G.enemies.length - 1; i >= 0; i--) {
      var e = G.enemies[i];
      if (e.dead) { G.enemies.splice(i, 1); continue; }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowAmt = 0;
      }
      var spd = e.speed * (1 - e.slowAmt);
      e.dist += spd * dt;
      var pos = pointOnPath(e.dist);
      e.x = pos.x; e.y = pos.y; e.angle = pos.angle;

      if (e.dist >= totalPathLen) {
        // Core breached!
        G.hp = Math.max(0, G.hp - e.coreDmg);
        G.shake = Math.max(G.shake, 9);
        var corePt = WAYPOINTS[WAYPOINTS.length - 1];
        spawnRing(corePt.x, corePt.y, 12, 70, '#ff4668', 0.45);
        spawnFloat(corePt.x, corePt.y - 28, '-' + e.coreDmg + ' HP', '#ff4668', 15);
        if (window.BastionAudio) window.BastionAudio.coreHit();
        G.enemies.splice(i, 1);
        updateHUD();
        if (G.hp <= 0) {
          handleGameOver();
          return;
        }
      }
    }

    // Turrets acquire targets & fire
    for (var p = 0; p < G.pads.length; p++) {
      var pad = G.pads[p];
      var t = pad.turret;
      if (!t) continue;
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 6);
      t.pulsePhase += dt * 3;
      if (t.cooldown > 0) { t.cooldown -= dt; continue; }

      var st = turretStats(t);
      // Target enemy furthest along path within range
      var best = null;
      for (var ei = 0; ei < G.enemies.length; ei++) {
        var en = G.enemies[ei];
        if (en.dead) continue;
        var d = Math.hypot(en.x - pad.x, en.y - pad.y);
        if (d <= st.range && (!best || en.dist > best.dist)) best = en;
      }
      if (!best) continue;

      t.angle = Math.atan2(best.y - pad.y, best.x - pad.x);
      t.cooldown = st.fireRate;
      t.recoil = 1;

      if (t.type === 'pulse') {
        damageEnemy(best, st.dmg, t, false);
        G.beams.push({ x1: pad.x, y1: pad.y, x2: best.x, y2: best.y, color: '#2ef2ff', life: 0.12, maxLife: 0.12, width: 2.2 + t.tier * 0.7, twin: G.mods.pulseTwin });
        spawnBurst(best.x, best.y, '#2ef2ff', 4);
        if (window.BastionAudio) window.BastionAudio.laser();
      } else if (t.type === 'mortar') {
        G.projectiles.push({
          x: pad.x, y: pad.y, tx: best.x, ty: best.y,
          speed: 360, dmg: st.dmg, splash: st.splash, turret: t, color: '#ffb830'
        });
        if (window.BastionAudio) window.BastionAudio.mortar();
      } else if (t.type === 'cryo') {
        spawnRing(best.x, best.y, 10, st.splash, '#88f0ff', 0.32);
        G.beams.push({ x1: pad.x, y1: pad.y, x2: best.x, y2: best.y, color: '#88f0ff', life: 0.16, maxLife: 0.16, width: 2 + t.tier * 0.4, twin: false });
        for (var ci = 0; ci < G.enemies.length; ci++) {
          var ce = G.enemies[ci];
          if (ce.dead) continue;
          if (Math.hypot(ce.x - best.x, ce.y - best.y) <= st.splash) {
            ce.slowTimer = Math.max(ce.slowTimer, 2.3);
            ce.slowAmt = Math.max(ce.slowAmt, st.slow);
            damageEnemy(ce, st.dmg, t, true);
          }
        }
        if (window.BastionAudio) window.BastionAudio.cryo();
      } else if (t.type === 'tesla') {
        var hitSet = [best];
        var curr = best;
        var pts = [{ x: pad.x, y: pad.y }, { x: best.x, y: best.y }];
        damageEnemy(best, st.dmg, t, false);
        for (var c = 1; c < st.chains; c++) {
          var next = null, bestD = 155;
          for (var ti = 0; ti < G.enemies.length; ti++) {
            var cand = G.enemies[ti];
            if (cand.dead || hitSet.indexOf(cand) !== -1) continue;
            var cd = Math.hypot(cand.x - curr.x, cand.y - curr.y);
            if (cd < bestD) { bestD = cd; next = cand; }
          }
          if (!next) break;
          hitSet.push(next);
          pts.push({ x: next.x, y: next.y });
          damageEnemy(next, st.dmg * Math.pow(0.86, c), t, false);
          spawnBurst(next.x, next.y, '#c98aff', 4);
          curr = next;
        }
        G.beams.push({ lightning: pts, color: '#c87dff', life: 0.18, maxLife: 0.18, width: 2.2 + t.tier * 0.45 });
        if (window.BastionAudio) window.BastionAudio.tesla();
      }
    }

    // Update mortar projectiles
    for (var pi = G.projectiles.length - 1; pi >= 0; pi--) {
      var pr = G.projectiles[pi];
      var dx = pr.tx - pr.x, dy = pr.ty - pr.y;
      var dist = Math.hypot(dx, dy);
      var step = pr.speed * dt;
      if (dist <= step) {
        spawnRing(pr.tx, pr.ty, 10, pr.splash, '#ffb830', 0.36);
        spawnBurst(pr.tx, pr.ty, '#ff9020', 14);
        for (var mi = 0; mi < G.enemies.length; mi++) {
          var me = G.enemies[mi];
          if (me.dead) continue;
          if (Math.hypot(me.x - pr.tx, me.y - pr.ty) <= pr.splash) {
            damageEnemy(me, pr.dmg, pr.turret, false);
          }
        }
        G.projectiles.splice(pi, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.y += (dy / dist) * step;
      }
    }

    // Update VFX
    for (var bi = G.beams.length - 1; bi >= 0; bi--) {
      G.beams[bi].life -= dt;
      if (G.beams[bi].life <= 0) G.beams.splice(bi, 1);
    }
    for (var ri = G.rings.length - 1; ri >= 0; ri--) {
      var rg = G.rings[ri];
      rg.life -= dt;
      if (rg.life <= 0) G.rings.splice(ri, 1);
    }
    for (var ki = G.particles.length - 1; ki >= 0; ki--) {
      var pt = G.particles[ki];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94; pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) G.particles.splice(ki, 1);
    }
    for (var fi = G.floats.length - 1; fi >= 0; fi--) {
      var fl = G.floats[fi];
      fl.y -= 28 * dt;
      fl.life -= dt;
      if (fl.life <= 0) G.floats.splice(fi, 1);
    }

    // Wave clear check
    if (G.waveActive && G.spawnQueue.length === 0 && G.enemies.length === 0) {
      G.waveActive = false;
      var clearBonus = 30 + G.wave * 8;
      var interest = Math.round(G.gold * G.mods.interestPct);
      G.gold += clearBonus + interest;
      G.score += 150 * G.wave;
      if (G.wave > save.bestWave) save.bestWave = G.wave;
      if (G.score > save.bestScore) save.bestScore = G.score;
      persistSave();
      if (window.BastionAudio) window.BastionAudio.waveClear();
      spawnFloat(LOGICAL_W / 2, 160, 'WAVE ' + G.wave + ' CLEAR +' + (clearBonus + interest), '#2ef2ff', 18);
      G.wave++;
      G.waveClearedPendingPerk = true;
      updateHUD();
      openPerkPicker();
    }
  }

  function spawnRing(x, y, r0, r1, color, dur) {
    G.rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, life: dur, maxLife: dur });
  }

  function spawnBurst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 40 + Math.random() * 110;
      G.particles.push({
        x: x, y: y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        r: 1.8 + Math.random() * 2.5, color: color, life: 0.25 + Math.random() * 0.25, maxLife: 0.5
      });
    }
  }

  function spawnFloat(x, y, text, color, size) {
    G.floats.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 13, life: 0.9, maxLife: 0.9 });
  }

  // ---------------- Rendering ----------------
  function resizeCanvas() {
    var wrap = document.getElementById('battlefield-wrap');
    if (!wrap) return;
    var rect = wrap.getBoundingClientRect();
    var w = Math.max(200, Math.floor(rect.width));
    var h = Math.max(200, Math.floor(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    view.w = w; view.h = h; view.dpr = dpr;
    var sx = w / LOGICAL_W;
    var sy = h / LOGICAL_H;
    view.scale = Math.min(sx, sy);
    view.ox = (w - LOGICAL_W * view.scale) * 0.5;
    view.oy = (h - LOGICAL_H * view.scale) * 0.5;
  }

  function screenToLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var sx = clientX - rect.left;
    var sy = clientY - rect.top;
    return {
      x: (sx - view.ox) / view.scale,
      y: (sy - view.oy) / view.scale
    };
  }

  function drawHex(x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (Math.PI / 3) * i - Math.PI / 6;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function render() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);

    // Subtle tactical grid over entire canvas
    ctx.save();
    ctx.strokeStyle = 'rgba(46, 242, 255, 0.045)';
    ctx.lineWidth = 1;
    var step = 36;
    for (var gx = 0; gx < view.w; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, view.h); ctx.stroke();
    }
    for (var gy = 0; gy < view.h; gy += step) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(view.w, gy); ctx.stroke();
    }
    ctx.restore();

    if (!G) return;

    ctx.save();
    var sx = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
    var sy = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
    ctx.translate(view.ox + sx, view.oy + sy);
    ctx.scale(view.scale, view.scale);

    drawConduitLane();
    drawBuildPads();
    drawSelectedRange();
    drawEnemies();
    drawTurrets();
    drawProjectilesAndBeams();
    drawParticlesAndRings();
    drawOrbitalStrike();
    drawDraggedTurret();
    drawFloats();

    ctx.restore();
  }

  function drawConduitLane() {
    // Outer dark recessed trench
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(WAYPOINTS[0].x, WAYPOINTS[0].y);
    for (var i = 1; i < WAYPOINTS.length; i++) ctx.lineTo(WAYPOINTS[i].x, WAYPOINTS[i].y);
    ctx.strokeStyle = 'rgba(6, 12, 24, 0.88)';
    ctx.lineWidth = 46;
    ctx.stroke();

    // Glowing cyan conduit edges
    ctx.strokeStyle = 'rgba(46, 242, 255, 0.24)';
    ctx.lineWidth = 42;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(9, 17, 32, 0.96)';
    ctx.lineWidth = 36;
    ctx.stroke();

    // Center pulsing energy rail
    ctx.strokeStyle = 'rgba(46, 242, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 18]);
    ctx.lineDashOffset = -animTime * 48;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Spawn Portal (P0)
    var p0 = WAYPOINTS[0];
    ctx.save();
    ctx.translate(p0.x, p0.y);
    var gradP = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    gradP.addColorStop(0, 'rgba(255, 90, 140, 0.95)');
    gradP.addColorStop(0.5, 'rgba(185, 60, 255, 0.45)');
    gradP.addColorStop(1, 'rgba(185, 60, 255, 0)');
    ctx.fillStyle = gradP;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();

    ctx.rotate(animTime * 1.4);
    ctx.strokeStyle = '#ff5a8c';
    ctx.lineWidth = 2.5;
    drawHex(0, 0, 22);
    ctx.stroke();
    ctx.restore();

    // Bastion Core (P7)
    var core = WAYPOINTS[WAYPOINTS.length - 1];
    var hpRatio = G.hp / Math.max(1, G.maxHp);
    var coreCol = hpRatio > 0.5 ? '#2ef2ff' : (hpRatio > 0.25 ? '#ffc845' : '#ff4668');
    ctx.save();
    ctx.translate(core.x, core.y);
    var gradC = ctx.createRadialGradient(0, 0, 6, 0, 0, 44);
    gradC.addColorStop(0, coreCol);
    gradC.addColorStop(0.45, 'rgba(46, 242, 255, 0.22)');
    gradC.addColorStop(1, 'rgba(46, 242, 255, 0)');
    ctx.fillStyle = gradC;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.rotate(-animTime * 0.8);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 3;
    drawHex(0, 0, 28);
    ctx.fillStyle = 'rgba(8, 18, 34, 0.92)';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(G.hp), 0, 1);
    ctx.restore();
  }

  function drawBuildPads() {
    var draggingTurret = (drag.active && drag.moved && drag.padIdx >= 0) ? G.pads[drag.padIdx].turret : null;
    for (var i = 0; i < G.pads.length; i++) {
      var pad = G.pads[i];
      var isMergeTarget = draggingTurret && pad.turret && i !== drag.padIdx &&
        pad.turret.type === draggingTurret.type && pad.turret.tier === draggingTurret.tier && pad.turret.tier < 5;
      var isSelected = (G.selectedPad === i);

      ctx.save();
      drawHex(pad.x, pad.y, 31);
      ctx.fillStyle = pad.turret ? 'rgba(13, 23, 42, 0.92)' : 'rgba(10, 17, 31, 0.78)';
      ctx.fill();

      if (isMergeTarget) {
        var pulse = 0.65 + 0.35 * Math.sin(animTime * 9);
        ctx.strokeStyle = 'rgba(255, 200, 69, ' + pulse + ')';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      } else if (isSelected) {
        ctx.strokeStyle = '#2ef2ff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = pad.turret ? 'rgba(78, 156, 224, 0.45)' : 'rgba(46, 242, 255, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (!pad.turret) {
        ctx.strokeStyle = 'rgba(46, 242, 255, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pad.x - 6, pad.y); ctx.lineTo(pad.x + 6, pad.y);
        ctx.moveTo(pad.x, pad.y - 6); ctx.lineTo(pad.x, pad.y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawSelectedRange() {
    if (G.selectedPad < 0) return;
    var pad = G.pads[G.selectedPad];
    if (!pad || !pad.turret) return;
    var st = turretStats(pad.turret);
    var col = TURRET_TYPES[pad.turret.type].color;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, st.range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(46, 242, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.restore();
  }

  function drawTurretSprite(t, x, y, alpha) {
    var def = TURRET_TYPES[t.type];
    ctx.save();
    ctx.translate(x, y);
    if (alpha !== undefined) ctx.globalAlpha = alpha;

    // Tier glow halo
    var haloR = 20 + t.tier * 3.5;
    var gr = ctx.createRadialGradient(0, 0, 3, 0, 0, haloR);
    gr.addColorStop(0, def.glow);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, haloR, 0, Math.PI * 2); ctx.fill();

    // Base chassis
    drawHex(0, 0, 18 + t.tier * 1.1);
    ctx.fillStyle = '#121e33';
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.6 + t.tier * 0.3;
    ctx.stroke();

    // Rotating weapon head
    ctx.save();
    ctx.rotate(t.angle);
    var rec = t.recoil * 3.5;
    if (t.type === 'pulse') {
      ctx.fillStyle = '#1b3554';
      ctx.fillRect(-6 - rec, -7, 16, 14);
      ctx.fillStyle = def.color;
      ctx.fillRect(6 - rec, -5, 13 + t.tier, 3.2);
      ctx.fillRect(6 - rec, 1.8, 13 + t.tier, 3.2);
      ctx.beginPath(); ctx.arc(-1 - rec, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    } else if (t.type === 'mortar') {
      ctx.fillStyle = '#3b2912';
      ctx.beginPath(); ctx.arc(-rec, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = def.color; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.fillRect(2 - rec, -5.5, 14 + t.tier, 11);
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath(); ctx.arc(12 - rec, 0, 3.2, 0, Math.PI * 2); ctx.fill();
    } else if (t.type === 'cryo') {
      ctx.rotate(animTime * 1.2);
      ctx.fillStyle = '#d6fcff';
      ctx.beginPath();
      ctx.moveTo(0, -13 - t.tier); ctx.lineTo(10, 0); ctx.lineTo(0, 13 + t.tier); ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#2ef2ff'; ctx.lineWidth = 2; ctx.stroke();
    } else if (t.type === 'tesla') {
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f2d9ff';
      ctx.beginPath(); ctx.arc(0, 0, 5.5 + t.tier * 0.5, 0, Math.PI * 2); ctx.fill();
      for (var k = 0; k < 3; k++) {
        var ka = animTime * 4 + k * (Math.PI * 2 / 3);
        ctx.fillStyle = def.color;
        ctx.beginPath(); ctx.arc(Math.cos(ka) * 11, Math.sin(ka) * 11, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    // Tier badge pill
    ctx.fillStyle = t.tier >= 4 ? '#ffc845' : '#091322';
    ctx.strokeStyle = t.tier >= 4 ? '#fff2b3' : def.color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-13, 13, 26, 13, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = t.tier >= 4 ? '#191002' : '#eef6ff';
    ctx.font = '900 9.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T' + t.tier, 0, 19.5);

    ctx.restore();
  }

  function drawTurrets() {
    for (var i = 0; i < G.pads.length; i++) {
      var pad = G.pads[i];
      if (!pad.turret) continue;
      if (drag.active && drag.moved && drag.padIdx === i) {
        drawTurretSprite(pad.turret, pad.x, pad.y, 0.3);
      } else {
        drawTurretSprite(pad.turret, pad.x, pad.y, 1);
      }
    }
  }

  function drawDraggedTurret() {
    if (!drag.active || !drag.moved || drag.padIdx < 0) return;
    var t = G.pads[drag.padIdx].turret;
    if (!t) return;
    drawTurretSprite(t, drag.currX, drag.currY - 12, 0.95);
  }

  function drawEnemies() {
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.kind === 'boss') {
        ctx.save();
        ctx.rotate(animTime * 0.7);
        drawHex(0, 0, e.radius);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#3a1026';
        ctx.fill();
        ctx.strokeStyle = '#ff4668';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffc845';
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      } else if (e.kind === 'armored') {
        ctx.save();
        ctx.rotate(e.angle);
        drawHex(0, 0, e.radius);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#4a2b0d';
        ctx.fill();
        ctx.strokeStyle = e.slowTimer > 0 ? '#88f0ff' : '#ffaa33';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      } else if (e.kind === 'shielded') {
        ctx.beginPath(); ctx.arc(0, 0, e.radius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(46, 242, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, e.radius - 2, 0, Math.PI * 2);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#4c1d73';
        ctx.fill();
        ctx.strokeStyle = '#d088ff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        // Swarmer dart
        ctx.save();
        ctx.rotate(e.angle);
        ctx.beginPath();
        ctx.moveTo(e.radius + 2, 0);
        ctx.lineTo(-e.radius, -e.radius * 0.78);
        ctx.lineTo(-e.radius * 0.45, 0);
        ctx.lineTo(-e.radius, e.radius * 0.78);
        ctx.closePath();
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : (e.slowTimer > 0 ? '#77e8ff' : '#ff4668');
        ctx.fill();
        ctx.restore();
      }

      // HP Bar
      if (e.hp < e.maxHp || e.kind === 'boss') {
        var bw = e.kind === 'boss' ? 54 : 26;
        var bh = e.kind === 'boss' ? 6 : 4;
        var by = -e.radius - 10;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(-bw / 2, by, bw, bh);
        var frac = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = e.kind === 'boss' ? '#ffc845' : (frac > 0.4 ? '#2ef2ff' : '#ff4668');
        ctx.fillRect(-bw / 2, by, bw * frac, bh);
      }

      ctx.restore();
    }
  }

  function drawProjectilesAndBeams() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (var bi = 0; bi < G.beams.length; bi++) {
      var b = G.beams[bi];
      var a = Math.max(0, b.life / b.maxLife);
      ctx.globalAlpha = a;
      ctx.strokeStyle = b.color;
      ctx.lineCap = 'round';

      if (b.lightning) {
        ctx.lineWidth = b.width;
        ctx.beginPath();
        ctx.moveTo(b.lightning[0].x, b.lightning[0].y);
        for (var j = 1; j < b.lightning.length; j++) {
          var pA = b.lightning[j - 1], pB = b.lightning[j];
          var mx = (pA.x + pB.x) / 2 + (Math.random() - 0.5) * 18;
          var my = (pA.y + pB.y) / 2 + (Math.random() - 0.5) * 18;
          ctx.lineTo(mx, my);
          ctx.lineTo(pB.x, pB.y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.lineWidth = b.width * 2.1;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = b.width * 0.7;
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        if (b.twin) {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = b.width * 0.9;
          ctx.beginPath(); ctx.moveTo(b.x1 + 4, b.y1 + 4); ctx.lineTo(b.x2 + 3, b.y2 + 3); ctx.stroke();
        }
      }
    }

    for (var pi = 0; pi < G.projectiles.length; pi++) {
      var pr = G.projectiles[pi];
      ctx.globalAlpha = 1;
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(pr.x, pr.y, 2.8, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  function drawParticlesAndRings() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (var ri = 0; ri < G.rings.length; ri++) {
      var rg = G.rings[ri];
      var t = 1 - rg.life / rg.maxLife;
      var rad = rg.r0 + (rg.r1 - rg.r0) * t;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2); ctx.stroke();
    }

    for (var ki = 0; ki < G.particles.length; ki++) {
      var pt = G.particles[ki];
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawOrbitalStrike() {
    if (G.orbitalBeamTime <= 0) return;
    var t = G.orbitalBeamTime / 0.85;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var sweepX = (1 - t) * LOGICAL_W;
    var gr = ctx.createLinearGradient(sweepX - 90, 0, sweepX + 90, 0);
    gr.addColorStop(0, 'rgba(46, 242, 255, 0)');
    gr.addColorStop(0.5, 'rgba(46, 242, 255, ' + (0.65 * t) + ')');
    gr.addColorStop(1, 'rgba(46, 242, 255, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.restore();
  }

  function drawFloats() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < G.floats.length; i++) {
      var fl = G.floats[i];
      ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
      ctx.font = '900 ' + fl.size + 'px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = '#040812';
      ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.restore();
  }

  // ---------------- Pointer Events ----------------
  function findPadAt(lx, ly, hitRadius) {
    var hr = hitRadius || 36;
    var best = -1, bestD = hr;
    for (var i = 0; i < G.pads.length; i++) {
      var d = Math.hypot(G.pads[i].x - lx, G.pads[i].y - ly);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (!G || G.gameOver) return;
    if (window.BastionAudio) window.BastionAudio.unlock();
    var pt = screenToLogical(ev.clientX, ev.clientY);
    var idx = findPadAt(pt.x, pt.y, 38);
    if (idx < 0) {
      G.selectedPad = -1;
      updateInspector();
      return;
    }
    var pad = G.pads[idx];
    if (!pad.turret) {
      deployTurretAtPad(idx, G.selectedType, 1, false);
      G.selectedPad = idx;
      updateInspector();
      return;
    }
    drag.active = true;
    drag.padIdx = idx;
    drag.startX = pt.x; drag.startY = pt.y;
    drag.currX = pt.x; drag.currY = pt.y;
    drag.moved = false;
    drag.pointerId = ev.pointerId;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (!drag.active) return;
    var pt = screenToLogical(ev.clientX, ev.clientY);
    drag.currX = pt.x; drag.currY = pt.y;
    if (!drag.moved && Math.hypot(pt.x - drag.startX, pt.y - drag.startY) > 10) {
      drag.moved = true;
    }
  });

  function endDrag(ev) {
    if (!drag.active) return;
    var pt = screenToLogical(ev.clientX, ev.clientY);
    if (drag.moved) {
      var targetIdx = findPadAt(pt.x, pt.y - 8, 44);
      if (targetIdx >= 0 && targetIdx !== drag.padIdx) {
        attemptMergeOrMove(drag.padIdx, targetIdx);
      }
    } else {
      G.selectedPad = (G.selectedPad === drag.padIdx) ? -1 : drag.padIdx;
      updateInspector();
    }
    drag.active = false;
    drag.padIdx = -1;
    drag.moved = false;
    try { canvas.releasePointerCapture(ev.pointerId); } catch (e) {}
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------------- UI & Modals ----------------
  function updateHUD() {
    if (!G) return;
    document.getElementById('hud-gold').textContent = String(Math.floor(G.gold));
    document.getElementById('hud-hp').textContent = G.hp + '/' + G.maxHp;
    document.getElementById('hud-wave').textContent = String(G.wave);
    document.getElementById('hud-score').textContent = G.score.toLocaleString();
    document.getElementById('bp-mini').textContent = '◆ ' + save.blueprints + ' BP';
    document.getElementById('hud-mode-tag').classList.toggle('hidden', G.mode !== 'daily');

    var waveBtn = document.getElementById('btn-wave-action');
    var waveLbl = document.getElementById('wave-btn-label');
    if (G.waveActive) {
      waveBtn.classList.add('active-wave');
      waveLbl.textContent = 'WAVE ' + G.wave + ' · ' + (G.enemies.length + G.spawnQueue.length) + ' LEFT';
    } else {
      waveBtn.classList.remove('active-wave');
      waveLbl.textContent = 'START WAVE ' + G.wave + (G.wave % 5 === 0 ? ' (BOSS)' : '');
    }

    var cards = document.querySelectorAll('.turret-card');
    for (var i = 0; i < cards.length; i++) {
      var type = cards[i].getAttribute('data-type');
      cards[i].classList.toggle('active', type === G.selectedType);
      cards[i].classList.toggle('cant-afford', G.gold < TURRET_TYPES[type].cost);
    }

    // Blueprint dot if player can afford any upgrade
    var canBuyMeta = META_UPGRADES.some(function (u) {
      var lv = save.meta[u.id] || 0;
      return lv < u.max && save.blueprints >= (u.baseCost + lv * u.step);
    });
    document.getElementById('lab-dot').classList.toggle('hidden', !canBuyMeta);
    updateSpeedLabel();
  }

  function updateSpeedLabel() {
    var btn = document.getElementById('btn-speed');
    var sub = document.getElementById('speed-sub');
    if (G && G.speed2xRemaining > 0) {
      btn.classList.add('active-boost');
      var m = Math.floor(G.speed2xRemaining / 60);
      var s = Math.floor(G.speed2xRemaining % 60);
      sub.textContent = m + ':' + (s < 10 ? '0' : '') + s;
    } else {
      btn.classList.remove('active-boost');
      sub.textContent = '3 MIN';
    }
  }

  function updateInspector() {
    var el = document.getElementById('turret-inspector');
    if (!G || G.selectedPad < 0 || !G.pads[G.selectedPad].turret) {
      el.classList.add('hidden');
      return;
    }
    var t = G.pads[G.selectedPad].turret;
    var def = TURRET_TYPES[t.type];
    var st = turretStats(t);
    var refund = Math.round(turretTotalCost(t) * 0.7);
    document.getElementById('ti-name').textContent = def.name + ' · Tier ' + roman(t.tier);
    document.getElementById('ti-stats').textContent = 'DMG ' + Math.round(st.dmg) + ' · KILLS ' + t.kills;
    document.getElementById('btn-salvage').textContent = 'SALVAGE +' + refund;
    el.classList.remove('hidden');
  }

  function renderActivePerks() {
    var list = document.getElementById('active-perks-list');
    if (!G.perks.length) {
      list.innerHTML = '<span class="perk-empty">Clear Wave 1 for Roguelite Perks</span>';
      return;
    }
    list.innerHTML = G.perks.map(function (p) {
      return '<span class="perk-chip">' + p.ico + ' ' + p.name + '</span>';
    }).join('');
  }

  function drawPerkChoices() {
    var pool = PERK_POOL.slice();
    var picks = [];
    for (var i = 0; i < 3 && pool.length > 0; i++) {
      var idx = Math.floor(rand() * pool.length);
      picks.push(pool.splice(idx, 1)[0]);
    }
    var container = document.getElementById('perk-cards');
    container.innerHTML = '';
    picks.forEach(function (perk) {
      var btn = document.createElement('button');
      btn.className = 'perk-card-btn rarity-' + perk.rarity;
      btn.innerHTML =
        '<div class="perk-ico">' + perk.ico + '</div>' +
        '<div class="perk-meta">' +
          '<div class="perk-title">' + perk.name + '<span class="perk-rarity">' + perk.rarity + '</span></div>' +
          '<div class="perk-desc">' + perk.desc + '</div>' +
        '</div>';
      btn.onclick = function () {
        perk.apply(G.mods, G);
        G.perks.push(perk);
        G.waveClearedPendingPerk = false;
        document.getElementById('perk-modal').classList.add('hidden');
        if (window.BastionAudio) window.BastionAudio.perkPick();
        renderActivePerks();
        updateHUD();
        showToast('Augment Active: ' + perk.name);
        if (save.autoWave) startWave();
      };
      container.appendChild(btn);
    });
  }

  function openPerkPicker() {
    drawPerkChoices();
    document.getElementById('perk-modal').classList.remove('hidden');
  }

  function openLabModal() {
    document.getElementById('lab-bp-count').textContent = String(save.blueprints);
    var grid = document.getElementById('lab-upgrades');
    grid.innerHTML = '';
    META_UPGRADES.forEach(function (u) {
      var lv = save.meta[u.id] || 0;
      var cost = u.baseCost + lv * u.step;
      var maxed = lv >= u.max;
      var row = document.createElement('div');
      row.className = 'lab-row';
      row.innerHTML =
        '<div class="lab-row-info">' +
          '<strong>' + u.name + ' (Lv ' + lv + '/' + u.max + ')</strong>' +
          '<span>' + u.desc + '</span>' +
        '</div>';
      var btn = document.createElement('button');
      btn.className = 'btn-lab-buy';
      btn.textContent = maxed ? 'MAXED' : ('◆ ' + cost);
      btn.disabled = maxed || save.blueprints < cost;
      btn.onclick = function () {
        if (save.blueprints < cost || lv >= u.max) return;
        save.blueprints -= cost;
        save.meta[u.id] = lv + 1;
        persistSave();
        if (window.BastionAudio) window.BastionAudio.perkPick();
        openLabModal();
        updateHUD();
      };
      row.appendChild(btn);
      grid.appendChild(row);
    });
    document.getElementById('lab-modal').classList.remove('hidden');
  }

  function handleGameOver() {
    G.gameOver = true;
    G.waveActive = false;
    save.completedRuns++;
    if (G.score > save.bestScore) save.bestScore = G.score;
    if (G.wave > save.bestWave) save.bestWave = G.wave;
    G.runBpEarned = Math.max(5, Math.floor(G.wave * 4 + G.score / 250));
    save.blueprints += G.runBpEarned;
    persistSave();
    if (window.BastionAudio) window.BastionAudio.gameOver();

    if (sc) {
      sc.reportScore({ score: G.score, mode: G.mode, points: Math.max(10, Math.round(G.score / 12)) });
      if (G.mode === 'daily') sc.completeDaily(G.score);
    }

    document.getElementById('go-title').textContent = 'Siege Ended · Wave ' + G.wave;
    document.getElementById('go-score').textContent = G.score.toLocaleString();
    document.getElementById('go-best-line').textContent = 'Best Score: ' + save.bestScore.toLocaleString() + ' · Best Wave: ' + save.bestWave;
    document.getElementById('go-bp-earned').textContent = '+' + G.runBpEarned + ' ◆';
    document.getElementById('btn-double-bp').disabled = G.bpDoubled;
    document.getElementById('btn-revive').classList.toggle('hidden', G.revivedOnce);
    document.getElementById('gameover-modal').classList.remove('hidden');
    updateHUD();

    // Policy-compliant Game Over interstitial (never Run 1, >=180s cooldown)
    if (window.AdManager) {
      window.AdManager.maybeShowInterstitial({ placement: 'game_over', completedRuns: save.completedRuns });
    }
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2200);
  }

  function showWaveBanner(msg) {
    var el = document.getElementById('wave-banner');
    document.getElementById('wave-banner-text').textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { el.classList.add('hidden'); }, 2400);
  }

  function startNewRun(mode, dailySeed) {
    G = createRunState(mode || 'classic', dailySeed || 0);
    document.getElementById('menu-modal').classList.add('hidden');
    document.getElementById('gameover-modal').classList.add('hidden');
    document.getElementById('perk-modal').classList.add('hidden');
    renderActivePerks();
    updateInspector();
    updateHUD();
  }

  // ---------------- Bind Controls ----------------
  function bindUI() {
    var cards = document.querySelectorAll('.turret-card');
    for (var i = 0; i < cards.length; i++) {
      (function (card) {
        card.addEventListener('click', function () {
          if (!G || G.gameOver) return;
          if (window.BastionAudio) window.BastionAudio.unlock();
          var type = card.getAttribute('data-type');
          if (G.selectedType === type) {
            // Second tap quick-deploys onto open pad for effortless mobile flow
            deployOnFirstOpenPad(type, 1, false);
          } else {
            G.selectedType = type;
            if (window.BastionAudio) window.BastionAudio.click();
            updateHUD();
          }
        });
      })(cards[i]);
    }

    document.getElementById('btn-wave-action').onclick = function () {
      if (!G.waveActive) startWave();
    };

    document.getElementById('btn-salvage').onclick = function () {
      if (!G || G.selectedPad < 0) return;
      var pad = G.pads[G.selectedPad];
      if (!pad || !pad.turret) return;
      var refund = Math.round(turretTotalCost(pad.turret) * 0.7);
      G.gold += refund;
      pad.turret = null;
      G.selectedPad = -1;
      updateInspector();
      updateHUD();
      showToast('Salvaged +' + refund + ' Credits');
    };

    document.getElementById('btn-ti-close').onclick = function () {
      if (G) G.selectedPad = -1;
      updateInspector();
    };

    // Rewarded Ad Buttons
    document.getElementById('btn-speed').onclick = async function () {
      if (!window.AdManager) return;
      var res = await window.AdManager.showRewarded('speed_2x', '2× Wave Speed (3 min)');
      if (res && res.rewarded) {
        G.speed2xRemaining += 180;
        updateSpeedLabel();
        showToast('2× Hyper-Speed Active (3 min)!');
      }
    };

    document.getElementById('btn-orbital').onclick = async function () {
      if (!window.AdManager) return;
      var res = await window.AdManager.showRewarded('orbital_strike', 'Orbital Ion Strike');
      if (res && res.rewarded) triggerOrbitalStrike();
    };

    document.getElementById('btn-supply').onclick = async function () {
      if (!window.AdManager) return;
      var res = await window.AdManager.showRewarded('supply_drop', 'Free Tier-2 Turret Drop');
      if (res && res.rewarded) deploySupplyTurret(2);
    };

    document.getElementById('btn-reroll-perks').onclick = async function () {
      if (!window.AdManager) return;
      var res = await window.AdManager.showRewarded('reroll_perks', 'Reroll 3 Roguelite Perks');
      if (res && res.rewarded) {
        drawPerkChoices();
        showToast('Fresh Perk Draft!');
      }
    };

    document.getElementById('btn-revive').onclick = async function () {
      if (!window.AdManager || G.revivedOnce) return;
      var res = await window.AdManager.showRewarded('bastion_revive', '50% Core HP + Clear Wave');
      if (res && res.rewarded) {
        G.revivedOnce = true;
        G.gameOver = false;
        G.hp = Math.max(5, Math.ceil(G.maxHp * 0.5));
        G.enemies = [];
        G.spawnQueue = [];
        G.waveActive = false;
        document.getElementById('gameover-modal').classList.add('hidden');
        spawnRing(WAYPOINTS[WAYPOINTS.length - 1].x, WAYPOINTS[WAYPOINTS.length - 1].y, 20, 260, '#2ef2ff', 0.6);
        updateHUD();
        showToast('BASTION REVIVED — 50% CORE HP!');
      }
    };

    document.getElementById('btn-double-bp').onclick = async function () {
      if (!window.AdManager || G.bpDoubled) return;
      var res = await window.AdManager.showRewarded('double_blueprints', '2× Run Blueprints');
      if (res && res.rewarded) {
        G.bpDoubled = true;
        save.blueprints += G.runBpEarned;
        persistSave();
        document.getElementById('go-bp-earned').textContent = '+' + (G.runBpEarned * 2) + ' ◆ (2×!)';
        document.getElementById('btn-double-bp').disabled = true;
        updateHUD();
      }
    };

    // Modals & Nav
    document.getElementById('btn-menu').onclick = function () {
      document.getElementById('menu-best-wave').textContent = String(save.bestWave);
      document.getElementById('menu-best-score').textContent = save.bestScore.toLocaleString();
      document.getElementById('menu-bp').textContent = String(save.blueprints);
      document.getElementById('menu-modal').classList.remove('hidden');
    };
    document.getElementById('btn-resume').onclick = function () { document.getElementById('menu-modal').classList.add('hidden'); };
    document.getElementById('btn-new-run').onclick = function () { startNewRun('classic', 0); };
    document.getElementById('btn-daily-siege').onclick = function () {
      if (sc && typeof sc.open === 'function') {
        document.getElementById('menu-modal').classList.add('hidden');
        sc.open('daily');
      } else {
        var utcDay = Math.floor(Date.now() / 86400000);
        startNewRun('daily', utcDay * 7919 + 42);
      }
    };
    document.getElementById('btn-open-lab-menu').onclick = function () {
      document.getElementById('menu-modal').classList.add('hidden');
      openLabModal();
    };
    document.getElementById('btn-lab').onclick = openLabModal;
    document.getElementById('btn-lab-close').onclick = function () { document.getElementById('lab-modal').classList.add('hidden'); };
    document.getElementById('btn-go-retry').onclick = function () { startNewRun(G.mode, G.dailySeed); };
    document.getElementById('btn-go-lab').onclick = function () {
      document.getElementById('gameover-modal').classList.add('hidden');
      openLabModal();
    };

    document.getElementById('btn-settings').onclick = function () {
      var sfxBtn = document.getElementById('btn-toggle-sfx');
      sfxBtn.textContent = save.sfx ? 'ON' : 'OFF';
      sfxBtn.classList.toggle('on', save.sfx);
      var awBtn = document.getElementById('btn-toggle-autowave');
      awBtn.textContent = save.autoWave ? 'ON' : 'OFF';
      awBtn.classList.toggle('on', save.autoWave);
      document.getElementById('settings-modal').classList.remove('hidden');
    };
    document.getElementById('btn-settings-close').onclick = function () { document.getElementById('settings-modal').classList.add('hidden'); };
    document.getElementById('btn-toggle-sfx').onclick = function () {
      save.sfx = !save.sfx;
      if (window.BastionAudio) window.BastionAudio.setEnabled(save.sfx);
      persistSave();
      this.textContent = save.sfx ? 'ON' : 'OFF';
      this.classList.toggle('on', save.sfx);
    };
    document.getElementById('btn-toggle-autowave').onclick = function () {
      save.autoWave = !save.autoWave;
      persistSave();
      this.textContent = save.autoWave ? 'ON' : 'OFF';
      this.classList.toggle('on', save.autoWave);
    };
    document.getElementById('btn-privacy-opts').onclick = function () {
      document.getElementById('settings-modal').classList.add('hidden');
      if (window.AdManager) window.AdManager.showPrivacyOptions();
    };
    document.getElementById('btn-reset-save').onclick = function () {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      save.blueprints = 0; save.bestScore = 0; save.bestWave = 0; save.completedRuns = 0;
      save.meta = { startGold: 0, dmgBonus: 0, coreHp: 0, critBase: 0 };
      document.getElementById('settings-modal').classList.add('hidden');
      startNewRun('classic', 0);
      showToast('Local Progress Reset');
    };
  }

  function loop(now) {
    var dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    animTime += dt;
    stepSimulation(dt);
    render();
    requestAnimationFrame(loop);
  }

  async function init() {
    loadSave();
    bindUI();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    if (window.SocialCompetitive) {
      sc = window.SocialCompetitive.init({
        gameId: 'bastion-pulse',
        gameName: 'Bastion Pulse',
        callsignPrefix: 'BASTION',
        adManager: window.AdManager,
        hooks: {
          startDaily: function (ch) {
            var seed = (ch && ch.seed) ? Number(ch.seed) : (Math.floor(Date.now() / 86400000) * 7919);
            startNewRun('daily', seed);
            showToast('Daily Siege Started!');
          },
          grantReward: function (r) {
            var bp = Math.max(5, Math.round(((r && r.coins) || 20) / 2));
            save.blueprints += bp;
            persistSave();
            updateHUD();
            showToast('League Reward: +' + bp + ' Blueprints!');
          },
          getShareScore: function () { return G ? G.score : save.bestScore; },
          playSound: function () { if (window.BastionAudio) window.BastionAudio.click(); }
        }
      });
      var trophyBtn = document.getElementById('btn-trophy');
      if (trophyBtn && sc && typeof sc.open === 'function') {
        trophyBtn.onclick = function () { sc.open('league'); };
      }
    }

    startNewRun('classic', 0);
    requestAnimationFrame(loop);

    if (window.AdManager) {
      await window.AdManager.init();
      await window.AdManager.showBanner();
    }
  }

  // Verification / diagnostic helper
  window.__BASTION_DEBUG = {
    getState: function () { return G; },
    deployAt: deployTurretAtPad,
    mergePads: attemptMergeOrMove,
    startWave: startWave,
    triggerOrbital: triggerOrbitalStrike,
    openPerks: openPerkPicker
  };

  init();
})();
