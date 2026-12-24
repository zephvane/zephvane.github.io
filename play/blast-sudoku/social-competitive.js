/* SocialCompetitive — shared drop-in social & competitive engine for the Android games portfolio.
 *
 * Zero dependencies. Works offline in the Capacitor Android WebView and in any browser.
 * Features: anonymous callsign + emblem identity, weekly 20-player league ladder (6 tiers),
 * deterministic UTC-seeded Daily Challenge, shareable Challenge-a-Friend links, and a
 * pluggable backend adapter (LocalGhostAdapter by default; Google Play Games / Supabase /
 * LootLocker adapters are ready-to-wire stubs).
 *
 * Privacy: no PII, no accounts, no network calls unless a remote adapter is configured.
 *
 * Usage:
 *   var sc = SocialCompetitive.init({
 *     gameId: 'prism-sort', gameName: 'Prism Sort', callsignPrefix: 'PRISM',
 *     adManager: window.AdManager,
 *     hooks: { startDaily(ch){}, grantReward({coins, reason}){}, getShareScore(){}, playSound(name){} }
 *   });
 *   sc.reportScore({ score, mode, points });   // feed league points
 *   sc.completeDaily(score);                   // when a daily run ends
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var DAY = 86400000;
  var WEEK = 7 * DAY;
  var WEEK_EPOCH = Date.UTC(2024, 0, 1); // Monday
  var COHORT = 20;
  var PROMOTE_TOP = 5;
  var DEMOTE_BOTTOM = 5;
  var MAX_AD_ATTEMPTS = 2;

  var TIERS = [
    { id: 'bronze',   name: 'Bronze',   icon: '🥉', color: '#cd8a4b', base: 900 },
    { id: 'silver',   name: 'Silver',   icon: '🥈', color: '#c7d0dc', base: 1500 },
    { id: 'gold',     name: 'Gold',     icon: '🥇', color: '#ffc83d', base: 2300 },
    { id: 'platinum', name: 'Platinum', icon: '💠', color: '#7fe3ff', base: 3300 },
    { id: 'diamond',  name: 'Diamond',  icon: '💎', color: '#9fb4ff', base: 4600 },
    { id: 'apex',     name: 'Apex',     icon: '👑', color: '#ff7ad9', base: 6200 }
  ];

  var EMBLEMS = [
    { id: 'hex',      color: '#7c5cff' }, { id: 'triangle', color: '#ff5a6e' },
    { id: 'diamond',  color: '#1fd1c1' }, { id: 'star',     color: '#ffc83d' },
    { id: 'circle',   color: '#3d9bff' }, { id: 'square',   color: '#6fdc3c' },
    { id: 'bolt',     color: '#ffb02e' }, { id: 'shield',   color: '#a66bff' },
    { id: 'plus',     color: '#ff5fc8' }, { id: 'crown',    color: '#ffd24d' },
    { id: 'moon',     color: '#9cccff' }, { id: 'drop',     color: '#40e0ff' }
  ];

  var NAME_A = ['NEON', 'NOVA', 'PIXEL', 'TURBO', 'COSMIC', 'LUCKY', 'SWIFT', 'MEGA', 'CYBER', 'SOLAR',
    'LUNAR', 'BLAZE', 'FROST', 'ECHO', 'RAPID', 'ZEN', 'ASTRO', 'COMET', 'ORBIT', 'QUARTZ', 'ONYX', 'JADE',
    'RUBY', 'AMBER', 'VOLT', 'ROGUE', 'NINJA', 'TITAN', 'SPARK', 'DRIFT'];
  var NAME_B = ['FOX', 'WOLF', 'HAWK', 'LYNX', 'PUMA', 'RAVEN', 'TIGER', 'OTTER', 'PANDA', 'KOALA',
    'GECKO', 'FALCON', 'SHARK', 'BISON', 'MOOSE', 'CRANE', 'VIPER', 'OWL', 'SEAL', 'YAK'];

  // Basic profanity / abuse filter for editable callsigns (substring match on normalized text).
  var BLOCKED = ['FUCK', 'SHIT', 'BITCH', 'CUNT', 'DICK', 'COCK', 'PUSSY', 'ASS', 'ASSH', 'SLUT', 'WHORE',
    'NIGG', 'FAGG', 'RAPE', 'NAZI', 'HITLER', 'PORN', 'SEX', 'PENIS', 'VAGIN', 'KILL', 'SUCK', 'DAMN',
    'BASTARD', 'WANK', 'TWAT', 'JIZZ', 'CUM', 'ANAL', 'ADMIN', 'GOOGLE', 'ADMOB'];
  var LEET = { '0': 'O', '1': 'I', '3': 'E', '4': 'A', '5': 'S', '7': 'T', '8': 'B', '@': 'A', '$': 'S' };

  // ------------------------------------------------------------ utils
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    s = String(s);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rngFrom(seed) { return mulberry32(hashStr(seed)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function utcDateStr(d) { d = d || new Date(); return d.toISOString().slice(0, 10); }
  function weekIndex(t) { return Math.floor((t - WEEK_EPOCH) / WEEK); }
  function weekStart(idx) { return WEEK_EPOCH + idx * WEEK; }
  function fmtNum(n) { return Math.round(n).toLocaleString('en-US'); }
  function fmtDur(ms) {
    if (ms <= 0) return '0m';
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + (m % 60) + 'm';
    return m + 'm';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function emblemSvg(idx, size) {
    var em = EMBLEMS[((idx % EMBLEMS.length) + EMBLEMS.length) % EMBLEMS.length];
    var c = em.color, shapes = {
      hex: '<polygon points="16,2 28,9 28,23 16,30 4,23 4,9" />',
      triangle: '<polygon points="16,3 29,27 3,27" />',
      diamond: '<polygon points="16,2 30,16 16,30 2,16" />',
      star: '<polygon points="16,2 20,12 30,12 22,18 25,29 16,22 7,29 10,18 2,12 12,12" />',
      circle: '<circle cx="16" cy="16" r="13" />',
      square: '<rect x="4" y="4" width="24" height="24" rx="5" />',
      bolt: '<polygon points="18,2 6,18 15,18 13,30 26,13 17,13" />',
      shield: '<path d="M16 2 L28 7 V16 C28 23 22 28 16 30 C10 28 4 23 4 16 V7 Z" />',
      plus: '<path d="M12 3 H20 V12 H29 V20 H20 V29 H12 V20 H3 V12 H12 Z" />',
      crown: '<polygon points="3,26 3,9 10,16 16,5 22,16 29,9 29,26" />',
      moon: '<path d="M21 3 A13 13 0 1 0 21 29 A10 10 0 1 1 21 3 Z" />',
      drop: '<path d="M16 2 C22 11 28 16 28 21 A12 12 0 0 1 4 21 C4 16 10 11 16 2 Z" />'
    };
    size = size || 28;
    return '<svg class="sc-emblem" width="' + size + '" height="' + size + '" viewBox="0 0 32 32" aria-hidden="true">' +
      '<g fill="' + c + '" stroke="rgba(255,255,255,.55)" stroke-width="1.2">' + shapes[em.id] + '</g></svg>';
  }

  // ------------------------------------------------------------ adapters
  /* Adapter interface (all methods may return Promises):
   *   id: string
   *   init(ctx)                         ctx = { gameId, identity(), now() }
   *   submitScore({ board, score, week, date, identity })
   *   fetchLeaderboard({ board, week, date, limit })  -> [{ callsign, emblem, score }] | null
   *   showNativeLeaderboard(board)
   *   unlockAchievement(id)
   *   isRemote: boolean
   */
  function LocalGhostAdapter() { this.id = 'local-ghost'; this.isRemote = false; }
  LocalGhostAdapter.prototype.init = function () { return Promise.resolve({ ok: true }); };
  LocalGhostAdapter.prototype.submitScore = function () { return Promise.resolve({ ok: true, local: true }); };
  LocalGhostAdapter.prototype.fetchLeaderboard = function () { return Promise.resolve(null); }; // engine renders seeded ghosts
  LocalGhostAdapter.prototype.showNativeLeaderboard = function () { return Promise.resolve({ ok: false, reason: 'local_only' }); };
  LocalGhostAdapter.prototype.unlockAchievement = function () { return Promise.resolve({ ok: true, local: true }); };

  /* Google Play Games Services v2 — ready-to-wire stub.
   * Wire to a native Capacitor bridge exposed as window.Capacitor.Plugins.PlayGames (or opts.plugin).
   * The community plugin @idleflowgames/capacitor-play-games (v0.4.0, Dec 2026) targets Capacitor 8;
   * our wrapper uses Capacitor 9, so verify compatibility or write a tiny native bridge before enabling.
   * Expected plugin methods: isAuthenticated(), submitScore({leaderboardId, score}),
   * showLeaderboard({leaderboardId}), unlockAchievement({achievementId}).
   */
  function GooglePlayGamesAdapter(opts) {
    opts = opts || {};
    this.id = 'google-play-games'; this.isRemote = true;
    this.leaderboards = opts.leaderboards || {}; // { weekly: 'CgkI...', daily: 'CgkI...' }
    this.pluginName = opts.plugin || 'PlayGames';
  }
  GooglePlayGamesAdapter.prototype.plugin = function () {
    var cap = global.Capacitor;
    return cap && cap.Plugins && cap.Plugins[this.pluginName] ? cap.Plugins[this.pluginName] : null;
  };
  GooglePlayGamesAdapter.prototype.init = function () {
    var p = this.plugin();
    if (!p) return Promise.resolve({ ok: false, reason: 'plugin_missing' });
    return Promise.resolve(p.isAuthenticated ? p.isAuthenticated() : { ok: true });
  };
  GooglePlayGamesAdapter.prototype.submitScore = function (entry) {
    var p = this.plugin(), id = this.leaderboards[entry.board];
    if (!p || !id || !p.submitScore) return Promise.resolve({ ok: false, reason: 'not_wired' });
    return Promise.resolve(p.submitScore({ leaderboardId: id, score: Math.round(entry.score) }));
  };
  GooglePlayGamesAdapter.prototype.fetchLeaderboard = function () { return Promise.resolve(null); }; // PGS shows its own native UI
  GooglePlayGamesAdapter.prototype.showNativeLeaderboard = function (board) {
    var p = this.plugin(), id = this.leaderboards[board];
    if (!p || !id || !p.showLeaderboard) return Promise.resolve({ ok: false, reason: 'not_wired' });
    return Promise.resolve(p.showLeaderboard({ leaderboardId: id }));
  };
  GooglePlayGamesAdapter.prototype.unlockAchievement = function (aid) {
    var p = this.plugin();
    if (!p || !p.unlockAchievement) return Promise.resolve({ ok: false, reason: 'not_wired' });
    return Promise.resolve(p.unlockAchievement({ achievementId: aid }));
  };

  /* Supabase REST — ready-to-wire stub (PostgREST + RPC, anon key only, RLS enforced).
   * Suggested schema:
   *   table scores(game_id text, board text, season text, player_id text, callsign text, emblem int,
   *                score bigint, updated_at timestamptz, primary key(game_id, board, season, player_id))
   *   RLS: anon SELECT allowed; INSERT/UPDATE only via RPC submit_score(game_id, board, season, player_id,
   *        callsign, emblem, score) that enforces score monotonicity + sanity caps (anti-cheat).
   * Never ship the service_role key in the app.
   */
  function SupabaseRestAdapter(opts) {
    opts = opts || {};
    this.id = 'supabase'; this.isRemote = true;
    this.url = (opts.url || '').replace(/\/$/, '');
    this.anonKey = opts.anonKey || '';
    this.table = opts.table || 'scores';
    this.rpc = opts.rpc || 'submit_score';
  }
  SupabaseRestAdapter.prototype.ready = function () { return !!(this.url && this.anonKey && global.fetch); };
  SupabaseRestAdapter.prototype.headers = function () {
    return { 'apikey': this.anonKey, 'Authorization': 'Bearer ' + this.anonKey, 'Content-Type': 'application/json' };
  };
  SupabaseRestAdapter.prototype.init = function () { return Promise.resolve({ ok: this.ready(), reason: this.ready() ? null : 'not_configured' }); };
  SupabaseRestAdapter.prototype.submitScore = function (e) {
    if (!this.ready()) return Promise.resolve({ ok: false, reason: 'not_configured' });
    return fetch(this.url + '/rest/v1/rpc/' + this.rpc, {
      method: 'POST', headers: this.headers(),
      body: JSON.stringify({ p_game_id: e.gameId, p_board: e.board, p_season: e.season, p_player_id: e.playerId,
        p_callsign: e.identity.callsign, p_emblem: e.identity.emblem, p_score: Math.round(e.score) })
    }).then(function (r) { return { ok: r.ok }; }).catch(function () { return { ok: false, reason: 'network' }; });
  };
  SupabaseRestAdapter.prototype.fetchLeaderboard = function (q) {
    if (!this.ready()) return Promise.resolve(null);
    var qs = '?select=callsign,emblem,score&game_id=eq.' + encodeURIComponent(q.gameId) +
      '&board=eq.' + encodeURIComponent(q.board) + '&season=eq.' + encodeURIComponent(q.season) +
      '&order=score.desc&limit=' + (q.limit || 50);
    return fetch(this.url + '/rest/v1/' + this.table + qs, { headers: this.headers() })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  };
  SupabaseRestAdapter.prototype.showNativeLeaderboard = function () { return Promise.resolve({ ok: false, reason: 'no_native_ui' }); };
  SupabaseRestAdapter.prototype.unlockAchievement = function () { return Promise.resolve({ ok: false, reason: 'unsupported' }); };

  /* LootLocker — ready-to-wire stub (guest session + leaderboards over REST).
   * Flow: POST {base}/game/v2/session/guest {game_key, game_version, player_identifier}
   *       POST {base}/game/leaderboards/{key}/submit  (Bearer session token)  { score, metadata }
   *       GET  {base}/game/leaderboards/{key}/list?count=N
   * player_identifier must be a random local UUID (not a device ID) to stay anonymous.
   */
  function LootLockerAdapter(opts) {
    opts = opts || {};
    this.id = 'lootlocker'; this.isRemote = true;
    this.base = (opts.base || 'https://api.lootlocker.io').replace(/\/$/, '');
    this.gameKey = opts.gameKey || '';
    this.gameVersion = opts.gameVersion || '1.0.0';
    this.leaderboards = opts.leaderboards || {};
    this.token = null;
  }
  LootLockerAdapter.prototype.ready = function () { return !!(this.gameKey && global.fetch); };
  LootLockerAdapter.prototype.init = function (ctx) {
    var self = this;
    if (!this.ready()) return Promise.resolve({ ok: false, reason: 'not_configured' });
    return fetch(this.base + '/game/v2/session/guest', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_key: this.gameKey, game_version: this.gameVersion, player_identifier: ctx.playerId })
    }).then(function (r) { return r.json(); }).then(function (j) { self.token = j && j.session_token; return { ok: !!self.token }; })
      .catch(function () { return { ok: false, reason: 'network' }; });
  };
  LootLockerAdapter.prototype.submitScore = function (e) {
    var key = this.leaderboards[e.board];
    if (!this.token || !key) return Promise.resolve({ ok: false, reason: 'not_wired' });
    return fetch(this.base + '/game/leaderboards/' + encodeURIComponent(key) + '/submit', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-session-token': this.token },
      body: JSON.stringify({ score: Math.round(e.score), metadata: e.identity.callsign })
    }).then(function (r) { return { ok: r.ok }; }).catch(function () { return { ok: false, reason: 'network' }; });
  };
  LootLockerAdapter.prototype.fetchLeaderboard = function (q) {
    var key = this.leaderboards[q.board];
    if (!this.token || !key) return Promise.resolve(null);
    return fetch(this.base + '/game/leaderboards/' + encodeURIComponent(key) + '/list?count=' + (q.limit || 50), {
      headers: { 'x-session-token': this.token }
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.items) return null;
      return j.items.map(function (it) { return { callsign: it.metadata || (it.player && it.player.name) || 'PLAYER', emblem: 0, score: it.score }; });
    }).catch(function () { return null; });
  };
  LootLockerAdapter.prototype.showNativeLeaderboard = function () { return Promise.resolve({ ok: false, reason: 'no_native_ui' }); };
  LootLockerAdapter.prototype.unlockAchievement = function () { return Promise.resolve({ ok: false, reason: 'unsupported' }); };

  var ADAPTERS = {
    'local': LocalGhostAdapter, 'local-ghost': LocalGhostAdapter,
    'pgs': GooglePlayGamesAdapter, 'google-play-games': GooglePlayGamesAdapter,
    'supabase': SupabaseRestAdapter,
    'lootlocker': LootLockerAdapter
  };

  // ------------------------------------------------------------ engine
  function Engine(cfg) {
    this.cfg = cfg || {};
    this.gameId = this.cfg.gameId || 'game';
    this.gameName = this.cfg.gameName || 'Game';
    this.prefix = (this.cfg.callsignPrefix || 'PLAYER').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'PLAYER';
    this.storeKey = 'sc.' + this.gameId + '.v1';
    this.hooks = this.cfg.hooks || {};
    this.ads = this.cfg.adManager || global.AdManager || null;
    this.nowFn = typeof this.cfg.now === 'function' ? this.cfg.now : function () { return Date.now(); };
    this.clockOffset = 0;
    var a = this.cfg.adapter || 'local';
    if (typeof a === 'string') { var C = ADAPTERS[a] || LocalGhostAdapter; this.adapter = new C(this.cfg.adapterOptions || {}); }
    else this.adapter = a;
    this.state = this.load();
    this.tab = 'league';
    this.remoteRows = null;
    this.lastRank = null;
    this.toastQueue = [];
    this.toastBusy = false;
  }

  Engine.prototype.now = function () { return this.nowFn() + this.clockOffset; };

  Engine.prototype.defaults = function () {
    var rnd = Math.floor(Math.random() * 9000) + 1000;
    return {
      playerId: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36),
      identity: { callsign: this.prefix + '-' + rnd, emblem: Math.floor(Math.random() * EMBLEMS.length), custom: false },
      league: { tier: 0, week: null, points: 0, cohortSeed: '', lastRank: null, trophies: 0, bestTier: 0, history: [], promotedSeen: false },
      daily: { date: '', attemptsUsed: 0, adAttempts: 0, best: 0, plays: 0, streak: 0, lastPlayedDate: '', inProgress: false },
      bestShareScore: 0,
      incoming: null,
      pendingSeason: null
    };
  };
  Engine.prototype.load = function () {
    var d = this.defaults();
    try {
      var raw = localStorage.getItem(this.storeKey);
      if (raw) {
        var s = JSON.parse(raw);
        Object.keys(s).forEach(function (k) { d[k] = s[k]; });
        d.identity = Object.assign({}, this.defaults().identity, s.identity || {});
        d.league = Object.assign({}, this.defaults().league, s.league || {});
        d.daily = Object.assign({}, this.defaults().daily, s.daily || {});
      }
    } catch (e) {}
    return d;
  };
  Engine.prototype.save = function () {
    try { localStorage.setItem(this.storeKey, JSON.stringify(this.state)); } catch (e) {}
  };

  // ---------------- identity ----------------
  Engine.prototype.validateCallsign = function (name) {
    name = String(name || '').trim().toUpperCase();
    if (name.length < 3 || name.length > 14) return { ok: false, reason: 'Use 3–14 characters' };
    if (!/^[A-Z0-9][A-Z0-9-]*[A-Z0-9]$/.test(name)) return { ok: false, reason: 'Letters, numbers and dashes only' };
    if (/^[0-9-]+$/.test(name)) return { ok: false, reason: 'Add some letters' };
    var norm = name.replace(/[^A-Z0-9@$-]/g, '').split('').map(function (c) { return LEET[c] || c; }).join('').replace(/-/g, '');
    for (var i = 0; i < BLOCKED.length; i++) {
      var b = BLOCKED[i];
      if (b.length <= 3 ? norm === b : norm.indexOf(b) !== -1) return { ok: false, reason: 'That name is not allowed' };
    }
    return { ok: true, value: name };
  };
  Engine.prototype.setCallsign = function (name) {
    var v = this.validateCallsign(name);
    if (!v.ok) return v;
    this.state.identity.callsign = v.value;
    this.state.identity.custom = true;
    this.save();
    return v;
  };
  Engine.prototype.setEmblem = function (idx) {
    this.state.identity.emblem = ((idx % EMBLEMS.length) + EMBLEMS.length) % EMBLEMS.length;
    this.save();
  };
  Engine.prototype.rerollCallsign = function () {
    var r = rngFrom(String(Math.random()) + Date.now());
    var n = r() < 0.5 ? this.prefix + '-' + (Math.floor(r() * 9000) + 1000)
      : NAME_A[Math.floor(r() * NAME_A.length)] + '-' + NAME_B[Math.floor(r() * NAME_B.length)].slice(0, 4);
    this.state.identity.callsign = n.slice(0, 14);
    this.save();
    return this.state.identity.callsign;
  };

  // ---------------- league ----------------
  Engine.prototype.settleSeasons = function () {
    var L = this.state.league;
    var cur = weekIndex(this.now());
    if (L.week == null) { this.startWeek(cur); return null; }
    if (L.week === cur) return null;
    var result = null;
    // Settle every elapsed week (idle weeks still resolve with whatever points were earned).
    for (var w = L.week; w < cur; w++) {
      var rows = this.standings(w, w === L.week ? this.pointsAt(weekStart(w + 1) - 1, w) : L.points, true);
      var rank = rows.findIndex(function (r) { return r.me; }) + 1;
      var tierBefore = L.tier;
      var promoted = rank <= PROMOTE_TOP && L.tier < TIERS.length - 1;
      var demoted = rank > COHORT - DEMOTE_BOTTOM && L.tier > 0;
      if (promoted) L.tier++;
      if (demoted) L.tier--;
      L.bestTier = Math.max(L.bestTier, L.tier);
      var tierMul = 1 + tierBefore * 0.35;
      var coins = Math.round((rank === 1 ? 300 : rank <= 3 ? 200 : rank <= 5 ? 150 : rank <= 10 ? 90 : rank <= 15 ? 60 : 30) * tierMul);
      var trophies = rank === 1 ? 10 : rank <= 3 ? 6 : rank <= 5 ? 4 : rank <= 10 ? 2 : 1;
      L.trophies += trophies;
      result = { week: w, rank: rank, points: L.points, tierBefore: tierBefore, tierAfter: L.tier, promoted: promoted, demoted: demoted, coins: coins, trophies: trophies };
      L.history.unshift(result);
      L.history = L.history.slice(0, 12);
      if (this.hooks.grantReward) { try { this.hooks.grantReward({ coins: coins, trophies: trophies, reason: 'weekly_league', result: result }); } catch (e) {} }
      L.points = 0;
    }
    this.startWeek(cur);
    if (result) this.state.pendingSeason = result;
    this.save();
    return result;
  };
  Engine.prototype.startWeek = function (w) {
    var L = this.state.league;
    L.week = w;
    L.cohortSeed = this.gameId + '|' + w + '|' + this.state.playerId + '|' + L.tier;
    L.lastRank = null;
    this.lastRank = null;
  };
  // Player points are stored as a running total; for end-of-week we use the stored total.
  Engine.prototype.pointsAt = function (t, w) { return this.state.league.points; };

  Engine.prototype.ghosts = function (w, t, finalPoints) {
    var L = this.state.league;
    var tier = TIERS[L.tier] || TIERS[0];
    var rnd = rngFrom((L.cohortSeed || (this.gameId + '|' + w)) + '|ghosts');
    var start = weekStart(w), prog = clamp((t - start) / WEEK, 0, 1);
    var out = [];
    // Player skill anchor: rivals scale with tier and loosely with the player's own pace.
    var anchor = Math.max(tier.base, (finalPoints || 0) * 0.9);
    for (var i = 0; i < COHORT - 1; i++) {
      var name = NAME_A[Math.floor(rnd() * NAME_A.length)] + '-' + NAME_B[Math.floor(rnd() * NAME_B.length)];
      var emblem = Math.floor(rnd() * EMBLEMS.length);
      var strength = 0.25 + rnd() * 1.35;              // weak .. strong rival
      if (i < 3) strength += 0.35;                      // a few tough rivals at the top
      var target = anchor * strength * (0.8 + rnd() * 0.4);
      var sessions = 4 + Math.floor(rnd() * 10);
      var skew = 0.75 + rnd() * 0.6;                    // early birds vs weekend players
      var played = 0;
      var frac = Math.pow(prog, skew);
      // Step-wise growth: rivals "play sessions" through the week.
      played = Math.floor(frac * sessions + rnd() * 0.3) / sessions;
      var score = Math.round(target * clamp(played, 0, 1) / 5) * 5;
      out.push({ callsign: name, emblem: emblem, score: score, ghost: true });
    }
    return out;
  };

  Engine.prototype.standings = function (w, myPoints, finalWeek) {
    var t = finalWeek ? weekStart(w + 1) - 1 : this.now();
    var rows = this.ghosts(w, t, myPoints);
    if (this.remoteRows && this.remoteRows.length) {
      // Blend remote rows in (fill to cohort size with ghosts if the remote board is sparse).
      var me = this.state.identity.callsign;
      var remote = this.remoteRows.filter(function (r) { return r.callsign !== me; }).slice(0, COHORT - 1);
      rows = remote.concat(rows).slice(0, COHORT - 1);
    }
    rows.push({ callsign: this.state.identity.callsign, emblem: this.state.identity.emblem, score: myPoints, me: true });
    rows.sort(function (a, b) { return b.score - a.score || (a.me ? -1 : b.me ? 1 : 0); });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    return rows;
  };

  Engine.prototype.myRank = function () {
    var L = this.state.league;
    var rows = this.standings(L.week, L.points, false);
    return { rank: rows.findIndex(function (r) { return r.me; }) + 1, rows: rows };
  };

  Engine.prototype.reportScore = function (ev) {
    ev = ev || {};
    this.settleSeasons();
    var L = this.state.league;
    var pts = typeof ev.points === 'number' ? ev.points : this.defaultPoints(ev);
    pts = Math.max(0, Math.round(pts));
    var before = this.myRank();
    L.points += pts;
    var after = this.myRank();
    if (typeof ev.score === 'number' && ev.score > this.state.bestShareScore) this.state.bestShareScore = Math.round(ev.score);
    this.save();
    if (after.rank < before.rank) {
      var passed = before.rows.filter(function (r) { return !r.me && r.rank >= after.rank && r.rank < before.rank; });
      var who = passed.length ? passed[passed.length - 1].callsign : '';
      var zone = after.rank <= PROMOTE_TOP && before.rank > PROMOTE_TOP ? ' · Promotion zone! 🎉' : '';
      this.toast('⬆ Rank up! #' + before.rank + ' → #' + after.rank + (who ? ' · passed ' + who : '') + zone, 'rank');
      if (this.hooks.playSound) { try { this.hooks.playSound('rankUp'); } catch (e) {} }
    }
    L.lastRank = after.rank;
    this.submitRemote('weekly', L.points, String(L.week));
    this.refreshLauncher();
    if (this.isOpen()) this.render();
    return { points: pts, total: L.points, rankBefore: before.rank, rankAfter: after.rank };
  };
  Engine.prototype.defaultPoints = function (ev) {
    var s = Math.max(0, ev.score || 0);
    if (ev.mode === 'daily') return 150 + Math.round(s / 20);
    if (ev.mode === 'level' || ev.levelCleared) return 40 + Math.round(s / 50) + Math.min(60, (ev.level || 0) * 2);
    return Math.round(s / 10);
  };

  Engine.prototype.submitRemote = function (board, score, season) {
    var self = this;
    if (!this.adapter || !this.adapter.isRemote) return;
    try {
      Promise.resolve(this.adapter.submitScore({ gameId: this.gameId, board: board, season: season, score: score,
        playerId: this.state.playerId, identity: { callsign: this.state.identity.callsign, emblem: this.state.identity.emblem } }))
        .catch(function () {});
    } catch (e) {}
  };
  Engine.prototype.refreshRemote = function () {
    var self = this;
    if (!this.adapter || !this.adapter.isRemote || !this.adapter.fetchLeaderboard) return Promise.resolve();
    return Promise.resolve(this.adapter.fetchLeaderboard({ gameId: this.gameId, board: 'weekly', season: String(this.state.league.week), week: this.state.league.week, limit: COHORT }))
      .then(function (rows) { if (rows && rows.length) { self.remoteRows = rows; if (self.isOpen()) self.render(); } })
      .catch(function () {});
  };

  // ---------------- daily challenge ----------------
  Engine.prototype.dailyInfo = function (dateStr) {
    dateStr = dateStr || utcDateStr(new Date(this.now()));
    var seed = hashStr(this.gameId + '|daily|' + dateStr);
    var r = mulberry32(seed);
    var modifiers = (this.cfg.dailyModifiers || ['Classic rules', 'Extra locked cells', 'One extra color', 'Combo rush', 'Tight board']);
    var mod = modifiers[Math.floor(r() * modifiers.length)];
    var dayNum = Math.floor(Date.parse(dateStr + 'T00:00:00Z') / DAY);
    return { date: dateStr, seed: seed, seed32: seed | 0, dayNumber: dayNum, modifier: mod, rng: function () { return mulberry32(seed); } };
  };
  Engine.prototype.syncDaily = function () {
    var d = this.state.daily, today = utcDateStr(new Date(this.now()));
    if (d.date !== today) {
      d.date = today; d.attemptsUsed = 0; d.adAttempts = 0; d.best = 0; d.inProgress = false;
      this.save();
    }
    return d;
  };
  Engine.prototype.dailyStatus = function () {
    var d = this.syncDaily();
    return { date: d.date, attemptsUsed: d.attemptsUsed, freeLeft: Math.max(0, 1 - d.attemptsUsed),
      adLeft: Math.max(0, MAX_AD_ATTEMPTS - d.adAttempts), best: d.best, streak: d.streak,
      canPlayFree: d.attemptsUsed < 1 || d.attemptsUsed < 1 + d.adAttempts, inProgress: d.inProgress };
  };
  Engine.prototype.startDaily = function (opts) {
    opts = opts || {};
    var d = this.syncDaily();
    var allowed = 1 + d.adAttempts;
    if (d.attemptsUsed >= allowed) return { ok: false, reason: d.adAttempts < MAX_AD_ATTEMPTS ? 'needs_ad' : 'no_attempts' };
    d.attemptsUsed++;
    d.inProgress = true;
    var today = d.date;
    if (d.lastPlayedDate !== today) {
      var yest = utcDateStr(new Date(Date.parse(today + 'T00:00:00Z') - DAY));
      d.streak = d.lastPlayedDate === yest ? d.streak + 1 : 1;
      d.lastPlayedDate = today;
    }
    d.plays++;
    this.save();
    var ch = this.dailyInfo(today);
    ch.attempt = d.attemptsUsed;
    if (!opts.silent && this.hooks.startDaily) { try { this.hooks.startDaily(ch); } catch (e) { console.error(e); } }
    this.refreshLauncher();
    return { ok: true, challenge: ch };
  };
  Engine.prototype.unlockDailyAttemptWithAd = function () {
    var self = this, d = this.syncDaily();
    if (d.adAttempts >= MAX_AD_ATTEMPTS) return Promise.resolve({ ok: false, reason: 'no_attempts' });
    if (d.attemptsUsed < 1 + d.adAttempts) return Promise.resolve({ ok: false, reason: 'attempt_available' });
    var ads = this.ads;
    var p = ads && ads.showRewarded ? Promise.resolve(ads.showRewarded('daily_extra_attempt', 'Extra Daily Challenge attempt'))
      : Promise.resolve({ rewarded: false, reason: 'no_ad_manager' });
    return p.then(function (res) {
      if (res && res.rewarded) { d.adAttempts++; self.save(); self.refreshLauncher(); return { ok: true }; }
      return { ok: false, reason: (res && res.reason) || 'not_completed' };
    }).catch(function () { return { ok: false, reason: 'error' }; });
  };
  Engine.prototype.completeDaily = function (score) {
    var d = this.syncDaily();
    score = Math.max(0, Math.round(score || 0));
    var improved = score > d.best;
    if (improved) d.best = score;
    d.inProgress = false;
    if (score > this.state.bestShareScore) this.state.bestShareScore = score;
    this.save();
    var res = this.reportScore({ score: score, mode: 'daily' });
    this.submitRemote('daily', d.best, d.date);
    var inc = this.state.incoming;
    if (inc && score > inc.score && !inc.beaten) { inc.beaten = true; this.save(); this.toast('🏆 You beat ' + inc.callsign + "'s score!", 'win'); }
    return { best: d.best, improved: improved, league: res };
  };

  // ---------------- share / challenge ----------------
  Engine.prototype.shareBaseUrl = function () {
    if (this.cfg.shareBaseUrl) return this.cfg.shareBaseUrl;
    try { return location.origin && location.origin !== 'null' ? location.href.split(/[?#]/)[0] : ''; } catch (e) { return ''; }
  };
  Engine.prototype.buildChallenge = function (score, seed) {
    var fallback = this.state.bestShareScore || 0;
    if (score == null && this.hooks.getShareScore) { try { fallback = Math.max(fallback, this.hooks.getShareScore() || 0); } catch (e) {} }
    score = Math.max(0, Math.round(score != null ? score : fallback));
    // Local files / Capacitor WebView (https://localhost) links can't be opened by friends:
    // share text + score only unless a public shareBaseUrl (e.g. Play Store listing) is configured.
    seed = seed || this.syncDaily().date;
    var cs = this.state.identity.callsign;
    var param = encodeURIComponent(cs) + ':' + score + ':' + encodeURIComponent(seed);
    var base = this.shareBaseUrl();
    var shareable = !!base && !/^file:/i.test(base) && !!(this.cfg.shareBaseUrl || !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base));
    var url = shareable ? base + (base.indexOf('?') >= 0 ? '&' : '?') + 'challenge=' + param : '';
    var text = '🏆 ' + cs + ' scored ' + fmtNum(score) + ' in ' + this.gameName + "! Can you beat me? Today's challenge is the same for everyone.";
    return { callsign: cs, score: score, seed: seed, param: param, url: url, text: text, full: text + (url ? '\n' + url : '') };
  };
  Engine.prototype.shareChallenge = function (score, seed) {
    var c = this.buildChallenge(score, seed);
    var cap = global.Capacitor;
    var sharePlugin = cap && cap.Plugins && cap.Plugins.Share;
    var copy = function () {
      var payload = c.full;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(payload).then(function () { return 'copied'; }, function () { return legacyCopy(payload); });
      }
      return Promise.resolve(legacyCopy(payload));
    };
    function legacyCopy(t) {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok ? 'copied' : 'failed';
      } catch (e) { return 'failed'; }
    }
    if (sharePlugin && sharePlugin.share) {
      return Promise.resolve(sharePlugin.share({ title: this.gameName + ' challenge', text: c.text, url: c.url || undefined, dialogTitle: 'Challenge a friend' }))
        .then(function () { return { method: 'capacitor-share', challenge: c }; }, copy.bind(null)).then(function (r) { return typeof r === 'string' ? { method: r, challenge: c } : r; });
    }
    if (navigator.share) {
      return navigator.share({ title: this.gameName + ' challenge', text: c.text, url: c.url || undefined })
        .then(function () { return { method: 'web-share', challenge: c }; }, function () { return copy().then(function (m) { return { method: m, challenge: c }; }); });
    }
    return copy().then(function (m) { return { method: m, challenge: c }; });
  };
  Engine.parseChallenge = function (search) {
    try {
      var q = search != null ? search : (location.search + '&' + (location.hash || '').replace(/^#/, ''));
      var m = /[?&#]?challenge=([^&#]+)/.exec(q);
      if (!m) return null;
      var parts = decodeURIComponent(m[1]).split(':');
      if (parts.length < 2) return null;
      var cs = parts[0].toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
      var score = parseInt(parts[1], 10);
      var seed = (parts[2] || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 20);
      if (!cs || !isFinite(score) || score < 0) return null;
      return { callsign: cs, score: Math.min(score, 1e9), seed: seed };
    } catch (e) { return null; }
  };

  // ---------------- UI ----------------
  Engine.prototype.toast = function (msg, kind) {
    this.toastQueue.push({ msg: msg, kind: kind });
    this.pumpToasts();
  };
  Engine.prototype.pumpToasts = function () {
    var self = this;
    if (this.toastBusy || !this.toastQueue.length) return;
    this.toastBusy = true;
    var t = this.toastQueue.shift();
    var box = this.toastEl;
    if (!box) { box = this.toastEl = el('div', 'sc-toast'); document.body.appendChild(box); }
    box.className = 'sc-toast sc-toast-' + (t.kind || 'info') + ' sc-show';
    box.textContent = t.msg;
    setTimeout(function () {
      box.classList.remove('sc-show');
      setTimeout(function () { self.toastBusy = false; self.pumpToasts(); }, 350);
    }, 2600);
  };

  Engine.prototype.mountLauncher = function () {
    var self = this;
    var btn;
    if (this.cfg.launcherSelector) btn = document.querySelector(this.cfg.launcherSelector);
    if (!btn && this.cfg.floatingLauncher !== false) {
      btn = el('button', 'sc-fab', '🏆');
      btn.setAttribute('aria-label', 'Leagues & challenges');
      document.body.appendChild(btn);
    }
    if (btn) {
      this.launcher = btn;
      if (!btn.querySelector('.sc-dot')) { var dot = el('span', 'sc-dot hidden'); btn.appendChild(dot); }
      btn.addEventListener('click', function () { self.open(); });
    }
    (this.cfg.extraLauncherSelectors || []).forEach(function (sel) {
      var b = document.querySelector(sel);
      if (b) b.addEventListener('click', function () { self.open(); });
    });
    this.refreshLauncher();
  };
  Engine.prototype.refreshLauncher = function () {
    if (!this.launcher) return;
    var st = this.dailyStatus();
    var dot = this.launcher.querySelector('.sc-dot');
    if (dot) dot.classList.toggle('hidden', !(st.freeLeft > 0 || this.state.pendingSeason));
  };

  Engine.prototype.buildHub = function () {
    var self = this;
    var root = el('div', 'sc-overlay hidden');
    root.id = 'sc-hub';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML =
      '<div class="sc-panel">' +
        '<div class="sc-head">' +
          '<div class="sc-me" id="sc-me"></div>' +
          '<button class="sc-close" id="sc-close" aria-label="Close">✕</button>' +
        '</div>' +
        '<div class="sc-tabs" role="tablist">' +
          '<button class="sc-tab" data-tab="league">🏆 Leagues</button>' +
          '<button class="sc-tab" data-tab="daily">📅 Daily</button>' +
          '<button class="sc-tab" data-tab="friends">🤝 Friends</button>' +
        '</div>' +
        '<div class="sc-body" id="sc-body"></div>' +
      '</div>';
    document.body.appendChild(root);
    this.root = root;
    root.querySelector('#sc-close').onclick = function () { self.close(); };
    root.addEventListener('click', function (e) { if (e.target === root) self.close(); });
    Array.prototype.forEach.call(root.querySelectorAll('.sc-tab'), function (t) {
      t.onclick = function () { self.tab = t.getAttribute('data-tab'); self.render(); };
    });
  };

  Engine.prototype.isOpen = function () { return !!this.root && !this.root.classList.contains('hidden'); };
  Engine.prototype.open = function (tab) {
    if (!this.root) this.buildHub();
    if (tab) this.tab = tab;
    this.settleSeasons();
    this.root.classList.remove('hidden');
    if (this.incomingEl) this.incomingEl.remove();
    this.render();
    this.refreshRemote();
    if (this.hooks.playSound) { try { this.hooks.playSound('tap'); } catch (e) {} }
  };
  Engine.prototype.close = function () {
    if (this.root) this.root.classList.add('hidden');
    if (this.state.pendingSeason && this.tab === 'league') { /* keep until dismissed */ }
  };

  Engine.prototype.render = function () {
    var id = this.state.identity;
    var L = this.state.league;
    var tier = TIERS[L.tier] || TIERS[0];
    this.root.querySelector('#sc-me').innerHTML = emblemSvg(id.emblem, 34) +
      '<div><b>' + esc(id.callsign) + '</b><small>' + tier.icon + ' ' + tier.name + ' League · 🏅 ' + L.trophies + '</small></div>';
    Array.prototype.forEach.call(this.root.querySelectorAll('.sc-tab'), function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === this.tab);
    }, this);
    var body = this.root.querySelector('#sc-body');
    if (this.tab === 'league') body.innerHTML = this.renderLeague();
    else if (this.tab === 'daily') body.innerHTML = this.renderDaily();
    else body.innerHTML = this.renderFriends();
    this.bindBody(body);
  };

  Engine.prototype.renderLeague = function () {
    var L = this.state.league;
    var tier = TIERS[L.tier] || TIERS[0];
    var mr = this.myRank();
    var ends = weekStart(L.week + 1) - this.now();
    var html = '';
    var ps = this.state.pendingSeason;
    if (ps) {
      var tb = TIERS[ps.tierBefore], ta = TIERS[ps.tierAfter];
      html += '<div class="sc-season ' + (ps.promoted ? 'up' : ps.demoted ? 'down' : '') + '">' +
        '<b>' + (ps.promoted ? '🎉 Promoted to ' + ta.name + '!' : ps.demoted ? 'Demoted to ' + ta.name : 'Season finished · ' + ta.name) + '</b>' +
        '<span>You finished #' + ps.rank + ' in ' + tb.name + ' · +' + fmtNum(ps.coins) + ' coins · +' + ps.trophies + ' 🏅</span>' +
        '<button class="sc-btn small" data-act="dismiss-season">Collect</button></div>';
    }
    html += '<div class="sc-tierbar">' + TIERS.map(function (t, i) {
      return '<span class="sc-tier' + (i === L.tier ? ' on' : '') + (i < L.tier ? ' done' : '') + '" title="' + t.name + '">' + t.icon + '</span>';
    }).join('') + '</div>';
    html += '<div class="sc-league-head" style="--tier:' + tier.color + '">' +
      '<div class="sc-league-title">' + tier.icon + ' ' + tier.name + ' League</div>' +
      '<div class="sc-league-meta"><span>You: <b>#' + mr.rank + '</b> · ' + fmtNum(L.points) + ' pts</span><span>⏳ ' + fmtDur(ends) + ' left</span></div>' +
      '</div>';
    html += '<div class="sc-list">';
    var self = this;
    mr.rows.forEach(function (r, i) {
      if (i === 0) html += '<div class="sc-zone up">▲ Promotion zone · Top ' + PROMOTE_TOP + '</div>';
      if (i === PROMOTE_TOP) html += '<div class="sc-zone mid">Safe zone</div>';
      if (i === COHORT - DEMOTE_BOTTOM) html += '<div class="sc-zone down">▼ Demotion zone · Bottom ' + DEMOTE_BOTTOM + '</div>';
      var zoneCls = r.rank <= PROMOTE_TOP ? ' z-up' : (r.rank > COHORT - DEMOTE_BOTTOM ? ' z-down' : '');
      html += '<div class="sc-row' + (r.me ? ' me' : '') + zoneCls + '">' +
        '<span class="sc-rank">' + (r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank) + '</span>' +
        emblemSvg(r.emblem, 24) +
        '<span class="sc-name">' + esc(r.callsign) + (r.me ? ' <em>(you)</em>' : '') + '</span>' +
        '<span class="sc-pts">' + fmtNum(r.score) + '</span></div>';
    });
    html += '</div>';
    var src = this.adapter && this.adapter.isRemote && this.remoteRows ? 'Live global players + league rivals' : 'League rivals';
    html += '<p class="sc-fine">' + src + ' · Earn league points by clearing levels, finishing runs and playing the Daily Challenge. Top ' + PROMOTE_TOP + ' move up a tier each Monday 00:00 UTC.</p>';
    if (L.tier === 0) html = html.replace('▼ Demotion zone · Bottom ' + DEMOTE_BOTTOM, 'Bottom ' + DEMOTE_BOTTOM + ' (no demotion from Bronze)');
    if (L.tier === TIERS.length - 1) html = html.replace('▲ Promotion zone · Top ' + PROMOTE_TOP, 'Top ' + PROMOTE_TOP + ' · Apex champions');
    if (this.adapter && this.adapter.id === 'google-play-games') html += '<button class="sc-btn" data-act="native-lb">Open Google Play leaderboard</button>';
    return html;
  };

  Engine.prototype.renderDaily = function () {
    var st = this.dailyStatus();
    var ch = this.dailyInfo();
    var resetMs = Date.parse(ch.date + 'T00:00:00Z') + DAY - this.now();
    var html = '<div class="sc-daily-card">' +
      '<div class="sc-daily-date">Daily Challenge · ' + esc(ch.date) + ' (UTC)</div>' +
      '<div class="sc-daily-mod">' + esc(ch.modifier) + '</div>' +
      '<div class="sc-daily-seed">Seed #' + ch.seed.toString(16).toUpperCase() + ' · same board for every player today</div>' +
      '<div class="sc-daily-stats"><div><small>Your best today</small><b>' + fmtNum(st.best) + '</b></div>' +
      '<div><small>Daily streak</small><b>🔥 ' + st.streak + '</b></div>' +
      '<div><small>Resets in</small><b>' + fmtDur(resetMs) + '</b></div></div>';
    var inc = this.state.incoming;
    if (inc) html += '<div class="sc-target">🎯 Beat ' + esc(inc.callsign) + "'s score: <b>" + fmtNum(inc.score) + '</b>' + (inc.beaten ? ' ✅' : '') + '</div>';
    if (st.canPlayFree) {
      html += '<button class="sc-btn primary big" data-act="daily-play">▶ Play Daily Challenge' + (st.attemptsUsed === 0 ? ' <small>(free)</small>' : ' <small>(bonus attempt)</small>') + '</button>';
    } else if (st.adLeft > 0) {
      html += '<button class="sc-btn reward big" data-act="daily-ad"><span class="sc-ad">▶</span> Watch video for extra attempt <small>(' + st.adLeft + ' left today)</small></button>';
    } else {
      html += '<button class="sc-btn big" disabled>No attempts left · back tomorrow</button>';
    }
    html += '<p class="sc-fine">1 free attempt per day + up to ' + MAX_AD_ATTEMPTS + ' optional rewarded-video attempts. Attempts count when you start.</p></div>';
    return html;
  };

  Engine.prototype.renderFriends = function () {
    var id = this.state.identity;
    var c = this.buildChallenge();
    var html = '<div class="sc-profile">' +
      '<div class="sc-profile-top">' + emblemSvg(id.emblem, 52) + '<div><small>Your callsign</small><b>' + esc(id.callsign) + '</b></div>' +
      '<button class="sc-btn small" data-act="reroll">🎲</button></div>' +
      '<div class="sc-emblems">' + EMBLEMS.map(function (e, i) {
        return '<button class="sc-emblem-btn' + (i === id.emblem ? ' on' : '') + '" data-emblem="' + i + '" aria-label="Emblem ' + (i + 1) + '">' + emblemSvg(i, 30) + '</button>';
      }).join('') + '</div>' +
      '<div class="sc-rename"><input id="sc-name-input" maxlength="14" value="' + esc(id.callsign) + '" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Callsign">' +
      '<button class="sc-btn small" data-act="rename">Save</button></div>' +
      '<div class="sc-msg" id="sc-name-msg">Anonymous callsign only · never use your real name.</div>' +
      '</div>';
    html += '<div class="sc-share-card">' +
      '<div class="sc-share-title">🤝 Challenge a Friend</div>' +
      '<div class="sc-share-preview">' + esc(c.text) + (c.url ? '<br><span class="sc-url">' + esc(c.url) + '</span>' : '') + '</div>' +
      '<button class="sc-btn primary big" data-act="share">📤 Share challenge · ' + fmtNum(c.score) + '</button>' +
      '<div class="sc-msg" id="sc-share-msg"></div>' +
      '</div>';
    var inc = this.state.incoming;
    if (inc) html += '<div class="sc-incoming-card">🎯 <b>' + esc(inc.callsign) + '</b> challenged you to beat <b>' + fmtNum(inc.score) + '</b>' + (inc.beaten ? ' ✅ Beaten!' : '') + '</div>';
    html += '<p class="sc-fine">Sharing uses your device share sheet. Nothing is uploaded by this game.</p>';
    return html;
  };

  Engine.prototype.bindBody = function (body) {
    var self = this;
    Array.prototype.forEach.call(body.querySelectorAll('[data-act]'), function (b) {
      b.onclick = function () { self.onAction(b.getAttribute('data-act'), b); };
    });
    Array.prototype.forEach.call(body.querySelectorAll('[data-emblem]'), function (b) {
      b.onclick = function () { self.setEmblem(parseInt(b.getAttribute('data-emblem'), 10)); self.render(); };
    });
  };

  Engine.prototype.onAction = function (act, btn) {
    var self = this;
    if (act === 'dismiss-season') { this.state.pendingSeason = null; this.save(); this.render(); this.refreshLauncher(); }
    else if (act === 'daily-play') {
      var r = this.startDaily();
      if (r.ok) this.close(); else this.render();
    } else if (act === 'daily-ad') {
      btn.disabled = true;
      this.unlockDailyAttemptWithAd().then(function (res) {
        if (!res.ok && res.reason !== 'attempt_available') self.toast('Video not completed · no attempt added');
        self.render();
      });
    } else if (act === 'reroll') { this.rerollCallsign(); this.render(); }
    else if (act === 'rename') {
      var inp = this.root.querySelector('#sc-name-input');
      var v = this.setCallsign(inp ? inp.value : '');
      if (v.ok) this.render();
      var msg = this.root.querySelector('#sc-name-msg');
      if (msg) { msg.textContent = v.ok ? 'Saved!' : v.reason; msg.classList.toggle('err', !v.ok); }
    } else if (act === 'share') {
      this.shareChallenge().then(function (res) {
        var m = self.root.querySelector('#sc-share-msg');
        if (m) m.textContent = res.method === 'copied' ? 'Challenge copied to clipboard!' : (res.method === 'failed' ? 'Could not share · copy the text above' : 'Shared!');
      });
    } else if (act === 'native-lb') {
      if (this.adapter.showNativeLeaderboard) this.adapter.showNativeLeaderboard('weekly');
    }
  };

  // ---------------- incoming challenge banner ----------------
  Engine.prototype.showIncomingBanner = function () {
    var self = this;
    var inc = this.state.incoming;
    if (!inc || inc.dismissed) return;
    if (this.incomingEl) this.incomingEl.remove();
    var b = el('div', 'sc-incoming');
    b.id = 'sc-incoming';
    b.innerHTML = '<span class="sc-incoming-ico">🎯</span><div class="sc-incoming-txt"><b>Beat ' + esc(inc.callsign) + "'s Score!</b><small>Target: " + fmtNum(inc.score) + (inc.seed ? ' · challenge ' + esc(inc.seed) : '') + '</small></div>' +
      '<button class="sc-btn small primary" data-inc="play">Play</button><button class="sc-incoming-x" data-inc="x" aria-label="Dismiss">✕</button>';
    document.body.appendChild(b);
    this.incomingEl = b;
    b.querySelector('[data-inc="x"]').onclick = function () { inc.dismissed = true; self.save(); b.remove(); };
    b.querySelector('[data-inc="play"]').onclick = function () {
      b.remove();
      var st = self.dailyStatus();
      if (st.canPlayFree && self.hooks.startDaily) { var r = self.startDaily(); if (r.ok) return; }
      self.open('daily');
    };
    requestAnimationFrame(function () { b.classList.add('sc-show'); });
  };

  Engine.prototype.checkIncoming = function (search) {
    var ch = Engine.parseChallenge(search);
    if (!ch) return null;
    if (ch.callsign === this.state.identity.callsign) return null; // own link
    this.state.incoming = { callsign: ch.callsign, score: ch.score, seed: ch.seed, beaten: false, dismissed: false };
    this.save();
    return ch;
  };

  // ---------------- lifecycle ----------------
  Engine.prototype.init = function () {
    var self = this;
    try { Promise.resolve(this.adapter.init({ gameId: this.gameId, playerId: this.state.playerId, identity: function () { return self.state.identity; }, now: function () { return self.now(); } })).catch(function () {}); } catch (e) {}
    var season = this.settleSeasons();
    this.syncDaily();
    var incoming = this.cfg.ignoreUrlChallenge ? null : this.checkIncoming();
    var mount = function () {
      self.mountLauncher();
      self.buildHub();
      if (incoming) self.showIncomingBanner();
      if (season) self.toast('🏁 Weekly league results are in! Open 🏆 to collect', 'season');
    };
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
    this.tick = setInterval(function () {
      var s = self.settleSeasons();
      if (s) { self.toast('🏁 Weekly league results are in! Open 🏆 to collect', 'season'); self.refreshLauncher(); if (self.isOpen()) self.render(); }
      else if (self.isOpen() && self.tab !== 'friends') self.render();
    }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { self.settleSeasons(); self.refreshLauncher(); } });
    return this;
  };

  // Debug helpers for automated tests (time travel for weekly seasons / daily reset).
  Engine.prototype._debug = function () {
    var self = this;
    return {
      setClockOffsetDays: function (d) { self.clockOffset = d * DAY; self.settleSeasons(); self.syncDaily(); if (self.isOpen()) self.render(); },
      state: function () { return self.state; },
      standings: function () { return self.myRank(); }
    };
  };

  var api = {
    VERSION: VERSION,
    TIERS: TIERS,
    EMBLEMS: EMBLEMS,
    adapters: {
      LocalGhostAdapter: LocalGhostAdapter,
      GooglePlayGamesAdapter: GooglePlayGamesAdapter,
      SupabaseRestAdapter: SupabaseRestAdapter,
      LootLockerAdapter: LootLockerAdapter
    },
    hashStr: hashStr,
    utcDateStr: utcDateStr,
    parseChallenge: Engine.parseChallenge,
    init: function (cfg) {
      var e = new Engine(cfg);
      global.SocialCompetitive.instance = e;
      return e.init();
    },
    instance: null
  };
  global.SocialCompetitive = api;
})(typeof window !== 'undefined' ? window : this);
