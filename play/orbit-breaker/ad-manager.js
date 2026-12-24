/* Orbit Breaker - policy-compliant AdMob layer.
 * Bridges to @capacitor-community/admob when running inside the Capacitor Android shell;
 * otherwise shows a clearly labeled 3-second simulated ad preview in the browser.
 *
 * Compliance rules enforced here:
 *  - Rewarded ads are always opt-in, with the reward stated before the ad starts.
 *  - Interstitials only on the Game Over -> Play Again transition, never mid-combat,
 *    never on the first run, frequency-capped at >= 180 s, and never right after a rewarded ad (< 60 s).
 *  - Banner lives in a dedicated 56px safe-zone container outside the playable canvas.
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
    revive: { title: 'Revive', reward: 'Restore 100% HP, blast away nearby enemies and get 3s of invincibility' },
    double_coins: { title: '2x Coins', reward: 'Double the coins you earned this run' },
    reroll: { title: 'Reroll Upgrades', reward: 'Get 3 new upgrade choices' },
    daily_extra_attempt: { title: 'Extra Daily Gauntlet Try', reward: '+1 Daily Gauntlet attempt today (max 2 per day)' }
  };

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
          if (info && info.isConsentFormAvailable && (status === 'REQUIRED')) {
            const after = await this.native.showConsentForm();
            if (after && after.status) status = after.status;
          }
          this.consent = {
            status: status || 'UNKNOWN',
            canRequestAds: info ? info.canRequestAds !== false : true,
            privacyOptionsRequired: !!(info && info.privacyOptionsRequirementStatus === 'REQUIRED'),
            simulated: false
          };
          this._log('consent (native)', this.consent);
          return this.consent;
        } catch (e) {
          this._log('consent native failed', String(e));
        }
      }
      // Browser / fallback: simulated consent state persisted locally.
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem('orbitBreaker.consent') || 'null'); } catch (e) {}
      if (saved && saved.status) {
        this.consent = Object.assign({ simulated: true, canRequestAds: true, privacyOptionsRequired: true }, saved);
      } else {
        this.consent = { status: 'NOT_REQUIRED_SIMULATED', canRequestAds: true, privacyOptionsRequired: true, simulated: true, personalized: true };
      }
      this._log('consent (simulated)', this.consent);
      return this.consent;
    },

    getConsentStatus() { return Object.assign({}, this.consent); },

    async showPrivacyOptions() {
      if (this.isNative && this.native && typeof this.native.showPrivacyOptionsForm === 'function') {
        try {
          await this.native.showPrivacyOptionsForm();
          await this.requestConsent();
          return { native: true, consent: this.getConsentStatus() };
        } catch (e) { this._log('privacy options native failed', String(e)); }
      }
      // Simulated privacy preferences dialog
      const personalized = await this._privacyDialog();
      this.consent = { status: 'OBTAINED_SIMULATED', canRequestAds: true, privacyOptionsRequired: true, simulated: true, personalized };
      try { localStorage.setItem('orbitBreaker.consent', JSON.stringify(this.consent)); } catch (e) {}
      return { native: false, consent: this.getConsentStatus() };
    },

    _privacyDialog() {
      return new Promise((resolve) => {
        const overlay = document.getElementById('privacyModal');
        if (!overlay) { resolve(true); return; }
        overlay.classList.remove('hidden');
        const yes = document.getElementById('privacyPersonalized');
        const no = document.getElementById('privacyNonPersonalized');
        const done = (val) => {
          overlay.classList.add('hidden');
          yes.removeEventListener('click', onYes);
          no.removeEventListener('click', onNo);
          resolve(val);
        };
        const onYes = () => done(true);
        const onNo = () => done(false);
        yes.addEventListener('click', onYes);
        no.addEventListener('click', onNo);
      });
    },

    /* ---------------- Banner (bottom safe zone) ---------------- */
    async showBanner() {
      const zone = document.getElementById('bannerZone');
      if (this.bannerShown) return;
      this.bannerShown = true;
      if (this.isNative && this.native) {
        try {
          await this.native.showBanner({
            adId: AD_CONFIG.banner,
            adSize: 'ADAPTIVE_BANNER',
            position: 'BOTTOM_CENTER',
            margin: 0,
            isTesting: AD_CONFIG.testing
          });
          if (zone) zone.classList.add('native');
          this._log('banner shown (native)');
          return;
        } catch (e) { this._log('banner native failed', String(e)); }
      }
      if (zone) {
        zone.classList.add('sim');
        zone.innerHTML = '<div class="banner-sim"><span class="ad-tag">Ad</span><span class="banner-sim-text">Banner placeholder · test mode</span></div>';
      }
    },

    async hideBanner() {
      this.bannerShown = false;
      if (this.isNative && this.native) { try { await this.native.hideBanner(); } catch (e) {} }
      const zone = document.getElementById('bannerZone');
      if (zone) { zone.classList.remove('sim'); zone.innerHTML = ''; }
    },

    /* ---------------- Interstitial ---------------- */
    async prepareInterstitial() {
      if (!(this.isNative && this.native)) { this.interstitialReady = true; return; }
      try {
        await this.native.prepareInterstitial({ adId: AD_CONFIG.interstitial, isTesting: AD_CONFIG.testing });
        this.interstitialReady = true;
      } catch (e) { this.interstitialReady = false; this._log('prepare interstitial failed', String(e)); }
    },

    /* ctx: { placement: 'gameover_play_again', runsCompleted: number, inCombat: boolean } */
    canShowInterstitial(ctx) {
      ctx = ctx || {};
      if (ctx.placement !== 'gameover_play_again') return { ok: false, reason: 'placement_not_allowed' };
      if (ctx.inCombat) return { ok: false, reason: 'mid_combat' };
      if (!(ctx.runsCompleted >= 2)) return { ok: false, reason: 'first_run' };
      const t = now();
      if (t - this.lastInterstitialAt < AD_CONFIG.interstitialMinIntervalMs) return { ok: false, reason: 'frequency_cap' };
      if (t - this.lastRewardedAt < AD_CONFIG.postRewardedCooldownMs) return { ok: false, reason: 'recent_rewarded' };
      if (this.busy) return { ok: false, reason: 'busy' };
      return { ok: true, reason: 'ok' };
    },

    async showInterstitial(ctx) {
      const check = this.canShowInterstitial(ctx);
      if (!check.ok) { this._log('interstitial skipped', check.reason); return { shown: false, reason: check.reason }; }
      this.busy = true;
      this.lastInterstitialAt = now();
      try {
        if (this.isNative && this.native) {
          if (!this.interstitialReady) await this.prepareInterstitial();
          if (this.interstitialReady) {
            await this.native.showInterstitial();
            this.interstitialReady = false;
            this.prepareInterstitial();
            return { shown: true, native: true };
          }
          return { shown: false, reason: 'not_loaded' };
        }
        await this._simulateAd({ kind: 'interstitial', title: 'Interstitial', subtitle: 'Break between runs' });
        return { shown: true, native: false };
      } catch (e) {
        this._log('interstitial error', String(e));
        return { shown: false, reason: 'error' };
      } finally {
        this.busy = false;
      }
    },

    /* ---------------- Rewarded ---------------- */
    async prepareRewarded() {
      if (!(this.isNative && this.native)) { this.rewardedReady = true; return; }
      try {
        await this.native.prepareRewardVideoAd({ adId: AD_CONFIG.rewarded, isTesting: AD_CONFIG.testing });
        this.rewardedReady = true;
      } catch (e) { this.rewardedReady = false; this._log('prepare rewarded failed', String(e)); }
    },

    /* placement: 'revive' | 'double_coins' | 'reroll' | 'daily_extra_attempt'. Always opt-in: the caller shows a labeled button. */
    async showRewarded(placement) {
      const info = REWARDED_PLACEMENTS[placement];
      if (!info) return { rewarded: false, reason: 'unknown_placement' };
      if (this.busy) return { rewarded: false, reason: 'busy' };
      this.busy = true;
      try {
        if (this.isNative && this.native) {
          if (!this.rewardedReady) await this.prepareRewarded();
          if (!this.rewardedReady) { this.busy = false; return { rewarded: false, reason: 'not_loaded' }; }
          const res = await this.native.showRewardVideoAd();
          this.rewardedReady = false;
          this.prepareRewarded();
          const rewarded = !!(res && (res.type || res.amount));
          if (rewarded) this.lastRewardedAt = now();
          return { rewarded, native: true };
        }
        const res = await this._simulateAd({ kind: 'rewarded', title: 'Rewarded Video · ' + info.title, subtitle: 'Reward: ' + info.reward });
        if (res.completed) this.lastRewardedAt = now();
        return { rewarded: !!res.completed, native: false };
      } catch (e) {
        this._log('rewarded error', String(e));
        return { rewarded: false, reason: 'error' };
      } finally {
        this.busy = false;
      }
    },

    /* ---------------- Simulated ad preview (browser) ---------------- */
    _simulateAd(opts) {
      return new Promise((resolve) => {
        const modal = document.getElementById('adModal');
        if (!modal) { resolve({ completed: false }); return; }
        const title = document.getElementById('adTitle');
        const sub = document.getElementById('adSubtitle');
        const count = document.getElementById('adCountdown');
        const bar = document.getElementById('adProgress');
        const closeBtn = document.getElementById('adClose');
        const stage = document.getElementById('adStage');
        title.textContent = opts.title;
        sub.textContent = opts.subtitle;
        stage.dataset.kind = opts.kind;
        closeBtn.disabled = true;
        closeBtn.textContent = opts.kind === 'rewarded' ? 'Reward in 3s' : 'Please wait…';
        modal.classList.remove('hidden');
        document.body.classList.add('ad-open');
        const dur = AD_CONFIG.simulatedDurationMs;
        const start = performance.now();
        let finished = false;
        const tick = () => {
          const el = performance.now() - start;
          const left = Math.max(0, dur - el);
          count.textContent = Math.ceil(left / 1000) + 's';
          bar.style.width = Math.min(100, (el / dur) * 100) + '%';
          if (left <= 0) {
            finished = true;
            closeBtn.disabled = false;
            closeBtn.textContent = opts.kind === 'rewarded' ? 'Claim Reward' : 'Continue';
            count.textContent = 'Done';
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        const onClose = () => {
          if (!finished) return;
          closeBtn.removeEventListener('click', onClose);
          modal.classList.add('hidden');
          document.body.classList.remove('ad-open');
          resolve({ completed: true });
        };
        closeBtn.addEventListener('click', onClose);
      });
    }
  };

  window.AD_CONFIG = AD_CONFIG;
  window.AdManager = AdManager;
})();
