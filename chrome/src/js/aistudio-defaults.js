/*! Google AI Studio 默认能力
 * 仅在新对话空态（/app/prompts/new_chat 且尚未产生对话轮次）补开 URL context；
 * 开完立即收起 Run settings 侧边栏，不覆盖用户手动关闭、模型选择或 Grounding 设置。
 * 同时隐藏零状态页除标题+描述外的推广/示例内容（CSS 隐藏，不删 DOM）。
 */
!function () {
  "use strict";
  if (location.hostname !== "aistudio.google.com") return;

  const STYLE_ID = "qw-hide-aistudio-promo";
  function hidePromo() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      "ms-zero-state .empty-state__showcase",
      "ms-zero-state .empty-state__heading > ul.starters",
      "ms-zero-state .empty-state__heading > a.empty-state__docs-link"
    ].join(",") + " { display: none !important; }";
    (document.head || document.documentElement).appendChild(st);
  }
  hidePromo();

  const SWITCH = 'button[role="switch"][aria-label="Browse the url context"]';
  const TOGGLE = 'button[aria-label="Toggle run settings panel"]';
  const CLOSE = 'button[aria-label="Close run settings panel"]';
  const TURN = "ms-chat-turn";
  let done = false;
  let tries = 0;
  let toggleTries = 0;
  let lastTry = 0;
  let lastKey = "";

  function isFreshChat() {
    if (location.pathname.replace(/\/+$/, "") !== "/app/prompts/new_chat") return false;
    return !document.querySelector(TURN);
  }

  function fire(el) {
    try {
      const click = window.QwInject && window.QwInject._utils && window.QwInject._utils.dispatchPointerClick;
      if (click) click(el);
      else el.click();
    } catch (e) {}
  }

  function enableUrlContext() {
    if (done || !isFreshChat()) return;
    const sw = document.querySelector(SWITCH);
    if (sw) {
      if (sw.getAttribute("aria-checked") === "true") {
        done = true;
        // 已开好，立即收起 Run settings 侧边栏
        const close = document.querySelector(CLOSE);
        if (close) fire(close);
        return;
      }
      const now = Date.now();
      if (now - lastTry < 600 || tries >= 4) return;
      lastTry = now;
      tries++;
      fire(sw);
      return;
    }
    // Run settings 面板默认折叠时先展开，等开关出现后再补开
    if (document.querySelector(CLOSE) || toggleTries >= 2) return;
    const btn = document.querySelector(TOGGLE);
    if (!btn) return;
    const now = Date.now();
    if (now - lastTry < 600) return;
    lastTry = now;
    toggleTries++;
    fire(btn);
  }

  function onNav() {
    const k = location.pathname + location.search;
    if (k !== lastKey) {
      lastKey = k;
      done = false;
      tries = 0;
      lastTry = 0;
    }
    enableUrlContext();
  }

  function observe() {
    if (!document.body) return;
    new MutationObserver(enableUrlContext).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-checked"]
    });
  }

  document.addEventListener("DOMContentLoaded", function () { hidePromo(); observe(); onNav(); });
  window.addEventListener("popstate", onNav);
  const push = history.pushState;
  const replace = history.replaceState;
  history.pushState = function () {
    const r = push.apply(this, arguments);
    onNav();
    return r;
  };
  history.replaceState = function () {
    const r = replace.apply(this, arguments);
    onNav();
    return r;
  };
  if (document.readyState !== "loading") { observe(); onNav(); }
  setInterval(onNav, 800);
}();
