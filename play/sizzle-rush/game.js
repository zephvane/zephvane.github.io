/* Sizzle Rush - endless chef / restaurant-expansion MVP
 * Tap stations to cook, serve matching customers, build combos & Fever Rush,
 * upgrade 7 stations, hire staff, add seats, open new branches (prestige).
 * Offline-first, localStorage auto-save, compliant rewarded-first ads, competitive engine.
 */
(function () {
  'use strict';

  const SAVE_KEY = 'sizzleRush.save.v1';
  const $ = function (id) { return document.getElementById(id); };
  const Audio = window.GameAudio || { play: function () {}, setMuted: function () {}, isMuted: function () { return false; } };
  const Ads = window.AdManager || null;

  /* ======================= Data ======================= */

  const STATIONS = [
    { id: 'burger',   name: 'Burger Grill',   icon: '🍔', color: '#ff8a3d', unlock: 0,      baseCost: 12,   growth: 1.15, value: 3,   cook: 2.6, sfx: 'sizzle' },
    { id: 'fries',    name: 'Crispy Fryer',   icon: '🍟', color: '#ffd23d', unlock: 60,     baseCost: 45,   growth: 1.15, value: 9,   cook: 3.2, sfx: 'fry' },
    { id: 'shake',    name: 'Milkshake Bar',  icon: '🥤', color: '#ff6fb5', unlock: 320,    baseCost: 220,  growth: 1.16, value: 28,  cook: 3.8, sfx: 'pour' },
    { id: 'ramen',    name: 'Ramen Pot',      icon: '🍜', color: '#ff5a4d', unlock: 1600,   baseCost: 1100, growth: 1.16, value: 90,  cook: 4.4, sfx: 'sizzle' },
    { id: 'taco',     name: 'Taco Press',     icon: '🌮', color: '#9be04d', unlock: 8500,   baseCost: 5800, growth: 1.17, value: 300, cook: 5.0, sfx: 'chop' },
    { id: 'sushi',    name: 'Sushi Counter',  icon: '🍣', color: '#4dd2ff', unlock: 48000,  baseCost: 32000, growth: 1.17, value: 1050, cook: 5.6, sfx: 'chop' },
    { id: 'espresso', name: 'Espresso Bar',   icon: '☕', color: '#c89b6d', unlock: 260000, baseCost: 180000, growth: 1.18, value: 3800, cook: 6.2, sfx: 'pour' }
  ];
  const STATION_BY_ID = {};
  STATIONS.forEach(function (s) { STATION_BY_ID[s.id] = s; });

  const STAFF = [
    { id: 'chef',   name: 'Sous-Chef',      icon: '👨‍🍳', desc: 'Auto-cooks dishes customers are waiting for', baseCost: 150,  growth: 1.32, max: 40 },
    { id: 'runner', name: 'Runner / Server', icon: '🧑‍🍳', desc: 'Auto-serves ready dishes to matching customers', baseCost: 260,  growth: 1.34, max: 40 }
  ];

  const SEAT_STEPS = [3, 4, 5, 6, 7, 8];
  const SEAT_COSTS = { 4: 180, 5: 900, 6: 4500, 7: 26000, 8: 140000 };

  const BRANCH_NAMES = [
    { name: 'Food Cart', icon: 'cart' },
    { name: 'Neon Diner', icon: 'city' },
    { name: 'Harbor Bistro', icon: 'anchor' },
    { name: 'Sky Lounge', icon: 'skyline' },
    { name: 'Rooftop Brasserie', icon: 'sunset' },
    { name: 'Moonlight Cantina', icon: 'moon' },
    { name: 'Starlight Galley', icon: 'sparkle' }
  ];
  function branchInfo(n) {
    if (n < BRANCH_NAMES.length) return BRANCH_NAMES[n];
    return { name: 'Galactic Kitchen ' + (n - BRANCH_NAMES.length + 2), icon: 'rocket' };
  }


  /* ======================= Illustrated art (v2) ======================= */
  const ART = 'assets/';
  function dishImg(id, cls) { return '<img class="art dish-art' + (cls ? ' ' + cls : '') + '" src="' + ART + 'dish-' + id + '.png" alt="" draggable="false">'; }
  function stationImg(id, cls) { return '<img class="art station-art' + (cls ? ' ' + cls : '') + '" src="' + ART + 'station-' + id + '.png" alt="" draggable="false">'; }
  const PORTRAITS = ['foodie', 'exec', 'student', 'cheffan'];
  function portraitSrc(face) {
    const i = FACES.indexOf(face);
    return ART + 'cust-' + PORTRAITS[(i < 0 ? 0 : i) % PORTRAITS.length] + '.png';
  }
  /* Crisp inline SVG icon set (replaces system emoji in HUD, panels, toasts) */
  const ICONS = {
    cash: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gCash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8dffb0"/><stop offset="1" stop-color="#1faa55"/></linearGradient></defs><rect x="2" y="8" width="28" height="17" rx="3" fill="#157a3c"/><rect x="2" y="6" width="28" height="17" rx="3" fill="url(#gCash)" stroke="#0d5a2b" stroke-width="1.2"/><circle cx="16" cy="14.5" r="5" fill="#d9ffe6" opacity=".85"/><path d="M16 10.8v7.4M14 12.3h3.2a1.4 1.4 0 0 1 0 2.8h-2.4a1.4 1.4 0 0 0 0 2.8H18" stroke="#157a3c" stroke-width="1.3" fill="none" stroke-linecap="round"/><circle cx="6" cy="14.5" r="1.3" fill="#d9ffe6"/><circle cx="26" cy="14.5" r="1.3" fill="#d9ffe6"/></svg>',
    star: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gStar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1a6"/><stop offset=".55" stop-color="#ffc93a"/><stop offset="1" stop-color="#f08a00"/></linearGradient></defs><path d="M16 2.6l4.1 8.5 9.3 1.3-6.8 6.5 1.7 9.3L16 23.7l-8.3 4.5 1.7-9.3-6.8-6.5 9.3-1.3z" fill="url(#gStar)" stroke="#a85a00" stroke-width="1.3" stroke-linejoin="round"/><path d="M16 6.2l2.4 5.1-2.4 1.2z" fill="#fffbe0" opacity=".8"/></svg>',
    trophy: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gTrophy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset="1" stop-color="#e8920a"/></linearGradient></defs><path d="M9 5h14v7a7 7 0 0 1-14 0z" fill="url(#gTrophy)" stroke="#8a4d00" stroke-width="1.3"/><path d="M9 7H5.5a3.5 3.5 0 0 0 4 5.6M23 7h3.5a3.5 3.5 0 0 1-4 5.6" fill="none" stroke="#f5b32a" stroke-width="1.8"/><rect x="14" y="18.5" width="4" height="5" fill="#d98a0c"/><rect x="10" y="23.5" width="12" height="4" rx="1.2" fill="#a8600a" stroke="#6e3c04" stroke-width="1"/><path d="M12 7.5v4" stroke="#fffbe0" stroke-width="1.6" stroke-linecap="round"/></svg>',
    sound: '<svg viewBox="0 0 32 32"><path d="M5 12h5l7-6v20l-7-6H5z" fill="#ffe2b8" stroke="#6b3d1c" stroke-width="1.2" stroke-linejoin="round"/><path d="M20.5 11a6.5 6.5 0 0 1 0 10M23.5 8a10.5 10.5 0 0 1 0 16" fill="none" stroke="#ffd25a" stroke-width="2" stroke-linecap="round"/></svg>',
    muted: '<svg viewBox="0 0 32 32"><path d="M5 12h5l7-6v20l-7-6H5z" fill="#b9a08c" stroke="#5a3a26" stroke-width="1.2" stroke-linejoin="round"/><path d="M21 12l7 8M28 12l-7 8" stroke="#ff6b85" stroke-width="2.4" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 32 32"><path d="M13.6 3h4.8l.7 3.3 2.4 1 2.9-1.7 3.4 3.4-1.7 2.9 1 2.4 3.3.7v4.8l-3.3.7-1 2.4 1.7 2.9-3.4 3.4-2.9-1.7-2.4 1-.7 3.3h-4.8l-.7-3.3-2.4-1-2.9 1.7-3.4-3.4 1.7-2.9-1-2.4-3.3-.7v-4.8l3.3-.7 1-2.4-1.7-2.9 3.4-3.4 2.9 1.7 2.4-1z" fill="#e8d3bd" stroke="#6b4a30" stroke-width="1.2" stroke-linejoin="round"/><circle cx="16" cy="16.4" r="4.3" fill="#5a3822" stroke="#6b4a30" stroke-width="1"/></svg>',
    lock: '<svg viewBox="0 0 32 32"><path d="M10 14v-3.5a6 6 0 0 1 12 0V14" fill="none" stroke="#f3d28a" stroke-width="3" stroke-linecap="round"/><rect x="6.5" y="13.5" width="19" height="14" rx="3" fill="#f2b632" stroke="#8a5600" stroke-width="1.3"/><rect x="6.5" y="13.5" width="19" height="4" rx="2" fill="#ffd86b" opacity=".7"/><circle cx="16" cy="20" r="2.2" fill="#5a3822"/><rect x="15" y="20.5" width="2" height="4" rx="1" fill="#5a3822"/></svg>',
    bolt: '<svg viewBox="0 0 32 32"><defs><linearGradient id="gBolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7b0"/><stop offset="1" stop-color="#ffb300"/></linearGradient></defs><path d="M18.5 2L6 18h8l-2 12 13.5-17h-8.2z" fill="url(#gBolt)" stroke="#9a5a00" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    calendar: '<svg viewBox="0 0 32 32"><rect x="4" y="6" width="24" height="22" rx="3.5" fill="#fff6e6" stroke="#8a5600" stroke-width="1.3"/><path d="M4 9.5A3.5 3.5 0 0 1 7.5 6h17A3.5 3.5 0 0 1 28 9.5V13H4z" fill="#e8453c"/><rect x="9" y="3" width="3" height="6" rx="1.5" fill="#c9a36a" stroke="#6e3c04" stroke-width=".8"/><rect x="20" y="3" width="3" height="6" rx="1.5" fill="#c9a36a" stroke="#6e3c04" stroke-width=".8"/><path d="M16 24.5l-4.3-4.1a2.7 2.7 0 0 1 3.8-3.8l.5.5.5-.5a2.7 2.7 0 0 1 3.8 3.8z" fill="#ff5a4d"/></svg>',
    branch: '<svg viewBox="0 0 32 32"><path d="M4 12l2.5-7h19L28 12z" fill="#e8453c" stroke="#7a1a14" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.5 5h4l-1 7H6.5zM17 5h4l1 7h-5z" fill="#fff4e0"/><path d="M4 12c0 2 4 2 4 0 0 2 4 2 4 0 0 2 4 2 4 0 0 2 4 2 4 0 0 2 4 2 4 0 0 2 4 2 4 0" fill="#fff4e0" stroke="#7a1a14" stroke-width="1"/><rect x="6" y="14" width="20" height="14" fill="#f6d9a8" stroke="#7a4a1a" stroke-width="1.2"/><rect x="13" y="18" width="6" height="10" fill="#8a4d1e"/><rect x="8" y="17" width="3.5" height="4" fill="#7fd3ff" stroke="#7a4a1a" stroke-width=".8"/><rect x="20.5" y="17" width="3.5" height="4" fill="#7fd3ff" stroke="#7a4a1a" stroke-width=".8"/></svg>',
    seat: '<svg viewBox="0 0 32 32"><rect x="9" y="4" width="14" height="12" rx="3" fill="#c0392b" stroke="#6e1a12" stroke-width="1.2"/><rect x="6" y="15" width="20" height="6" rx="2" fill="#e05545" stroke="#6e1a12" stroke-width="1.2"/><path d="M9 21v7M23 21v7" stroke="#6e4a2a" stroke-width="2.4" stroke-linecap="round"/><rect x="11" y="6.5" width="10" height="2" rx="1" fill="#ff8a7a" opacity=".7"/></svg>',
    flame: '<svg viewBox="0 0 32 32"><path d="M16 2c1 5 7 7.5 7 14a7 7 0 0 1-14 0c0-3 1.5-5 3-6.5 0 2.5 1 4 2.5 4.5C13.5 10 14 6 16 2z" fill="#ff7a1a" stroke="#a83a00" stroke-width="1.2" stroke-linejoin="round"/><path d="M16 14c.6 2.5 3 3.5 3 6.5a3 3 0 0 1-6 0c0-2.5 2-3.5 3-6.5z" fill="#ffe066"/></svg>',
    coin: '<svg viewBox="0 0 32 32"><defs><radialGradient id="gCoin" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6b8"/><stop offset=".6" stop-color="#ffc42e"/><stop offset="1" stop-color="#d98a00"/></radialGradient></defs><circle cx="16" cy="16" r="13" fill="url(#gCoin)" stroke="#9a5a00" stroke-width="1.6"/><circle cx="16" cy="16" r="9.5" fill="none" stroke="#fff1a0" stroke-width="1.4"/><path d="M16 9.5v13M13.2 12.3h4.2a2 2 0 0 1 0 4h-3a2 2 0 0 0 0 4h4.4" stroke="#9a5a00" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    chart: '<svg viewBox="0 0 32 32"><rect x="4" y="4" width="24" height="24" rx="3" fill="#fff6e6" stroke="#8a5600" stroke-width="1.2"/><rect x="8" y="17" width="4" height="7" rx="1" fill="#ff8a3d"/><rect x="14" y="12" width="4" height="12" rx="1" fill="#ffc42e"/><rect x="20" y="8" width="4" height="16" rx="1" fill="#3fbf6a"/></svg>',
    bulb: '<svg viewBox="0 0 32 32"><path d="M16 3a9 9 0 0 0-5.5 16.1c1 .8 1.5 1.8 1.5 3h8c0-1.2.5-2.2 1.5-3A9 9 0 0 0 16 3z" fill="#ffe066" stroke="#9a6a00" stroke-width="1.3"/><rect x="12" y="23" width="8" height="3" rx="1" fill="#b9a08c"/><rect x="13" y="26.5" width="6" height="2.5" rx="1" fill="#8a7560"/><path d="M13 9a4 4 0 0 1 3-2.5" stroke="#fffbe0" stroke-width="1.6" stroke-linecap="round"/></svg>',
    plate: '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="17" rx="13" ry="9" fill="#fff8ee" stroke="#b9a08c" stroke-width="1.3"/><ellipse cx="16" cy="17" rx="8" ry="5.2" fill="none" stroke="#e0cdb8" stroke-width="1.3"/></svg>',
    bell: '<svg viewBox="0 0 32 32"><path d="M6 24a10 10 0 0 1 20 0z" fill="#e8e8f0" stroke="#6a6a7a" stroke-width="1.3"/><rect x="4" y="24" width="24" height="3" rx="1.5" fill="#b8b8c8" stroke="#6a6a7a" stroke-width="1"/><circle cx="16" cy="12" r="2" fill="#f2b632" stroke="#8a5600" stroke-width="1"/><path d="M10 20a6 6 0 0 1 3-4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
    angry: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#ff6b5a" stroke="#8a1a10" stroke-width="1.4"/><path d="M8 11l6 2.5M24 11l-6 2.5" stroke="#5a1008" stroke-width="2" stroke-linecap="round"/><circle cx="11.5" cy="16" r="1.8" fill="#3a0a06"/><circle cx="20.5" cy="16" r="1.8" fill="#3a0a06"/><path d="M11 24q5-4 10 0" fill="none" stroke="#3a0a06" stroke-width="1.8" stroke-linecap="round"/></svg>',
    share: '<svg viewBox="0 0 32 32"><circle cx="8" cy="16" r="4" fill="#7fd3ff" stroke="#1c5a80" stroke-width="1.2"/><circle cx="24" cy="7" r="4" fill="#7fd3ff" stroke="#1c5a80" stroke-width="1.2"/><circle cx="24" cy="25" r="4" fill="#7fd3ff" stroke="#1c5a80" stroke-width="1.2"/><path d="M11.5 14l9-5.5M11.5 18l9 5.5" stroke="#cfeeff" stroke-width="2"/></svg>',
    target: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#fff6e6" stroke="#8a1a10" stroke-width="1.2"/><circle cx="16" cy="16" r="8.5" fill="#ff5a4d"/><circle cx="16" cy="16" r="4" fill="#fff6e6"/><circle cx="16" cy="16" r="1.6" fill="#8a1a10"/></svg>',
    medal: '<svg viewBox="0 0 32 32"><path d="M9 3h6l3 9-6 2zM23 3h-6l-1 6 5 3z" fill="#4a7fd6"/><circle cx="16" cy="20" r="9" fill="#ffc42e" stroke="#9a5a00" stroke-width="1.4"/><path d="M16 15l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill="#fff1a0"/></svg>',
    chef: '<svg viewBox="0 0 32 32"><path d="M8 14a5 5 0 0 1 2-9.5A6 6 0 0 1 22 4.5 5 5 0 0 1 24 14v3H8z" fill="#fff8ee" stroke="#8a7560" stroke-width="1.2"/><rect x="8" y="17" width="16" height="4" fill="#f0e2d0" stroke="#8a7560" stroke-width="1.2"/><path d="M7 21h18v7H7z" fill="#ffffff" stroke="#8a7560" stroke-width="1.2"/><circle cx="11.5" cy="24.5" r="1" fill="#8a7560"/><circle cx="20.5" cy="24.5" r="1" fill="#8a7560"/></svg>',
    fork: '<svg viewBox="0 0 32 32"><path d="M10 3v9a3 3 0 0 0 6 0V3M13 3v26" fill="none" stroke="#ffe2b8" stroke-width="2.2" stroke-linecap="round"/><path d="M23 3c-3 2-3 9 0 11v15" fill="none" stroke="#ffd25a" stroke-width="2.4" stroke-linecap="round"/></svg>',
    staff: '<svg viewBox="0 0 32 32"><circle cx="12" cy="10" r="5" fill="#f1c39a" stroke="#7a4a2a" stroke-width="1.2"/><circle cx="22" cy="12" r="4" fill="#d9a57a" stroke="#7a4a2a" stroke-width="1.2"/><path d="M3 29c0-6 4-10 9-10s9 4 9 10z" fill="#ffffff" stroke="#8a7560" stroke-width="1.2"/><path d="M20 29c0-5 2-8 5-8s5 3 5 8z" fill="#2f2f3a" stroke="#15151c" stroke-width="1.2"/><path d="M8 4.5a4 4 0 0 1 8 0V7H8z" fill="#fff8ee" stroke="#8a7560" stroke-width="1"/></svg>',
    cart: '<svg viewBox="0 0 32 32"><rect x="4" y="10" width="20" height="12" rx="2" fill="#ff8a3d" stroke="#7a3a10" stroke-width="1.2"/><path d="M24 14h4l2 4v4h-6z" fill="#ffd25a" stroke="#7a3a10" stroke-width="1.2"/><path d="M3 8h22" stroke="#e8453c" stroke-width="3" stroke-linecap="round"/><circle cx="10" cy="24" r="3" fill="#333" stroke="#111" stroke-width="1"/><circle cx="24" cy="24" r="3" fill="#333" stroke="#111" stroke-width="1"/></svg>',
    city: '<svg viewBox="0 0 32 32"><rect x="4" y="12" width="8" height="16" fill="#6a5acd" stroke="#2a2060" stroke-width="1"/><rect x="13" y="5" width="8" height="23" fill="#ff5aa8" stroke="#601840" stroke-width="1"/><rect x="22" y="15" width="6" height="13" fill="#4dd2ff" stroke="#104a60" stroke-width="1"/><path d="M6.5 15h3M6.5 19h3M15.5 9h3M15.5 13h3M15.5 17h3" stroke="#fff3a0" stroke-width="1.5"/></svg>',
    anchor: '<svg viewBox="0 0 32 32"><circle cx="16" cy="6" r="3" fill="none" stroke="#cfe0ee" stroke-width="2"/><path d="M16 9v19M10 14h12M5 19c1 6 6 9 11 9s10-3 11-9" fill="none" stroke="#cfe0ee" stroke-width="2.4" stroke-linecap="round"/></svg>',
    skyline: '<svg viewBox="0 0 32 32"><rect x="3" y="16" width="7" height="12" fill="#8fb8e8"/><rect x="11" y="8" width="9" height="20" fill="#c9def7"/><path d="M15.5 3v5" stroke="#c9def7" stroke-width="1.5"/><rect x="21" y="13" width="8" height="15" fill="#8fb8e8"/><path d="M2 29h28" stroke="#ffe2b8" stroke-width="1.5"/></svg>',
    sunset: '<svg viewBox="0 0 32 32"><circle cx="16" cy="17" r="8" fill="#ff9a3d"/><path d="M3 24h26" stroke="#ffd25a" stroke-width="2.5" stroke-linecap="round"/><path d="M6 28h20" stroke="#ff7a5a" stroke-width="2" stroke-linecap="round"/><path d="M16 4v3M6 8l2 2M26 8l-2 2" stroke="#ffd25a" stroke-width="1.8" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 32 32"><path d="M21 3a13 13 0 1 0 8 22A11 11 0 0 1 21 3z" fill="#ffe9a8" stroke="#9a7a20" stroke-width="1.2"/><path d="M8 6l.8 2 2 .8-2 .8L8 11.6l-.8-2-2-.8 2-.8z" fill="#fff6d0"/></svg>',
    sparkle: '<svg viewBox="0 0 32 32"><path d="M16 2l3 10 10 3-10 3-3 10-3-10-10-3 10-3z" fill="#ffe066" stroke="#9a6a00" stroke-width="1.1" stroke-linejoin="round"/><path d="M26 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#fff6d0"/></svg>',
    rocket: '<svg viewBox="0 0 32 32"><path d="M16 2c5 4 7 10 6 17h-12c-1-7 1-13 6-17z" fill="#f0f0f8" stroke="#5a5a70" stroke-width="1.2"/><circle cx="16" cy="12" r="2.6" fill="#4dd2ff" stroke="#1c5a80" stroke-width="1"/><path d="M10 15l-5 6 5-1M22 15l5 6-5-1" fill="#ff5a4d" stroke="#7a1a14" stroke-width="1"/><path d="M13 20c0 5 3 9 3 9s3-4 3-9z" fill="#ffb300"/></svg>'
  };
  function ico(name, cls) { return '<span class="ico ico-' + name + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + (ICONS[name] || '') + '</span>'; }
  function installStaticIcons() {
    const set = function (sel, name) { document.querySelectorAll(sel).forEach(function (el) { el.innerHTML = ICONS[name] || ''; }); };
    set('.res-cash .res-icon', 'cash'); set('.res-stars .res-icon', 'star');
    set('#btn-trophy', 'trophy'); set('#btn-mute', 'sound'); set('#btn-settings', 'gear');
    set('#vip-critic .vip-icon', 'vipimg');
    const vi = document.querySelector('#vip-critic .vip-icon'); if (vi) vi.innerHTML = '<img class="art" src="' + ART + 'vip-critic.png" alt="">';
    const sp = document.querySelectorAll('#btn-speed .boost-icon'); sp.forEach(function (e) { e.innerHTML = ICONS.bolt; });
    document.querySelectorAll('#btn-daily .boost-icon').forEach(function (e) { e.innerHTML = ICONS.calendar; });
    document.querySelectorAll('#btn-branch-quick .boost-icon').forEach(function (e) { e.innerHTML = ICONS.branch; });
    const tabs = ['fork', 'staff', 'branch'];
    document.querySelectorAll('#tabs .tab-icon').forEach(function (e, i) { e.innerHTML = ICONS[tabs[i]]; });
    document.querySelectorAll('.big-reward > span:first-child').forEach(function (e) { e.innerHTML = e.parentNode.classList.contains('stars') ? ICONS.star : ICONS.cash; });
    const cl = document.getElementById('counter-label'); if (cl) cl.innerHTML = 'ORDER UP! ' + ico('bell');
  }


  const FACES = ['😀', '🙂', '😋', '🧔', '👩', '👴', '👵', '🧑', '👱‍♀️', '👨‍🦱', '🧕', '👲'];
  const COMBO_WINDOW = 6.0;       // seconds between serves to keep the streak
  const FEVER_SECONDS = 12;
  const SPEED_BOOST_MS = 3 * 60 * 1000;
  const OFFLINE_CAP_S = 8 * 3600;

  /* ======================= State ======================= */

  function freshState() {
    const st = {};
    STATIONS.forEach(function (s, i) { st[s.id] = { unlocked: i === 0, level: i === 0 ? 1 : 0 }; });
    return {
      v: 1,
      cash: 10,
      stars: 0,
      branch: 0,
      branchEarned: 0,
      lifetimeEarned: 0,
      seats: 3,
      stations: st,
      staff: { chef: 0, runner: 0 },
      stats: { served: 0, lost: 0, fevers: 0, bestCombo: 0, branches: 0, upgrades: 0 },
      speedBoostUntil: 0,
      muted: false,
      shake: true,
      hintDone: false,
      lp: { orders: 0, fevers: 0, upgrades: 0, branches: 0 },
      lastSave: Date.now()
    };
  }

  let state = freshState();
  let social = null;

  function finite(n, d) { n = Number(n); return isFinite(n) ? n : (d || 0); }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      const base = freshState();
      state = Object.assign(base, s);
      state.stations = Object.assign(base.stations, s.stations || {});
      STATIONS.forEach(function (d) {
        const x = state.stations[d.id] || { unlocked: false, level: 0 };
        x.level = Math.max(0, Math.floor(finite(x.level)));
        x.unlocked = !!x.unlocked && x.level > 0;
        state.stations[d.id] = x;
      });
      state.stations.burger.unlocked = true;
      state.stations.burger.level = Math.max(1, state.stations.burger.level);
      state.staff = Object.assign({ chef: 0, runner: 0 }, s.staff || {});
      state.stats = Object.assign(base.stats, s.stats || {});
      state.lp = Object.assign(base.lp, s.lp || {});
      state.cash = Math.max(0, finite(state.cash));
      state.stars = Math.max(0, Math.floor(finite(state.stars)));
      state.branch = Math.max(0, Math.floor(finite(state.branch)));
      state.seats = Math.min(8, Math.max(3, Math.floor(finite(state.seats, 3))));
      return true;
    } catch (e) { state = freshState(); return false; }
  }

  function save() {
    state.lastSave = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  /* ======================= Economy ======================= */

  function starMult() { return 1 + 0.25 * state.stars; }
  function branchMult() { return 1 + 0.5 * state.branch; }
  function globalMult() { return starMult() * branchMult(); }

  function stationLevel(id) { return state.stations[id] ? state.stations[id].level : 0; }
  function isUnlocked(id) { return !!(state.stations[id] && state.stations[id].unlocked); }
  function unlockedStations() { return STATIONS.filter(function (s) { return isUnlocked(s.id); }); }

  function dishValue(id) {
    const d = STATION_BY_ID[id];
    const lvl = Math.max(1, stationLevel(id));
    return d.value * (1 + 0.18 * (lvl - 1)) * globalMult();
  }
  function slotsFor(id) { const lvl = stationLevel(id); return lvl <= 0 ? 0 : Math.min(3, 1 + Math.floor((lvl - 1) / 6)); }
  function cookTime(id) {
    const d = STATION_BY_ID[id];
    const lvl = Math.max(1, stationLevel(id));
    let t = d.cook / (1 + 0.07 * (lvl - 1));
    if (speedBoostActive()) t /= 2;
    if (game.fever > 0) t /= 3;
    return Math.max(0.25, t);
  }
  function stationUpgradeCost(id) {
    const d = STATION_BY_ID[id];
    if (!isUnlocked(id)) return d.unlock;
    return Math.ceil(d.baseCost * Math.pow(d.growth, stationLevel(id) - 1));
  }
  function staffCost(id) {
    const d = STAFF.filter(function (s) { return s.id === id; })[0];
    return Math.ceil(d.baseCost * Math.pow(d.growth, state.staff[id]));
  }
  function chefInterval() { return Math.max(0.6, 3.2 - 0.12 * state.staff.chef); }
  function runnerInterval() { return Math.max(0.4, 2.6 - 0.1 * state.staff.runner); }

  function speedBoostActive() { return state.speedBoostUntil > Date.now(); }

  function branchThreshold() { return Math.ceil(6000 * Math.pow(7, state.branch)); }
  function pendingStars() {
    const ratio = state.branchEarned / branchThreshold();
    if (ratio < 1) return 0;
    return Math.max(1, Math.floor(Math.sqrt(ratio) * (1 + 0.25 * state.branch)));
  }
  function canBranch() { return state.branchEarned >= branchThreshold(); }

  // Estimated automated cash per second (used for offline earnings, VIP drops, HUD rate)
  function autoRate() {
    const un = unlockedStations();
    if (!un.length) return 0;
    let perDish = 0, cookSum = 0;
    un.forEach(function (s) { perDish += dishValue(s.id); cookSum += cookTime(s.id); });
    perDish /= un.length; cookSum /= un.length;
    let dishesPerSec;
    if (state.staff.chef > 0 || state.staff.runner > 0) {
      const chefRate = state.staff.chef > 0 ? 1 / chefInterval() : 0;
      const runnerRate = state.staff.runner > 0 ? 1 / runnerInterval() : 0;
      // limited by the slower of cooking/serving, plus the player's own hands
      dishesPerSec = Math.min(Math.max(chefRate, 0.25), Math.max(runnerRate, 0.25)) + 0.1;
      dishesPerSec = Math.min(dishesPerSec, state.seats / 3);
    } else {
      dishesPerSec = 0.08; // idle prep: tiny trickle without staff
    }
    return perDish * dishesPerSec * 1.3;
  }

  /* ======================= Formatting ======================= */

  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmt(n) {
    n = finite(n);
    if (n < 0) return '-' + fmt(-n);
    if (n < 1000) return n < 10 && n % 1 !== 0 ? n.toFixed(1) : String(Math.floor(n));
    let i = 0;
    while (n >= 1000 && i < SUFFIX.length - 1) { n /= 1000; i++; }
    return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : String(Math.floor(n))) + SUFFIX[i];
  }
  function money(n) { return '$' + fmt(n); }
  function fmtTime(s) {
    s = Math.max(0, Math.floor(s));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    if (h) return h + 'h ' + m + 'm';
    if (m) return m + 'm ' + ss + 's';
    return ss + 's';
  }

  /* ======================= Runtime game model ======================= */

  const game = {
    seats: [],          // [{ cust: null | {...} }]
    cooks: {},          // stationId -> [{ state: 'idle'|'cooking'|'ready', t, dur }]
    combo: 0,
    comboTimer: 0,
    feverMeter: 0,
    fever: 0,
    arriveTimer: 0.4,
    chefTimer: 0,
    runnerTimer: 0,
    earnWindow: [],     // recent earnings for rate display
    rate: 0,
    paused: false,
    vipTimer: 35,
    vipShown: 0
  };

  function resetRuntime() {
    game.seats = [];
    for (let i = 0; i < 8; i++) game.seats.push({ cust: null });
    game.cooks = {};
    STATIONS.forEach(function (s) { game.cooks[s.id] = []; });
    game.combo = 0; game.comboTimer = 0; game.feverMeter = 0; game.fever = 0;
    game.arriveTimer = 0.3; game.chefTimer = 0; game.runnerTimer = 0;
    syncSlots();
  }

  function syncSlots() {
    STATIONS.forEach(function (s) {
      const arr = game.cooks[s.id];
      const n = isUnlocked(s.id) ? slotsFor(s.id) : 0;
      while (arr.length < n) arr.push({ state: 'idle', t: 0, dur: 1 });
      while (arr.length > n) {
        // remove an idle slot first if possible
        let idx = arr.findIndex(function (x) { return x.state === 'idle'; });
        if (idx < 0) idx = arr.length - 1;
        arr.splice(idx, 1);
      }
    });
  }

  function comboMult() {
    if (game.combo >= 12) return 5;
    if (game.combo >= 7) return 3;
    if (game.combo >= 3) return 2;
    return 1;
  }

  /* ======================= Customers ======================= */

  function activeSeatCount() { return state.seats; }

  function spawnCustomer() {
    const free = [];
    for (let i = 0; i < activeSeatCount(); i++) if (!game.seats[i].cust) free.push(i);
    if (!free.length) return;
    const un = unlockedStations();
    // weight toward newer stations slightly so new dishes get ordered
    const idx = Math.floor(Math.pow(Math.random(), 0.8) * un.length);
    const dish = un[Math.min(un.length - 1, idx)].id;
    const seat = free[Math.floor(Math.random() * free.length)];
    const patience = 26 + Math.min(14, un.length * 2);
    game.seats[seat].cust = {
      dish: dish,
      face: FACES[Math.floor(Math.random() * FACES.length)],
      patience: patience, max: patience,
      born: performance.now()
    };
    Audio.play('arrive');
    renderDining();
  }

  function arriveInterval() {
    const occupied = game.seats.filter(function (s, i) { return i < activeSeatCount() && s.cust; }).length;
    const base = 3.2 - Math.min(1.4, unlockedStations().length * 0.2);
    return Math.max(1.0, base) * (occupied >= activeSeatCount() ? 1.5 : 1);
  }

  function customerLeaves(i, angry) {
    const seat = game.seats[i];
    if (!seat.cust) return;
    if (angry) {
      state.stats.lost++;
      game.combo = 0; game.comboTimer = 0;
      Audio.play('angry');
      const el = seatEl(i);
      if (el) floater(el, ico('angry') + ' left!', 'bad', 'fx-layer', true);
    }
    const el = seatEl(i);
    const custEl = el && el.querySelector('.customer');
    seat.cust = null;
    if (custEl) { custEl.classList.add('leaving'); setTimeout(renderDining, 420); }
    else renderDining();
  }

  /* ======================= Cooking & serving ======================= */

  function startCook(id, slotIdx) {
    const arr = game.cooks[id];
    let slot = slotIdx != null ? arr[slotIdx] : arr.find(function (x) { return x.state === 'idle'; });
    if (!slot || slot.state !== 'idle') return false;
    slot.state = 'cooking';
    slot.dur = cookTime(id);
    slot.t = slot.dur;
    Audio.play(STATION_BY_ID[id].sfx);
    return true;
  }

  function findReady(id) {
    const arr = game.cooks[id] || [];
    return arr.find(function (x) { return x.state === 'ready'; }) || null;
  }

  function findCustomerFor(id) {
    let best = -1, bestP = Infinity;
    for (let i = 0; i < activeSeatCount(); i++) {
      const c = game.seats[i].cust;
      if (c && c.dish === id && c.patience < bestP) { bestP = c.patience; best = i; }
    }
    return best;
  }

  function onStationTap(id) {
    if (!isUnlocked(id)) {
      showTab('stations');
      const cost = stationUpgradeCost(id);
      if (state.cash >= cost) buyStation(id);
      else { Audio.play('error'); toast('lock', STATION_BY_ID[id].name + ' locked', 'Unlock for ' + money(cost)); }
      return;
    }
    hideHint();
    const ready = findReady(id);
    if (ready) {
      const ci = findCustomerFor(id);
      if (ci >= 0) { serve(id, ready, ci); return; }
    }
    if (startCook(id)) { renderStations(); return; }
    if (ready) { Audio.play('error'); toast('plate', 'No one ordered ' + STATION_BY_ID[id].name.replace(/ (Grill|Fryer|Bar|Pot|Press|Counter)$/, '') + ' yet', 'Dish stays warm on the counter'); }
    else Audio.play('click');
  }

  function onSeatTap(i) {
    const c = game.seats[i] && game.seats[i].cust;
    if (!c) return;
    hideHint();
    const ready = findReady(c.dish);
    if (ready) { serve(c.dish, ready, i); return; }
    // otherwise start cooking that dish if a slot is free
    if (startCook(c.dish)) { renderStations(); pulseStation(c.dish); }
    else { Audio.play('click'); pulseStation(c.dish); }
  }

  function serve(id, slot, seatIdx, auto) {
    const c = game.seats[seatIdx].cust;
    if (!c) return;
    slot.state = 'idle';
    const speed = (performance.now() - c.born) / 1000;
    game.combo++;
    game.comboTimer = COMBO_WINDOW;
    state.stats.bestCombo = Math.max(state.stats.bestCombo, game.combo);
    const cm = comboMult();
    const tip = c.patience / c.max;                 // 0..1 patience left
    const tipMult = 1 + 0.5 * tip + (speed < 6 ? 0.25 : 0); // quick service bonus
    let pay = dishValue(id) * cm * tipMult;
    if (game.fever > 0) pay *= 2;
    pay = Math.max(1, pay);
    addCash(pay);
    state.stats.served++;

    // fever meter
    if (game.fever <= 0) {
      game.feverMeter += 7 + Math.min(8, game.combo) + (speed < 6 ? 4 : 0);
      if (game.feverMeter >= 100) startFever();
    }

    Audio.play('serve', game.combo);
    if (cm > 1 && game.combo % 2 === 1) Audio.play('combo', game.combo);
    if (navigator.vibrate && !auto) { try { navigator.vibrate(12); } catch (e) {} }

    flyDish(id, seatIdx);
    const el = seatEl(seatIdx);
    if (el) {
      floater(el, '+' + money(pay) + (cm > 1 ? ' x' + cm : ''), game.fever > 0 ? 'fever' : cm > 1 ? 'combo' : '', 'fx-layer');
      burst(el, STATION_BY_ID[id].color, game.fever > 0 ? 10 : 5, 'fx-layer');
      vfxCoinFountain(el, 'fx-layer', cm > 1 || game.fever > 0 ? 10 : 6);
      vfxSparkle(el, 'fx-layer');
      el.classList.add('served-pop');
      setTimeout(function () { el.classList.remove('served-pop'); }, 400);
    }
    awardOrderLP(cm);
    const seat = game.seats[seatIdx];
    seat.cust = null;
    const custEl = el && el.querySelector('.customer');
    if (custEl) { custEl.classList.add('leaving'); setTimeout(renderDining, 380); } else renderDining();
    game.arriveTimer = Math.min(game.arriveTimer, 0.9);
    renderStations();
    renderHud();
  }

  function startFever() {
    game.feverMeter = 100;
    game.fever = FEVER_SECONDS;
    state.stats.fevers++;
    Audio.play('fever');
    flash();
    toast('flame', 'FEVER RUSH!', 'Instant cooking & double tips for ' + FEVER_SECONDS + 's');
    if (state.lp.fevers < 400) { state.lp.fevers++; awardLP(12, 'Fever Rush'); }
    if (navigator.vibrate) { try { navigator.vibrate([20, 30, 40]); } catch (e) {} }
  }

  function addCash(n) {
    n = finite(n);
    if (n <= 0) return;
    state.cash += n;
    state.branchEarned += n;
    state.lifetimeEarned += n;
    game.earnWindow.push({ t: performance.now(), n: n });
  }

  /* ======================= Staff automation ======================= */

  function chefTick() {
    // cook what customers are waiting for, prioritising the least patient
    const waiting = [];
    for (let i = 0; i < activeSeatCount(); i++) { const c = game.seats[i].cust; if (c) waiting.push(c); }
    waiting.sort(function (a, b) { return a.patience - b.patience; });
    for (let k = 0; k < waiting.length; k++) {
      const id = waiting[k].dish;
      const demand = waiting.filter(function (c) { return c.dish === id; }).length;
      const supply = (game.cooks[id] || []).filter(function (x) { return x.state !== 'idle'; }).length;
      if (supply < demand && startCook(id)) return true;
    }
    return false;
  }

  function runnerTick() {
    for (let i = 0; i < activeSeatCount(); i++) {
      const c = game.seats[i].cust;
      if (!c) continue;
      const ready = findReady(c.dish);
      if (ready) { serve(c.dish, ready, i, true); return true; }
    }
    return false;
  }

  /* ======================= Main loop ======================= */

  let lastT = performance.now();
  function loop(now) {
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (dt > 0.25) dt = 0.25;
    const adShowing = Ads && Ads.isAdInProgress && Ads.isAdInProgress();
    if (!document.hidden && !adShowing && !rush.active) update(dt);
    if (rush.active) updateRush(dt);
    vfxTick(dt);
    requestAnimationFrame(loop);
  }

  function update(dt) {
    // arrivals
    game.arriveTimer -= dt;
    if (game.arriveTimer <= 0) { spawnCustomer(); game.arriveTimer = arriveInterval(); }

    // patience
    for (let i = 0; i < activeSeatCount(); i++) {
      const c = game.seats[i].cust;
      if (!c) continue;
      c.patience -= dt * (game.fever > 0 ? 0.5 : 1);
      if (c.patience <= 0) customerLeaves(i, true);
    }

    // cooking
    STATIONS.forEach(function (s) {
      (game.cooks[s.id] || []).forEach(function (slot) {
        if (slot.state !== 'cooking') return;
        slot.t -= dt;
        if (slot.t <= 0) { slot.state = 'ready'; slot.t = 0; Audio.play('ready'); }
      });
    });

    // combo decay
    if (game.combo > 0) {
      game.comboTimer -= dt;
      if (game.comboTimer <= 0) { game.combo = 0; }
    }

    // fever
    if (game.fever > 0) {
      game.fever -= dt;
      if (game.fever <= 0) { game.fever = 0; game.feverMeter = 0; }
    } else if (game.feverMeter > 0) {
      game.feverMeter = Math.max(0, game.feverMeter - dt * 1.2);
    }

    // staff
    if (state.staff.chef > 0) {
      game.chefTimer -= dt;
      if (game.chefTimer <= 0) { chefTick(); game.chefTimer = chefInterval() / Math.max(1, Math.ceil(state.staff.chef / 4)); }
    }
    if (state.staff.runner > 0) {
      game.runnerTimer -= dt;
      if (game.runnerTimer <= 0) { runnerTick(); game.runnerTimer = runnerInterval() / Math.max(1, Math.ceil(state.staff.runner / 4)); }
    }

    // VIP critic
    updateVip(dt);

    // earnings rate (last 60s)
    const cutoff = performance.now() - 60000;
    while (game.earnWindow.length && game.earnWindow[0].t < cutoff) game.earnWindow.shift();

    renderLive();
  }

  /* ======================= VIP critic ======================= */

  function updateVip(dt) {
    const btn = $('vip-critic');
    if (game.vipShown > 0) {
      game.vipShown -= dt;
      if (game.vipShown <= 0) btn.classList.add('hidden');
      return;
    }
    game.vipTimer -= dt;
    if (game.vipTimer <= 0 && state.stats.served >= 5) {
      btn.classList.remove('hidden');
      game.vipShown = 18;
      game.vipTimer = 70 + Math.random() * 30;
    }
  }

  function vipAmount() {
    return Math.max(autoRate() * 480, recentPerMinute() * 8, dishValue('burger') * 40, 50);
  }
  function recentPerMinute() {
    let sum = 0;
    game.earnWindow.forEach(function (e) { sum += e.n; });
    return sum;
  }

  async function claimVip() {
    if (!Ads || !Ads.showRewarded) return;
    $('vip-critic').classList.add('hidden');
    game.vipShown = 0;
    const res = await Ads.showRewarded('vip_critic_cash_drop');
    if (res && res.rewarded) {
      const amt = vipAmount();
      addCash(amt);
      Audio.play('cash');
      toast('vip', 'VIP Critic loved it! +' + money(amt), 'Cash drop worth ~8 min of earnings');
      renderAll(); save();
    }
  }

  /* ======================= Rendering ======================= */

  const diningEl = $('dining');
  const stationsEl = $('stations');

  function seatEl(i) { return diningEl.querySelector('.seat[data-seat="' + i + '"]'); }
  function stationEl(id) { return stationsEl.querySelector('.station[data-station="' + id + '"]'); }

  function gridFor(container, count, maxCols) {
    const w = container.clientWidth || 360, h = container.clientHeight || 160;
    let best = { cols: 1, score: -1 };
    for (let cols = 1; cols <= Math.min(count, maxCols); cols++) {
      const rows = Math.ceil(count / cols);
      const cw = w / cols, ch = h / rows;
      const score = Math.min(cw, ch * 1.15);
      if (score > best.score) best = { cols: cols, score: score };
    }
    container.style.gridTemplateColumns = 'repeat(' + best.cols + ', minmax(0, 1fr))';
    container.style.gridTemplateRows = 'repeat(' + Math.ceil(count / best.cols) + ', minmax(0, 1fr))';
  }

  function buildDining() {
    let html = '';
    for (let i = 0; i < 8; i++) html += '<div class="seat" data-seat="' + i + '"></div>';
    diningEl.innerHTML = html;
  }
  function buildStations() {
    stationsEl.innerHTML = STATIONS.map(function (s) {
      return '<button class="station" data-station="' + s.id + '" style="--sc:' + s.color + '" aria-label="' + s.name + '"></button>';
    }).join('');
  }

  function renderDining() {
    gridFor(diningEl, 8, 8);
    for (let i = 0; i < 8; i++) {
      const el = seatEl(i);
      if (!el) continue;
      if (i >= activeSeatCount()) {
        el.className = 'seat locked';
        el.innerHTML = '<span class="seat-lock">' + ico('lock') + '</span><div class="table-top"></div>';
        continue;
      }
      const c = game.seats[i].cust;
      if (!c) {
        el.className = 'seat';
        el.innerHTML = '<div class="table-top"></div>';
        continue;
      }
      const d = STATION_BY_ID[c.dish];
      const ready = !!findReady(c.dish);
      el.className = 'seat' + (ready ? ' match' : '');
      el.innerHTML =
        '<div class="customer' + (c.patience / c.max < 0.25 ? ' angry' : '') + '">' +
        '<div class="order-bubble" style="--bc:' + d.color + '"><span class="ob-dish">' + dishImg(c.dish) + '</span><i class="badge-dot"></i></div>' +
        '<div class="cust-face"><img class="art cust-art" src="' + portraitSrc(c.face) + '" alt="" draggable="false"></div>' +
        '</div><div class="patience"><i></i></div><div class="table-top"></div>';
    }
    updatePatience();
  }

  function updatePatience() {
    for (let i = 0; i < activeSeatCount(); i++) {
      const c = game.seats[i].cust;
      if (!c) continue;
      const el = seatEl(i);
      const p = el && el.querySelector('.patience');
      if (!p) continue;
      const f = Math.max(0, c.patience / c.max);
      p.firstChild.style.width = (f * 100).toFixed(1) + '%';
      p.className = 'patience' + (f < 0.25 ? ' low' : f < 0.55 ? ' mid' : '');
      const ready = !!findReady(c.dish);
      if (ready !== el.classList.contains('match')) el.classList.toggle('match', ready);
    }
  }

  const RING = '<svg viewBox="0 0 24 24"><circle class="ring-bg" cx="12" cy="12" r="10"></circle><circle class="ring-fg" cx="12" cy="12" r="10" stroke-dasharray="62.8" stroke-dashoffset="62.8"></circle></svg>';

  function renderStations() {
    gridFor(stationsEl, STATIONS.length, 7);
    STATIONS.forEach(function (s) {
      const el = stationEl(s.id);
      if (!el) return;
      if (!isUnlocked(s.id)) {
        el.className = 'station locked';
        el.innerHTML = '<span class="st-icon">' + stationImg(s.id) + '</span><span class="st-name">' + s.name + '</span><span class="st-lock">' + ico('lock') + money(s.unlock) + '</span>';
        return;
      }
      const slots = game.cooks[s.id] || [];
      const anyReady = slots.some(function (x) { return x.state === 'ready'; });
      const anyCooking = slots.some(function (x) { return x.state === 'cooking'; });
      el.className = 'station' + (anyReady ? ' has-ready' : '') + (anyCooking ? ' cooking-now' : '');
      el.innerHTML = '<span class="st-lvl">Lv ' + stationLevel(s.id) + '</span>' +
        '<span class="st-glow"></span><span class="st-icon">' + stationImg(s.id) + '</span><span class="st-name">' + s.name + '</span>' +
        '<span class="slots">' + slots.map(function (x, k) {
          return '<span class="slot ' + x.state + '" data-slot="' + k + '">' + (x.state === 'cooking' ? RING : x.state === 'ready' ? dishImg(s.id) : '') + '</span>';
        }).join('') + '</span>';
    });
    updateRings();
  }

  function updateRings(root) {
    (root || stationsEl).querySelectorAll('.slot.cooking').forEach(function (slotEl) {
      const stEl = slotEl.closest('.station');
      const id = stEl.getAttribute('data-station');
      const k = +slotEl.getAttribute('data-slot');
      const slot = root ? rush.cooks[id][k] : game.cooks[id][k];
      if (!slot) return;
      const fg = slotEl.querySelector('.ring-fg');
      const prog = 1 - Math.max(0, slot.t) / slot.dur;
      if (fg) fg.style.strokeDashoffset = (62.8 * (1 - prog)).toFixed(2);
    });
  }

  function pulseStation(id) {
    const el = stationEl(id);
    if (!el) return;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }

  function renderHud() {
    $('res-cash').textContent = money(state.cash);
    $('res-stars').textContent = String(state.stars);
    $('res-mult').textContent = 'x' + globalMult().toFixed(2);
    const b = branchInfo(state.branch);
    $('venue-name').innerHTML = ico(b.icon || 'rocket') + '<span>' + b.name + '</span>';
    $('venue-sub').textContent = 'Orders served: ' + fmt(state.stats.served) + ' · ' + state.seats + ' seats';
    $('btn-mute').innerHTML = ico(state.muted ? 'muted' : 'sound');
  }

  let liveTick = 0;
  function renderLive() {
    updatePatience();
    updateRings();
    // steam puffs on cooking stations
    liveTick++;
    if (liveTick % 20 === 0) {
      stationsEl.querySelectorAll('.station.cooking-now').forEach(function (el) {
        const s = document.createElement('i');
        s.className = 'steam';
        s.style.left = (30 + Math.random() * 40) + '%';
        el.appendChild(s);
        setTimeout(function () { s.remove(); }, 1200);
      });
    }
    // combo & fever
    const cm = comboMult();
    $('combo-text').textContent = 'COMBO x' + cm + (game.combo ? ' · ' + game.combo : '');
    $('combo-fill').style.width = game.combo ? Math.max(0, game.comboTimer / COMBO_WINDOW * 100).toFixed(1) + '%' : '0%';
    const fb = $('fever-box');
    if (game.fever > 0) {
      fb.classList.add('active');
      $('fever-text').textContent = 'FEVER ' + Math.ceil(game.fever) + 's';
      $('fever-fill').style.width = (game.fever / FEVER_SECONDS * 100).toFixed(1) + '%';
    } else {
      fb.classList.remove('active');
      $('fever-text').textContent = 'FEVER ' + Math.floor(game.feverMeter) + '%';
      $('fever-fill').style.width = game.feverMeter.toFixed(1) + '%';
    }
    $('kitchen').classList.toggle('fever-on', game.fever > 0);

    if (liveTick % 10 === 0) {
      const perMin = recentPerMinute();
      $('res-rate').textContent = money(perMin > 0 ? perMin : autoRate() * 60) + '/min';
      $('res-cash').textContent = money(state.cash);
      renderBoostStrip();
      updateBadges();
    }
    if (liveTick % 30 === 0) { renderStationsIfChanged(); renderPanels(); }
  }

  let lastStationSig = '';
  function renderStationsIfChanged() {
    const sig = STATIONS.map(function (s) { return (isUnlocked(s.id) ? 1 : 0) + ':' + (game.cooks[s.id] || []).map(function (x) { return x.state[0]; }).join(''); }).join('|') + '|' + state.seats;
    if (sig !== lastStationSig) { lastStationSig = sig; renderStations(); renderDining(); }
  }

  function renderBoostStrip() {
    const sb = $('btn-speed');
    if (speedBoostActive()) {
      sb.classList.add('active-boost');
      $('speed-title').textContent = '2x Speed ON';
      $('speed-sub').textContent = fmtTime((state.speedBoostUntil - Date.now()) / 1000) + ' left';
    } else {
      sb.classList.remove('active-boost');
      $('speed-title').textContent = '2x Chef Speed';
      $('speed-sub').innerHTML = '<span class="ad-tag">Ad</span> 3 min';
    }
    const bq = $('btn-branch-quick');
    const ps = pendingStars();
    bq.classList.toggle('ready', ps > 0);
    $('branch-quick-sub').textContent = ps > 0 ? '+' + ps + ' stars ready!' : Math.min(100, Math.floor(state.branchEarned / branchThreshold() * 100)) + '% to branch';
    if (social) {
      try {
        const st = social.dailyStatus();
        $('daily-sub').textContent = st.canPlayFree ? 'Free attempt ready' : st.best > 0 ? 'Best today: ' + fmt(st.best) : '60s kitchen sprint';
      } catch (e) { /* ignore */ }
    }
  }

  /* ---------- Panels ---------- */

  function buyBtn(cost, label, canAfford, maxed) {
    if (maxed) return '<button class="buy-btn maxed">MAX</button>';
    return '<button class="buy-btn' + (canAfford ? '' : ' cant') + '"><small>' + label + '</small>' + money(cost) + '</button>';
  }

  function renderStationPanel() {
    const list = $('station-list');
    list.innerHTML = STATIONS.map(function (s) {
      const un = isUnlocked(s.id);
      const cost = stationUpgradeCost(s.id);
      const afford = state.cash >= cost;
      const lvl = stationLevel(s.id);
      const detail = un
        ? '<small><span class="lvl">Lv ' + lvl + '</span> · ' + money(dishValue(s.id)) + '/dish · ' + cookTime(s.id).toFixed(1) + 's · ' + slotsFor(s.id) + ' slot' + (slotsFor(s.id) > 1 ? 's' : '') + '</small>'
        : '<small>Locked · ' + money(s.value) + ' base dish value</small>';
      return '<div class="card' + (afford ? ' affordable' : '') + (un ? '' : ' locked-card') + '" data-buy-station="' + s.id + '">' +
        '<div class="card-icon art-card" style="--sc:' + s.color + '">' + stationImg(s.id) + (un ? '' : '<span class="card-lock">' + ico('lock') + '</span>') + '</div>' +
        '<div class="card-body"><b>' + s.name + '</b>' + detail + '</div>' +
        buyBtn(cost, un ? 'Upgrade' : 'Unlock', afford) + '</div>';
    }).join('');
  }

  function renderStaffPanel() {
    $('staff-list').innerHTML = STAFF.map(function (s) {
      const n = state.staff[s.id];
      const cost = staffCost(s.id);
      const afford = state.cash >= cost;
      const maxed = n >= s.max;
      const speed = s.id === 'chef' ? (n ? 'cooks every ' + chefInterval().toFixed(1) + 's' : 'not hired') : (n ? 'serves every ' + runnerInterval().toFixed(1) + 's' : 'not hired');
      return '<div class="card' + (afford && !maxed ? ' affordable' : '') + '" data-buy-staff="' + s.id + '">' +
        '<div class="card-icon staff-icon"><img class="art" src="' + ART + (s.id === 'chef' ? 'cust-cheffan' : 'cust-exec') + '.png" alt="" draggable="false"></div>' +
        '<div class="card-body"><b>' + s.name + ' <span class="lvl">x' + n + '</span></b><small>' + s.desc + '</small><small>' + speed + '</small></div>' +
        buyBtn(cost, n ? 'Hire' : 'Hire', afford, maxed) + '</div>';
    }).join('') +
      '<div class="card full-row"><div class="card-icon">' + ico('bulb') + '</div><div class="card-body"><b>Automation tip</b><small>Sous-chefs cook what customers want; runners deliver ready dishes. Staff also earn while you are away.</small></div></div>';
  }

  function renderExpandPanel() {
    const nextSeat = state.seats + 1;
    let html = '';
    if (nextSeat <= 8) {
      const cost = SEAT_COSTS[nextSeat];
      const afford = state.cash >= cost;
      html += '<div class="card' + (afford ? ' affordable' : '') + '" data-buy-seat="1"><div class="card-icon">' + ico('seat') + '</div>' +
        '<div class="card-body"><b>Dining Seat #' + nextSeat + '</b><small>' + state.seats + ' seats now · more customers at once</small></div>' +
        buyBtn(cost, 'Add seat', afford) + '</div>';
    } else {
      html += '<div class="card"><div class="card-icon">' + ico('seat') + '</div><div class="card-body"><b>Dining Room Full</b><small>8 seats · max for this branch</small></div><button class="buy-btn maxed">MAX</button></div>';
    }
    const thr = branchThreshold();
    const prog = Math.min(100, state.branchEarned / thr * 100);
    const ps = pendingStars();
    const next = branchInfo(state.branch + 1);
    html += '<div class="card branch-card"><div class="branch-row"><div class="card-icon">' + ico(next.icon || 'rocket') + '</div>' +
      '<div class="card-body"><b>Open ' + next.name + '</b><small>Branch earnings ' + money(state.branchEarned) + ' / ' + money(thr) + '</small>' +
      '<small>Michelin Stars: ' + state.stars + ' (x' + starMult().toFixed(2) + ') · each star = +25% forever</small></div></div>' +
      '<div class="progress-line"><i style="width:' + prog.toFixed(1) + '%"></i></div>' +
      '<div class="branch-actions"><button class="buy-btn' + (ps > 0 ? '' : ' cant') + '" data-branch="1">' + (ps > 0 ? 'Open · +' + ps + ' stars' : 'Need ' + money(thr - state.branchEarned) + ' more') + '</button></div>' +
      '<small style="color:var(--muted);font-size:10px">Opening a branch resets cash, stations, staff and seats. You keep Michelin Stars and branch bonuses.</small></div>';
    html += '<div class="card full-row"><div class="card-icon">' + ico('chart') + '</div><div class="card-body"><b>Chef Stats</b><small>Served ' + fmt(state.stats.served) + ' · Walk-outs ' + fmt(state.stats.lost) + ' · Best combo ' + state.stats.bestCombo + ' · Fever Rushes ' + state.stats.fevers + '</small><small>Lifetime earnings ' + money(state.lifetimeEarned) + ' · Branches opened ' + state.stats.branches + '</small></div></div>';
    $('expand-list').innerHTML = html;
  }

  let currentTab = 'stations';
  function renderPanels() {
    if (currentTab === 'stations') renderStationPanel();
    else if (currentTab === 'staff') renderStaffPanel();
    else renderExpandPanel();
  }

  function updateBadges() {
    const stAfford = STATIONS.some(function (s) { return state.cash >= stationUpgradeCost(s.id); });
    const staffAfford = STAFF.some(function (s) { return state.staff[s.id] < s.max && state.cash >= staffCost(s.id); });
    const seatAfford = state.seats < 8 && state.cash >= SEAT_COSTS[state.seats + 1];
    $('badge-stations').classList.toggle('hidden', !stAfford || currentTab === 'stations');
    $('badge-staff').classList.toggle('hidden', !staffAfford || currentTab === 'staff');
    $('badge-expand').classList.toggle('hidden', !(seatAfford || canBranch()) || currentTab === 'expand');
  }

  function showTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === tab); });
    document.querySelectorAll('.tab-panel').forEach(function (p) { p.classList.toggle('hidden', p.getAttribute('data-tab') !== tab); });
    renderPanels();
    updateBadges();
  }

  function renderAll() {
    syncSlots();
    renderHud();
    renderDining();
    renderStations();
    renderPanels();
    renderBoostStrip();
    updateBadges();
  }


  /* ======================= Canvas VFX (v2 art) ======================= */
  const VFX = { layers: {}, parts: [], running: false, last: 0, emberTick: 0 };
  function vfxCanvas(layerId, canvasId) {
    const layer = $(layerId);
    if (!layer) return null;
    let c = $(canvasId);
    if (!c) { c = document.createElement('canvas'); c.id = canvasId; layer.insertBefore(c, layer.firstChild); }
    return c;
  }
  function vfxResize() {
    Object.keys(VFX.layers).forEach(function (id) {
      const c = VFX.layers[id];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.parentNode.clientWidth, h = c.parentNode.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      c._dpr = dpr;
    });
  }
  function vfxPoint(el, canvas) {
    const a = el.getBoundingClientRect(), b = canvas.getBoundingClientRect();
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width, h: a.height, top: a.top - b.top };
  }
  function vfxSpawn(layerId, p) { p.layer = layerId; VFX.parts.push(p); if (VFX.parts.length > 260) VFX.parts.shift(); vfxStart(); }
  function vfxSteam(stationEl, layerId) {
    const c = VFX.layers[layerId]; if (!c || !stationEl) return;
    const p = vfxPoint(stationEl, c);
    vfxSpawn(layerId, { kind: 'steam', x: p.x + (Math.random() - .5) * p.w * .35, y: p.top + p.h * .3, vx: (Math.random() - .5) * 8, vy: -16 - Math.random() * 10, life: 0, max: 1.6 + Math.random() * .6, r: 4 + Math.random() * 3, ph: Math.random() * 6.28, amp: 3 + Math.random() * 4 });
  }
  function vfxEmbers(stationEl, layerId) {
    const c = VFX.layers[layerId]; if (!c || !stationEl) return;
    const p = vfxPoint(stationEl, c);
    const n = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - .5) * 1.6, sp = 40 + Math.random() * 60;
      vfxSpawn(layerId, { kind: 'ember', x: p.x + (Math.random() - .5) * p.w * .45, y: p.top + p.h * .42, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: .45 + Math.random() * .35, r: 1.2 + Math.random() * 1.4, hue: 25 + Math.random() * 25 });
    }
  }
  function vfxCoinFountain(el, layerId, n) {
    const c = VFX.layers[layerId]; if (!c || !el) return;
    const p = vfxPoint(el, c);
    for (let i = 0; i < (n || 8); i++) {
      const ang = -Math.PI / 2 + (Math.random() - .5) * 1.5, sp = 90 + Math.random() * 110;
      vfxSpawn(layerId, { kind: 'coin', x: p.x, y: p.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: .9 + Math.random() * .3, r: 5 + Math.random() * 2.5, rot: Math.random() * 6.28, spin: (Math.random() - .5) * 14 });
    }
  }
  function vfxSparkle(el, layerId) {
    const c = VFX.layers[layerId]; if (!c || !el) return;
    const p = vfxPoint(el, c);
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * 6.28, sp = 30 + Math.random() * 50;
      vfxSpawn(layerId, { kind: 'sparkle', x: p.x, y: p.y - p.h * .1, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 20, life: 0, max: .5 + Math.random() * .3, r: 2.5 + Math.random() * 2.5, rot: Math.random() * 6.28 });
    }
  }
  function vfxStart() { if (!VFX.running) { VFX.running = true; VFX.last = performance.now(); requestAnimationFrame(vfxFrame); } }
  function vfxFrame(now) {
    const dt = Math.min(.05, (now - VFX.last) / 1000); VFX.last = now;
    vfxResize();
    Object.keys(VFX.layers).forEach(function (id) {
      const c = VFX.layers[id], ctx = c.getContext('2d');
      ctx.setTransform(c._dpr, 0, 0, c._dpr, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
    });
    const alive = [];
    VFX.parts.forEach(function (p) {
      p.life += dt;
      if (p.life >= p.max) return;
      const t = p.life / p.max;
      const c = VFX.layers[p.layer]; if (!c) return;
      const ctx = c.getContext('2d');
      if (p.kind === 'steam') {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.life * 4 + p.ph) * p.amp * 2) * dt;
        const r = p.r * (1 + t * 1.8);
        const a = (t < .2 ? t / .2 : 1 - (t - .2) / .8) * .55;
        ctx.save(); ctx.globalAlpha = a;
        ctx.strokeStyle = 'rgba(255,250,240,1)'; ctx.lineWidth = Math.max(1.2, r * .42); ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255,255,255,.6)'; ctx.shadowBlur = 3;
        ctx.beginPath();
        for (let k = 0; k <= 10; k++) {
          const yy = p.y - k * r * .55, xx = p.x + Math.sin(k * .9 + p.life * 5 + p.ph) * r * .55;
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.stroke(); ctx.restore();
      } else if (p.kind === 'ember') {
        p.vy += 90 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.save(); ctx.globalAlpha = 1 - t;
        ctx.fillStyle = 'hsl(' + p.hue + ',100%,' + (70 - t * 20) + '%)';
        ctx.shadowColor = 'rgba(255,140,30,.9)'; ctx.shadowBlur = 5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - t * .5), 0, 6.2832); ctx.fill(); ctx.restore();
      } else if (p.kind === 'coin') {
        p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        const sx = Math.abs(Math.cos(p.rot));
        ctx.save(); ctx.globalAlpha = t > .75 ? (1 - t) / .25 : 1; ctx.translate(p.x, p.y); ctx.scale(Math.max(.15, sx), 1);
        const g = ctx.createRadialGradient(-p.r * .3, -p.r * .3, p.r * .1, 0, 0, p.r);
        g.addColorStop(0, '#fff6b8'); g.addColorStop(.6, '#ffc42e'); g.addColorStop(1, '#d98a00');
        ctx.fillStyle = g; ctx.strokeStyle = '#9a5a00'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(154,90,0,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -p.r * .5); ctx.lineTo(0, p.r * .5); ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'sparkle') {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; p.rot += 6 * dt;
        ctx.save(); ctx.globalAlpha = 1 - t; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = '#fff3a8'; ctx.shadowColor = '#ffd25a'; ctx.shadowBlur = 6;
        const r = p.r * (1 - t * .4);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) { const rr = k % 2 ? r * .38 : r; const a = k * Math.PI / 4; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); ctx.restore();
      }
      alive.push(p);
    });
    VFX.parts = alive;
    if (VFX.parts.length) requestAnimationFrame(vfxFrame); else VFX.running = false;
  }
  function vfxTick(dt) {
    VFX.emberTick += dt;
    if (VFX.emberTick < .28) return;
    VFX.emberTick = 0;
    stationsEl.querySelectorAll('.station.cooking-now').forEach(function (el) { vfxSteam(el, 'fx-layer'); if (Math.random() < .7) vfxEmbers(el, 'fx-layer'); });
    if (rush.active) rushStationsEl.querySelectorAll('.station.cooking-now').forEach(function (el) { vfxSteam(el, 'rush-fx'); if (Math.random() < .7) vfxEmbers(el, 'rush-fx'); });
  }
  function vfxInit() {
    const a = vfxCanvas('fx-layer', 'fx-canvas'); if (a) VFX.layers['fx-layer'] = a;
    const b = vfxCanvas('rush-fx', 'rush-canvas'); if (b) VFX.layers['rush-fx'] = b;
    vfxResize();
    window.addEventListener('resize', vfxResize);
  }


  /* ---------- FX helpers ---------- */

  function relRect(el, layer) {
    const a = el.getBoundingClientRect(), b = layer.getBoundingClientRect();
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
  }

  function floater(targetEl, text, cls, layerId, html) {
    const layer = $(layerId);
    if (!layer || !targetEl) return;
    const p = relRect(targetEl, layer);
    const f = document.createElement('div');
    f.className = 'floater' + (cls ? ' ' + cls : '');
    if (html) f.innerHTML = text; else f.textContent = text;
    f.style.left = Math.max(30, Math.min(layer.clientWidth - 30, p.x)) + 'px';
    f.style.top = Math.max(4, p.y - 10) + 'px';
    layer.appendChild(f);
    setTimeout(function () { f.remove(); }, 1000);
  }

  function burst(targetEl, color, n, layerId) {
    const layer = $(layerId);
    if (!layer || !targetEl) return;
    const p = relRect(targetEl, layer);
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 30;
      s.style.left = p.x + 'px'; s.style.top = p.y + 'px';
      s.style.background = Math.random() < 0.4 ? '#fff3a0' : color;
      s.style.setProperty('--dx', Math.cos(a) * r + 'px');
      s.style.setProperty('--dy', Math.sin(a) * r + 'px');
      layer.appendChild(s);
      setTimeout(function () { s.remove(); }, 650);
    }
    for (let i = 0; i < 2; i++) {
      const c = document.createElement('i');
      c.className = 'coin';
      c.innerHTML = ICONS.coin;
      c.style.left = p.x + 'px'; c.style.top = p.y + 'px';
      c.style.setProperty('--dx', (Math.random() * 40 - 20) + 'px');
      c.style.setProperty('--dy', (-30 - Math.random() * 20) + 'px');
      layer.appendChild(c);
      setTimeout(function () { c.remove(); }, 750);
    }
  }

  function flyDish(id, seatIdx, rushMode) {
    const layer = $(rushMode ? 'rush-fx' : 'fx-layer');
    const from = (rushMode ? rushStationsEl : stationsEl).querySelector('.station[data-station="' + id + '"]');
    const to = (rushMode ? rushDiningEl : diningEl).querySelector('.seat[data-seat="' + seatIdx + '"]');
    if (!layer || !from || !to) return;
    const a = relRect(from, layer), b = relRect(to, layer);
    const d = document.createElement('div');
    d.className = 'fly-dish';
    d.innerHTML = dishImg(id);
    d.style.left = (a.x - 13) + 'px'; d.style.top = (a.y - 13) + 'px';
    layer.appendChild(d);
    requestAnimationFrame(function () {
      d.style.transform = 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px) scale(1.2)';
    });
    setTimeout(function () { d.style.opacity = '0'; }, 300);
    setTimeout(function () { d.remove(); }, 420);
  }

  function flash() {
    const f = $('flash');
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  function toast(icon, title, sub, cls) {
    const stack = $('toast-stack');
    if (!stack) return;
    while (stack.children.length >= 3) stack.firstChild.remove();
    const t = document.createElement('div');
    t.className = 'toast' + (cls ? ' ' + cls : '');
    t.innerHTML = '<span class="t-icon"></span><div><b></b><small></small></div>';
    const ti = t.querySelector('.t-icon');
    if (icon === 'vip') ti.innerHTML = '<img class="art" src="' + ART + 'vip-critic.png" alt="">';
    else if (typeof icon === 'string' && icon.indexOf('dish:') === 0) ti.innerHTML = dishImg(icon.slice(5));
    else if (typeof icon === 'string' && icon.indexOf('staff:') === 0) ti.innerHTML = '<img class="art staff-toast" src="' + ART + icon.slice(6) + '.png" alt="">';
    else if (typeof icon === 'string' && ICONS[icon]) ti.innerHTML = ICONS[icon];
    else ti.textContent = '';
    t.querySelector('b').textContent = title;
    t.querySelector('small').textContent = sub || '';
    stack.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 2800);
  }

  function hideHint() {
    if (state.hintDone) return;
    state.hintDone = true;
    $('kitchen-hint').classList.add('fade');
  }

  /* ======================= Purchases ======================= */

  function buyStation(id) {
    const cost = stationUpgradeCost(id);
    if (state.cash < cost) { Audio.play('error'); return false; }
    state.cash -= cost;
    const s = state.stations[id];
    if (!s.unlocked) {
      s.unlocked = true; s.level = 1;
      Audio.play('unlock');
      toast('dish:' + id, STATION_BY_ID[id].name + ' unlocked!', 'New dish on the menu');
    } else {
      s.level++;
      Audio.play('buy');
    }
    state.stats.upgrades++;
    awardUpgradeLP();
    syncSlots();
    renderAll(); save();
    return true;
  }

  function buyStaff(id) {
    const d = STAFF.filter(function (s) { return s.id === id; })[0];
    if (state.staff[id] >= d.max) return false;
    const cost = staffCost(id);
    if (state.cash < cost) { Audio.play('error'); return false; }
    state.cash -= cost;
    state.staff[id]++;
    Audio.play('buy');
    state.stats.upgrades++;
    awardUpgradeLP();
    if (state.staff[id] === 1) toast(d.id === 'chef' ? 'staff:cust-cheffan' : 'staff:cust-exec', d.name + ' hired!', d.desc);
    renderAll(); save();
    return true;
  }

  function buySeat() {
    const next = state.seats + 1;
    if (next > 8) return false;
    const cost = SEAT_COSTS[next];
    if (state.cash < cost) { Audio.play('error'); return false; }
    state.cash -= cost;
    state.seats = next;
    Audio.play('unlock');
    toast('seat', 'Seat #' + next + ' added!', next + ' customers can dine at once');
    state.stats.upgrades++;
    awardUpgradeLP();
    renderAll(); save();
    return true;
  }

  /* ======================= Prestige: new branch ======================= */

  function openBranchModal() {
    const ps = pendingStars();
    const next = branchInfo(state.branch + 1);
    $('branch-title').textContent = ps > 0 ? 'Open ' + next.name + '?' : 'Not ready yet';
    $('branch-text').textContent = ps > 0
      ? 'Opening a new branch resets cash, stations, staff and seats, but earns permanent Michelin Stars.'
      : 'Earn ' + money(branchThreshold() - state.branchEarned) + ' more in this branch to open ' + next.name + '.';
    $('branch-gain').textContent = '+' + ps;
    $('branch-gain-note').textContent = ps > 0 ? 'With video: +' + Math.max(ps + 1, Math.ceil(ps * 1.25)) + ' stars · current multiplier x' + globalMult().toFixed(2) : 'Progress: ' + Math.floor(state.branchEarned / branchThreshold() * 100) + '%';
    $('btn-branch-bonus').disabled = ps <= 0;
    $('btn-branch-confirm').disabled = ps <= 0;
    $('branch-modal').classList.remove('hidden');
  }

  function doBranch(bonus) {
    const ps = pendingStars();
    if (ps <= 0) return;
    const gain = bonus ? Math.max(ps + 1, Math.ceil(ps * 1.25)) : ps;
    state.stars += gain;
    state.branch++;
    state.stats.branches++;
    state.cash = 10;
    state.branchEarned = 0;
    state.seats = 3;
    STATIONS.forEach(function (s, i) { state.stations[s.id] = { unlocked: i === 0, level: i === 0 ? 1 : 0 }; });
    state.staff = { chef: 0, runner: 0 };
    state.speedBoostUntil = 0;
    resetRuntime();
    awardLP(60 + 20 * state.branch, 'Opened ' + branchInfo(state.branch).name);
    state.lp.branches++;
    $('branch-modal').classList.add('hidden');
    Audio.play('prestige');
    flash();
    const b = branchInfo(state.branch);
    toast(b.icon || 'rocket', 'Welcome to ' + b.name + '!', '+' + gain + ' Michelin Stars · earnings x' + globalMult().toFixed(2));
    renderAll(); save();
  }

  async function branchWithBonus() {
    if (pendingStars() <= 0 || !Ads || !Ads.showRewarded) return;
    const res = await Ads.showRewarded('prestige_bonus_stars');
    if (res && res.rewarded) doBranch(true);
  }

  /* ======================= Rewarded boosts ======================= */

  async function watchSpeedBoost() {
    if (!Ads || !Ads.showRewarded) return;
    const res = await Ads.showRewarded('chef_speed_2x_3min');
    if (res && res.rewarded) {
      state.speedBoostUntil = Math.max(Date.now(), state.speedBoostUntil) + SPEED_BOOST_MS;
      Audio.play('boost');
      toast('bolt', '2x Chef & Cook Speed!', 'Active for 3 minutes (stacks)');
      renderAll(); save();
    }
  }

  /* ======================= Offline earnings ======================= */

  let pendingOffline = 0;
  function checkOffline() {
    const away = (Date.now() - finite(state.lastSave, Date.now())) / 1000;
    if (away < 90) return;
    const secs = Math.min(away, OFFLINE_CAP_S);
    const staffed = state.staff.chef > 0 || state.staff.runner > 0;
    const amt = autoRate() * secs * (staffed ? 0.6 : 0.5);
    if (amt < 1) return;
    pendingOffline = amt;
    $('offline-time').textContent = 'Your kitchen earned tips while you were away for ' + fmtTime(away) + (away > OFFLINE_CAP_S ? ' (capped at 8h)' : '') + '.';
    $('offline-amount').textContent = money(amt);
    $('offline-note').textContent = staffed ? 'Sous-chefs and runners kept serving customers.' : 'Hire staff to earn much more while away!';
    $('offline-modal').classList.remove('hidden');
    Audio.play('offline');
  }
  function claimOffline(mult) {
    if (pendingOffline <= 0) return;
    addCash(pendingOffline * mult);
    toast('cash', 'Collected ' + money(pendingOffline * mult), mult > 1 ? 'Doubled offline earnings!' : 'Welcome back, Chef!');
    pendingOffline = 0;
    $('offline-modal').classList.add('hidden');
    Audio.play('cash');
    renderAll(); save();
  }
  async function claimOfflineDouble() {
    if (!Ads || !Ads.showRewarded) { claimOffline(1); return; }
    const res = await Ads.showRewarded('offline_double');
    claimOffline(res && res.rewarded ? 2 : 1);
  }

  /* ======================= Competitive engine ======================= */

  function awardLP(points, reason) {
    if (!social || !(points > 0)) return;
    try { social.reportScore({ points: Math.round(points) }); } catch (e) { return; }
    if (reason && points >= 12) toast('trophy', '+' + Math.round(points) + ' league pts', reason, 'lp');
  }
  function awardOrderLP(cm) {
    state.lp.orders++;
    // 1 pt per order, small combo bonus; capped implicitly by play time
    if (state.lp.orders % 1 === 0) {
      try { if (social) social.reportScore({ points: 1 + (cm >= 3 ? 1 : 0) }); } catch (e) { /* ignore */ }
    }
  }
  function awardUpgradeLP() {
    state.lp.upgrades++;
    if (state.lp.upgrades % 2 === 0) awardLP(4, null);
  }

  function initSocial() {
    if (!window.SocialCompetitive) return;
    try {
      social = window.SocialCompetitive.init({
        gameId: 'sizzle-rush',
        gameName: 'Sizzle Rush',
        callsignPrefix: 'CHEF-',
        adapter: 'local',
        adManager: Ads,
        launcherSelector: '#btn-trophy',
        dailyModifiers: RUSH_MODIFIER_NAMES,
        hooks: {
          startDaily: function (ch) { startRush(ch); },
          grantReward: function (r) {
            if (r && r.coins) {
              const amt = Math.max(autoRate() * 600, recentPerMinute() * 10, dishValue('burger') * 60, 100) * (r.coins / 100);
              addCash(amt);
              toast('medal', 'League reward: +' + money(amt), 'Weekly league payout');
              renderAll(); save();
            }
          },
          getShareScore: function () {
            const dailyBest = social ? finite(social.state.daily.best) : 0;
            return Math.max(dailyBest, finite(rush.bestAllTime), state.stats.served);
          },
          playSound: function (n) { Audio.play(n === 'rankUp' ? 'unlock' : 'click'); }
        }
      });
    } catch (e) { social = null; }
  }

  /* ======================= Daily Kitchen Rush ======================= */

  const RUSH_SECONDS = 60;
  const RUSH_MODIFIERS = {
    'Classic Service':   { dishes: ['burger', 'fries', 'shake', 'ramen'], cook: 1,   patience: 1,   arrive: 1,   tip: 1 },
    'Lunch Rush':        { dishes: ['burger', 'fries', 'shake', 'ramen'], cook: 0.9, patience: 0.9, arrive: 0.7, tip: 1 },
    'Critic\'s Table':   { dishes: ['burger', 'fries', 'shake', 'ramen', 'taco'], cook: 1, patience: 0.75, arrive: 1, tip: 1.3 },
    'Slow Cook Sunday':  { dishes: ['burger', 'fries', 'shake', 'ramen'], cook: 1.3, patience: 1.3, arrive: 1.1, tip: 1.2 },
    'Full Menu Madness': { dishes: ['burger', 'fries', 'shake', 'ramen', 'taco', 'sushi'], cook: 1, patience: 1, arrive: 0.9, tip: 1.1 }
  };
  const RUSH_MODIFIER_NAMES = Object.keys(RUSH_MODIFIERS);
  const rushDiningEl = $('rush-dining');
  const rushStationsEl = $('rush-stations');

  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rush = {
    active: false, phase: 'idle', ch: null, mod: RUSH_MODIFIERS['Classic Service'], rng: Math.random,
    countdown: 0, elapsed: 0, score: 0, served: 0, lost: 0, combo: 0, comboTimer: 0, maxCombo: 0,
    feverMeter: 0, fever: 0, seats: [], cooks: {}, arriveTimer: 0, orderQueue: [], result: null, bestAllTime: 0, target: null
  };

  function buildRushDom() {
    let h = '';
    for (let i = 0; i < 6; i++) h += '<div class="seat" data-seat="' + i + '"></div>';
    rushDiningEl.innerHTML = h;
    rushStationsEl.innerHTML = rush.mod.dishes.map(function (id) {
      const s = STATION_BY_ID[id];
      return '<button class="station" data-station="' + id + '" style="--sc:' + s.color + '" aria-label="' + s.name + '"></button>';
    }).join('');
    gridFor(rushDiningEl, 6, 6);
    gridFor(rushStationsEl, rush.mod.dishes.length, 6);
  }

  function renderRushDining() {
    gridFor(rushDiningEl, 6, 6);
    for (let i = 0; i < 6; i++) {
      const el = rushDiningEl.querySelector('.seat[data-seat="' + i + '"]');
      const c = rush.seats[i];
      if (!c) { el.className = 'seat'; el.innerHTML = '<div class="table-top"></div>'; continue; }
      const d = STATION_BY_ID[c.dish];
      const ready = (rush.cooks[c.dish] || []).some(function (x) { return x.state === 'ready'; });
      el.className = 'seat' + (ready ? ' match' : '');
      el.innerHTML = '<div class="customer' + (c.patience / c.max < 0.25 ? ' angry' : '') + '">' +
        '<div class="order-bubble" style="--bc:' + d.color + '"><span class="ob-dish">' + dishImg(c.dish) + '</span><i class="badge-dot"></i></div>' +
        '<div class="cust-face"><img class="art cust-art" src="' + portraitSrc(c.face) + '" alt="" draggable="false"></div></div><div class="patience"><i></i></div><div class="table-top"></div>';
    }
  }

  function renderRushStations() {
    gridFor(rushStationsEl, rush.mod.dishes.length, 6);
    rush.mod.dishes.forEach(function (id) {
      const s = STATION_BY_ID[id];
      const el = rushStationsEl.querySelector('.station[data-station="' + id + '"]');
      const slots = rush.cooks[id];
      const anyReady = slots.some(function (x) { return x.state === 'ready'; });
      const anyCooking = slots.some(function (x) { return x.state === 'cooking'; });
      el.className = 'station' + (anyReady ? ' has-ready' : '') + (anyCooking ? ' cooking-now' : '');
      el.innerHTML = '<span class="st-glow"></span><span class="st-icon">' + stationImg(s.id) + '</span><span class="st-name">' + s.name + '</span>' +
        '<span class="slots">' + slots.map(function (x, k) {
          return '<span class="slot ' + x.state + '" data-slot="' + k + '">' + (x.state === 'cooking' ? RING : x.state === 'ready' ? dishImg(s.id) : '') + '</span>';
        }).join('') + '</span>';
    });
  }

  function startRush(ch) {
    rush.active = true;
    rush.phase = 'countdown';
    rush.ch = ch;
    rush.mod = RUSH_MODIFIERS[ch.modifier] || RUSH_MODIFIERS['Classic Service'];
    rush.rng = mulberry32((ch.seed32 | 0) ^ 0x51f15e);
    rush.countdown = 3;
    rush.elapsed = 0; rush.score = 0; rush.served = 0; rush.lost = 0;
    rush.combo = 0; rush.comboTimer = 0; rush.maxCombo = 0;
    rush.feverMeter = 0; rush.fever = 0;
    rush.seats = [null, null, null, null, null, null];
    rush.cooks = {};
    rush.mod.dishes.forEach(function (id) { rush.cooks[id] = [{ state: 'idle', t: 0, dur: 1 }, { state: 'idle', t: 0, dur: 1 }]; });
    rush.arriveTimer = 0.2;
    // pre-generate a deterministic customer script
    rush.orderQueue = [];
    for (let i = 0; i < 200; i++) {
      rush.orderQueue.push({
        dish: rush.mod.dishes[Math.floor(rush.rng() * rush.mod.dishes.length)],
        face: FACES[Math.floor(rush.rng() * FACES.length)],
        gap: 1.1 + rush.rng() * 1.3
      });
    }
    rush.orderIdx = 0;
    const inc = social && social.state.incoming;
    rush.target = inc && !inc.beaten ? inc : null;
    $('rush-overlay').classList.remove('hidden');
    $('rush-day').textContent = '#' + ch.dayNumber;
    $('rush-mod').textContent = ch.date + ' (UTC) · ' + ch.modifier + ' · attempt ' + ch.attempt;
    const tgt = $('rush-target');
    if (rush.target) { tgt.textContent = 'Beat ' + rush.target.callsign + ': ' + fmt(rush.target.score); tgt.insertAdjacentHTML('afterbegin', ico('target')); tgt.classList.remove('hidden'); }
    else tgt.classList.add('hidden');
    buildRushDom();
    renderRushDining();
    renderRushStations();
    const cnt = $('rush-count');
    cnt.classList.remove('hidden');
    cnt.textContent = '3';
    cnt.classList.remove('pop'); void cnt.offsetWidth; cnt.classList.add('pop');
    Audio.play('tick');
  }

  function rushSpawn() {
    const free = [];
    rush.seats.forEach(function (c, i) { if (!c) free.push(i); });
    if (!free.length || rush.orderIdx >= rush.orderQueue.length) return;
    const o = rush.orderQueue[rush.orderIdx++];
    const seat = free[Math.floor(rush.rng() * free.length)];
    const patience = 16 * rush.mod.patience;
    rush.seats[seat] = { dish: o.dish, face: o.face, patience: patience, max: patience };
    rush.nextGap = o.gap * rush.mod.arrive;
    renderRushDining();
  }

  function rushComboMult() {
    if (rush.combo >= 12) return 5;
    if (rush.combo >= 7) return 3;
    if (rush.combo >= 3) return 2;
    return 1;
  }

  function rushCookTime(id) {
    let t = STATION_BY_ID[id].cook * 0.8 * rush.mod.cook;
    if (rush.fever > 0) t /= 3;
    return t;
  }

  function rushStartCook(id) {
    const slot = rush.cooks[id].find(function (x) { return x.state === 'idle'; });
    if (!slot) return false;
    slot.state = 'cooking'; slot.dur = rushCookTime(id); slot.t = slot.dur;
    Audio.play(STATION_BY_ID[id].sfx);
    return true;
  }
  function rushFindCustomer(id) {
    let best = -1, bp = Infinity;
    rush.seats.forEach(function (c, i) { if (c && c.dish === id && c.patience < bp) { bp = c.patience; best = i; } });
    return best;
  }
  function rushServe(id, slot, i) {
    const c = rush.seats[i];
    slot.state = 'idle';
    rush.combo++; rush.comboTimer = 5;
    rush.maxCombo = Math.max(rush.maxCombo, rush.combo);
    const cm = rushComboMult();
    const base = 100 * (STATION_BY_ID[id].value >= 90 ? 1.4 : STATION_BY_ID[id].value >= 9 ? 1.2 : 1);
    let pts = base * cm * (1 + 0.5 * c.patience / c.max) * rush.mod.tip;
    if (rush.fever > 0) pts *= 2;
    rush.score += pts;
    rush.served++;
    if (rush.fever <= 0) {
      rush.feverMeter += 9 + Math.min(6, rush.combo);
      if (rush.feverMeter >= 100) { rush.fever = 10; Audio.play('fever'); }
    }
    Audio.play('serve', rush.combo);
    flyDish(id, i, true);
    const el = rushDiningEl.querySelector('.seat[data-seat="' + i + '"]');
    floater(el, '+' + Math.round(pts) + (cm > 1 ? ' x' + cm : ''), rush.fever > 0 ? 'fever' : cm > 1 ? 'combo' : '', 'rush-fx');
    burst(el, STATION_BY_ID[id].color, 5, 'rush-fx');
    vfxSparkle(el, 'rush-fx');
    el && el.classList.add('served-pop');
    if (el) setTimeout(function () { el.classList.remove('served-pop'); }, 400);
    rush.seats[i] = null;
    renderRushDining();
    renderRushStations();
  }

  function rushStationTap(id) {
    if (rush.phase !== 'playing') return;
    const ready = rush.cooks[id].find(function (x) { return x.state === 'ready'; });
    if (ready) {
      const ci = rushFindCustomer(id);
      if (ci >= 0) { rushServe(id, ready, ci); return; }
    }
    if (rushStartCook(id)) { renderRushStations(); return; }
    Audio.play(ready ? 'error' : 'click');
  }
  function rushSeatTap(i) {
    if (rush.phase !== 'playing') return;
    const c = rush.seats[i];
    if (!c) return;
    const ready = rush.cooks[c.dish].find(function (x) { return x.state === 'ready'; });
    if (ready) { rushServe(c.dish, ready, i); return; }
    if (rushStartCook(c.dish)) renderRushStations();
  }

  let rushLastCount = 3;
  function updateRush(dt) {
    if (rush.phase === 'countdown') {
      rush.countdown -= dt;
      const n = Math.ceil(rush.countdown);
      const cnt = $('rush-count');
      if (n !== rushLastCount) {
        rushLastCount = n;
        cnt.textContent = n > 0 ? String(n) : 'GO!';
        cnt.classList.remove('pop'); void cnt.offsetWidth; cnt.classList.add('pop');
        Audio.play(n > 0 ? 'tick' : 'go');
      }
      if (rush.countdown <= -0.6) { rush.phase = 'playing'; cnt.classList.add('hidden'); rushLastCount = 3; }
      return;
    }
    if (rush.phase !== 'playing') return;
    rush.elapsed += dt;
    if (rush.elapsed >= RUSH_SECONDS) { finishRush(false); return; }

    rush.arriveTimer -= dt;
    if (rush.arriveTimer <= 0) { rushSpawn(); rush.arriveTimer = rush.nextGap || 1.5; }

    rush.seats.forEach(function (c, i) {
      if (!c) return;
      c.patience -= dt * (rush.fever > 0 ? 0.5 : 1);
      if (c.patience <= 0) {
        rush.seats[i] = null; rush.lost++; rush.combo = 0;
        rush.score = Math.max(0, rush.score - 50);
        Audio.play('angry');
        floater(rushDiningEl.querySelector('.seat[data-seat="' + i + '"]'), '-50 ' + ico('angry'), 'bad', 'rush-fx', true);
        renderRushDining();
      }
    });
    let changed = false;
    rush.mod.dishes.forEach(function (id) {
      rush.cooks[id].forEach(function (slot) {
        if (slot.state !== 'cooking') return;
        slot.t -= dt;
        if (slot.t <= 0) { slot.state = 'ready'; Audio.play('ready'); changed = true; }
      });
    });
    if (changed) { renderRushStations(); renderRushDining(); }
    if (rush.combo > 0) { rush.comboTimer -= dt; if (rush.comboTimer <= 0) rush.combo = 0; }
    if (rush.fever > 0) { rush.fever -= dt; if (rush.fever <= 0) { rush.fever = 0; rush.feverMeter = 0; } }

    // live UI
    rush.seats.forEach(function (c, i) {
      if (!c) return;
      const el = rushDiningEl.querySelector('.seat[data-seat="' + i + '"] .patience');
      if (!el) return;
      const f = Math.max(0, c.patience / c.max);
      el.firstChild.style.width = (f * 100).toFixed(1) + '%';
      el.className = 'patience' + (f < 0.25 ? ' low' : f < 0.55 ? ' mid' : '');
    });
    updateRings(rushStationsEl);
    const left = Math.max(0, RUSH_SECONDS - rush.elapsed);
    $('rush-timer').textContent = left.toFixed(1);
    $('rush-timer').classList.toggle('low', left < 10);
    $('rush-timebar-fill').style.width = (left / RUSH_SECONDS * 100).toFixed(1) + '%';
    $('rush-served').textContent = String(rush.served);
    $('rush-score').textContent = fmt(Math.round(rush.score));
    $('rush-combo').textContent = 'COMBO x' + rushComboMult() + (rush.combo ? ' · ' + rush.combo : '');
    $('rush-fever').textContent = rush.fever > 0 ? 'FEVER ' + Math.ceil(rush.fever) + 's' : 'FEVER ' + Math.floor(rush.feverMeter) + '%';
    $('rush-area').classList.toggle('fever-on', rush.fever > 0);
  }

  function finishRush(early) {
    if (!rush.active || rush.phase === 'done') return;
    rush.phase = 'done';
    $('rush-quit-modal').classList.add('hidden');
    $('rush-count').classList.add('hidden');
    const score = Math.round(rush.score);
    let res = null;
    if (social) { try { res = social.completeDaily(score); } catch (e) { res = null; } }
    const prevBest = finite(rush.bestAllTime);
    rush.bestAllTime = Math.max(prevBest, score);
    const reward = Math.max(autoRate() * 180, dishValue('burger') * 30, 40) * (res && res.improved ? 1.5 : 1);
    addCash(reward);
    $('rush-result-kicker').textContent = 'DAILY KITCHEN RUSH · ' + (rush.ch ? rush.ch.date : '') + (early ? ' · ENDED EARLY' : '');
    $('rush-result-title').textContent = early ? 'Rush ended' : (res && res.improved && prevBest > 0 ? 'New best today!' : "Time's up!");
    $('rush-result-score').textContent = fmt(score);
    $('rush-result-detail').textContent = rush.served + ' orders served · ' + rush.lost + ' walk-outs · best combo ' + rush.maxCombo;
    let sub = '';
    if (res) sub += 'Best today ' + fmt(res.best) + ' · +' + res.league.points + ' league pts (#' + res.league.rankAfter + ') · ';
    sub += 'Reward +' + money(reward) + ' for your kitchen';
    const inc = social && social.state.incoming;
    if (inc) sub += inc.beaten ? ' · Beat ' + inc.callsign + '!' : ' · ' + inc.callsign + "'s target: " + fmt(inc.score);
    if (social) {
      const st = social.dailyStatus();
      sub += ' · Attempts left today: ' + (st.canPlayFree ? 'bonus ready' : st.adLeft > 0 ? st.adLeft + ' (via video)' : '0');
    }
    $('rush-result-sub').textContent = sub;
    $('rush-overlay').classList.add('hidden');
    rush.active = false;
    $('rush-result-modal').classList.remove('hidden');
    Audio.play('prestige');
    renderAll(); save();
  }

  function openDailyFromButton() {
    if (!social) return;
    const st = social.dailyStatus();
    if (st.canPlayFree) { social.startDaily(); }
    else social.open('daily');
  }

  /* ======================= Layout / resize ======================= */

  function layout() {
    gridFor(diningEl, 8, 8);
    gridFor(stationsEl, STATIONS.length, 7);
    if (rush.active) {
      gridFor(rushDiningEl, 6, 6);
      gridFor(rushStationsEl, rush.mod.dishes.length, 6);
    }
  }
  let resizeRaf = 0;
  function onResize() {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(layout);
  }

  /* ======================= Events ======================= */

  function bindEvents() {
    stationsEl.addEventListener('pointerdown', function (ev) {
      const st = ev.target.closest('.station');
      if (!st) return;
      ev.preventDefault();
      onStationTap(st.getAttribute('data-station'));
    });
    diningEl.addEventListener('pointerdown', function (ev) {
      const seat = ev.target.closest('.seat');
      if (!seat) return;
      ev.preventDefault();
      const i = +seat.getAttribute('data-seat');
      if (i >= activeSeatCount()) { showTab('expand'); return; }
      onSeatTap(i);
    });
    rushStationsEl.addEventListener('pointerdown', function (ev) {
      const st = ev.target.closest('.station');
      if (!st) return;
      ev.preventDefault();
      rushStationTap(st.getAttribute('data-station'));
    });
    rushDiningEl.addEventListener('pointerdown', function (ev) {
      const seat = ev.target.closest('.seat');
      if (!seat) return;
      ev.preventDefault();
      rushSeatTap(+seat.getAttribute('data-seat'));
    });

    $('panel').addEventListener('click', function (ev) {
      const card = ev.target.closest('[data-buy-station],[data-buy-staff],[data-buy-seat],[data-branch]');
      if (!card) return;
      if (card.hasAttribute('data-buy-station')) buyStation(card.getAttribute('data-buy-station'));
      else if (card.hasAttribute('data-buy-staff')) buyStaff(card.getAttribute('data-buy-staff'));
      else if (card.hasAttribute('data-buy-seat')) buySeat();
      else if (card.hasAttribute('data-branch')) openBranchModal();
    });
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { Audio.play('click'); showTab(b.getAttribute('data-tab')); });
    });

    $('btn-speed').addEventListener('click', watchSpeedBoost);
    $('btn-daily').addEventListener('click', openDailyFromButton);
    $('btn-branch-quick').addEventListener('click', openBranchModal);
    $('vip-critic').addEventListener('click', claimVip);

    $('btn-offline-claim').addEventListener('click', function () { claimOffline(1); });
    $('btn-offline-double').addEventListener('click', claimOfflineDouble);

    $('btn-branch-confirm').addEventListener('click', function () { doBranch(false); });
    $('btn-branch-bonus').addEventListener('click', branchWithBonus);
    $('btn-branch-cancel').addEventListener('click', function () { $('branch-modal').classList.add('hidden'); });

    $('btn-mute').addEventListener('click', function () {
      state.muted = !state.muted; Audio.setMuted(state.muted); renderHud(); save();
    });
    $('btn-settings').addEventListener('click', function () {
      $('btn-settings-mute').textContent = state.muted ? 'Off' : 'On';
      $('btn-settings-shake').textContent = state.shake ? 'On' : 'Off';
      $('settings-info').textContent = 'Sizzle Rush MVP · auto-saves every 5s · Ads: ' + (Ads && Ads.isNative && Ads.isNative() ? 'AdMob (native)' : 'browser preview');
      $('settings-modal').classList.remove('hidden');
    });
    $('btn-settings-mute').addEventListener('click', function () {
      state.muted = !state.muted; Audio.setMuted(state.muted);
      $('btn-settings-mute').textContent = state.muted ? 'Off' : 'On'; renderHud(); save();
    });
    $('btn-settings-shake').addEventListener('click', function () {
      state.shake = !state.shake;
      $('btn-settings-shake').textContent = state.shake ? 'On' : 'Off'; save();
    });
    $('btn-privacy').addEventListener('click', function () { if (Ads && Ads.showPrivacyPreferences) Ads.showPrivacyPreferences(); });
    $('btn-settings-close').addEventListener('click', function () { $('settings-modal').classList.add('hidden'); });
    $('btn-reset').addEventListener('click', function () { $('settings-modal').classList.add('hidden'); $('reset-modal').classList.remove('hidden'); });
    $('btn-reset-cancel').addEventListener('click', function () { $('reset-modal').classList.add('hidden'); });
    $('btn-reset-confirm').addEventListener('click', function () {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
      state = freshState();
      resetRuntime();
      $('reset-modal').classList.add('hidden');
      renderAll(); save();
    });

    $('btn-rush-quit').addEventListener('click', function () {
      if (!rush.active || rush.phase === 'countdown') return;
      $('rush-quit-modal').classList.remove('hidden');
    });
    $('btn-rush-quit-yes').addEventListener('click', function () { finishRush(true); });
    $('btn-rush-quit-no').addEventListener('click', function () { $('rush-quit-modal').classList.add('hidden'); });
    $('btn-rush-share').addEventListener('click', function () {
      if (!social) return;
      social.shareChallenge(Math.round(rush.score) || undefined, rush.ch ? rush.ch.date : undefined).then(function (r) {
        toast('share', r.method === 'copied' ? 'Challenge copied to clipboard!' : r.method === 'failed' ? 'Could not share' : 'Challenge shared!', 'Send it to a friend and see who serves more');
      });
    });
    $('btn-rush-board').addEventListener('click', function () {
      $('rush-result-modal').classList.add('hidden');
      if (social) social.open('daily');
    });
    $('btn-rush-back').addEventListener('click', function () { $('rush-result-modal').classList.add('hidden'); });

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) save();
      else { lastT = performance.now(); checkOffline(); }
    });
    window.addEventListener('pagehide', save);
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ======================= Init ======================= */

  function init() {
    installStaticIcons();
    vfxInit();
    const loaded = load();
    resetRuntime();
    Audio.setMuted(!!state.muted);
    if (state.hintDone) $('kitchen-hint').classList.add('fade');
    buildDining();
    buildStations();
    bindEvents();
    renderAll();
    showTab('stations');
    if (loaded) checkOffline();
    initSocial(); // before ads: the browser consent prompt can hold AdManager.init until the player answers
    if (Ads && Ads.init) Ads.init().catch(function () { /* ads must never block gameplay */ });
    setInterval(save, 5000);
    lastT = performance.now();
    requestAnimationFrame(loop);
    setTimeout(layout, 50);

    // Debug/testing hooks for automated playtests
    window.SizzleRush = {
      state: function () { return state; },
      game: function () { return game; },
      rush: function () { return rush; },
      social: function () { return social; },
      addCash: function (n) { state.cash += n; renderAll(); },
      buyStation: buyStation,
      buyStaff: buyStaff,
      buySeat: buySeat,
      layout: layout
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
