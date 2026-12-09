(function () {
  "use strict";

  if (window.__esBhsPromoInit) return;
  window.__esBhsPromoInit = true;

  var path = (window.location && window.location.pathname ? window.location.pathname : "/").toLowerCase();
  if (path.indexOf("/chat") === 0 || path.indexOf("/privacy") === 0 || path.indexOf("/terms") === 0 || path.indexOf("/about") === 0 || path.indexOf("/contact") === 0 || path === "/404" || path === "/404.html") {
    return;
  }

  var ua = (navigator.userAgent || "");
  if (/googlebot|bingbot|yandexbot|duckduckbot|slurp|baiduspider|applebot|gptbot|claudebot|perplexitybot|semrushbot|ahrefsbot|petalbot/i.test(ua)) {
    return;
  }

  var GAME_URL = "https://www.roblox.com/games/75258787454967";
  var BANNER_IMG = "/images/branding/block_hide_and_seek.png?v=20261209";
  var ICON_IMG = "/images/branding/block_hide_and_seek_icon.png?v=20261209";
  var PLAYED_KEY = "es_bhs_played_until";
  var DISMISSED_KEY = "es_bhs_ask_dismissed_until";
  var AUTO_SEEN_KEY = "es_bhs_auto_shown_v2";
  var PILL_HIDDEN_KEY = "es_bhs_pill_hidden";
  var ASK_TTL_MS = 24 * 60 * 60 * 1000;

  var toastTimer = null;
  var lastTriggerEl = null;

  function readExpiry(key) {
    try {
      return parseInt(localStorage.getItem(key) || "0", 10) > Date.now();
    } catch (e) {
      return false;
    }
  }

  function writeExpiry(key, ms) {
    try {
      localStorage.setItem(key, String(Date.now() + ms));
    } catch (e) {}
  }

  function hasPlayed() {
    return readExpiry(PLAYED_KEY);
  }

  function isAskDismissed() {
    return readExpiry(DISMISSED_KEY);
  }

  function isPillHidden() {
    try {
      return sessionStorage.getItem(PILL_HIDDEN_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function hasInlineGatePage() {
    return (
      path.indexOf("/script") === 0 ||
      path.indexOf("/vip") === 0 ||
      (path.indexOf("/prediction") === 0 && path.indexOf("/predictions") !== 0) ||
      path.indexOf("/pro") === 0
    );
  }

  function injectStyles() {
    if (document.getElementById("bhs-quest-styles")) return;
    var style = document.createElement("style");
    style.id = "bhs-quest-styles";
    style.textContent = [
      "#bhs-quest-dialog {",
      "  margin: auto;",
      "  max-width: min(30.5rem, calc(100vw - 1.25rem));",
      "  width: 100%;",
      "  background: #0d121f;",
      "  color: #f8fafc;",
      "  border: 3px solid #000;",
      "  box-shadow: 7px 7px 0px #000;",
      "  padding: 0;",
      "  border-radius: 6px;",
      "  overflow: visible;",
      "  font-family: Inter, system-ui, sans-serif;",
      "}",
      "#bhs-quest-dialog[open] {",
      "  display: grid;",
      "}",
      "#bhs-quest-dialog:modal {",
      "  overscroll-behavior: contain;",
      "}",
      "#bhs-quest-dialog::backdrop {",
      "  background: rgba(4, 7, 15, 0.78);",
      "  backdrop-filter: blur(4px);",
      "  overflow: hidden;",
      "  overscroll-behavior: contain;",
      "}",
      "#bhs-quest-dialog :is(a, button):focus-visible,",
      "#bhs-floating-pill :is(a, button):focus-visible,",
      "#bhs-toast button:focus-visible {",
      "  outline: 3px solid #00f0ff;",
      "  outline-offset: 2px;",
      "}",
      ".bhs-toast-popover {",
      "  position: fixed;",
      "  bottom: 1.15rem;",
      "  left: 50%;",
      "  transform: translateX(-50%);",
      "  margin: 0;",
      "  z-index: 60;",
      "  max-width: min(26rem, calc(100vw - 1.5rem));",
      "  background: #101626;",
      "  color: #f8fafc;",
      "  border: 2px solid #000;",
      "  box-shadow: 4px 4px 0px #000;",
      "  padding: 0.7rem 0.9rem;",
      "  border-radius: 6px;",
      "}",
      ".bhs-toast-popover:popover-open {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 0.7rem;",
      "}",
      "#bhs-floating-pill {",
      "  position: fixed;",
      "  right: 0.85rem;",
      "  bottom: 0.85rem;",
      "  z-index: 45;",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 0.3rem;",
      "}",
      "@media (max-width: 480px) {",
      "  #bhs-floating-pill { right: 0.6rem; bottom: 0.6rem; max-width: calc(100vw - 1.2rem); }",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function shieldNoAdsContainer(el) {
    if (!el || el.__esBhsShielded) return;
    el.__esBhsShielded = true;
    ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "auxclick"].forEach(function (evtName) {
      el.addEventListener(evtName, function (ev) {
        ev.stopPropagation();
      }, false);
    });
  }

  function ensureDialog() {
    var existing = document.getElementById("bhs-quest-dialog");
    if (existing) return existing;

    var dlg = document.createElement("dialog");
    dlg.id = "bhs-quest-dialog";
    dlg.setAttribute("aria-labelledby", "bhs-dialog-title");
    dlg.setAttribute("closedby", "any");
    dlg.setAttribute("data-bhs-no-ads", "1");

    dlg.innerHTML = [
      '<div style="position:relative; padding:1.05rem; display:grid; gap:0.8rem;">',
      '  <form method="dialog" style="position:absolute; top:0.6rem; right:0.6rem; margin:0;">',
      '    <button id="bhs-dialog-close-btn" type="submit" value="cancel" aria-label="Close creator request popup" style="min-width:30px; min-height:30px; border-radius:4px; border:2px solid #000; background:#181d2c; color:#cbd5e1; font-weight:900; font-size:0.85rem; cursor:pointer; box-shadow:2px 2px 0 #000; display:grid; place-items:center;">&#10005;</button>',
      '  </form>',
      '  <div style="display:flex; align-items:center; gap:0.75rem; padding-right:2.4rem;">',
      '    <img src="' + ICON_IMG + '" alt="Block Hide and Seek icon" width="52" height="52" style="width:52px; height:52px; border-radius:6px; border:2px solid #000; box-shadow:2px 2px 0 #000; object-fit:cover; background:#07090e; flex-shrink:0;">',
      '    <div>',
      '      <span style="display:inline-block; background:#00ff88; color:#000; font-size:10px; font-weight:900; text-transform:uppercase; padding:2px 7px; border:1px solid #000; box-shadow:1px 1px 0 #000; font-family:monospace;">&#128591; Creator Favor &bull; 0 Ads Here</span>',
      '      <h2 id="bhs-dialog-title" style="margin:4px 0 0; font-size:1.08rem; font-weight:900; text-transform:uppercase; line-height:1.22; color:#fff;">Please Try My New Game: [&#129521;] Block Hide &amp; Seek!</h2>',
      '    </div>',
      '  </div>',
      '  <p style="margin:0; font-size:0.8rem; color:#cbd5e1; line-height:1.48;">Hey EggHunter &#128591; I built <strong>EggStock</strong> for free — now I\'m asking a quick favor! Roblox needs <strong>100 active 16+ players</strong> on my brand-new party game. If you have 2 minutes, please hop in &amp; hide as a block — it helps keep EggStock alive &#10084;&#65039;</p>',
      '  <div style="position:relative; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; overflow:hidden; background:#07090e;">',
      '    <img src="' + BANNER_IMG + '" alt="Block Hide and Seek Roblox banner" width="768" height="432" style="width:100%; aspect-ratio:16/9; object-fit:cover; display:block;">',
      '    <div style="position:absolute; bottom:6px; left:6px; right:6px; display:flex; justify-content:space-between; gap:6px; pointer-events:none;">',
      '      <span style="background:rgba(0,0,0,0.88); color:#fbff00; border:1px solid #000; padding:2px 7px; font-size:10px; font-weight:900; font-family:monospace;">By HarshDev2489</span>',
      '      <span style="background:#00f0ff; color:#000; border:1px solid #000; padding:2px 7px; font-size:10px; font-weight:900; font-family:monospace;">FREE ROBLOX GAME</span>',
      '    </div>',
      '  </div>',
      '  <div style="display:grid; gap:0.5rem;">',
      '    <a id="bhs-dialog-play-btn" href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:flex; align-items:center; justify-content:center; gap:0.5rem; width:100%; box-sizing:border-box; min-height:44px; padding:0.78rem 1rem; background:#fbff00; color:#000; font-weight:900; font-size:0.9rem; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; cursor:pointer; text-align:center;">',
      '      <span>&#127918; Help Out &amp; Play on Roblox &#8599;</span>',
      '    </a>',
      '    <form method="dialog" style="margin:0;">',
      '      <button id="bhs-dialog-later-btn" type="submit" value="cancel" style="width:100%; min-height:36px; padding:0.45rem 0.75rem; background:#141a29; color:#94a3b8; font-family:monospace; font-size:11px; font-weight:700; border:1px solid #1e293b; border-radius:4px; cursor:pointer;">No thanks, take me back to EggStock</button>',
      '    </form>',
      '  </div>',
      '</div>'
    ].join("\n");

    document.body.appendChild(dlg);
    shieldNoAdsContainer(dlg);

    dlg.addEventListener("close", function () {
      dlg.returnValue = "";
      if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
        try {
          lastTriggerEl.focus({ preventScroll: true });
        } catch (e) {}
      }
    });

    if (!window.__esBhsAdShield) {
      dlg.addEventListener("click", function (event) {
        handleShieldedClick(event, dlg);
      });
    }

    return dlg;
  }

  function ensureToast() {
    var existing = document.getElementById("bhs-toast");
    if (existing) return existing;

    var toast = document.createElement("div");
    toast.id = "bhs-toast";
    toast.className = "bhs-toast-popover";
    toast.setAttribute("popover", "manual");
    toast.setAttribute("role", "region");
    toast.setAttribute("aria-label", "Creator thank you notification");
    toast.setAttribute("data-bhs-no-ads", "1");
    toast.innerHTML = [
      '<span id="bhs-toast-msg" style="font-size:0.75rem; font-family:monospace; font-weight:700; line-height:1.35;"></span>',
      '<button id="bhs-toast-close-btn" type="button" popovertarget="bhs-toast" popovertargetaction="hide" aria-label="Dismiss notification" style="min-width:26px; min-height:26px; background:#1e293b; color:#cbd5e1; border:1px solid #000; padding:2px 7px; font-size:11px; font-weight:900; border-radius:4px; cursor:pointer; flex-shrink:0;">&#10005;</button>'
    ].join("");
    document.body.appendChild(toast);
    shieldNoAdsContainer(toast);

    function pauseToastTimer() {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
    }
    function scheduleToastHide() {
      pauseToastTimer();
      toastTimer = setTimeout(function () {
        hideToast();
      }, 6000);
    }

    toast.addEventListener("pointerenter", pauseToastTimer);
    toast.addEventListener("focusin", pauseToastTimer);
    toast.addEventListener("pointerleave", scheduleToastHide);
    toast.addEventListener("focusout", scheduleToastHide);
    return toast;
  }

  function hideToast() {
    var toast = document.getElementById("bhs-toast");
    if (!toast) return;
    try {
      if (toast.matches(":popover-open")) toast.hidePopover();
    } catch (e) {
      toast.style.display = "none";
    }
  }

  function showToast(text) {
    var dlg = document.getElementById("bhs-quest-dialog");
    if (dlg && dlg.open) return;

    var toast = ensureToast();
    var msg = document.getElementById("bhs-toast-msg");
    if (msg) msg.textContent = text;
    try {
      if (!toast.matches(":popover-open")) toast.showPopover();
    } catch (e) {
      toast.style.display = "flex";
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastTimer = setTimeout(hideToast, 6000);
  }

  function ensureFloatingPill() {
    var pill = document.getElementById("bhs-floating-pill");
    if (pill) return pill;
    pill = document.createElement("div");
    pill.id = "bhs-floating-pill";
    pill.setAttribute("data-bhs-no-ads", "1");
    document.body.appendChild(pill);
    shieldNoAdsContainer(pill);
    if (!window.__esBhsAdShield) {
      pill.addEventListener("click", function (event) {
        handleShieldedClick(event, pill);
      });
    }
    return pill;
  }

  function updateFloatingPill() {
    var pill = ensureFloatingPill();
    if (isPillHidden()) {
      pill.style.display = "none";
      return;
    }
    pill.style.display = "flex";
    if (hasPlayed()) {
      pill.innerHTML = [
        '<a href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:inline-flex; align-items:center; gap:0.35rem; min-height:34px; padding:0.42rem 0.72rem; background:#00ff88; color:#000; font-family:monospace; font-size:11px; font-weight:900; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px;">',
        '  <span>&#10084;&#65039; Play Block Hide &amp; Seek! &#8599;</span>',
        '</a>',
        '<button id="bhs-pill-hide-btn" type="button" aria-label="Dismiss game prompt" style="min-width:28px; min-height:34px; padding:0 0.45rem; background:#141a29; color:#cbd5e1; font-size:11px; font-weight:900; border:2px solid #000; box-shadow:2px 2px 0 #000; border-radius:4px; cursor:pointer;">&#10005;</button>'
      ].join("");
    } else {
      pill.innerHTML = [
        '<button type="button" id="bhs-pill-open-btn" style="display:inline-flex; align-items:center; gap:0.38rem; min-height:36px; padding:0.48rem 0.8rem; background:#fbff00; color:#000; font-family:monospace; font-size:11px; font-weight:900; text-transform:uppercase; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; cursor:pointer;">',
        '  <span>&#128591; Please Try My Game! &#8599;</span>',
        '</button>',
        '<button id="bhs-pill-hide-btn" type="button" aria-label="Hide game prompt" style="min-width:28px; min-height:36px; padding:0 0.45rem; background:#141a29; color:#cbd5e1; font-size:11px; font-weight:900; border:2px solid #000; box-shadow:2px 2px 0 #000; border-radius:4px; cursor:pointer;">&#10005;</button>'
      ].join("");
    }
  }

  function openDialog(triggerEl) {
    lastTriggerEl = triggerEl || document.activeElement;
    hideToast();
    var dlg = ensureDialog();
    if (!dlg.open) {
      try {
        dlg.showModal();
      } catch (e) {}
    }
  }

  function closeDialogWithDismiss() {
    writeExpiry(DISMISSED_KEY, ASK_TTL_MS);
    var dlg = document.getElementById("bhs-quest-dialog");
    if (dlg && dlg.open) {
      try {
        dlg.close("dismiss");
      } catch (e) {}
    }
  }

  function recordGamePlay(source) {
    writeExpiry(PLAYED_KEY, ASK_TTL_MS);
    var dlg = document.getElementById("bhs-quest-dialog");
    if (dlg && dlg.open) {
      setTimeout(function () {
        try {
          if (dlg.open) dlg.close("played");
        } catch (e) {}
        showToast("❤️ Thank you so much for trying [🧱] Block Hide & Seek! Have fun!");
      }, 150);
    } else {
      showToast("❤️ Thank you for trying [🧱] Block Hide & Seek!");
    }
    updateFloatingPill();
    if (typeof window.gtag === "function") {
      try {
        window.gtag("event", "bhs_play_click", {
          event_category: "game_promo",
          event_label: String(source || path)
        });
      } catch (e) {}
    }
  }

  function handleShieldedClick(event, matchedEl) {
    var target = event.target;
    if (!target) return;

    var dlg = document.getElementById("bhs-quest-dialog");
    if (dlg && dlg.open && target === dlg) {
      var rect = dlg.getBoundingClientRect();
      var inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) {
        closeDialogWithDismiss();
      }
      return;
    }

    if (typeof target.closest !== "function") return;

    if (target.closest("#bhs-dialog-close-btn, #bhs-dialog-later-btn")) {
      closeDialogWithDismiss();
      return;
    }

    if (target.closest("#bhs-pill-open-btn")) {
      openDialog(target.closest("#bhs-pill-open-btn"));
      return;
    }

    if (target.closest("#bhs-pill-hide-btn")) {
      try {
        sessionStorage.setItem(PILL_HIDDEN_KEY, "1");
      } catch (e) {}
      updateFloatingPill();
      return;
    }

    if (target.closest("#bhs-toast-close-btn")) {
      hideToast();
      return;
    }

    if (target.closest('a[href*="75258787454967"], .bhs-play-cta, .bhs-card-link')) {
      var srcId = (matchedEl && matchedEl.id) ? matchedEl.id : "promo_card";
      recordGamePlay(srcId);
    }
  }

  function shieldExistingPromoCards() {
    var cards = document.querySelectorAll(".bhs-promo-card, [data-bhs-no-ads]");
    for (var i = 0; i < cards.length; i++) {
      shieldNoAdsContainer(cards[i]);
    }
  }

  window.__esBhsShieldedClick = handleShieldedClick;
  window.__esOpenBhsQuest = openDialog;
  window.__esRequireBhsStep = function () { return true; };

  function boot() {
    injectStyles();
    ensureDialog();
    updateFloatingPill();
    shieldExistingPromoCards();

    if (!hasPlayed() && !isAskDismissed() && !hasInlineGatePage()) {
      var alreadyAuto = false;
      try {
        alreadyAuto = sessionStorage.getItem(AUTO_SEEN_KEY) === "1";
      } catch (e) {}
      if (!alreadyAuto) {
        setTimeout(function () {
          if (hasPlayed() || isAskDismissed()) return;
          var anyOpenOverlay = document.querySelector("#discord-join-modal:not(.hidden), #notify-prompt-modal:not(.hidden)");
          if (anyOpenOverlay) return;
          try {
            sessionStorage.setItem(AUTO_SEEN_KEY, "1");
          } catch (e) {}
          openDialog(null);
        }, 3500);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
