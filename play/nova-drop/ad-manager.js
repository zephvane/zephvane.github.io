/* Nova Drop - policy-compliant AdMob layer.
 * Bridges to @capacitor-community/admob when running inside the Capacitor Android shell;
 * otherwise shows a clearly labeled 3-second simulated ad preview in the browser.
 *
 * Compliance rules enforced here:
 *  - Rewarded ads are always opt-in, with the reward stated before the ad starts.
 *  - Interstitials only on the Game Over -> Play Again transition, never mid-play,
 *    never on the first run, frequency-capped at >= 180 s, and never right after a rewarded ad (< 60 s).
 *  - Banner lives in a dedicated 56px safe-zone container outside the playable chamber.
 *  - UMP consent requested on startup; Privacy Preferences available in Settings.
 */
(function () {
  'use strict';

  // Official Google AdMob ANDROID TEST unit IDs. Replace with real IDs before production release.
  const AD_CONFIG = {
    testing: true,
    androidAppId: 'ca-app-pub-3940256099942544~3347511713',
    banner: 'ca-app-pub-3940256099942544/6300978111',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    interstitialMinIntervalMs: 180000,
    postRewardedCooldownMs: 60000,
    simulatedDurationMs: 3000,
    bannerHeightPx: 56
  };

  const REWARDED_PLACEMENTS = {
    shake: { title: 'Cosmic Shake', reward: 'Pulse the chamber to settle gaps and spark chain merges' },
    vaporize: { title: 'Vaporize Smallest', reward: 'Clear all Tier 1–2 clutter orbs in a flash of stardust' },
    swap: { title: 'Swap Next Orb', reward: 'Reroll your current drop orb to a helpful tier' },
    revive: { title: 'Second Chance Revive', reward: 'Clear the top 35% of orbs and continue your run (1x per run)' },
    double_starlight: { title: '2x Starlight', reward: 'Double the Starlight you earned this run' },
    daily_extra_attempt: { title: 'Extra Daily Alchemy Try', reward: '+1 Daily Alchemy attempt today (max 2 per day)' }
  };

  const CONSENT_KEY = 'novadrop_consent_v1';
  const now = () => Date.now();

  const AdManager = {
    config: AD_CONFIG,
    native: null,
    isNative: false,
    initialized: false,
    consent: { status: 'UNKNOWN', canRequestAds: true, privacyOptionsRequired: false, simulated: true },
    lastInterstitialAt: 0,
    lastRewardedAt: 0,
    interstitialReady: false,
    rewardedReady: false,
    bannerShown: false,
    busy: false,
    log: [],

    _log(msg, data) {
      this.log.push({ t: new Date().toISOString(), msg, data });
      if (this.log.length > 200) this.log.shift();
    },

    _detectNative() {
      const C = window.Capacitor;
      if (!C) return null;
      try {
        if (C.Plugins && C.Plugins.AdMob) return C.Plugins.AdMob;
        if (typeof C.registerPlugin === 'function' && typeof C.isNativePlatform === 'function' && C.isNativePlatform()) {
          return C.registerPlugin('AdMob');
        }
      } catch (e) { this._log('native detect failed', String(e)); }
      return null;
    },

    async init() {
      if (this.initialized) return;
      this.initialized = true;
      this.native = this._detectNative();
      this.isNative = !!this.native;
      this._log('init', { native: this.isNative });
      if (this.isNative) {
        try {
          await this.native.initialize({ initializeForTesting: AD_CONFIG.testing });
        } catch (e) { this._log('AdMob.initialize failed', String(e)); }
      }
      await this.requestConsent();
      if (this.isNative) {
        this.prepareInterstitial();
        this.prepareRewarded();
      }
    },

    /* ---------------- UMP consent ---------------- */
    async requestConsent() {
      if (this.isNative && this.native) {
        try {
          const info = await this.native.requestConsentInfo({ tagForUnderAgeOfConsent: false });
          let status = info && info.status;
          if (info && info.isConsentFormAvailable && status === 'REQUIRED') {
            const after = await this.native.showConsentForm();
            if (after && after.status) status = after.status;
          }
          this.consent = {
            status: status || 'UNKNOWN',
            canRequestAds: info ? info.canRequestAds !== false : true,
            privacyOptionsRequired: !!(info && info.privacyOptionsRequirementStatus === 'REQUIRED'),
            simulated: false
          };
          this._log('ump native', this.consent);
          return this.consent;
        } catch (e) {
          this._log('ump native failed', String(e));
        }
      }
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null'); } catch (e) {}
      if (saved && saved.status) {
        this.consent = Object.assign({ simulated: true, canRequestAds: true, privacyOptionsRequired: true }, saved);
        return this.consent;
      }
      const personalized = await this._privacyDialog();
      this.consent = {
        status: 'OBTAINED_SIMULATED',
        canRequestAds: true,
        privacyOptionsRequired: true,
        simulated: true,
        personalized: !!personalized
      };
      try { localStorage.setItem(CONSENT_KEY, JSON.stringify(this.consent)); } catch (e) {}
      this._log('ump simulated', this.consent);
      return this.consent;
    },

    getConsentStatus() { return Object.assign({}, this.consent); },

    async showPrivacyOptions() {
      if (this.isNative && this.native && typeof this.native.showPrivacyOptionsForm === 'function') {
        try {
          await this.native.showPrivacyOptionsForm();
          return this.requestConsent();
        } catch (e) { this._log('privacy options native failed', String(e)); }
      }
      const personalized = await this._privacyDialog();
      this.consent = {
        status: 'OBTAINED_SIMULATED',
        canRequestAds: true,
        privacyOptionsRequired: true,
        simulated: true,
        personalized: !!personalized
      };
      try { localStorage.setItem(CONSENT_KEY, JSON.stringify(this.consent)); } catch (e) {}
      return this.consent;
    },

    _privacyDialog() {
      return new Promise((resolve) => {
        const overlay = document.getElementById('privacyModal');
        const btnYes = document.getElementById('privacyPersonalized');
        const btnNo = document.getElementById('privacyNonPersonalized');
        if (!overlay || !btnYes || !btnNo) { resolve(true); return; }
        overlay.classList.remove('hidden');
        const done = (val) => {
          btnYes.removeEventListener('click', onYes);
          btnNo.removeEventListener('click', onNo);
          overlay.classList.add('hidden');
          resolve(val);
        };
        const onYes = () => done(true);
        const onNo = () => done(false);
        btnYes.addEventListener('click', onYes);
        btnNo.addEventListener('click', onNo);
      });
    },

    /* ---------------- Banner (56px isolated safe zone) ---------------- */
    async showBanner() {
      if (this.bannerShown) return;
      this.bannerShown = true;
      const zone = document.getElementById('bannerZone');
      if (this.isNative && this.native) {
        try {
          await this.native.showBanner({
            adId: AD_CONFIG.banner,
            adSize: 'ADAPTIVE_BANNER',
            position: 'BOTTOM_CENTER',
            margin: 0,
            isTesting: AD_CONFIG.testing,
            npa: this.consent.personalized === false
          });
          if (zone) zone.classList.add('native');
          return;
        } catch (e) { this._log('native banner failed', String(e)); }
      }
      if (zone) {
        zone.classList.add('sim');
        zone.innerHTML = '<div class="banner-sim"><span class="banner-tag">AD</span><span>AdMob Test Banner · 56px Safe Zone</span></div>';
      }
    },

    async hideBanner() {
      this.bannerShown = false;
      const zone = document.getElementById('bannerZone');
      if (this.isNative && this.native) {
        try { await this.native.hideBanner(); } catch (e) {}
      }
      if (zone) {
        zone.classList.remove('sim', 'native');
        zone.innerHTML = '';
      }
    },

    /* ---------------- Interstitial (strictly gated) ---------------- */
    async prepareInterstitial() {
      if (!(this.isNative && this.native)) { this.interstitialReady = true; return; }
      try {
        await this.native.prepareInterstitial({
          adId: AD_CONFIG.interstitial,
          isTesting: AD_CONFIG.testing,
          npa: this.consent.personalized === false
        });
        this.interstitialReady = true;
      } catch (e) {
        this.interstitialReady = false;
        this._log('prepareInterstitial failed', String(e));
      }
    },

    canShowInterstitial(ctx) {
      ctx = ctx || {};
      if (!this.consent.canRequestAds) return { ok: false, reason: 'no_consent' };
      if (ctx.placement !== 'gameover_play_again') return { ok: false, reason: 'placement_not_allowed' };
      if (ctx.inPlay) return { ok: false, reason: 'mid_play' };
      if (!(ctx.runsCompleted >= 2)) return { ok: false, reason: 'first_run' };
      const t = now();
      if (this.lastInterstitialAt && (t - this.lastInterstitialAt < AD_CONFIG.interstitialMinIntervalMs)) {
        return { ok: false, reason: 'frequency_cap' };
      }
      if (this.lastRewardedAt && (t - this.lastRewardedAt < AD_CONFIG.postRewardedCooldownMs)) {
        return { ok: false, reason: 'recent_rewarded' };
      }
      if (this.busy) return { ok: false, reason: 'busy' };
      return { ok: true };
    },

    async showInterstitial(ctx) {
      const check = this.canShowInterstitial(ctx);
      if (!check.ok) {
        this._log('interstitial skipped', check.reason);
        return { shown: false, reason: check.reason };
      }
      this.busy = true;
      try {
        if (this.isNative && this.native) {
          if (!this.interstitialReady) await this.prepareInterstitial();
          if (this.interstitialReady) {
            await this.native.showInterstitial();
            this.lastInterstitialAt = now();
            this.interstitialReady = false;
            this.prepareInterstitial();
            return { shown: true };
          }
          return { shown: false, reason: 'not_loaded' };
        }
        const res = await this._simulateAd({
          kind: 'interstitial',
          title: 'Interstitial Ad',
          subtitle: 'Between-run break (min 180s cooldown)'
        });
        if (res.completed) this.lastInterstitialAt = now();
        return { shown: !!res.completed };
      } catch (e) {
        this._log('interstitial error', String(e));
        return { shown: false, reason: 'error' };
      } finally {
        this.busy = false;
      }
    },

    /* ---------------- Rewarded (opt-in only) ---------------- */
    async prepareRewarded() {
      if (!(this.isNative && this.native)) { this.rewardedReady = true; return; }
      try {
        await this.native.prepareRewardVideoAd({
          adId: AD_CONFIG.rewarded,
          isTesting: AD_CONFIG.testing,
          npa: this.consent.personalized === false
        });
        this.rewardedReady = true;
      } catch (e) {
        this.rewardedReady = false;
        this._log('prepareRewarded failed', String(e));
      }
    },

    async showRewarded(placement) {
      const info = REWARDED_PLACEMENTS[placement];
      if (!info) return { rewarded: false, reason: 'unknown_placement' };
      if (!this.consent.canRequestAds) return { rewarded: false, reason: 'no_consent' };
      if (this.busy) return { rewarded: false, reason: 'busy' };
      this.busy = true;
      try {
        if (this.isNative && this.native) {
          if (!this.rewardedReady) await this.prepareRewarded();
          if (!this.rewardedReady) return { rewarded: false, reason: 'not_loaded' };
          const r = await this.native.showRewardVideoAd();
          const rewarded = !!(r && (r.amount > 0 || r.type));
          if (rewarded) this.lastRewardedAt = now();
          this.rewardedReady = false;
          this.prepareRewarded();
          return { rewarded, placement };
        }
        const res = await this._simulateAd({
          kind: 'rewarded',
          title: info.title,
          subtitle: info.reward
        });
        if (res.completed) this.lastRewardedAt = now();
        return { rewarded: !!res.completed, placement };
      } catch (e) {
        this._log('rewarded error', String(e));
        return { rewarded: false, reason: 'error' };
      } finally {
        this.busy = false;
      }
    },

    _simulateAd(opts) {
      return new Promise((resolve) => {
        const modal = document.getElementById('adModal');
        const stage = document.getElementById('adStage');
        const titleEl = document.getElementById('adTitle');
        const subEl = document.getElementById('adSubtitle');
        const countEl = document.getElementById('adCountdown');
        const barEl = document.getElementById('adProgress');
        const closeBtn = document.getElementById('adClose');
        if (!modal || !closeBtn) { resolve({ completed: true }); return; }

        if (stage) stage.dataset.kind = opts.kind || 'rewarded';
        if (titleEl) titleEl.textContent = opts.title || 'Ad Preview';
        if (subEl) subEl.textContent = opts.subtitle || '';
        closeBtn.disabled = true;
        closeBtn.textContent = 'Please wait…';
        modal.classList.remove('hidden');

        const dur = AD_CONFIG.simulatedDurationMs;
        const t0 = performance.now();
        let finished = false;
        let rafId = 0;

        const tick = (t) => {
          const elapsed = t - t0;
          const pct = Math.min(1, elapsed / dur);
          const left = Math.max(0, Math.ceil((dur - elapsed) / 1000));
          if (barEl) barEl.style.width = (pct * 100).toFixed(1) + '%';
          if (countEl) countEl.textContent = left > 0 ? left + 's' : 'Done';
          if (elapsed >= dur) {
            finished = true;
            closeBtn.disabled = false;
            closeBtn.textContent = opts.kind === 'rewarded' ? 'Claim Reward' : 'Continue';
            return;
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);

        const onClose = () => {
          if (!finished) return;
          cancelAnimationFrame(rafId);
          closeBtn.removeEventListener('click', onClose);
          modal.classList.add('hidden');
          resolve({ completed: true });
        };
        closeBtn.addEventListener('click', onClose);
      });
    }
  };

  window.AdManager = AdManager;
})();
