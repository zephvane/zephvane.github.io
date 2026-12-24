/* Bistro Empire - policy-compliant AdMob layer.
 * Rewarded-first: ads only play when the player explicitly taps a clearly labelled
 * "Watch Ad" button. No interstitials, no forced ads, no ad-overlapping UI.
 * Rewarded placements: investor_suitcase, turbo_boost, vip_limo, offline_double, daily_extra_attempt.
 * Bridges to @capacitor-community/admob when running inside the Capacitor WebView,
 * otherwise shows a clearly labelled 3-second simulated ad preview in the browser.
 */
(function () {
  'use strict';

  // Official Google AdMob ANDROID TEST unit IDs. Replace with real IDs before release.
  // Never ship test IDs to production; never use real IDs while developing (invalid traffic risk).
  const AD_CONFIG = {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/6300978111',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    interstitial: 'ca-app-pub-3940256099942544/1033173712', // reserved, intentionally unused
    useTestIds: true,
    simulatedSeconds: 3,
    bannerEnabled: true
  };

  const CONSENT_KEY = 'bistroEmpire.consent.v1';
  let initialized = false;
  let nativeReady = false;
  let adInProgress = false;
  let bannerVisible = false;

  function getNativeAdMob() {
    try {
      const cap = window.Capacitor;
      if (!cap || !cap.Plugins || !cap.Plugins.AdMob) return null;
      if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) return null;
      return cap.Plugins.AdMob;
    } catch (e) {
      return null;
    }
  }

  function log() {
    if (window.console && AD_CONFIG.useTestIds) {
      console.log.apply(console, ['[AdManager]'].concat(Array.prototype.slice.call(arguments)));
    }
  }

  /* ---------------- Consent (UMP) ---------------- */

  function readConsent() {
    try { return JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeConsent(obj) {
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(obj)); } catch (e) { /* ignore */ }
  }

  // Browser preview of a consent choice. In production the native UMP form replaces this.
  function showSimulatedConsent(isPrivacyOptions) {
    return new Promise(function (resolve) {
      const existing = document.getElementById('consent-modal');
      if (existing) existing.remove();
      const wrap = document.createElement('div');
      wrap.id = 'consent-modal';
      wrap.className = 'modal-backdrop consent-backdrop';
      wrap.innerHTML =
        '<div class="modal consent-card" role="dialog" aria-modal="true" aria-labelledby="consent-title">' +
        '<div class="modal-kicker">PRIVACY</div>' +
        '<h2 id="consent-title">' + (isPrivacyOptions ? 'Privacy Preferences' : 'Your privacy choices') + '</h2>' +
        '<p class="modal-text">This game is free and supported by ads. With your consent, ad partners may use data to show more relevant ads. You can play with non-personalized ads too, and change this anytime in Settings.</p>' +
        '<p class="sim-note">Preview only: on Android this screen is Google\'s UMP consent form.</p>' +
        '<div class="modal-actions column">' +
        '<button class="btn btn-primary" data-consent="personalized">Consent to personalized ads</button>' +
        '<button class="btn" data-consent="non_personalized">Use non-personalized ads</button>' +
        '</div></div>';
      document.body.appendChild(wrap);
      wrap.addEventListener('click', function (ev) {
        const btn = ev.target.closest('[data-consent]');
        if (!btn) return;
        const choice = btn.getAttribute('data-consent');
        writeConsent({ choice: choice, at: Date.now(), source: 'simulated' });
        wrap.remove();
        resolve({ status: choice, simulated: true });
      });
    });
  }

  async function requestConsent() {
    const native = getNativeAdMob();
    if (native && typeof native.requestConsentInfo === 'function') {
      try {
        let info = await native.requestConsentInfo();
        // ConsentStatus.REQUIRED === 'REQUIRED'
        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED' && typeof native.showConsentForm === 'function') {
          info = await native.showConsentForm();
        }
        const status = info && info.status ? info.status : 'UNKNOWN';
        writeConsent({ choice: status, at: Date.now(), source: 'ump', canRequestAds: !info || info.canRequestAds !== false });
        return { status: status, canRequestAds: !info || info.canRequestAds !== false, simulated: false };
      } catch (e) {
        log('consent error', e);
        // Fail safe: continue with non-personalized handling by the SDK defaults.
        return { status: 'ERROR', canRequestAds: true, simulated: false };
      }
    }
    const saved = readConsent();
    if (saved && saved.choice) return { status: saved.choice, canRequestAds: true, simulated: true };
    return showSimulatedConsent(false);
  }

  async function showPrivacyPreferences() {
    const native = getNativeAdMob();
    if (native) {
      try {
        if (typeof native.showPrivacyOptionsForm === 'function') {
          await native.showPrivacyOptionsForm();
          return { ok: true, simulated: false };
        }
        if (typeof native.resetConsentInfo === 'function') {
          await native.resetConsentInfo();
          const r = await requestConsent();
          return { ok: true, simulated: false, status: r.status };
        }
      } catch (e) {
        log('privacy options error', e);
      }
    }
    const r = await showSimulatedConsent(true);
    return { ok: true, simulated: true, status: r.status };
  }

  /* ---------------- Banner ---------------- */

  function setBannerPlaceholder(show) {
    const zone = document.getElementById('banner-safe-zone');
    if (!zone) return;
    zone.classList.toggle('banner-native', !show && bannerVisible);
    if (show) {
      zone.innerHTML = '<div class="banner-placeholder"><span class="ad-tag">Ad</span><span>Banner ad space (test) &middot; reserved safe zone</span></div>';
    } else {
      zone.innerHTML = '';
    }
  }

  async function showBanner() {
    if (!AD_CONFIG.bannerEnabled) return;
    const native = getNativeAdMob();
    if (native && typeof native.showBanner === 'function') {
      try {
        await native.showBanner({
          adId: AD_CONFIG.banner,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: AD_CONFIG.useTestIds
        });
        bannerVisible = true;
        setBannerPlaceholder(false);
        return;
      } catch (e) {
        log('banner error', e);
      }
    }
    bannerVisible = true;
    setBannerPlaceholder(true);
  }

  async function hideBanner() {
    const native = getNativeAdMob();
    if (native && typeof native.hideBanner === 'function') {
      try { await native.hideBanner(); } catch (e) { /* ignore */ }
    }
    bannerVisible = false;
    const zone = document.getElementById('banner-safe-zone');
    if (zone) zone.innerHTML = '';
  }

  /* ---------------- Rewarded ---------------- */

  function showSimulatedRewarded(placement) {
    return new Promise(function (resolve) {
      const wrap = document.createElement('div');
      wrap.className = 'modal-backdrop sim-ad-backdrop';
      wrap.id = 'sim-ad-modal';
      const total = AD_CONFIG.simulatedSeconds;
      wrap.innerHTML =
        '<div class="sim-ad" role="dialog" aria-modal="true" aria-label="Advertisement preview">' +
        '<div class="sim-ad-top"><span class="ad-tag">Ad</span><span class="sim-ad-label">Test advertisement preview</span>' +
        '<span class="sim-ad-timer" id="sim-ad-timer">Reward in ' + total + 's</span></div>' +
        '<div class="sim-ad-body"><div class="sim-ad-orbit"><span></span><span></span><span></span></div>' +
        '<div class="sim-ad-title">Your reward is loading</div>' +
        '<div class="sim-ad-sub">Placement: ' + String(placement || 'rewarded').replace(/[^a-z0-9_]/gi, '') + '</div></div>' +
        '<div class="sim-ad-progress"><div id="sim-ad-bar"></div></div>' +
        '<div class="sim-ad-actions"><button class="btn btn-small" id="sim-ad-cancel">Close without reward</button>' +
        '<button class="btn btn-primary hidden" id="sim-ad-claim">Claim reward</button></div>' +
        '</div>';
      document.body.appendChild(wrap);
      const timerEl = wrap.querySelector('#sim-ad-timer');
      const bar = wrap.querySelector('#sim-ad-bar');
      const claim = wrap.querySelector('#sim-ad-claim');
      const cancel = wrap.querySelector('#sim-ad-cancel');
      const start = performance.now();
      let finished = false;
      let done = false;

      const iv = setInterval(function () {
        const p = Math.min(1, (performance.now() - start) / (total * 1000));
        bar.style.width = (p * 100).toFixed(1) + '%';
        if (p >= 1) {
          if (!finished) {
            finished = true;
            timerEl.textContent = 'Reward ready';
            claim.classList.remove('hidden');
            cancel.classList.add('hidden');
          }
        } else {
          timerEl.textContent = 'Reward in ' + Math.ceil(total * (1 - p)) + 's';
        }
      }, 100);

      function finish(rewarded) {
        if (done) return;
        done = true;
        clearInterval(iv);
        wrap.remove();
        resolve({ rewarded: rewarded, simulated: true });
      }
      claim.addEventListener('click', function () { finish(true); });
      cancel.addEventListener('click', function () { finish(false); });
    });
  }

  async function showNativeRewarded(native) {
    let rewarded = false;
    const handles = [];
    const addL = async function (evt, cb) {
      try {
        const h = await native.addListener(evt, cb);
        if (h) handles.push(h);
      } catch (e) { /* ignore */ }
    };
    try {
      await native.prepareRewardVideoAd({ adId: AD_CONFIG.rewarded, isTesting: AD_CONFIG.useTestIds });
      const dismissed = new Promise(function (resolve) {
        addL('onRewardedVideoAdReward', function () { rewarded = true; });
        addL('onRewardedVideoAdDismissed', function () { resolve('dismissed'); });
        addL('onRewardedVideoAdFailedToShow', function () { resolve('failed'); });
      });
      const result = await native.showRewardVideoAd();
      // Some plugin versions resolve showRewardVideoAd with the reward item.
      if (result && (result.type || typeof result.amount !== 'undefined')) rewarded = true;
      const outcome = await Promise.race([
        dismissed,
        new Promise(function (r) { setTimeout(function () { r('timeout'); }, 180000); })
      ]);
      if (outcome === 'failed') return { rewarded: false, simulated: false, error: 'failed_to_show' };
      return { rewarded: rewarded, simulated: false };
    } catch (e) {
      log('rewarded error', e);
      return { rewarded: false, simulated: false, error: String(e && e.message || e) };
    } finally {
      handles.forEach(function (h) { try { h.remove(); } catch (e) { /* ignore */ } });
    }
  }

  // placement: string used for analytics/debug only
  async function showRewarded(placement) {
    if (adInProgress) return { rewarded: false, busy: true };
    adInProgress = true;
    document.body.classList.add('ad-showing');
    try {
      const native = getNativeAdMob();
      if (native && nativeReady && typeof native.prepareRewardVideoAd === 'function') {
        return await showNativeRewarded(native);
      }
      return await showSimulatedRewarded(placement);
    } finally {
      adInProgress = false;
      document.body.classList.remove('ad-showing');
    }
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    const native = getNativeAdMob();
    if (native && typeof native.initialize === 'function') {
      try {
        await native.initialize({ initializeForTesting: AD_CONFIG.useTestIds });
        nativeReady = true;
      } catch (e) {
        log('init error', e);
        nativeReady = false;
      }
    }
    await requestConsent();
    await showBanner();
  }

  window.AdManager = {
    AD_CONFIG: AD_CONFIG,
    init: init,
    requestConsent: requestConsent,
    showPrivacyPreferences: showPrivacyPreferences,
    showRewarded: showRewarded,
    showBanner: showBanner,
    hideBanner: hideBanner,
    isNative: function () { return !!getNativeAdMob(); },
    isAdInProgress: function () { return adInProgress; },
    getConsent: readConsent
  };
})();
