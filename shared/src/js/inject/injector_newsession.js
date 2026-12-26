!function () {
  "use strict";
  var e = window.QwInject;
  if (!e) return;

  var QW_HOME_QUERY = /^(ai_id|_t|_qwrl|qw_sidebar)$/i;
  var dotsGuardUntil = 0;
  var dotsGuardHooked = false;
  var dotsOrigPushState = null;
  var dotsOrigReplaceState = null;
  var dotsResetInFlight = null;
  var dotsLastHardNav = 0;
  var dotsInternalNav = 0;

  function visible(el) {
    if (!el) return false;
    try {
      var r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      var s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none" && s.pointerEvents !== "none";
    } catch (err) {
      return false;
    }
  }

  function conversationIdInUrl(href) {
    try {
      var u = new URL(href || location.href);
      var id = u.searchParams.get("conversationId");
      return id ? String(id) : "";
    } catch (err) {
      var m = /[?&]conversationId=([^&#]+)/i.exec(href || location.href);
      return m && m[1] ? m[1] : "";
    }
  }

  function hasExtraDotsQuery(href) {
    try {
      var u = new URL(href || location.href);
      var keys = [];
      u.searchParams.forEach(function (_v, k) {
        keys.push(k);
      });
      for (var i = 0; i < keys.length; i++) {
        if (!QW_HOME_QUERY.test(keys[i])) return true;
      }
    } catch (err) {
      return /[?&](channel_|conversationId)/i.test(href || location.href);
    }
    return false;
  }

  function isDotsWelcomeDom() {
    try {
      if (document.querySelector(".xhs-ai-chat-page--welcome, .ai-chat-welcome__input")) return true;
      if (!document.querySelector(".user-message__text, .ai-message, .ai-message__content")) return true;
    } catch (err) {}
    return false;
  }

  function newChatPattern(site) {
    var cfg = site && site.actions && site.actions.newSession;
    if (cfg && cfg.urlPattern) return cfg.urlPattern;
    var hide = site && site.actions && site.actions.hideInput;
    return (hide && hide.newChatUrlPattern) || "";
  }

  function isStrictNewChatUrl(href, pattern) {
    if (!pattern) return false;
    try {
      return new RegExp(pattern).test(href || location.href);
    } catch (err) {
      return false;
    }
  }

  function dotsUrlNeedsReset(site) {
    if (conversationIdInUrl()) return true;
    if (hasExtraDotsQuery()) return true;
    var pattern = newChatPattern(site);
    if (!isStrictNewChatUrl(location.href, pattern)) return true;
    return false;
  }

  function dotsDomNeedsReset() {
    return !isDotsWelcomeDom();
  }

  function dotsNeedsReset(site) {
    return dotsUrlNeedsReset(site) || dotsDomNeedsReset();
  }

  function isNewChatUrl(href, pattern, site) {
    if (site && site.id === "dots") return !dotsNeedsReset(site);
    if (pattern && isStrictNewChatUrl(href, pattern)) return true;
    return !conversationIdInUrl(href);
  }

  function clickFirst(selectors) {
    for (var i = 0; i < (selectors || []).length; i++) {
      try {
        var list = document.querySelectorAll(selectors[i]);
        for (var j = 0; j < list.length; j++) {
          var el = list[j];
          if (!visible(el) || el.disabled || el.getAttribute("aria-disabled") === "true") continue;
          var href = el.getAttribute && el.getAttribute("href");
          if (href && (conversationIdInUrl(href) || /conversationId=/i.test(href))) continue;
          if (e._utils && e._utils.dispatchPointerClick) e._utils.dispatchPointerClick(el);
          else el.click();
          return true;
        }
      } catch (err) {}
    }
    return false;
  }

  function clickByText(labels) {
    if (!labels || !labels.length) return false;
    var nodes = document.querySelectorAll("a,button,[role='button'],svg,span");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var hit = el;
      if (el.tagName === "svg" || el.tagName === "SPAN") {
        var p = el.closest && el.closest("a,button,[role='button']");
        if (p) hit = p;
      }
      if (!visible(hit)) continue;
      var t = (hit.innerText || hit.textContent || hit.getAttribute("aria-label") || "").trim();
      if (!t || t.length > 16) continue;
      for (var k = 0; k < labels.length; k++) {
        if (t === labels[k] || t.indexOf(labels[k]) >= 0) {
          if (e._utils && e._utils.dispatchPointerClick) e._utils.dispatchPointerClick(hit);
          else hit.click();
          return true;
        }
      }
    }
    return false;
  }

  function buildHomeUrl(cfg) {
    var base = (cfg && cfg.url) || "https://www.xiaohongshu.com/ai_chat";
    try {
      var home = new URL(base, location.origin);
      var cur = new URL(location.href);
      var ai = cur.searchParams.get("ai_id");
      // 仅点点强制裸 /ai_chat；其余站点保留各自 cfg.url 的路径（如 AI Studio 的 /app/prompts/new_chat）
      if (!cfg || cfg.id === "dots") home.pathname = "/ai_chat";
      home.search = "";
      home.hash = "";
      if (ai) home.searchParams.set("ai_id", ai);
      return home.toString();
    } catch (err) {
      return base;
    }
  }

  function expandDotsHistory(site) {
    var cs = site && site.actions && site.actions.collapseSidebar;
    if (cs && cs.expandSelectors) clickFirst(cs.expandSelectors);
  }

  function tryHardReplace(cfg) {
    var now = Date.now();
    if (now - dotsLastHardNav < 5200) return false;
    dotsLastHardNav = now;
    try {
      location.replace(buildHomeUrl(cfg));
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearDotsPersistedChat() {
    var patterns = [/conversation/i, /ai[_-]?chat/i, /chatbot/i, /askdots/i, /xhs[_-]?ai/i, /dots.*chat/i];
    [localStorage, sessionStorage].forEach(function (store) {
      try {
        var rm = [];
        for (var i = 0; i < store.length; i++) {
          var k = store.key(i);
          if (k && patterns.some(function (p) {
            return p.test(k);
          })) rm.push(k);
        }
        rm.forEach(function (k) {
          try {
            store.removeItem(k);
          } catch (err) {}
        });
      } catch (err) {}
    });
  }

  function dotsSoftFight(site, cfg) {
    expandDotsHistory(site);
    clickFirst(cfg.selectors) || clickByText(cfg.clickText);
  }

  function dotsFightOnce(site, cfg, opts) {
    opts = opts || {};
    stripQwNavParams();
    if (dotsUrlNeedsReset(site)) {
      expandDotsHistory(site);
      if (clickFirst(cfg.selectors) || clickByText(cfg.clickText)) return;
      if (!opts.softOnly) tryHardReplace(cfg);
      return;
    }
    if (dotsDomNeedsReset()) dotsSoftFight(site, cfg);
  }

  function hookDotsHistory(site, cfg) {
    if (dotsGuardHooked) return;
    dotsGuardHooked = true;
    dotsOrigPushState = history.pushState;
    dotsOrigReplaceState = history.replaceState;
    function afterNav() {
      if (Date.now() > dotsGuardUntil) return;
      if (Date.now() < dotsInternalNav) return;
      if (dotsNeedsReset(site)) dotsFightOnce(site, cfg);
    }
    history.pushState = function () {
      dotsOrigPushState.apply(history, arguments);
      afterNav();
    };
    history.replaceState = function () {
      dotsOrigReplaceState.apply(history, arguments);
      afterNav();
    };
    window.addEventListener("popstate", afterNav, true);
    window.addEventListener("hashchange", afterNav, true);
  }

  function startDotsNavGuard(site, cfg, ms) {
    dotsGuardUntil = Date.now() + (ms || 14000);
    hookDotsHistory(site, cfg);
    var n = 0;
    (function tick() {
      if (Date.now() > dotsGuardUntil) return;
      n++;
      if (dotsNeedsReset(site)) dotsFightOnce(site, cfg);
      setTimeout(tick, n < 20 ? 180 : 320);
    })();
  }

  function pollNewChatStable(site, pattern, cfg, onDone) {
    var n = 0;
    var okStreak = 0;
    (function poll() {
      n++;
      if (isNewChatUrl(location.href, pattern, site) && !dotsDomNeedsReset()) {
        okStreak++;
        if (okStreak >= 8) {
          onDone(true);
          return;
        }
      } else {
        okStreak = 0;
        dotsFightOnce(site, cfg, { softOnly: !dotsUrlNeedsReset(site) });
      }
      if (n >= 90) {
        onDone(okStreak >= 3);
        return;
      }
      setTimeout(poll, 150);
    })();
  }

  function forceResetFlag() {
    try {
      return !!new URLSearchParams(location.search).get("_qw_ns");
    } catch (err) {
      return /[?&]_qw_ns=/.test(location.href);
    }
  }

  function stripQwNavParams() {
    try {
      var u = new URL(location.href);
      var changed = false;
      ["_qw_ns", "_t", "_qwrl", "qw_sidebar"].forEach(function (k) {
        if (u.searchParams.has(k)) {
          u.searchParams.delete(k);
          changed = true;
        }
      });
      if (!changed) return;
      var next = u.pathname + (u.search || "") + (u.hash || "");
      dotsInternalNav = Date.now() + 400;
      history.replaceState(null, "", next);
    } catch (err) {}
  }

  function runDotsReset(site, cfg, pattern, forced) {
    if (dotsResetInFlight) return dotsResetInFlight;
    dotsResetInFlight = new Promise(function (resolve) {
      var settled = false;
      function finish(ok) {
        if (settled) return;
        settled = true;
        dotsResetInFlight = null;
        resolve(!!ok);
      }
      if (forced) clearDotsPersistedChat();
      startDotsNavGuard(site, cfg, forced ? 18000 : 12000);
      dotsFightOnce(site, cfg);
      setTimeout(function () {
        dotsFightOnce(site, cfg);
        pollNewChatStable(site, pattern, cfg, function (ok) {
          stripQwNavParams();
          finish(ok);
        });
      }, forced ? 120 : 300);
    });
    return dotsResetInFlight;
  }

  /** 站内新建会话：点点须裸 /ai_chat + 欢迎页；拦截站内路由把 conversationId 写回去 */
  e.resetSession = function (site) {
    var cfg = site && site.actions && site.actions.newSession;
    if (!cfg) return Promise.resolve(false);
    var pattern = newChatPattern(site);
    var forced = forceResetFlag();
    if (site.id === "dots") {
      if (!forced && isNewChatUrl(location.href, pattern, site) && !dotsDomNeedsReset()) {
        return Promise.resolve(true);
      }
      return runDotsReset(site, cfg, pattern, forced);
    }
    if (!forced && isNewChatUrl(location.href, pattern, site)) return Promise.resolve(true);

    return new Promise(function (resolve) {
      var settled = false;
      function finish(ok) {
        if (settled) return;
        settled = true;
        resolve(!!ok);
      }
      var clicked = clickFirst(cfg.selectors) || clickByText(cfg.clickText);
      if (clicked) {
        pollNewChatStable(site, pattern, cfg, finish);
        return;
      }
      tryHardReplace(cfg);
      finish(true);
    });
  };
}();