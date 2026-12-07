/* ============================================================================
 * WorkBuddy MarbleDust: Monochrome WebGL Particle Sculpture Engine
 * Inspired by Rice-dog/code-codex (MIT) & React Bits Pro Particle Image
 * ----------------------------------------------------------------------------
 * - Importance-sampled luminance + Sobel-edge particle cloud (zero grid moire)
 * - Stateless WebGL vertex-shader gas-stirring pointer wake & ambient drift
 * - Smooth fluid-arc morphing across multiple classical marble sculptures
 * - Dual-theme monochrome calibration (obsidian silver-dust / alabaster ink)
 * - Minimal single-row floating controller with 1-click Dark/Light toggle
 * - Graceful Canvas 2D fallback, visibility pause & clean destroy() lifecycle
 * ============================================================================ */
(function (global) {
  'use strict';

  function mountWorkBuddyMarbleDust(options) {
    var container = options.container;
    var rawImages = Array.isArray(options.images) ? options.images.filter(function (it) { return it && it.src; }) : [];
    var config = options.config || {};
    var initialMode = options.mode === 'light' ? 'light' : 'dark';
    var onToggleMode = typeof options.onToggleMode === 'function' ? options.onToggleMode : null;
    var switcherPosition = options.switcherPosition === 'bottom-left' ? 'bottom-left' : 'bottom-right';
    if (!container || !rawImages.length) {
      return {
        setMode: function () {},
        step: function () {},
        switchTo: function () {},
        toggleAutoSwitch: function () {},
        destroy: function () {},
      };
    }

    var M = Math;
    var TAU = M.PI * 2;
    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var POINTER_SEGMENTS = 32;
    var FLOW_STEP = 1 / 64;
    var LIFE_SEC = 1.05;
    var LIFE_JITTER = 0.14;
    var MAX_LIFE = LIFE_SEC + LIFE_JITTER;
    var POINTER_SAMPLE_SEC = MAX_LIFE / POINTER_SEGMENTS;
    var POINTER_IDLE_SEC = 0.18;
    var MASS_BUCKETS = 4096;
    var STORAGE_KEY = 'WBMarbleDustState';

    var destroyed = false;
    var cleanups = [];

    function on(target, event, handler, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(event, handler, opts);
      cleanups.push(function () {
        try { target.removeEventListener(event, handler, opts); } catch (_) {}
      });
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : v > hi ? hi : v;
    }

    function smoother01(v) {
      var t = clamp(v, 0, 1);
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function hashUint32(v) {
      var x = v >>> 0;
      x ^= x >>> 16;
      x = M.imul(x, 0x7feb352d) >>> 0;
      x ^= x >>> 15;
      x = M.imul(x, 0x846ca68b) >>> 0;
      x ^= x >>> 16;
      return x >>> 0;
    }

    function hash01(seed) {
      var s = M.sin(seed * 91.317 + 17.13) * 47453.5453;
      return s - M.floor(s);
    }

    function computeAdaptiveParticleCount() {
      var configured = Number(config.particleCount) || 145000;
      var w = window.innerWidth || 1280;
      var mem = Number(navigator.deviceMemory || 8);
      var cap = configured;
      if (w < 840) cap = M.min(cap, 64000);
      else if (w < 1180) cap = M.min(cap, 108000);
      if (mem <= 4) cap = M.min(cap, 72000);
      return clamp(M.round(cap), 16000, 220000);
    }

    var settings = {
      particleCount: computeAdaptiveParticleCount(),
      particleSize: clamp(Number(config.particleSize != null ? config.particleSize : 1.72) || 1.72, 1.0, 3.2),
      particleOpacity: clamp(Number(config.particleOpacity != null ? config.particleOpacity : 0.96) || 0.96, 0.25, 1.0),
      underlayOpacityDark: clamp(Number(config.underlayOpacityDark != null ? config.underlayOpacityDark : 0.30) || 0.30, 0, 0.8),
      underlayOpacityLight: clamp(Number(config.underlayOpacityLight != null ? config.underlayOpacityLight : 0.14) || 0.14, 0, 0.5),
      speed: clamp(Number(config.speed != null ? config.speed : 0.62) || 0.62, 0.1, 2.0),
      noiseScale: clamp(Number(config.noiseScale != null ? config.noiseScale : 0.00018) || 0.00018, 0.00002, 0.002),
      noiseStrength: clamp(Number(config.noiseStrength != null ? config.noiseStrength : 0.0052) || 0.0052, 0.0, 0.05),
      damping: clamp(Number(config.damping != null ? config.damping : 0.9918) || 0.9918, 0.94, 0.998),
      ambientCycle: clamp(Number(config.ambientCycle != null ? config.ambientCycle : 76) || 76, 15, 160),
      cursorStrength: clamp(Number(config.cursorStrength != null ? config.cursorStrength : 34) || 34, 0, 100),
      cursorInteraction: config.cursorInteraction !== false,
      autoSwitch: config.autoSwitch !== false,
      imageDurationSec: clamp(Number(config.imageDurationSeconds != null ? config.imageDurationSeconds : 32) || 32, 6, 300),
      morphDurationSec: clamp(Number(config.morphDurationSeconds != null ? config.morphDurationSeconds : 3.0) || 3.0, 0.8, 6.0),
      introDurationSec: clamp(Number(config.introDurationSeconds != null ? config.introDurationSeconds : 1.9) || 1.9, 0.5, 5.0),
      introSpread: clamp(Number(config.introSpread != null ? config.introSpread : 0.88) || 0.88, 0.2, 1.6),
      dprCap: clamp(Number(config.dprCap != null ? config.dprCap : 1.5) || 1.5, 1.0, 2.0),
      darkBg: config.darkBackground || '#050608',
      lightBg: config.lightBackground || '#f4f4f6',
      showSwitcher: config.showSwitcher !== false,
    };

    function calcCursorScales(cursorStrength) {
      var base = clamp(cursorStrength, 0, 40);
      var ratio = M.max(base / 0.64, 0);
      var ext = M.max(ratio / 15.625, 1);
      var extreme = M.max(ratio / 31.25, 1);
      var over = M.max(cursorStrength / 40, 1);
      var highScale = M.pow(M.max(ratio, 1), 0.45) * M.pow(ext, 0.28) * M.pow(extreme, 0.32) * M.pow(over, 0.45);
      var stepScale = M.pow(M.max(ratio, 1), 0.35) * M.pow(ext, 0.18) * M.pow(extreme, 0.22) * M.pow(over, 0.35);
      var strength = 4.0 * (ratio < 1 ? ratio : M.pow(M.max(ratio, 1), 0.55)) * M.pow(ext, 0.30) * M.pow(extreme, 0.34) * over;
      var wakeLen = M.pow(M.max(ratio, 1), 0.12) * M.pow(ext, 0.16) * M.pow(extreme, 0.20);
      return {
        highScale: highScale,
        stepScale: stepScale,
        strength: strength,
        wakeLen: wakeLen,
        sqrtStrength: M.sqrt(M.max(strength, 0)),
      };
    }

    var cursorScales = calcCursorScales(settings.cursorStrength);
    var dampingRate = M.log(settings.damping) / FLOW_STEP;

    function loadSessionState() {
      try {
        var raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    }

    function saveSessionState() {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
          index: activeIndex,
          autoSwitch: autoSwitchEnabled,
        }));
      } catch (_) {}
    }

    var savedState = loadSessionState();
    var activeIndex = 0;
    if (savedState && Number.isInteger(savedState.index) && rawImages.length > 1) {
      activeIndex = ((savedState.index % rawImages.length) + rawImages.length) % rawImages.length;
    }
    var autoSwitchEnabled = savedState && typeof savedState.autoSwitch === 'boolean' && rawImages.length > 1
      ? savedState.autoSwitch
      : settings.autoSwitch;

    // Build DOM layers inside #wb-marbledust-bg (ping-pong underlays prevent swap flash)
    container.innerHTML = '';
    container.style.backgroundColor = initialMode === 'dark' ? settings.darkBg : settings.lightBg;

    var underlayA = document.createElement('img');
    underlayA.className = 'wbmd-underlay';
    underlayA.alt = '';
    underlayA.decoding = 'async';
    underlayA.setAttribute('aria-hidden', 'true');

    var underlayB = document.createElement('img');
    underlayB.className = 'wbmd-underlay';
    underlayB.alt = '';
    underlayB.decoding = 'async';
    underlayB.setAttribute('aria-hidden', 'true');

    var activeUnderlay = underlayA;
    var outgoingUnderlay = underlayB;

    var canvas = document.createElement('canvas');
    canvas.className = 'wbmd-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    var vignette = document.createElement('div');
    vignette.className = 'wbmd-vignette';
    vignette.setAttribute('aria-hidden', 'true');

    container.appendChild(underlayA);
    container.appendChild(underlayB);
    container.appendChild(canvas);
    container.appendChild(vignette);

    // Ultra-clean minimal floating sculpture & appearance controller (auto-collapses when idle)
    var switcherEl = null;
    var switcherIndexEl = null;
    var switcherTitleEl = null;
    var switcherModeBtn = null;
    var switcherPlayBtn = null;
    var switcherIdleTimer = 0;
    var switcherHovered = false;
    var currentMode = initialMode;
    var SWITCHER_IDLE_MS = 3000;

    function clearSwitcherIdleTimer() {
      if (switcherIdleTimer) {
        clearTimeout(switcherIdleTimer);
        switcherIdleTimer = 0;
      }
    }

    function scheduleSwitcherCollapse(delayMs) {
      clearSwitcherIdleTimer();
      if (!switcherEl || destroyed || switcherHovered) return;
      switcherIdleTimer = setTimeout(function () {
        switcherIdleTimer = 0;
        if (!switcherEl || destroyed || switcherHovered) return;
        if (switcherEl.contains(document.activeElement)) return;
        switcherEl.classList.add('is-collapsed');
      }, delayMs != null ? delayMs : SWITCHER_IDLE_MS);
    }

    function wakeSwitcher(autoCollapse) {
      if (!switcherEl || destroyed) return;
      switcherEl.classList.remove('is-collapsed');
      if (autoCollapse !== false) scheduleSwitcherCollapse(SWITCHER_IDLE_MS);
    }

    function mountSwitcher() {
      var existing = document.getElementById('wb-marbledust-switcher');
      if (existing) existing.remove();
      if (!settings.showSwitcher) return;

      var nav = document.createElement('aside');
      nav.id = 'wb-marbledust-switcher';
      nav.className = 'wbmd-switcher wbmd-switcher--' + switcherPosition;
      nav.setAttribute('aria-label', 'MarbleDust 雕塑与明暗切换栏');

      var controls = document.createElement('div');
      controls.className = 'wbmd-switcher__controls';

      if (rawImages.length > 1) {
        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'wbmd-switcher__btn';
        prevBtn.setAttribute('aria-label', '上一尊雕塑');
        prevBtn.title = '上一尊雕塑 ([)';
        prevBtn.innerHTML = '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 3.6L5.4 8l4.4 4.4"/></svg>';
        prevBtn.addEventListener('click', function () { wakeSwitcher(true); stepImage(-1, true); });
        controls.appendChild(prevBtn);
      }

      var trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'wbmd-switcher__label-btn';
      trigger.title = rawImages.length > 1 ? '点击切换下一尊雕塑' : '当前雕塑';
      if (rawImages.length > 1) {
        trigger.addEventListener('click', function () { wakeSwitcher(true); stepImage(1, true); });
      }

      var idxSpan = document.createElement('span');
      idxSpan.className = 'wbmd-switcher__index';

      var titleSpan = document.createElement('span');
      titleSpan.className = 'wbmd-switcher__title';

      trigger.appendChild(idxSpan);
      trigger.appendChild(titleSpan);
      controls.appendChild(trigger);

      if (rawImages.length > 1) {
        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'wbmd-switcher__btn';
        nextBtn.setAttribute('aria-label', '下一尊雕塑');
        nextBtn.title = '下一尊雕塑 (])';
        nextBtn.innerHTML = '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 3.6L10.6 8l-4.4 4.4"/></svg>';
        nextBtn.addEventListener('click', function () { wakeSwitcher(true); stepImage(1, true); });
        controls.appendChild(nextBtn);
      }

      var sep = document.createElement('span');
      sep.className = 'wbmd-switcher__sep';
      sep.setAttribute('aria-hidden', 'true');
      controls.appendChild(sep);

      var modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = 'wbmd-switcher__btn';
      modeBtn.addEventListener('click', function () {
        wakeSwitcher(true);
        if (onToggleMode) onToggleMode();
        else setMode(currentMode === 'dark' ? 'light' : 'dark');
      });
      controls.appendChild(modeBtn);

      var playBtn = null;
      if (rawImages.length > 1) {
        playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'wbmd-switcher__btn';
        playBtn.addEventListener('click', function () { wakeSwitcher(true); toggleAutoSwitch(); });
        controls.appendChild(playBtn);
      }

      var handleBtn = document.createElement('button');
      handleBtn.type = 'button';
      handleBtn.className = 'wbmd-switcher__handle';
      handleBtn.setAttribute('aria-label', '展开或收起 MarbleDust 控制胶囊');
      handleBtn.title = 'MarbleDust 控制胶囊';
      handleBtn.innerHTML = '<svg viewBox="0 0 16 16" width="11.5" height="11.5" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"><path d="M8 2.2L10.1 5.9L13.8 8L10.1 10.1L8 13.8L5.9 10.1L2.2 8L5.9 5.9Z"/></svg>';
      handleBtn.addEventListener('click', function () {
        if (nav.classList.contains('is-collapsed')) {
          wakeSwitcher(true);
        } else {
          switcherHovered = false;
          clearSwitcherIdleTimer();
          nav.classList.add('is-collapsed');
        }
      });

      if (switcherPosition === 'bottom-left') {
        nav.appendChild(handleBtn);
        nav.appendChild(controls);
      } else {
        nav.appendChild(controls);
        nav.appendChild(handleBtn);
      }

      nav.addEventListener('mouseenter', function () {
        switcherHovered = true;
        clearSwitcherIdleTimer();
        nav.classList.remove('is-collapsed');
      });
      nav.addEventListener('mouseleave', function () {
        switcherHovered = false;
        scheduleSwitcherCollapse(SWITCHER_IDLE_MS);
      });
      nav.addEventListener('focusin', function () {
        clearSwitcherIdleTimer();
        nav.classList.remove('is-collapsed');
      });
      nav.addEventListener('focusout', function () {
        setTimeout(function () {
          if (!switcherHovered && switcherEl && !switcherEl.contains(document.activeElement)) {
            scheduleSwitcherCollapse(1400);
          }
        }, 0);
      });

      document.body.appendChild(nav);
      switcherEl = nav;
      switcherIndexEl = idxSpan;
      switcherTitleEl = titleSpan;
      switcherModeBtn = modeBtn;
      switcherPlayBtn = playBtn;
      syncSwitcherUI();
      scheduleSwitcherCollapse(3400);
    }

    function syncSwitcherUI() {
      if (!switcherEl) return;
      var item = rawImages[activeIndex];
      var cur = String(activeIndex + 1).padStart(2, '0');
      var tot = String(rawImages.length).padStart(2, '0');
      if (switcherIndexEl) {
        switcherIndexEl.textContent = rawImages.length > 1 ? (cur + '/' + tot) : '01';
      }
      if (switcherTitleEl) {
        switcherTitleEl.textContent = item.title || 'Sculpture';
      }
      if (switcherModeBtn) {
        var isDark = currentMode === 'dark';
        switcherModeBtn.setAttribute('aria-label', isDark ? '切换为浅色石膏模式' : '切换为深色黑曜石模式');
        switcherModeBtn.title = isDark ? '切换浅色模式' : '切换深色模式';
        switcherModeBtn.innerHTML = isDark
          ? '<svg viewBox="0 0 16 16" width="11.5" height="11.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="2.7"/><path d="M8 2v1.3M8 12.7V14M2 8h1.3M12.7 8H14M3.75 3.75l.95.95M11.3 11.3l.95.95M12.25 3.75l-.95.95M4.7 11.3l-.95.95"/></svg>'
          : '<svg viewBox="0 0 16 16" width="11.5" height="11.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12.9 10.2A5.2 5.2 0 0 1 5.8 3.1a5.4 5.4 0 1 0 7.1 7.1z"/></svg>';
      }
      if (switcherPlayBtn) {
        switcherPlayBtn.setAttribute('aria-label', autoSwitchEnabled ? '暂停自动轮播' : '开启自动轮播');
        switcherPlayBtn.title = autoSwitchEnabled ? '暂停自动轮播' : '开启自动轮播';
        switcherPlayBtn.classList.toggle('is-paused', !autoSwitchEnabled);
        switcherPlayBtn.innerHTML = autoSwitchEnabled
          ? '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor"><rect x="4.2" y="3.2" width="2.4" height="9.6" rx="0.8"/><rect x="9.4" y="3.2" width="2.4" height="9.6" rx="0.8"/></svg>'
          : '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor"><path d="M5.2 3.3L12.4 8l-7.2 4.7V3.3z"/></svg>';
      }
    }

    // Importance-sampled monochrome image preparation (cached per image src)
    var preparedCache = new Map();
    var yieldFrame = function () { return new Promise(function (resolve) { setTimeout(resolve, 0); }); };

    function loadImageElement(src) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.decoding = 'async';
        img.crossOrigin = 'anonymous';
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error('Failed to load particle image')); };
        img.src = src;
      });
    }

    function primeUnderlayElement(el, src) {
      return new Promise(function (resolve) {
        if (el.getAttribute('src') === src && el.complete && el.naturalWidth > 0) {
          if (typeof el.decode === 'function') el.decode().catch(function () {}).finally(resolve);
          else resolve();
          return;
        }
        var finish = function () {
          if (typeof el.decode === 'function') el.decode().catch(function () {}).finally(resolve);
          else resolve();
        };
        el.onload = finish;
        el.onerror = resolve;
        el.src = src;
      });
    }

    async function prepareImage(item, targetCount) {
      var key = item.src.slice(0, 96) + '|' + item.src.length + '|' + targetCount;
      if (preparedCache.has(key)) return preparedCache.get(key);

      var promise = (async function () {
        var img = await loadImageElement(item.src);
        var natW = img.naturalWidth || img.width || 1;
        var natH = img.naturalHeight || img.height || 1;
        var maxDim = 680;
        var scale = M.min(1, maxDim / M.max(natW, natH));
        var w = M.max(1, M.round(natW * scale));
        var h = M.max(1, M.round(natH * scale));

        var off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        var ctx = off.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('2D canvas unavailable');
        ctx.drawImage(img, 0, 0, w, h);

        var pixels = ctx.getImageData(0, 0, w, h).data;
        var totalPixels = w * h;
        var lumBuf = new Uint8Array(totalPixels);
        var cumMass = new Uint32Array(totalPixels);
        var partLum = new Uint8Array(totalPixels);
        var seed = hashUint32(w ^ (h << 16));

        for (var i = 0; i < totalPixels; i++) {
          var o = i * 4;
          var l = M.round(pixels[o] * 0.2126 + pixels[o + 1] * 0.7152 + pixels[o + 2] * 0.0722);
          lumBuf[i] = l;
          if ((i & 7) === 0) {
            seed = hashUint32(seed ^ l ^ M.imul(i + 1, 0x9e3779b1));
          }
        }

        var totalMass = 0;
        for (var y = 0; y < h; y++) {
          var row = y * w;
          var up = M.max(0, y - 1) * w;
          var dn = M.min(h - 1, y + 1) * w;
          for (var x = 0; x < w; x++) {
            var idx = row + x;
            var a = pixels[idx * 4 + 3];
            if (a >= 24) {
              var lv = lumBuf[idx];
              var gx = M.abs(lumBuf[row + M.min(w - 1, x + 1)] - lumBuf[row + M.max(0, x - 1)]);
              var gy = M.abs(lumBuf[dn + x] - lumBuf[up + x]);
              var edge = M.min(1, (gx + gy) / 510);
              var lumNorm = lv / 255;
              var lifted = lumNorm > 0.045 ? lumNorm : 0;
              totalMass += M.round((a / 255) * (M.pow(lifted, 0.92) * 144 + edge * 114));
              partLum[idx] = M.max(lv, M.round(edge * 98));
            }
            cumMass[idx] = totalMass;
          }
        }

        if (!totalMass) {
          for (var k = 0; k < totalPixels; k++) {
            totalMass += 1;
            partLum[k] = 160;
            cumMass[k] = totalMass;
          }
        }

        var lookup = new Uint32Array(MASS_BUCKETS + 1);
        var cursor = 0;
        var lastPix = totalPixels - 1;
        for (var b = 0; b <= MASS_BUCKETS; b++) {
          var threshold = (totalMass * b) / MASS_BUCKETS;
          while (cursor < lastPix && cumMass[cursor] <= threshold) cursor++;
          lookup[b] = cursor;
        }

        var homes = new Float32Array(targetCount * 2);
        var lums = new Float32Array(targetCount);
        var seeds = new Float32Array(targetCount);

        for (var p = 0; p < targetCount; p++) {
          var q = (hashUint32(p ^ seed) + 0.5) / 4294967296;
          var targetMass = q * totalMass;
          var bucket = M.min(MASS_BUCKETS - 1, M.floor(q * MASS_BUCKETS));
          var lo = lookup[bucket];
          var hi = lookup[bucket + 1];
          while (lo < hi) {
            var mid = (lo + hi) >>> 1;
            if (cumMass[mid] <= targetMass) lo = mid + 1;
            else hi = mid;
          }
          var px = lo % w;
          var py = M.floor(lo / w);
          var hOff = p * 2;
          homes[hOff] = clamp((px + 0.5 + (hash01(p + 0.17) - 0.5) * 0.84) / w, 0, 1);
          homes[hOff + 1] = clamp((py + 0.5 + (hash01(p + 7.31) - 0.5) * 0.84) / h, 0, 1);
          lums[p] = partLum[lo] / 255;
          seeds[p] = hash01(p + 19.73);
          if ((p & 0x7fff) === 0x7fff) {
            if (destroyed) throw new Error('Destroyed during prepare');
            await yieldFrame();
          }
        }

        return {
          src: item.src,
          width: w,
          height: h,
          count: targetCount,
          homes: homes,
          lums: lums,
          seeds: seeds,
        };
      })();

      preparedCache.set(key, promise);
      promise.catch(function () { preparedCache.delete(key); });
      return promise;
    }

    function computeImageLayout(imgW, imgH, viewW, viewH, item) {
      var desktopZoom = clamp(Number(item.zoom != null ? item.zoom : 1.18) || 1.18, 0.7, 2.4);
      var portraitZoom = clamp(Number(item.mobileZoom != null ? item.mobileZoom : 1.02) || 1.02, 1.0, 2.0);
      var posX = clamp(Number(item.positionX != null ? item.positionX : 50), 0, 100) / 100;
      var posY = clamp(Number(item.positionY != null ? item.positionY : 50), 0, 100) / 100;
      var focusX = clamp(Number(item.focusX != null ? item.focusX : (item.positionX != null ? item.positionX : 50)), 0, 100) / 100;

      var aspect = viewW / M.max(viewH, 1);
      var portraitBlend = 1 - smoother01((aspect - 0.92) / (1.25 - 0.92));

      var baseCover = M.max(viewW / M.max(imgW, 1), viewH / M.max(imgH, 1));
      var zoom = desktopZoom + (portraitZoom - desktopZoom) * portraitBlend;
      var drawW = imgW * baseCover * zoom;
      var drawH = imgH * baseCover * zoom;

      var desktopOffsetX = (viewW - drawW) * posX;
      var targetAnchorX = (viewW >= 768 && portraitBlend > 0.5) ? 0.58 : 0.5;
      var minOffsetX = M.min(0, viewW - drawW);
      var maxOffsetX = M.max(0, viewW - drawW);
      var portraitOffsetX = clamp(viewW * targetAnchorX - drawW * focusX, minOffsetX, maxOffsetX);

      var offsetX = desktopOffsetX + (portraitOffsetX - desktopOffsetX) * portraitBlend;
      var offsetY = (viewH - drawH) * posY;
      return [offsetX, offsetY, drawW, drawH];
    }

    function applyUnderlayTransform(el, layout) {
      el.style.width = layout[2].toFixed(2) + 'px';
      el.style.height = layout[3].toFixed(2) + 'px';
      el.style.transform = 'translate3d(' + layout[0].toFixed(2) + 'px, ' + layout[1].toFixed(2) + 'px, 0)';
    }

    // =========================================================================
    // WebGL Renderer (Stateless Gas-Stirring Vertex Shader)
    // =========================================================================
    var VERTEX_SHADER = [
      'precision highp float;',
      'attribute vec2 a_prevHome;',
      'attribute vec2 a_home;',
      'attribute float a_prevLum;',
      'attribute float a_lum;',
      'attribute float a_seed;',
      'uniform vec2 u_resolution;',
      'uniform vec4 u_prevLayout;',
      'uniform vec4 u_layout;',
      'uniform vec4 u_pointerSegments[' + POINTER_SEGMENTS + '];',
      'uniform vec4 u_pointerMotion[' + POINTER_SEGMENTS + '];',
      'uniform float u_pointerCount;',
      'uniform float u_time;',
      'uniform float u_introProgress;',
      'uniform float u_introSpread;',
      'uniform float u_morphActive;',
      'uniform float u_morphElapsed;',
      'uniform float u_morphNear;',
      'uniform float u_morphFar;',
      'uniform float u_morphStagger;',
      'uniform float u_dpr;',
      'uniform float u_particleSize;',
      'uniform float u_particleOpacity;',
      'uniform float u_speed;',
      'uniform float u_noiseScale;',
      'uniform float u_noiseStrength;',
      'uniform float u_dampingRate;',
      'uniform float u_ambientCycle;',
      'uniform float u_cursorStrength;',
      'uniform vec3 u_cursorScales;',
      'uniform vec2 u_cursorDerived;',
      'uniform float u_darkMix;',
      'varying vec4 v_color;',
      'float hash(float v) { return fract(sin(v * 91.317) * 47453.5453); }',
      'float smoother01(float v) { float t = clamp(v, 0.0, 1.0); return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }',
      'vec2 softLimit(vec2 v, float m) { float m2 = max(m * m, 0.0001); return v * inversesqrt(1.0 + dot(v, v) / m2); }',
      'vec2 ambientFlow(float t, vec2 home) {',
      '  float sa = a_seed * 6.2831853;',
      '  float ft = t * u_speed * 200.0 / max(u_ambientCycle, 1.0);',
      '  float sp = max(u_noiseScale, 0.00001) * 6.2831853;',
      '  float wa = sin(home.y * sp + ft * 0.63 + sa);',
      '  float wb = cos(home.x * sp * 1.37 - ft * 0.48 + sa * 0.71);',
      '  float ang = wa * 2.3 + wb * 1.7 + sa;',
      '  float breath = 0.58 + 0.42 * sin(ft * 0.82 + sa * 2.0);',
      '  float halo = 1.0 + step(0.92, a_seed) * 2.6;',
      '  return vec2(cos(ang), sin(ang)) * u_noiseStrength * 520.0 * breath * halo;',
      '}',
      'float directionalWakeGain(vec2 pos, vec2 cStart, vec2 cEnd, float radius) {',
      '  vec2 stepV = cEnd - cStart;',
      '  float dist = length(stepV);',
      '  if (dist < 0.001) return 0.0;',
      '  vec2 tang = stepV / dist;',
      '  vec2 norm = vec2(-tang.y, tang.x);',
      '  vec2 fromC = pos - cEnd;',
      '  float trail = -dot(fromC, tang);',
      '  float lat = dot(fromC, norm);',
      '  float wLen = radius * 4.5;',
      '  float wp = clamp(trail / max(wLen, 1.0), 0.0, 1.0);',
      '  float wEnd = radius * 2.35 * 1.5811388;',
      '  float wSq = mix(radius * radius, wEnd * wEnd, wp);',
      '  float wp2 = wp * wp;',
      '  float wMet = (lat * lat) / max(wSq, 1.0) + wp2 * wp2;',
      '  float rBase = max(0.0, 1.0 - wMet);',
      '  float rSup = rBase * rBase * rBase;',
      '  float fDist = max(-trail, 0.0);',
      '  float fLen = radius * 0.72;',
      '  float fMet = (fDist * fDist) / max(fLen * fLen, 1.0) + (lat * lat) / max(radius * radius, 1.0);',
      '  float fBase = max(0.0, 1.0 - fMet);',
      '  float fSup = fBase * fBase * fBase;',
      '  float sup = mix(fSup, rSup, step(0.0, trail));',
      '  float coreA = 1.0 - smoother01(abs(trail) / max(radius * 0.82, 1.0));',
      '  float coreL = 1.0 - smoother01(abs(lat) / max(radius * 0.28, 1.0));',
      '  return sup * (1.10 + 2.90 * coreA * coreL);',
      '}',
      'void coastGas(inout vec2 pos, inout vec2 vel, float elapsed, float maxVel, float maxStep) {',
      '  float dt = max(elapsed, 0.0);',
      '  if (dt <= 0.00001) return;',
      '  float decay = exp(u_dampingRate * dt);',
      '  float travel = abs(u_dampingRate) > 0.00001 ? (decay - 1.0) / u_dampingRate : dt;',
      '  float budget = maxStep * max(dt / ' + FLOW_STEP.toFixed(6) + ', 0.25);',
      '  pos += softLimit(vel * travel, budget);',
      '  vel = softLimit(vel * decay, maxVel);',
      '}',
      'void stirGas(inout vec2 pos, inout vec2 vel, inout vec2 prevTang, inout float hasTang, vec2 cStart, vec2 cEnd, vec2 filtVel, float elapsed, float segPhase, float maxVel, float maxStep, float radius) {',
      '  float dt = clamp(elapsed, 0.0, ' + POINTER_IDLE_SEC.toFixed(2) + ');',
      '  if (dt <= 0.00001) return;',
      '  vec2 cStep = cEnd - cStart;',
      '  float cDist = length(cStep);',
      '  if (cDist < 0.001 || u_cursorStrength <= 0.0001) { coastGas(pos, vel, dt, maxVel, maxStep); return; }',
      '  vec2 tang = cStep / max(cDist, 0.001);',
      '  vec2 norm = vec2(-tang.y, tang.x);',
      '  float infl = clamp(directionalWakeGain(pos, cStart, cEnd, radius) * 0.25, 0.0, 1.0);',
      '  vec2 cVel = cStep / dt;',
      '  vec2 drvVel = softLimit(mix(cVel, filtVel, 0.28), 2200.0 * max(maxVel / 340.0, 1.0));',
      '  float drvSpd = length(drvVel);',
      '  float cLenSq = dot(cStep, cStep);',
      '  float along = clamp(dot(pos - cStart, cStep) / max(cLenSq, 0.0001), 0.0, 1.0);',
      '  vec2 closest = cStart + cStep * along;',
      '  vec2 radial = pos - closest;',
      '  float radLen = length(radial);',
      '  vec2 radDir = radial / max(radLen, 0.001);',
      '  vec2 swirlDir = vec2(-radDir.y, radDir.x);',
      '  float turn = hasTang * (prevTang.x * tang.y - prevTang.y * tang.x);',
      '  float align = dot(prevTang, tang);',
      '  float rev = hasTang * step(align, -0.4);',
      '  float svar = hash(a_seed * 71.17 + segPhase * 13.31) * 2.0 - 1.0;',
      '  float curlEnv = infl * (1.0 - infl);',
      '  vec2 oldVel = vel;',
      '  float decay = exp(u_dampingRate * dt);',
      '  vec2 nextVel = oldVel * decay;',
      '  float flowResp = 1.0 - exp(-5.2 * infl * u_cursorScales.z * dt);',
      '  nextVel = mix(nextVel, drvVel, flowResp);',
      '  nextVel *= mix(1.0, 0.76, rev * infl);',
      '  nextVel += norm * drvSpd * (0.85 * turn * curlEnv * u_cursorScales.z) * dt;',
      '  nextVel += swirlDir * drvSpd * (0.48 * turn * curlEnv * u_cursorScales.z) * dt;',
      '  nextVel += norm * drvSpd * (0.025 * svar * curlEnv * u_cursorScales.z) * dt;',
      '  float segEnergy = smoother01(cDist / max(radius * 0.55, 1.0));',
      '  vec2 fromEnd = pos - cEnd;',
      '  float signedTrail = -dot(fromEnd, tang);',
      '  float down = max(signedTrail, 0.0);',
      '  float up = max(-signedTrail, 0.0);',
      '  float lat = dot(fromEnd, norm);',
      '  float spdEnergy = smoother01(drvSpd / 1500.0);',
      '  float wLen = radius * mix(4.5, 10.0, spdEnergy) * u_cursorDerived.x;',
      '  float wp = clamp(down / max(wLen, 1.0), 0.0, 1.0);',
      '  float endScale = mix(2.15, 2.65, spdEnergy);',
      '  float wStart2 = radius * radius;',
      '  float wEnd2 = wStart2 + wStart2 * (endScale * endScale - 1.0) / 0.40;',
      '  float wWidth2 = mix(wStart2, wEnd2, wp);',
      '  float wWidth = sqrt(max(wWidth2, 1.0));',
      '  float wp2 = wp * wp;',
      '  float wMet = (lat * lat) / max(wWidth2, 1.0) + wp2 * wp2;',
      '  float rBase = max(0.0, 1.0 - wMet);',
      '  float rSup = rBase * rBase * rBase;',
      '  float fLen = radius * 0.75;',
      '  float fMet = (up * up) / max(fLen * fLen, 1.0) + (lat * lat) / max(wStart2, 1.0);',
      '  float fBase = max(0.0, 1.0 - fMet);',
      '  float fSup = fBase * fBase * fBase;',
      '  float wGain = segEnergy * mix(fSup, rSup, step(0.0, signedTrail));',
      '  float side = sign(lat);',
      '  vec2 entrainDir = -norm * side;',
      '  float entrainGain = smoother01(abs(lat) / max(wWidth, 1.0));',
      '  vec2 wakeVel = drvVel * (0.24 * wGain) + entrainDir * drvSpd * (0.11 * wGain * entrainGain) + norm * drvSpd * (0.18 * turn * wGain);',
      '  vec2 segCtr = 0.5 * (cStart + cEnd);',
      '  vec2 farOff = pos - segCtr;',
      '  float farDist = length(farOff);',
      '  vec2 farDir = farOff / max(farDist, 0.001);',
      '  float farAlign = dot(tang, farDir);',
      '  vec2 dipole = 2.0 * farAlign * farDir - tang;',
      '  float pStart = smoother01((farDist / max(radius, 1.0) - 1.15) / 0.85);',
      '  float pDist = farDist / max(radius * 4.5, 1.0);',
      '  float pGain = segEnergy * pStart / (1.0 + pDist * pDist);',
      '  vec2 pressVel = dipole * drvSpd * (0.018 * pGain);',
      '  float indResp = 1.0 - exp(-1.15 * u_cursorDerived.y * dt);',
      '  nextVel += (wakeVel + pressVel) * indResp;',
      '  nextVel = softLimit(nextVel, maxVel);',
      '  vec2 pStep = 0.5 * (oldVel + nextVel) * dt;',
      '  float budget = maxStep * max(dt / ' + FLOW_STEP.toFixed(6) + ', 0.25);',
      '  pos += softLimit(pStep, budget);',
      '  vel = nextVel;',
      '  prevTang = tang;',
      '  hasTang = 1.0;',
      '}',
      'void main() {',
      '  vec2 targetHome = u_layout.xy + a_home * u_layout.zw;',
      '  vec2 home = targetHome;',
      '  float lum = a_lum;',
      '  if (u_morphActive > 0.5) {',
      '    vec2 prevHome = u_prevLayout.xy + a_prevHome * u_prevLayout.zw;',
      '    vec2 delta = targetHome - prevHome;',
      '    float dist = length(delta);',
      '    float distRef = max(length(u_resolution) * 0.65, 80.0);',
      '    float distFac = smoother01(dist / distRef);',
      '    float respVar = mix(0.88, 1.12, a_seed);',
      '    float resp = mix(u_morphNear, u_morphFar, distFac) * respVar;',
      '    float delay = a_seed * u_morphStagger;',
      '    float localT = clamp((u_morphElapsed - delay) / max(resp, 0.25), 0.0, 1.0);',
      '    float prog = smoother01(localT);',
      '    vec2 perp = vec2(-delta.y, delta.x);',
      '    float swirlSign = hash(a_seed * 31.7 + 1.1) * 2.0 - 1.0;',
      '    float arcEnv = sin(prog * 3.14159265);',
      '    float driftAng = a_seed * 6.2831853 + prog * 2.2;',
      '    vec2 cloudDrift = vec2(cos(driftAng), sin(driftAng)) * min(u_resolution.x, u_resolution.y) * 0.035 * arcEnv;',
      '    home = mix(prevHome, targetHome, prog) + perp * (swirlSign * 0.18 * arcEnv) + cloudDrift;',
      '    lum = mix(a_prevLum, a_lum, smoother01((prog - 0.12) / 0.76));',
      '  }',
      '  float lifetime = ' + LIFE_SEC.toFixed(2) + ' + (hash(a_seed * 53.17 + 7.9) * 2.0 - 1.0) * ' + LIFE_JITTER.toFixed(2) + ';',
      '  float age = mod(u_time + a_seed * lifetime, lifetime);',
      '  float lifeAlpha = smoother01(age / 0.18) * (1.0 - smoother01((age - (lifetime - 0.18)) / 0.18));',
      '  float birthTime = u_time - age;',
      '  vec2 ambBirth = ambientFlow(birthTime, home);',
      '  vec2 pos = home + ambBirth;',
      '  vec2 vel = vec2(0.0);',
      '  vec2 prevTang = vec2(1.0, 0.0);',
      '  float hasTang = 0.0;',
      '  float intAge = 0.0;',
      '  if (u_pointerCount > 0.5 && u_cursorStrength > 0.0001) {',
      '    float radVar = mix(0.90, 1.10, hash(a_seed * 43.71 + 2.19));',
      '    float inflRad = clamp(min(u_resolution.x, u_resolution.y) * 0.16, 95.0, 175.0) * radVar * 0.50;',
      '    float refRad = inflRad / 1.5;',
      '    float maxVel = clamp(refRad * 0.42 / ' + FLOW_STEP.toFixed(6) + ', 180.0, 340.0) * u_cursorScales.x;',
      '    float maxStep = clamp(refRad * 0.42, 8.0, 20.0) * u_cursorScales.y;',
      '    for (int i = 0; i < ' + POINTER_SEGMENTS + '; i += 1) {',
      '      if (float(i) >= u_pointerCount) break;',
      '      vec4 mot = u_pointerMotion[i];',
      '      float segAge = mot.z;',
      '      if (segAge > age) continue;',
      '      vec4 seg = u_pointerSegments[i];',
      '      float segDur = max(mot.w, 0.0001);',
      '      float segEnd = clamp(age - segAge, 0.0, age);',
      '      float segStart = max(0.0, segEnd - segDur);',
      '      coastGas(pos, vel, max(segStart - intAge, 0.0), maxVel, maxStep);',
      '      float actStart = max(intAge, segStart);',
      '      float actDur = max(segEnd - actStart, 0.0);',
      '      if (actDur > 0.00001) {',
      '        float frac = clamp(actDur / segDur, 0.0, 1.0);',
      '        vec2 actCursorStart = mix(seg.zw, seg.xy, frac);',
      '        stirGas(pos, vel, prevTang, hasTang, actCursorStart, seg.zw, mot.xy, actDur, float(i), maxVel, maxStep, inflRad);',
      '      }',
      '      intAge = max(intAge, segEnd);',
      '    }',
      '    coastGas(pos, vel, max(age - intAge, 0.0), maxVel, maxStep);',
      '  }',
      '  vec2 ambNow = ambientFlow(u_time, home);',
      '  pos += ambNow - ambBirth;',
      '  vec2 restPos = home + ambNow;',
      '  float disturbed = smoothstep(0.75, 3.2, length(pos - restPos));',
      '  float lcAlpha = mix(1.0, lifeAlpha, disturbed);',
      '  float openAlpha = 1.0;',
      '  if (u_introProgress < 1.0) {',
      '    float delay = hash(a_seed * 71.3 + 4.7) * 0.24;',
      '    float lp = smoother01((u_introProgress - delay) / (1.0 - delay));',
      '    float rem = 1.0 - lp;',
      '    float ang = hash(a_seed * 39.7 + 8.1) * 6.2831853;',
      '    float rad = (0.16 + 0.72 * sqrt(hash(a_seed * 23.9 + 1.3))) * min(u_resolution.x, u_resolution.y) * u_introSpread;',
      '    vec2 cloud = u_resolution * 0.5 + vec2(cos(ang), sin(ang)) * rad;',
      '    vec2 tang = vec2(-sin(ang), cos(ang));',
      '    pos = mix(pos, cloud, rem) + tang * rad * sin(lp * 3.14159265) * rem * 0.22;',
      '    openAlpha = mix(0.28, 1.0, smoother01(u_introProgress / 0.62));',
      '  }',
      '  float lumSoft = pow(clamp(lum, 0.0, 1.0), 0.84);',
      '  vec3 darkCol = vec3(0.95, 0.96, 0.99) * (0.26 + 0.74 * lumSoft);',
      '  float darkAlpha = (0.18 + 0.82 * lumSoft) * u_particleOpacity;',
      '  vec3 lightCol = mix(vec3(0.42, 0.44, 0.50), vec3(0.06, 0.07, 0.10), lumSoft);',
      '  float lightAlpha = (0.10 + 0.72 * lumSoft) * u_particleOpacity;',
      '  vec3 finalCol = mix(lightCol, darkCol, u_darkMix);',
      '  float finalAlpha = mix(lightAlpha, darkAlpha, u_darkMix) * lcAlpha * openAlpha;',
      '  vec2 clip = vec2(pos.x / max(u_resolution.x, 1.0) * 2.0 - 1.0, 1.0 - pos.y / max(u_resolution.y, 1.0) * 2.0);',
      '  gl_Position = vec4(clip, 0.0, 1.0);',
      '  float sizeJitter = mix(0.84, 1.24, hash(a_seed * 17.9 + 3.1));',
      '  gl_PointSize = max(1.0, u_particleSize * sizeJitter * u_dpr);',
      '  v_color = vec4(finalCol, finalAlpha);',
      '}',
    ].join('\n');

    var FRAGMENT_SHADER = [
      'precision mediump float;',
      'varying vec4 v_color;',
      'void main() {',
      '  vec2 centred = gl_PointCoord - vec2(0.5);',
      '  float dist = length(centred);',
      '  float cov = 1.0 - smoothstep(0.26, 0.50, dist);',
      '  if (cov <= 0.001) discard;',
      '  gl_FragColor = vec4(v_color.rgb, v_color.a * cov);',
      '}',
    ].join('\n');

    function createWebGLRenderer(targetCanvas) {
      var gl = targetCanvas.getContext('webgl', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: 'high-performance',
      });
      if (!gl || gl.isContextLost()) return null;

      function compile(type, src) {
        var sh = gl.createShader(type);
        if (!sh) throw new Error('Shader creation failed');
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          var err = gl.getShaderInfoLog(sh) || 'Shader compile error';
          gl.deleteShader(sh);
          throw new Error(err);
        }
        return sh;
      }

      var prog;
      try {
        var vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
        var fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
        prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(prog) || 'Program link error');
        }
      } catch (err) {
        console.warn('[marbledust] WebGL fallback:', err);
        return null;
      }

      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      var attrs = {
        prevHome: gl.getAttribLocation(prog, 'a_prevHome'),
        home: gl.getAttribLocation(prog, 'a_home'),
        prevLum: gl.getAttribLocation(prog, 'a_prevLum'),
        lum: gl.getAttribLocation(prog, 'a_lum'),
        seed: gl.getAttribLocation(prog, 'a_seed'),
      };

      var uNames = [
        'u_resolution', 'u_prevLayout', 'u_layout',
        'u_pointerSegments', 'u_pointerMotion', 'u_pointerCount',
        'u_time', 'u_introProgress', 'u_introSpread',
        'u_morphActive', 'u_morphElapsed', 'u_morphNear', 'u_morphFar', 'u_morphStagger',
        'u_dpr', 'u_particleSize', 'u_particleOpacity',
        'u_speed', 'u_noiseScale', 'u_noiseStrength', 'u_dampingRate', 'u_ambientCycle',
        'u_cursorStrength', 'u_cursorScales', 'u_cursorDerived', 'u_darkMix',
      ];
      var uniforms = {};
      for (var i = 0; i < uNames.length; i++) {
        uniforms[uNames[i]] = gl.getUniformLocation(prog, uNames[i]);
      }

      var buffers = {
        prevHome: gl.createBuffer(),
        home: gl.createBuffer(),
        prevLum: gl.createBuffer(),
        lum: gl.createBuffer(),
        seed: gl.createBuffer(),
      };

      var count = 0;

      function bindBuffer(buf, loc, size) {
        if (loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }

      return {
        mode: 'webgl',
        upload: function (curr, prev) {
          count = curr.count;
          var p = prev || curr;
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.home);
          gl.bufferData(gl.ARRAY_BUFFER, curr.homes, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.lum);
          gl.bufferData(gl.ARRAY_BUFFER, curr.lums, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.seed);
          gl.bufferData(gl.ARRAY_BUFFER, curr.seeds, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.prevHome);
          gl.bufferData(gl.ARRAY_BUFFER, p.homes, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers.prevLum);
          gl.bufferData(gl.ARRAY_BUFFER, p.lums, gl.STATIC_DRAW);
        },
        draw: function (state) {
          if (!count || gl.isContextLost()) return;
          gl.viewport(0, 0, state.pxW, state.pxH);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(prog);

          bindBuffer(buffers.prevHome, attrs.prevHome, 2);
          bindBuffer(buffers.home, attrs.home, 2);
          bindBuffer(buffers.prevLum, attrs.prevLum, 1);
          bindBuffer(buffers.lum, attrs.lum, 1);
          bindBuffer(buffers.seed, attrs.seed, 1);

          gl.uniform2f(uniforms.u_resolution, state.viewW, state.viewH);
          gl.uniform4fv(uniforms.u_prevLayout, state.prevLayout);
          gl.uniform4fv(uniforms.u_layout, state.currLayout);
          gl.uniform4fv(uniforms.u_pointerSegments, state.ptrSegs);
          gl.uniform4fv(uniforms.u_pointerMotion, state.ptrMots);
          gl.uniform1f(uniforms.u_pointerCount, state.ptrCount);
          gl.uniform1f(uniforms.u_time, state.simTime);
          gl.uniform1f(uniforms.u_introProgress, state.introProgress);
          gl.uniform1f(uniforms.u_introSpread, settings.introSpread);
          gl.uniform1f(uniforms.u_morphActive, state.morphActive ? 1 : 0);
          gl.uniform1f(uniforms.u_morphElapsed, state.morphElapsed);
          gl.uniform1f(uniforms.u_morphNear, state.morphNear);
          gl.uniform1f(uniforms.u_morphFar, state.morphFar);
          gl.uniform1f(uniforms.u_morphStagger, state.morphStagger);
          gl.uniform1f(uniforms.u_dpr, state.dpr);
          gl.uniform1f(uniforms.u_particleSize, settings.particleSize);
          gl.uniform1f(uniforms.u_particleOpacity, settings.particleOpacity);
          gl.uniform1f(uniforms.u_speed, settings.speed);
          gl.uniform1f(uniforms.u_noiseScale, settings.noiseScale);
          gl.uniform1f(uniforms.u_noiseStrength, settings.noiseStrength);
          gl.uniform1f(uniforms.u_dampingRate, dampingRate);
          gl.uniform1f(uniforms.u_ambientCycle, settings.ambientCycle);
          gl.uniform1f(uniforms.u_cursorStrength, settings.cursorInteraction ? settings.cursorStrength : 0);
          gl.uniform3f(uniforms.u_cursorScales, cursorScales.highScale, cursorScales.stepScale, cursorScales.strength);
          gl.uniform2f(uniforms.u_cursorDerived, cursorScales.wakeLen, cursorScales.sqrtStrength);
          gl.uniform1f(uniforms.u_darkMix, state.darkMix);

          gl.drawArrays(gl.POINTS, 0, count);
        },
        destroy: function () {
          try {
            Object.keys(buffers).forEach(function (k) { gl.deleteBuffer(buffers[k]); });
            gl.deleteProgram(prog);
            var ext = gl.getExtension('WEBGL_lose_context');
            if (ext) ext.loseContext();
          } catch (_) {}
        },
      };
    }

    function createCanvas2DRenderer(targetCanvas) {
      var ctx = targetCanvas.getContext('2d');
      if (!ctx) return null;
      var currData = null;
      var stride = 20;
      return {
        mode: '2d',
        upload: function (curr) { currData = curr; },
        draw: function (state) {
          if (!currData) return;
          ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
          ctx.clearRect(0, 0, state.viewW, state.viewH);
          var homes = currData.homes;
          var lums = currData.lums;
          var count = currData.count;
          var ox = state.currLayout[0];
          var oy = state.currLayout[1];
          var dw = state.currLayout[2];
          var dh = state.currLayout[3];
          var isDark = state.darkMix > 0.5;
          for (var i = 0; i < count; i += stride) {
            var lum = lums[i];
            if (lum < 0.08) continue;
            var x = ox + homes[i * 2] * dw;
            var y = oy + homes[i * 2 + 1] * dh;
            var a = isDark ? lum * 0.72 : lum * 0.45;
            var c = isDark ? M.round(235 * lum) : M.round(45 * (1 - lum * 0.6));
            ctx.fillStyle = 'rgba(' + c + ',' + c + ',' + c + ',' + a.toFixed(2) + ')';
            ctx.fillRect(x, y, 1.6, 1.6);
          }
        },
        destroy: function () {},
      };
    }

    var renderer = createWebGLRenderer(canvas) || createCanvas2DRenderer(canvas);
    if (!renderer) {
      return {
        setMode: function () {},
        step: function () {},
        switchTo: function () {},
        toggleAutoSwitch: function () {},
        destroy: function () {},
      };
    }

    // =========================================================================
    // Runtime State, Pointer Trail Ring & Morph Orchestration
    // =========================================================================
    var viewW = window.innerWidth || 1280;
    var viewH = window.innerHeight || 720;
    var dpr = M.min(window.devicePixelRatio || 1, settings.dprCap);
    var pxW = M.max(1, M.round(viewW * dpr));
    var pxH = M.max(1, M.round(viewH * dpr));

    var currPrepared = null;
    var prevPrepared = null;
    var currItem = rawImages[activeIndex];
    var prevItem = rawImages[activeIndex];
    var currLayout = [0, 0, viewW, viewH];
    var prevLayout = [0, 0, viewW, viewH];

    var darkTarget = initialMode === 'dark' ? 1 : 0;
    var darkMix = darkTarget;
    var simTime = 12.4;
    var lastFrame = performance.now();
    var introProgress = reducedMotion.matches ? 1 : 0;
    var introElapsed = 0;
    var morphActive = false;
    var morphElapsed = 0;
    var morphNear = settings.morphDurationSec * (3.2 / 5.2);
    var morphFar = settings.morphDurationSec;
    var morphStagger = settings.morphDurationSec * (1.4 / 5.2);

    var rafId = 0;
    var switchTimer = 0;
    var prewarmTimer = 0;
    var resizeTimer = 0;
    var loadToken = 0;

    var pointerSegments = [];
    var ptrSegVals = new Float32Array(POINTER_SEGMENTS * 4);
    var ptrMotVals = new Float32Array(POINTER_SEGMENTS * 4);
    var lastPtr = null;
    var filteredVx = 0;
    var filteredVy = 0;

    function resize() {
      if (destroyed) return;
      viewW = window.innerWidth || 1280;
      viewH = window.innerHeight || 720;
      dpr = M.min(window.devicePixelRatio || 1, settings.dprCap);
      pxW = M.max(1, M.round(viewW * dpr));
      pxH = M.max(1, M.round(viewH * dpr));
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }
      if (currPrepared) {
        currLayout = computeImageLayout(currPrepared.width, currPrepared.height, viewW, viewH, currItem);
        applyUnderlayTransform(activeUnderlay, currLayout);
      }
      if (prevPrepared) {
        prevLayout = computeImageLayout(prevPrepared.width, prevPrepared.height, viewW, viewH, prevItem);
        applyUnderlayTransform(outgoingUnderlay, prevLayout);
      }
    }

    function updateUnderlayOpacity() {
      var baseOp = settings.underlayOpacityLight + (settings.underlayOpacityDark - settings.underlayOpacityLight) * darkMix;
      var openingFactor = smoother01((introProgress - 0.56) / 0.44);
      var targetOp = baseOp * openingFactor;

      if (!morphActive) {
        activeUnderlay.style.opacity = targetOp.toFixed(3);
        outgoingUnderlay.style.opacity = '0';
        return;
      }
      var totalMorph = M.max(settings.morphDurationSec + morphStagger, 0.4);
      var t = clamp(morphElapsed / totalMorph, 0, 1);
      var outAlpha = 1 - smoother01(t / 0.36);
      var inAlpha = smoother01((t - 0.62) / 0.38);
      outgoingUnderlay.style.opacity = (targetOp * outAlpha).toFixed(3);
      activeUnderlay.style.opacity = (targetOp * inAlpha).toFixed(3);
    }

    function pushPointerMove(x, y, nowSec) {
      if (!settings.cursorInteraction || reducedMotion.matches) return;
      if (!lastPtr) {
        lastPtr = { x: x, y: y, at: nowSec };
        return;
      }
      var dt = clamp(nowSec - lastPtr.at, 0.004, POINTER_IDLE_SEC);
      var dx = x - lastPtr.x;
      var dy = y - lastPtr.y;
      if (dx * dx + dy * dy < 1.5) return;

      var vx = dx / dt;
      var vy = dy / dt;
      filteredVx = filteredVx * 0.55 + vx * 0.45;
      filteredVy = filteredVy * 0.55 + vy * 0.45;

      var latest = pointerSegments[pointerSegments.length - 1];
      if (latest && !latest.sealed && nowSec - latest.startedAt < POINTER_SAMPLE_SEC) {
        latest.endX = x;
        latest.endY = y;
        latest.vx = filteredVx;
        latest.vy = filteredVy;
        latest.duration = M.max(nowSec - latest.startedAt, 0.004);
        latest.createdAt = nowSec;
      } else {
        if (latest) latest.sealed = true;
        pointerSegments.push({
          startX: lastPtr.x,
          startY: lastPtr.y,
          endX: x,
          endY: y,
          vx: filteredVx,
          vy: filteredVy,
          startedAt: lastPtr.at,
          createdAt: nowSec,
          duration: dt,
          sealed: false,
        });
        if (pointerSegments.length > POINTER_SEGMENTS) pointerSegments.shift();
      }
      lastPtr = { x: x, y: y, at: nowSec };
    }

    function injectRadialBurst(cx, cy, radiusPx) {
      if (!settings.cursorInteraction || reducedMotion.matches) return;
      var r = radiusPx || 44;
      var nowSec = simTime;
      var spokes = 4;
      for (var i = 0; i < spokes; i++) {
        var a0 = (i / spokes) * TAU;
        var a1 = a0 + 0.85;
        var sx = cx + M.cos(a0) * r * 0.35;
        var sy = cy + M.sin(a0) * r * 0.35;
        var ex = cx + M.cos(a1) * r;
        var ey = cy + M.sin(a1) * r;
        pointerSegments.push({
          startX: sx,
          startY: sy,
          endX: ex,
          endY: ey,
          vx: (ex - sx) * 9,
          vy: (ey - sy) * 9,
          startedAt: nowSec - 0.03,
          createdAt: nowSec,
          duration: 0.04,
          sealed: true,
        });
        if (pointerSegments.length > POINTER_SEGMENTS) pointerSegments.shift();
      }
    }

    function packPointerUniforms() {
      var keep = 0;
      for (var i = 0; i < pointerSegments.length; i++) {
        var seg = pointerSegments[i];
        var age = simTime - seg.createdAt;
        if (age >= MAX_LIFE) continue;
        pointerSegments[keep] = seg;
        var off = keep * 4;
        ptrSegVals[off] = seg.startX;
        ptrSegVals[off + 1] = seg.startY;
        ptrSegVals[off + 2] = seg.endX;
        ptrSegVals[off + 3] = seg.endY;
        ptrMotVals[off] = seg.vx;
        ptrMotVals[off + 1] = seg.vy;
        ptrMotVals[off + 2] = M.max(0, age);
        ptrMotVals[off + 3] = seg.duration;
        keep++;
      }
      pointerSegments.length = keep;
      return keep;
    }

    function clearSwitchTimer() {
      if (switchTimer) {
        clearTimeout(switchTimer);
        switchTimer = 0;
      }
      if (prewarmTimer) {
        clearTimeout(prewarmTimer);
        prewarmTimer = 0;
      }
    }

    function scheduleNextSwitch() {
      clearSwitchTimer();
      if (destroyed || !autoSwitchEnabled || rawImages.length < 2 || document.hidden || reducedMotion.matches) return;
      var nextIdx = (activeIndex + 1) % rawImages.length;
      var prewarmDelay = M.max(1200, (settings.imageDurationSec * 1000) * 0.45);
      var totalDelay = settings.imageDurationSec * 1000 + (morphActive ? (settings.morphDurationSec + morphStagger) * 1000 : 0);
      prewarmTimer = setTimeout(function () {
        prewarmTimer = 0;
        if (!destroyed && !document.hidden && autoSwitchEnabled && nextIdx === (activeIndex + 1) % rawImages.length) {
          prepareImage(rawImages[nextIdx], settings.particleCount).catch(function () {});
        }
      }, M.min(prewarmDelay, 6000));
      switchTimer = setTimeout(function () {
        switchTimer = 0;
        if (!destroyed && !document.hidden && autoSwitchEnabled && !reducedMotion.matches) {
          switchToIndex(nextIdx, false);
        }
      }, totalDelay);
    }

    async function switchToIndex(nextIndex, userInitiated) {
      if (destroyed) return;
      var wrapped = ((nextIndex % rawImages.length) + rawImages.length) % rawImages.length;
      if (currPrepared && wrapped === activeIndex) return;
      var token = ++loadToken;
      var targetItem = rawImages[wrapped];
      clearSwitchTimer();

      var isFirst = !currPrepared;
      var nextUnderlayEl = isFirst ? activeUnderlay : outgoingUnderlay;

      var prepared;
      try {
        var res = await Promise.all([
          prepareImage(targetItem, settings.particleCount),
          primeUnderlayElement(nextUnderlayEl, targetItem.src),
        ]);
        prepared = res[0];
      } catch (err) {
        if (!destroyed) console.warn('[marbledust] Failed preparing sculpture image:', err);
        return;
      }
      if (destroyed || token !== loadToken) return;

      prevPrepared = currPrepared || prepared;
      prevItem = currItem || targetItem;
      currPrepared = prepared;
      currItem = targetItem;
      activeIndex = wrapped;

      if (userInitiated || !isFirst) saveSessionState();
      syncSwitcherUI();

      currLayout = computeImageLayout(currPrepared.width, currPrepared.height, viewW, viewH, currItem);
      prevLayout = computeImageLayout(prevPrepared.width, prevPrepared.height, viewW, viewH, prevItem);

      if (!isFirst) {
        var oldActive = activeUnderlay;
        activeUnderlay = outgoingUnderlay;
        outgoingUnderlay = oldActive;
        activeUnderlay.style.opacity = '0';
        applyUnderlayTransform(activeUnderlay, currLayout);
        applyUnderlayTransform(outgoingUnderlay, prevLayout);
      } else {
        activeUnderlay.style.opacity = '0';
        outgoingUnderlay.style.opacity = '0';
        applyUnderlayTransform(activeUnderlay, currLayout);
      }

      renderer.upload(currPrepared, prevPrepared);

      if (isFirst) {
        morphActive = false;
        morphElapsed = 0;
        introElapsed = 0;
        introProgress = (!manualClock && (reducedMotion.matches || document.hidden)) ? 1 : 0;
      } else if (!manualClock && (reducedMotion.matches || document.hidden)) {
        morphActive = false;
        morphElapsed = 0;
        renderFrame(performance.now(), true);
      } else {
        morphActive = true;
        morphElapsed = 0;
        morphFar = settings.morphDurationSec;
        morphNear = settings.morphDurationSec * 0.72;
        morphStagger = settings.morphDurationSec * 0.28;
      }

      updateUnderlayOpacity();
      if (!manualClock && (reducedMotion.matches || document.hidden)) renderFrame(performance.now(), true);
      if (!manualClock) scheduleNextSwitch();
    }

    function stepImage(delta, userInitiated) {
      if (rawImages.length < 2) return;
      switchToIndex(activeIndex + delta, userInitiated);
    }

    function toggleAutoSwitch() {
      autoSwitchEnabled = !autoSwitchEnabled;
      saveSessionState();
      syncSwitcherUI();
      if (autoSwitchEnabled) scheduleNextSwitch();
      else clearSwitchTimer();
    }

    function renderFrame(now, still) {
      if (destroyed) return;
      var dtMs = lastFrame > 0 ? clamp(now - lastFrame, 0, 50) : 16;
      var dtSec = still ? 0 : dtMs / 1000;
      lastFrame = now;

      if (darkMix !== darkTarget) {
        if (still) {
          darkMix = darkTarget;
        } else {
          var step = dtSec / 0.42;
          darkMix = darkMix < darkTarget ? M.min(darkTarget, darkMix + step) : M.max(darkTarget, darkMix - step);
        }
      }

      if (!still) {
        simTime += dtSec;
        if (introProgress < 1) {
          introElapsed += dtSec;
          introProgress = clamp(introElapsed / settings.introDurationSec, 0, 1);
        }
        if (morphActive) {
          morphElapsed += dtSec;
          if (morphElapsed >= morphFar * 1.14 + morphStagger + 0.08) {
            morphActive = false;
            prevPrepared = currPrepared;
            prevItem = currItem;
            prevLayout = currLayout.slice();
          }
        }
      } else {
        introProgress = 1;
        morphActive = false;
      }

      updateUnderlayOpacity();
      var ptrCount = still ? 0 : packPointerUniforms();

      renderer.draw({
        viewW: viewW,
        viewH: viewH,
        pxW: pxW,
        pxH: pxH,
        dpr: dpr,
        currLayout: currLayout,
        prevLayout: prevLayout,
        ptrSegs: ptrSegVals,
        ptrMots: ptrMotVals,
        ptrCount: ptrCount,
        simTime: simTime,
        introProgress: introProgress,
        morphActive: morphActive,
        morphElapsed: morphElapsed,
        morphNear: morphNear,
        morphFar: morphFar,
        morphStagger: morphStagger,
        darkMix: darkMix,
      });
    }

    var manualClock = false;

    function stepFrame(dtSec) {
      if (destroyed || !currPrepared) return;
      manualClock = true;
      stopLoop();
      var stepSec = clamp(Number(dtSec) || (1 / 60), 0.001, 0.05);
      if (darkMix !== darkTarget) {
        var mStep = stepSec / 0.42;
        darkMix = darkMix < darkTarget ? M.min(darkTarget, darkMix + mStep) : M.max(darkTarget, darkMix - mStep);
      }
      simTime += stepSec;
      if (introProgress < 1) {
        introElapsed += stepSec;
        introProgress = clamp(introElapsed / settings.introDurationSec, 0, 1);
      }
      if (morphActive) {
        morphElapsed += stepSec;
        if (morphElapsed >= morphFar * 1.14 + morphStagger + 0.08) {
          morphActive = false;
          prevPrepared = currPrepared;
          prevItem = currItem;
          prevLayout = currLayout.slice();
        }
      }
      updateUnderlayOpacity();
      var ptrCount = packPointerUniforms();
      renderer.draw({
        viewW: viewW,
        viewH: viewH,
        pxW: pxW,
        pxH: pxH,
        dpr: dpr,
        currLayout: currLayout,
        prevLayout: prevLayout,
        ptrSegs: ptrSegVals,
        ptrMots: ptrMotVals,
        ptrCount: ptrCount,
        simTime: simTime,
        introProgress: introProgress,
        morphActive: morphActive,
        morphElapsed: morphElapsed,
        morphNear: morphNear,
        morphFar: morphFar,
        morphStagger: morphStagger,
        darkMix: darkMix,
      });
    }

    function resumeAutoClock() {
      manualClock = false;
      syncLoop();
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      clearSwitchTimer();
    }

    function tick(now) {
      rafId = 0;
      if (destroyed || document.hidden || reducedMotion.matches) return;
      if (currPrepared) renderFrame(now, false);
      rafId = requestAnimationFrame(tick);
    }

    function syncLoop() {
      if (destroyed || manualClock) return;
      resize();
      if (reducedMotion.matches) {
        stopLoop();
        darkMix = darkTarget;
        if (currPrepared) renderFrame(performance.now(), true);
        return;
      }
      if (document.hidden) {
        stopLoop();
        if (currPrepared) renderFrame(performance.now(), true);
        return;
      }
      if (!rafId) {
        lastFrame = performance.now();
        rafId = requestAnimationFrame(tick);
      }
      scheduleNextSwitch();
    }

    function isInteractiveTarget(target) {
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest(
          'a, button, input, textarea, select, label, summary, [role="button"], [role="link"], [contenteditable="true"], .monaco-editor, .cm-editor, #wb-marbledust-switcher'
        )
      );
    }

    on(window, 'pointermove', function (ev) {
      if (destroyed || document.hidden || reducedMotion.matches || !currPrepared) return;
      pushPointerMove(ev.clientX, ev.clientY, simTime);
    }, { passive: true });

    on(window, 'pointerleave', function () {
      lastPtr = null;
      filteredVx = 0;
      filteredVy = 0;
    }, { passive: true });

    on(window, 'pointerdown', function (ev) {
      if (destroyed || ev.button !== 0 || document.hidden || reducedMotion.matches || !currPrepared) return;
      if (isInteractiveTarget(ev.target)) return;
      injectRadialBurst(ev.clientX, ev.clientY, 52);
    }, { passive: true });

    on(window, 'keydown', function (ev) {
      if (destroyed || rawImages.length < 2) return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var t = ev.target;
      var tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
      if (t && t.closest && t.closest('.monaco-editor, .cm-editor, [contenteditable="true"]')) return;
      if (ev.key === '[') { wakeSwitcher(true); stepImage(-1, true); }
      else if (ev.key === ']') { wakeSwitcher(true); stepImage(1, true); }
    });

    on(window, 'resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resize();
        if ((reducedMotion.matches || document.hidden) && currPrepared) renderFrame(performance.now(), true);
      }, 90);
    }, { passive: true });

    on(document, 'visibilitychange', syncLoop);
    on(reducedMotion, 'change', syncLoop);
    on(window, 'pagehide', stopLoop);
    on(window, 'pageshow', syncLoop);

    on(canvas, 'webglcontextlost', function (e) {
      e.preventDefault();
      stopLoop();
    });

    function setMode(mode) {
      var next = mode === 'light' ? 'light' : 'dark';
      if (next === currentMode) return;
      currentMode = next;
      darkTarget = next === 'dark' ? 1 : 0;
      container.style.backgroundColor = next === 'dark' ? settings.darkBg : settings.lightBg;
      syncSwitcherUI();
      if ((reducedMotion.matches || document.hidden) && currPrepared) {
        darkMix = darkTarget;
        renderFrame(performance.now(), true);
      } else if (currPrepared) {
        injectRadialBurst(viewW * 0.56, viewH * 0.42, 68);
      }
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      clearTimeout(resizeTimer);
      clearSwitcherIdleTimer();
      cleanups.forEach(function (fn) { fn(); });
      cleanups = [];
      if (switcherEl && switcherEl.parentNode) switcherEl.remove();
      switcherEl = null;
      if (renderer && renderer.destroy) renderer.destroy();
      preparedCache.clear();
      container.innerHTML = '';
    }

    mountSwitcher();
    syncLoop();
    switchToIndex(activeIndex, false);

    return {
      mode: renderer.mode,
      setMode: setMode,
      step: function (delta) { stepImage(delta, true); },
      switchTo: function (idx) { switchToIndex(idx, true); },
      toggleAutoSwitch: toggleAutoSwitch,
      wakeSwitcher: wakeSwitcher,
      setSwitcherCollapsed: function (collapsed) {
        if (!switcherEl) return;
        clearSwitcherIdleTimer();
        switcherEl.classList.toggle('is-collapsed', Boolean(collapsed));
      },
      stepFrame: stepFrame,
      resumeAutoClock: resumeAutoClock,
      pushPointerAt: function (x, y) { pushPointerMove(x, y, simTime); },
      burstAt: function (x, y, r) { injectRadialBurst(x, y, r || 56); },
      getActiveTitle: function () { return (rawImages[activeIndex] && rawImages[activeIndex].title) || ''; },
      destroy: destroy,
    };
  }

  global.__WBMD_MOUNT_ENGINE__ = mountWorkBuddyMarbleDust;
})(typeof window !== 'undefined' ? window : globalThis);
