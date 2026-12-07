// WorkBuddy MarbleDust: Renderer Injection Script
// Placeholders replaced by scripts/injector.mjs:
// __WBMD_CSS__, __WBMD_ENGINE_SRC__, __WBMD_THEME__, __WBMD_IMAGES__, __WBMD_REVISION__, __WBMD_VERSION__
(function () {
  var CSS = __WBMD_CSS__;
  var ENGINE_SRC = __WBMD_ENGINE_SRC__;
  var THEME = __WBMD_THEME__;
  var IMAGES = __WBMD_IMAGES__;
  var REVISION = __WBMD_REVISION__;
  var VERSION = __WBMD_VERSION__;

  var STYLE_ID = 'wb-marbledust-style';
  var BG_ID = 'wb-marbledust-bg';
  var SWITCHER_ID = 'wb-marbledust-switcher';
  var ROOT_CLASS = 'wb-marbledust';
  var MODE_STORAGE_KEY = 'WBMarbleDustModeOverride';

  // Clean up any legacy skin revision from previous name
  if (window.__WBPS__ && window.__WBPS__.remove) {
    try { window.__WBPS__.remove(); } catch (_) {}
  }

  // Idempotent guard: skip duplicate injection for identical revision
  if (window.__WBMD__ && window.__WBMD__.revision === REVISION) return;
  if (window.__WBMD__ && window.__WBMD__.remove) {
    try { window.__WBMD__.remove(); } catch (_) {}
  }

  var observers = [];
  var intervals = [];
  var engine = null;
  var applyingHostTheme = false;

  // Snapshot original WorkBuddy host appearance so restore() reverts cleanly
  var origHtmlDataTheme = document.documentElement ? document.documentElement.getAttribute('data-theme') : null;
  var origColorScheme = document.documentElement ? document.documentElement.style.colorScheme : '';
  var origWasLight = Boolean(
    document.body && /\blight\b|cb-light|vscode-light/.test(document.body.className || '')
  );

  function loadModeOverride() {
    try {
      var v = sessionStorage.getItem(MODE_STORAGE_KEY);
      return (v === 'dark' || v === 'light') ? v : null;
    } catch (_) {
      return null;
    }
  }

  function saveModeOverride(mode) {
    try {
      if (mode === 'dark' || mode === 'light') sessionStorage.setItem(MODE_STORAGE_KEY, mode);
      else sessionStorage.removeItem(MODE_STORAGE_KEY);
    } catch (_) {}
  }

  var modeOverride = loadModeOverride();

  function detectHostMode() {
    var root = document.documentElement;
    var body = document.body;
    var combined = ((root && root.className) || '') + ' ' + ((body && body.className) || '');
    var attrScheme =
      (root && (root.getAttribute('data-theme') || root.getAttribute('data-color-scheme'))) ||
      (body && (body.getAttribute('data-theme') || body.getAttribute('data-color-scheme'))) ||
      '';
    var signal = (combined + ' ' + attrScheme).toLowerCase();
    if (/\bdark\b|cb-dark|vscode-dark/.test(signal)) return 'dark';
    if (/\blight\b|cb-light|vscode-light/.test(signal)) return 'light';
    return 'dark';
  }

  function resolveMode() {
    if (modeOverride === 'dark' || modeOverride === 'light') return modeOverride;
    var pref = (THEME && THEME.appearance) || 'dark';
    if (pref === 'dark' || pref === 'light') return pref;
    return detectHostMode();
  }

  function syncHostAppearance(mode) {
    var root = document.documentElement;
    var body = document.body;
    if (!root || !body) return;
    applyingHostTheme = true;
    try {
      var isDark = mode === 'dark';
      var addList = isDark ? ['dark', 'cb-dark', 'vscode-dark'] : ['light', 'cb-light', 'vscode-light'];
      var remList = isDark ? ['light', 'cb-light', 'vscode-light'] : ['dark', 'cb-dark', 'vscode-dark'];
      var targets = [root, body];
      var themeRoots = document.querySelectorAll('.agent-ui-theme');
      for (var t = 0; t < themeRoots.length; t++) targets.push(themeRoots[t]);
      targets.forEach(function (el) {
        remList.forEach(function (c) { el.classList.remove(c); });
        addList.forEach(function (c) { el.classList.add(c); });
      });
      root.setAttribute('data-theme', mode);
      root.style.colorScheme = mode;
      root.setAttribute('data-wb-skin-mode', mode);
      var crThemes = document.querySelectorAll('.cr-theme[data-cr-theme]');
      for (var i = 0; i < crThemes.length; i++) {
        crThemes[i].setAttribute('data-cr-theme', mode);
      }
    } finally {
      setTimeout(function () { applyingHostTheme = false; }, 30);
    }
  }

  function setSkinMode(nextMode, persist) {
    var mode = nextMode === 'light' ? 'light' : 'dark';
    if (persist) {
      modeOverride = mode;
      saveModeOverride(mode);
    }
    syncHostAppearance(mode);
    if (engine && engine.setMode) engine.setMode(mode);
  }

  function ensureEngineLoaded() {
    if (typeof window.__WBMD_MOUNT_ENGINE__ === 'function' && window.__WBMD_ENGINE_REV__ === REVISION) return true;
    try {
      (0, eval)(ENGINE_SRC);
      window.__WBMD_ENGINE_REV__ = REVISION;
      return typeof window.__WBMD_MOUNT_ENGINE__ === 'function';
    } catch (err) {
      console.error('[marbledust] Engine load failed:', err);
      return false;
    }
  }

  function apply() {
    var root = document.documentElement;
    if (!root || !document.body) return false;

    var mode = resolveMode();
    var glassStyle = (THEME && THEME.ui && THEME.ui.glassStyle) || 'sheer';
    var switcherPosition = (THEME && THEME.ui && THEME.ui.switcherPosition) || 'bottom-right';

    root.setAttribute('data-wb-glass', glassStyle);
    if (modeOverride || (THEME && (THEME.appearance === 'dark' || THEME.appearance === 'light'))) {
      syncHostAppearance(mode);
    } else {
      root.setAttribute('data-wb-skin-mode', mode);
    }

    // 1) Style element
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    if (style.textContent !== CSS) style.textContent = CSS;

    // 2) Background stage
    var bg = document.getElementById(BG_ID);
    var newlyCreated = false;
    if (!bg) {
      bg = document.createElement('div');
      bg.id = BG_ID;
      bg.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(bg, document.body.firstChild);
      newlyCreated = true;
    }

    root.classList.add(ROOT_CLASS);

    // 3) Mount or sync WebGL particle engine
    if (!engine || newlyCreated) {
      if (engine && engine.destroy) {
        try { engine.destroy(); } catch (_) {}
      }
      if (ensureEngineLoaded()) {
        engine = window.__WBMD_MOUNT_ENGINE__({
          container: bg,
          images: IMAGES,
          config: (THEME && THEME.particle) || {},
          mode: mode,
          switcherPosition: switcherPosition,
          onToggleMode: function () {
            var current = document.documentElement.getAttribute('data-wb-skin-mode') === 'light' ? 'light' : 'dark';
            setSkinMode(current === 'dark' ? 'light' : 'dark', true);
          },
        });
      }
    } else if (engine && engine.setMode) {
      engine.setMode(mode);
    }

    return true;
  }

  function remove() {
    observers.forEach(function (o) { try { o.disconnect(); } catch (_) {} });
    observers = [];
    intervals.forEach(clearInterval);
    intervals = [];

    if (engine && engine.destroy) {
      try { engine.destroy(); } catch (_) {}
    }
    engine = null;

    var bg = document.getElementById(BG_ID);
    if (bg) bg.remove();
    var switcher = document.getElementById(SWITCHER_ID);
    if (switcher) switcher.remove();
    var style = document.getElementById(STYLE_ID);
    if (style) style.remove();

    var root = document.documentElement;
    if (root) {
      root.classList.remove(ROOT_CLASS);
      root.removeAttribute('data-wb-skin-mode');
      root.removeAttribute('data-wb-glass');
      if (origHtmlDataTheme !== null) root.setAttribute('data-theme', origHtmlDataTheme);
      root.style.colorScheme = origColorScheme;
      syncHostAppearance(origWasLight ? 'light' : 'dark');
      root.removeAttribute('data-wb-skin-mode');
    }
    try { delete window.__WBMD__; } catch (_) { window.__WBMD__ = undefined; }
  }

  if (!apply()) return;

  // Keep skin alive across SPA re-renders and external theme changes
  var mo = new MutationObserver(function (mutations) {
    if (applyingHostTheme) return;
    var attrChanged = false;
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === 'attributes' && (m.target === document.body || m.target === document.documentElement)) {
        attrChanged = true;
        break;
      }
    }
    if (attrChanged && THEME && THEME.appearance === 'auto' && !modeOverride) {
      var nextMode = detectHostMode();
      if (document.documentElement.getAttribute('data-wb-skin-mode') !== nextMode) {
        document.documentElement.setAttribute('data-wb-skin-mode', nextMode);
        if (engine && engine.setMode) engine.setMode(nextMode);
      }
    }
    var activeMode = document.documentElement.getAttribute('data-wb-skin-mode');
    if (activeMode === 'dark' || activeMode === 'light') {
      var isDarkActive = activeMode === 'dark';
      var themeNodes = document.querySelectorAll('.agent-ui-theme');
      for (var tn = 0; tn < themeNodes.length; tn++) {
        var needsSync = isDarkActive
          ? !themeNodes[tn].classList.contains('dark') || themeNodes[tn].classList.contains('light')
          : !themeNodes[tn].classList.contains('light') || themeNodes[tn].classList.contains('dark');
        if (needsSync) {
          syncHostAppearance(activeMode);
          break;
        }
      }
      var crThemes = document.querySelectorAll('.cr-theme[data-cr-theme]');
      for (var k = 0; k < crThemes.length; k++) {
        if (crThemes[k].getAttribute('data-cr-theme') !== activeMode) {
          crThemes[k].setAttribute('data-cr-theme', activeMode);
        }
      }
    }
    if (!document.getElementById(BG_ID) || !document.getElementById(STYLE_ID) ||
        !document.documentElement.classList.contains(ROOT_CLASS)) {
      apply();
    }
  });
  mo.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'data-color-scheme'],
  });
  observers.push(mo);

  intervals.push(setInterval(function () {
    if (!document.getElementById(BG_ID) || !document.documentElement.classList.contains(ROOT_CLASS)) {
      apply();
    }
  }, 4000));

  window.__WBMD__ = {
    revision: REVISION,
    version: VERSION,
    theme: THEME,
    renderer: engine ? engine.mode : 'none',
    getMode: function () { return document.documentElement.getAttribute('data-wb-skin-mode') || 'dark'; },
    setMode: function (m) { setSkinMode(m, true); },
    stepSculpture: function (delta) { if (engine && engine.step) engine.step(delta); },
    setSculpture: function (idx) { if (engine && engine.switchTo) engine.switchTo(idx); },
    toggleAutoSwitch: function () { if (engine && engine.toggleAutoSwitch) engine.toggleAutoSwitch(); },
    wakeSwitcher: function (autoCollapse) { if (engine && engine.wakeSwitcher) engine.wakeSwitcher(autoCollapse); },
    setSwitcherCollapsed: function (collapsed) { if (engine && engine.setSwitcherCollapsed) engine.setSwitcherCollapsed(collapsed); },
    stepFrame: function (dtSec) { if (engine && engine.stepFrame) engine.stepFrame(dtSec); },
    resumeAutoClock: function () { if (engine && engine.resumeAutoClock) engine.resumeAutoClock(); },
    pushPointerAt: function (x, y) { if (engine && engine.pushPointerAt) engine.pushPointerAt(x, y); },
    burstAt: function (x, y, r) { if (engine && engine.burstAt) engine.burstAt(x, y, r); },
    remove: remove,
  };
})();
