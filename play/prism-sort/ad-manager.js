/* Prism Sort — policy-compliant AdMob abstraction.
 *
 * Native: uses @capacitor-community/admob when window.Capacitor.Plugins.AdMob exists.
 * Browser: shows a clearly labeled 3-second simulated "Test Ad" so every ad hook can be tested.
 *
 * Compliance rules enforced here (not left to game code):
 *  - Interstitials: only allowed with placement 'between_levels', never for level 1,
 *    never during the first 60s of a session, minimum 150s between interstitials.
 *  - Rewarded: always opt-in; reward granted only if the ad reports completion.
 *  - Banner: rendered inside the dedicated #banner-container safe zone only.
 *  - Consent: UMP (requestConsentInfo / showConsentForm) before requesting ads.
 */
(function () {
  'use strict';

  // ---- Swap test IDs for real ones before release. Keep USE_TEST_IDS=false only in production. ----
  var AD_CONFIG = {
    USE_TEST_IDS: true,
    test: {
      appId: 'ca-app-pub-3940256099942544~3347511713',          // Google official Android test App ID
      banner: 'ca-app-pub-3940256099942544/6300978111',         // Adaptive banner (test)
      interstitial: 'ca-app-pub-3940256099942544/1033173712',   // Interstitial (test)
      rewarded: 'ca-app-pub-3940256099942544/5224354917'        // Rewarded (test)
    },
    production: {
      appId: 'ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX',
      banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
      interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
      rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX'
    },
    interstitial: {
      minIntervalMs: 150 * 1000,   // frequency cap
      minSessionAgeMs: 60 * 1000, // never in the first session minute
      minLevel: 2                 // never on / after Level 1
    },
    bannerMarginPx: 0,
    simulatedAdSeconds: 3,
    tagForUnderAgeOfConsent: false,
    maxAdContentRating: 'General'
  };

  function ids() { return AD_CONFIG.USE_TEST_IDS ? AD_CONFIG.test : AD_CONFIG.production; }

  function nativePlugin() {
    var cap = window.Capacitor;
    if (!cap || !cap.Plugins || !cap.Plugins.AdMob) return null;
    if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) return null;
    return cap.Plugins.AdMob;
  }

  var state = {
    initialized: false,
    sessionStart: Date.now(),
    lastInterstitialAt: 0,
    interstitialReady: false,
    rewardedReady: false,
    bannerShown: false,
    consent: null,
    busy: false
  };

  function log() {
    if (window.PRISM_AD_DEBUG) { try { console.log.apply(console, ['[AdManager]'].concat([].slice.call(arguments))); } catch (e) {} }
  }

  // ---------------- UMP consent ----------------
  async function requestConsent() {
    var admob = nativePlugin();
    if (admob) {
      try {
        var info = await admob.requestConsentInfo({ tagForUnderAgeOfConsent: AD_CONFIG.tagForUnderAgeOfConsent });
        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') {
          info = await admob.showConsentForm();
        }
        state.consent = info || { status: 'UNKNOWN' };
      } catch (e) {
        log('consent error', e);
        state.consent = { status: 'ERROR' };
      }
      return state.consent;
    }
    // Browser: simulated consent stored locally.
    var saved = null;
    try { saved = localStorage.getItem('prismSortConsent'); } catch (e) {}
    if (saved) { state.consent = { status: 'OBTAINED', simulated: true, choice: saved }; return state.consent; }
    var choice = await showConsentModal(false);
    state.consent = { status: 'OBTAINED', simulated: true, choice: choice };
    return state.consent;
  }

  async function showPrivacyOptions() {
    var admob = nativePlugin();
    if (admob) {
      try {
        if (typeof admob.showPrivacyOptionsForm === 'function') { await admob.showPrivacyOptionsForm(); return { ok: true }; }
        var info = await admob.requestConsentInfo({});
        if (info && info.isConsentFormAvailable) await admob.showConsentForm();
        return { ok: true };
      } catch (e) { log('privacy options error', e); return { ok: false }; }
    }
    var choice = await showConsentModal(true);
    return { ok: true, simulated: true, choice: choice };
  }

  function showConsentModal(fromSettings) {
    return new Promise(function (resolve) {
      var modal = document.getElementById('consent-modal');
      var all = document.getElementById('btn-consent-all');
      var limited = document.getElementById('btn-consent-limited');
      var close = document.getElementById('btn-consent-close');
      if (!modal) { resolve('consent'); return; }
      close.classList.toggle('hidden', !fromSettings);
      modal.classList.remove('hidden');
      function done(choice) {
        modal.classList.add('hidden');
        all.onclick = limited.onclick = close.onclick = null;
        if (choice) { try { localStorage.setItem('prismSortConsent', choice); } catch (e) {} }
        resolve(choice || 'unchanged');
      }
      all.onclick = function () { done('consent'); };
      limited.onclick = function () { done('non_personalized'); };
      close.onclick = function () { done(null); };
    });
  }

  // ---------------- Simulated ad (browser) ----------------
  function simulateAd(kind, rewardText) {
    return new Promise(function (resolve) {
      var root = document.getElementById('sim-ad');
      var typeEl = document.getElementById('sim-ad-type');
      var timerEl = document.getElementById('sim-ad-timer');
      var rewardEl = document.getElementById('sim-ad-reward');
      var bar = document.getElementById('sim-ad-bar');
      var close = document.getElementById('sim-ad-close');
      if (!root) { resolve({ completed: true, simulated: true }); return; }
      var total = AD_CONFIG.simulatedAdSeconds;
      var rewarded = kind === 'rewarded';
      typeEl.textContent = rewarded ? 'Rewarded video' : 'Interstitial';
      rewardEl.textContent = rewarded ? ('Reward: ' + rewardText) : 'Break between levels';
      bar.style.width = '0%';
      timerEl.textContent = String(total);
      close.disabled = !rewarded;          // rewarded: skip allowed (forfeits reward); interstitial: closable after timer
      close.textContent = rewarded ? 'Skip (no reward) ✕' : 'Please wait…';
      if (!rewarded) close.disabled = true;
      root.classList.remove('hidden');
      var start = Date.now();
      var finished = false;
      var iv = setInterval(function () {
        var el = (Date.now() - start) / 1000;
        var left = Math.max(0, total - el);
        timerEl.textContent = String(Math.ceil(left));
        bar.style.width = Math.min(100, (el / total) * 100) + '%';
        if (left <= 0 && !finished) {
          finished = true;
          clearInterval(iv);
          if (rewarded) {
            end(true);
          } else {
            close.disabled = false;
            close.textContent = 'Close ✕';
            timerEl.textContent = '✓';
          }
        }
      }, 100);
      function end(completed) {
        clearInterval(iv);
        root.classList.add('hidden');
        close.onclick = null;
        resolve({ completed: completed, simulated: true });
      }
      close.onclick = function () {
        if (close.disabled) return;
        if (rewarded) end(finished); else end(true);
      };
    });
  }

  // ---------------- Init ----------------
  async function init() {
    state.sessionStart = Date.now();
    await requestConsent();
    var admob = nativePlugin();
    if (admob) {
      try {
        await admob.initialize({
          initializeForTesting: AD_CONFIG.USE_TEST_IDS,
          tagForUnderAgeOfConsent: AD_CONFIG.tagForUnderAgeOfConsent,
          maxAdContentRating: AD_CONFIG.maxAdContentRating
        });
      } catch (e) { log('init error', e); }
      prepareInterstitial();
      prepareRewarded();
    }
    state.initialized = true;
    return { native: !!admob, consent: state.consent };
  }

  async function prepareInterstitial() {
    var admob = nativePlugin();
    if (!admob) { state.interstitialReady = true; return; }
    try { await admob.prepareInterstitial({ adId: ids().interstitial, isTesting: AD_CONFIG.USE_TEST_IDS }); state.interstitialReady = true; }
    catch (e) { state.interstitialReady = false; log('prepare interstitial failed', e); }
  }

  async function prepareRewarded() {
    var admob = nativePlugin();
    if (!admob) { state.rewardedReady = true; return; }
    try { await admob.prepareRewardVideoAd({ adId: ids().rewarded, isTesting: AD_CONFIG.USE_TEST_IDS }); state.rewardedReady = true; }
    catch (e) { state.rewardedReady = false; log('prepare rewarded failed', e); }
  }

  // ---------------- Banner ----------------
  async function showBanner() {
    var box = document.getElementById('banner-container');
    var admob = nativePlugin();
    if (admob) {
      var ph = document.getElementById('banner-placeholder');
      if (ph) ph.classList.add('hidden'); // native banner draws over this reserved zone
      try {
        await admob.showBanner({
          adId: ids().banner,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: AD_CONFIG.bannerMarginPx,
          isTesting: AD_CONFIG.USE_TEST_IDS
        });
        state.bannerShown = true;
      } catch (e) { log('banner error', e); }
      return;
    }
    if (box) box.setAttribute('data-sim-banner', 'shown');
    state.bannerShown = true;
  }

  async function hideBanner() {
    var admob = nativePlugin();
    if (admob && state.bannerShown) { try { await admob.hideBanner(); } catch (e) {} }
    state.bannerShown = false;
  }

  // ---------------- Interstitial (between levels only) ----------------
  function interstitialEligibility(ctx) {
    ctx = ctx || {};
    var now = Date.now();
    if (ctx.placement !== 'between_levels') return { ok: false, reason: 'placement_not_between_levels' };
    if (!(ctx.completedLevel >= AD_CONFIG.interstitial.minLevel)) return { ok: false, reason: 'level_1_protected' };
    if (now - state.sessionStart < AD_CONFIG.interstitial.minSessionAgeMs) return { ok: false, reason: 'first_session_minute' };
    if (state.lastInterstitialAt && now - state.lastInterstitialAt < AD_CONFIG.interstitial.minIntervalMs) return { ok: false, reason: 'frequency_cap' };
    if (state.busy) return { ok: false, reason: 'ad_busy' };
    return { ok: true };
  }

  async function maybeShowInterstitial(ctx) {
    var elig = interstitialEligibility(ctx);
    if (!elig.ok) { log('interstitial skipped:', elig.reason); return { shown: false, reason: elig.reason }; }
    state.busy = true;
    state.lastInterstitialAt = Date.now();
    try {
      var admob = nativePlugin();
      if (admob) {
        if (!state.interstitialReady) await prepareInterstitial();
        if (!state.interstitialReady) return { shown: false, reason: 'not_loaded' };
        await admob.showInterstitial();
        state.interstitialReady = false;
        prepareInterstitial();
        return { shown: true };
      }
      await simulateAd('interstitial');
      return { shown: true, simulated: true };
    } catch (e) {
      log('interstitial error', e);
      return { shown: false, reason: 'error' };
    } finally {
      state.busy = false;
    }
  }

  // ---------------- Rewarded (always opt-in) ----------------
  async function showRewarded(placement, rewardText) {
    if (state.busy) return { rewarded: false, reason: 'ad_busy' };
    state.busy = true;
    try {
      var admob = nativePlugin();
      if (admob) {
        if (!state.rewardedReady) await prepareRewarded();
        if (!state.rewardedReady) return { rewarded: false, reason: 'not_loaded' };
        var res = null;
        try { res = await admob.showRewardVideoAd(); }
        catch (e) { log('rewarded error', e); state.rewardedReady = false; prepareRewarded(); return { rewarded: false, reason: 'error' }; }
        state.rewardedReady = false;
        prepareRewarded();
        var ok = !!(res && (res.amount > 0 || res.type || res.rewarded));
        return { rewarded: ok, placement: placement };
      }
      var sim = await simulateAd('rewarded', rewardText || placement);
      return { rewarded: !!sim.completed, simulated: true, placement: placement };
    } finally {
      state.busy = false;
    }
  }

  window.AdManager = {
    AD_CONFIG: AD_CONFIG,
    init: init,
    requestConsent: requestConsent,
    showPrivacyOptions: showPrivacyOptions,
    showBanner: showBanner,
    hideBanner: hideBanner,
    showRewarded: showRewarded,
    maybeShowInterstitial: maybeShowInterstitial,
    interstitialEligibility: interstitialEligibility,
    isNative: function () { return !!nativePlugin(); },
    isBusy: function () { return state.busy; },
    _state: state
  };
})();
