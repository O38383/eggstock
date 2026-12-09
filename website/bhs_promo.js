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
  var UNLOCK_KEY = "es_bhs_quest_until";
  var AUTO_SEEN_KEY = "es_bhs_auto_shown";
  var UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;
  var VERIFY_SECONDS = 4;

  var verifyTimer = null;
  var verifyLeft = 0;
  var toastTimer = null;
  var lastTriggerEl = null;

  function isUnlocked() {
    try {
      return parseInt(localStorage.getItem(UNLOCK_KEY) || "0", 10) > Date.now();
    } catch (e) {
      return false;
    }
  }

  function hasInlineGatePage() {
    return (
      path.indexOf("/script") === 0 ||
      path.indexOf("/vip") === 0 ||
      path.indexOf("/prediction") === 0 && path.indexOf("/predictions") !== 0 ||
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
      "  max-width: min(31rem, calc(100vw - 1.25rem));",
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
      "  background: rgba(4, 7, 15, 0.84);",
      "  backdrop-filter: blur(5px);",
      "  overflow: hidden;",
      "  overscroll-behavior: contain;",
      "}",
      ".bhs-toast-popover {",
      "  position: fixed;",
      "  bottom: 1.25rem;",
      "  left: 50%;",
      "  transform: translateX(-50%);",
      "  margin: 0;",
      "  z-index: 60;",
      "  max-width: min(26rem, calc(100vw - 1.5rem));",
      "  background: #101626;",
      "  color: #f8fafc;",
      "  border: 2px solid #000;",
      "  box-shadow: 4px 4px 0px #000;",
      "  padding: 0.75rem 1rem;",
      "  border-radius: 6px;",
      "}",
      ".bhs-toast-popover:popover-open {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 0.75rem;",
      "}",
      "#bhs-floating-pill {",
      "  position: fixed;",
      "  right: 0.9rem;",
      "  bottom: 0.9rem;",
      "  z-index: 45;",
      "}",
      ".bhs-blur-locked {",
      "  filter: blur(4px);",
      "  pointer-events: none;",
      "  user-select: none;",
      "}",
      ".bhs-curtain-card {",
      "  background: rgba(11, 15, 25, 0.93);",
      "  border: 2px solid #000;",
      "  box-shadow: 5px 5px 0px #000;",
      "  border-radius: 6px;",
      "}"
    ].join("\n");
    document.head.appendChild(style);
  }

  function ensureDialog() {
    var existing = document.getElementById("bhs-quest-dialog");
    if (existing) return existing;

    var dlg = document.createElement("dialog");
    dlg.id = "bhs-quest-dialog";
    dlg.setAttribute("aria-labelledby", "bhs-dialog-title");
    dlg.setAttribute("closedby", "any");

    dlg.innerHTML = [
      '<div style="position:relative; padding:1.1rem; display:grid; gap:0.85rem;">',
      '  <form method="dialog" style="position:absolute; top:0.65rem; right:0.65rem; margin:0;">',
      '    <button type="submit" value="cancel" aria-label="Close quest dialog" style="width:2rem; height:2rem; border-radius:4px; border:2px solid #000; background:#181d2c; color:#cbd5e1; font-weight:900; font-size:0.85rem; cursor:pointer; box-shadow:2px 2px 0 #000; display:grid; place-items:center;">&#10005;</button>',
      '  </form>',
      '  <div style="display:flex; align-items:center; gap:0.75rem; padding-right:2.2rem;">',
      '    <img src="' + ICON_IMG + '" alt="Block Hide and Seek icon" width="52" height="52" style="width:52px; height:52px; border-radius:6px; border:2px solid #000; box-shadow:2px 2px 0 #000; object-fit:cover; background:#07090e; flex-shrink:0;">',
      '    <div>',
      '      <span style="display:inline-block; background:#fbff00; color:#000; font-size:10px; font-weight:900; text-transform:uppercase; padding:2px 7px; border:1px solid #000; box-shadow:1px 1px 0 #000; font-family:monospace;">1-Click Free Quest &bull; 12h Access</span>',
      '      <h2 id="bhs-dialog-title" style="margin:4px 0 0; font-size:1.1rem; font-weight:900; text-transform:uppercase; line-height:1.2; color:#fff;">Play [&#129521;] Block Hide &amp; Seek! To Unlock</h2>',
      '    </div>',
      '  </div>',
      '  <p id="bhs-dialog-reason" style="margin:0; font-size:0.78rem; color:#cbd5e1; font-family:monospace; line-height:1.45;">Click once to launch the creator\'s brand-new Roblox party game <strong>[&#129521;] Block Hide &amp; Seek!</strong> — unlocks all live EggStock radars, filters, calculators &amp; tools for 12 hours.</p>',
      '  <div style="position:relative; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; overflow:hidden; background:#07090e;">',
      '    <img src="' + BANNER_IMG + '" alt="Block Hide and Seek Roblox banner" width="768" height="432" style="width:100%; aspect-ratio:16/9; object-fit:cover; display:block;">',
      '    <div style="position:absolute; bottom:6px; left:6px; right:6px; display:flex; justify-content:space-between; gap:6px; pointer-events:none;">',
      '      <span style="background:rgba(0,0,0,0.86); color:#fbff00; border:1px solid #000; padding:2px 7px; font-size:10px; font-weight:900; font-family:monospace;">By HarshDev2489</span>',
      '      <span style="background:#00ff88; color:#000; border:1px solid #000; padding:2px 7px; font-size:10px; font-weight:900; font-family:monospace;">FREE ON ROBLOX</span>',
      '    </div>',
      '  </div>',
      '  <div id="bhs-dialog-cta-wrap" style="display:grid; gap:0.45rem;">',
      '    <a id="bhs-dialog-play-btn" href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:flex; align-items:center; justify-content:center; gap:0.5rem; width:100%; box-sizing:border-box; padding:0.85rem 1rem; background:#fbff00; color:#000; font-weight:900; font-size:0.88rem; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; cursor:pointer; text-align:center;">',
      '      <span>&#127918; Click to Play [&#129521;] Block Hide &amp; Seek! &#8599;</span>',
      '    </a>',
      '    <div style="text-align:center; font-size:10px; font-family:monospace; color:#94a3b8;">Opens Roblox in new tab &bull; Automatically unlocks EggStock in 4 seconds</div>',
      '  </div>',
      '  <div id="bhs-dialog-verify" style="display:none; background:#07090e; border:2px solid #00f0ff; padding:0.75rem; border-radius:4px; text-align:center; gap:0.45rem;">',
      '    <div id="bhs-dialog-verify-text" style="font-size:0.78rem; font-family:monospace; font-weight:900; color:#00f0ff;">&#9203; Verifying Roblox launch (4s)...</div>',
      '    <div style="width:100%; height:9px; background:#1e293b; border:1px solid #000; overflow:hidden; border-radius:3px;">',
      '      <div id="bhs-dialog-verify-bar" style="width:0%; height:100%; background:linear-gradient(90deg,#fbff00,#00f0ff,#00ff88); transition:width 0.35s ease;"></div>',
      '    </div>',
      '    <div style="font-size:10px; font-family:monospace; color:#94a3b8;">Keep the Roblox game tab open and hit Play inside Roblox!</div>',
      '  </div>',
      '</div>'
    ].join("\n");

    document.body.appendChild(dlg);

    dlg.addEventListener("close", function () {
      dlg.returnValue = "";
      if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
        try {
          lastTriggerEl.focus({ preventScroll: true });
        } catch (e) {}
      }
    });

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dlg.addEventListener("click", function (event) {
        if (event.target !== dlg) return;
        var rect = dlg.getBoundingClientRect();
        var inside =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!inside) dlg.close("dismiss");
      });
    }

    var playLink = dlg.querySelector("#bhs-dialog-play-btn");
    if (playLink) {
      playLink.addEventListener("click", function () {
        startVerification("dialog");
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
    toast.setAttribute("aria-label", "Block Hide and Seek quest notification");
    toast.innerHTML = [
      '<span id="bhs-toast-msg" style="font-size:0.75rem; font-family:monospace; font-weight:700; line-height:1.35;"></span>',
      '<button type="button" popovertarget="bhs-toast" popovertargetaction="hide" aria-label="Dismiss notification" style="background:#1e293b; color:#cbd5e1; border:1px solid #000; padding:2px 7px; font-size:11px; font-weight:900; border-radius:4px; cursor:pointer; flex-shrink:0;">&#10005;</button>'
    ].join("");
    document.body.appendChild(toast);

    function pauseToastTimer() {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
    }
    function scheduleToastHide() {
      pauseToastTimer();
      toastTimer = setTimeout(function () {
        try {
          if (toast.matches(":popover-open")) toast.hidePopover();
        } catch (e) {}
      }, 6500);
    }

    toast.addEventListener("pointerenter", pauseToastTimer);
    toast.addEventListener("focusin", pauseToastTimer);
    toast.addEventListener("pointerleave", scheduleToastHide);
    toast.addEventListener("focusout", scheduleToastHide);
    return toast;
  }

  function showToast(text, autoHide) {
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
    if (autoHide !== false) {
      toastTimer = setTimeout(function () {
        try {
          if (toast.matches(":popover-open")) toast.hidePopover();
        } catch (e) {
          toast.style.display = "none";
        }
      }, 6500);
    }
  }

  function ensureFloatingPill() {
    var pill = document.getElementById("bhs-floating-pill");
    if (pill) return pill;
    pill = document.createElement("div");
    pill.id = "bhs-floating-pill";
    document.body.appendChild(pill);
    return pill;
  }

  function updateFloatingPill() {
    var pill = ensureFloatingPill();
    if (isUnlocked()) {
      pill.innerHTML = [
        '<a href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.48rem 0.75rem; background:#00ff88; color:#000; font-family:monospace; font-size:11px; font-weight:900; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px;">',
        '  <span>&#9989; Block Hide &amp; Seek! &#8599;</span>',
        '</a>'
      ].join("");
    } else {
      pill.innerHTML = [
        '<button type="button" id="bhs-pill-open-btn" style="display:inline-flex; align-items:center; gap:0.4rem; padding:0.55rem 0.85rem; background:#fbff00; color:#000; font-family:monospace; font-size:11px; font-weight:900; text-transform:uppercase; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px; cursor:pointer;">',
        '  <span>&#129521; Play Block Hide &amp; Seek! &bull; Unlock All &#8599;</span>',
        '</button>'
      ].join("");
      var btn = pill.querySelector("#bhs-pill-open-btn");
      if (btn) {
        btn.addEventListener("click", function () {
          openDialog("Click once to play [🧱] Block Hide & Seek! on Roblox and unlock all tools for 12 hours.", btn);
        });
      }
    }
  }

  function openDialog(reasonText, triggerEl) {
    lastTriggerEl = triggerEl || document.activeElement;
    var toast = document.getElementById("bhs-toast");
    if (toast) {
      try {
        if (toast.matches(":popover-open")) toast.hidePopover();
      } catch (e) {}
    }

    var dlg = ensureDialog();
    var reasonEl = dlg.querySelector("#bhs-dialog-reason");
    if (reasonEl && reasonText) {
      reasonEl.textContent = reasonText;
    }

    var ctaWrap = dlg.querySelector("#bhs-dialog-cta-wrap");
    var verifyBox = dlg.querySelector("#bhs-dialog-verify");
    if (verifyTimer && verifyLeft > 0) {
      if (ctaWrap) ctaWrap.style.display = "none";
      if (verifyBox) verifyBox.style.display = "grid";
    } else {
      if (ctaWrap) ctaWrap.style.display = "grid";
      if (verifyBox) verifyBox.style.display = "none";
    }

    if (!dlg.open) {
      try {
        dlg.showModal();
      } catch (e) {}
    }
  }

  function mountDropsCurtain() {
    var wrapper = document.getElementById("drops-feed-wrapper");
    var content = document.getElementById("drops-feed-content");
    if (!wrapper || !content) return;

    var unlocked = isUnlocked();
    var curtain = document.getElementById("bhs-drops-curtain");
    if (unlocked) {
      content.classList.remove("bhs-blur-locked");
      if (curtain) curtain.style.display = "none";
      return;
    }

    content.classList.add("bhs-blur-locked");
    if (!curtain) {
      wrapper.style.position = "relative";
      if (!wrapper.style.minHeight) wrapper.style.minHeight = "280px";
      curtain = document.createElement("div");
      curtain.id = "bhs-drops-curtain";
      curtain.style.cssText = "position:absolute; inset:0; z-index:25; display:flex; align-items:flex-start; justify-content:center; padding:1.5rem 0.75rem;";
      curtain.innerHTML = [
        '<div class="bhs-curtain-card" style="max-width:27rem; width:100%; padding:1rem; text-align:center; display:grid; gap:0.65rem;">',
        '  <div style="font-family:monospace; font-size:10px; font-weight:900; text-transform:uppercase; background:#fbff00; color:#000; border:1px solid #000; width:max-content; margin:0 auto; padding:2px 8px;">&#128274; Click-to-Reveal Live Radar</div>',
        '  <div style="font-size:1rem; font-weight:900; text-transform:uppercase; color:#fff; line-height:1.25;">Launch [&#129521;] Block Hide &amp; Seek! To View Live Secret &amp; Divine Drops</div>',
        '  <div style="font-size:11px; font-family:monospace; color:#cbd5e1;">One click opens Roblox in a new tab &amp; unlocks every drop, sniper filter, and biome tracker for 12h.</div>',
        '  <a href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.78rem 1rem; background:#00f0ff; color:#000; font-weight:900; font-size:0.82rem; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px;">&#127918; Click &amp; Play [&#129521;] Block Hide &amp; Seek! &#8599;</a>',
        '</div>'
      ].join("");
      wrapper.appendChild(curtain);
    } else {
      curtain.style.display = "flex";
    }
  }

  function mountTierCurtain() {
    var groups = document.querySelectorAll(".tier-group");
    if (!groups || groups.length < 2) return;

    var unlocked = isUnlocked();
    var curtain = document.getElementById("bhs-tiers-curtain");

    for (var i = 1; i < groups.length; i++) {
      if (unlocked) {
        groups[i].classList.remove("bhs-blur-locked");
      } else {
        groups[i].classList.add("bhs-blur-locked");
      }
    }

    if (unlocked) {
      if (curtain) curtain.style.display = "none";
      return;
    }

    if (!curtain) {
      curtain = document.createElement("div");
      curtain.id = "bhs-tiers-curtain";
      curtain.className = "bhs-curtain-card";
      curtain.style.cssText = "padding:1rem; margin:1rem 0; text-align:center; display:grid; gap:0.6rem;";
      curtain.innerHTML = [
        '<div style="font-family:monospace; font-size:10px; font-weight:900; text-transform:uppercase; background:#fbff00; color:#000; border:1px solid #000; width:max-content; margin:0 auto; padding:2px 8px;">&#128274; Full Roster Locked</div>',
        '<div style="font-size:1rem; font-weight:900; text-transform:uppercase; color:#fff;">Play [&#129521;] Block Hide &amp; Seek! (1 Click) to Unlock S / A / B Tier Values &amp; Filters</div>',
        '<a href="' + GAME_URL + '" target="_blank" rel="noopener noreferrer" class="bhs-play-cta" style="display:inline-flex; align-items:center; justify-content:center; gap:0.5rem; margin:0 auto; padding:0.75rem 1.2rem; background:#fbff00; color:#000; font-weight:900; font-size:0.82rem; text-transform:uppercase; text-decoration:none; border:2px solid #000; box-shadow:3px 3px 0 #000; border-radius:4px;">&#127918; Launch [&#129521;] Block Hide &amp; Seek! on Roblox &#8599;</a>'
      ].join("");
      groups[1].parentNode.insertBefore(curtain, groups[1]);
    } else {
      curtain.style.display = "grid";
    }
  }

  function syncInlineStepBadges() {
    var unlocked = isUnlocked();
    var badges = document.querySelectorAll("[data-bhs-step1-status]");
    for (var i = 0; i < badges.length; i++) {
      var badge = badges[i];
      if (unlocked) {
        badge.textContent = "✅ STEP 1 COMPLETE — BLOCK HIDE & SEEK LAUNCHED";
        badge.style.color = "#00ff88";
      } else if (verifyTimer && verifyLeft > 0) {
        badge.textContent = "⏳ CHECKING ROBLOX LAUNCH (" + verifyLeft + "s)...";
        badge.style.color = "#fbff00";
      } else {
        badge.textContent = "STEP 1 REQUIRED: CLICK PLAY [🧱] BLOCK HIDE & SEEK!";
        badge.style.color = "#fbff00";
      }
    }

    var step1Btns = document.querySelectorAll("[data-bhs-step1-btn]");
    for (var j = 0; j < step1Btns.length; j++) {
      step1Btns[j].style.opacity = unlocked ? "0.85" : "1";
    }

    var step2Btns = document.querySelectorAll("[data-bhs-step2-btn]");
    for (var k = 0; k < step2Btns.length; k++) {
      if (unlocked) {
        step2Btns[k].style.opacity = "1";
      } else {
        step2Btns[k].style.opacity = "0.68";
      }
    }
  }

  function syncAllUi() {
    updateFloatingPill();
    mountDropsCurtain();
    mountTierCurtain();
    syncInlineStepBadges();
  }

  function completeUnlock() {
    if (verifyTimer) {
      clearInterval(verifyTimer);
      verifyTimer = null;
    }
    verifyLeft = 0;
    try {
      localStorage.setItem(UNLOCK_KEY, String(Date.now() + UNLOCK_TTL_MS));
    } catch (e) {}

    var dlg = document.getElementById("bhs-quest-dialog");
    if (dlg && dlg.open) {
      try {
        dlg.close("unlocked");
      } catch (e) {}
    }

    syncAllUi();
    showToast("✅ [🧱] Block Hide & Seek! launched — All EggStock tools unlocked for 12h!", true);

    try {
      window.dispatchEvent(new CustomEvent("bhs:unlocked"));
    } catch (e) {}

    if (typeof window.gtag === "function") {
      try {
        window.gtag("event", "bhs_quest_unlocked", {
          event_category: "game_promo",
          event_label: path
        });
      } catch (e) {}
    }
  }

  function startVerification(source) {
    if (isUnlocked()) {
      syncAllUi();
      return;
    }
    if (verifyTimer) return;

    verifyLeft = VERIFY_SECONDS;
    var dlg = document.getElementById("bhs-quest-dialog");
    var ctaWrap = dlg ? dlg.querySelector("#bhs-dialog-cta-wrap") : null;
    var verifyBox = dlg ? dlg.querySelector("#bhs-dialog-verify") : null;
    var vText = dlg ? dlg.querySelector("#bhs-dialog-verify-text") : null;
    var vBar = dlg ? dlg.querySelector("#bhs-dialog-verify-bar") : null;

    if (ctaWrap) ctaWrap.style.display = "none";
    if (verifyBox) verifyBox.style.display = "grid";

    function renderVerifyTick() {
      var pct = Math.min(100, Math.round(((VERIFY_SECONDS - verifyLeft) / VERIFY_SECONDS) * 100));
      if (vText) {
        vText.textContent = verifyLeft > 0
          ? ("⏳ Verifying Roblox launch (" + verifyLeft + "s)...")
          : "✅ Unlocked! Have fun in Block Hide & Seek!";
      }
      if (vBar) vBar.style.width = pct + "%";
      syncInlineStepBadges();
      if (!dlg || !dlg.open) {
        showToast("⏳ Verifying Block Hide & Seek! launch (" + verifyLeft + "s)...", false);
      }
    }

    renderVerifyTick();
    if (typeof window.gtag === "function") {
      try {
        window.gtag("event", "bhs_play_click", {
          event_category: "game_promo",
          event_label: String(source || path)
        });
      } catch (e) {}
    }

    verifyTimer = setInterval(function () {
      verifyLeft -= 1;
      if (verifyLeft <= 0) {
        completeUnlock();
      } else {
        renderVerifyTick();
      }
    }, 1000);
  }

  function installClickInterceptors() {
    var gatedSelector = [
      "#target-sniper-pills button",
      ".filter-btn",
      ".tier-filter-btn",
      "#rarity-filter-chips button",
      ".world-card",
      "#hero-card-trigger",
      "#code-check-btn",
      ".calc-tier-btn",
      ".calc-luck-btn",
      "#bhs-drops-curtain",
      "#bhs-tiers-curtain",
      "[data-bhs-require-unlock]"
    ].join(", ");

    document.addEventListener("click", function (event) {
      var target = event.target;
      if (!target || typeof target.closest !== "function") return;

      var playCta = target.closest('a[href*="75258787454967"], .bhs-play-cta');
      if (playCta) {
        startVerification("cta_link");
        return;
      }

      if (isUnlocked()) return;
      if (target.closest("#bhs-quest-dialog") || target.closest("#bhs-floating-pill") || target.closest("#bhs-toast")) {
        return;
      }

      var gated = target.closest(gatedSelector);
      if (gated) {
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === "function") {
          event.stopImmediatePropagation();
        }
        openDialog("Action Locked! Click Play [🧱] Block Hide & Seek! once to unlock all radars, filters, codes & calculators for 12h.", gated);
      }
    }, { capture: true });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || isUnlocked()) return;
      if (event.target && event.target.id === "code-input") {
        event.preventDefault();
        event.stopPropagation();
        openDialog("Code Checker Locked! Click Play [🧱] Block Hide & Seek! once to unlock promo code checks.", event.target);
      }
    }, { capture: true });

    window.addEventListener("storage", function (event) {
      if (event.key === UNLOCK_KEY) {
        syncAllUi();
      }
    });
  }

  window.__esBhsUnlocked = isUnlocked;
  window.__esOpenBhsQuest = openDialog;
  window.__esStartBhsVerify = startVerification;
  window.__esRequireBhsStep = function (reasonText, triggerEl) {
    if (isUnlocked()) return true;
    openDialog(reasonText || "Complete Step 1 first: Click Play [🧱] Block Hide & Seek! on Roblox!", triggerEl);
    return false;
  };

  function boot() {
    injectStyles();
    ensureDialog();
    syncAllUi();
    installClickInterceptors();

    if (!isUnlocked() && !hasInlineGatePage()) {
      var alreadyAuto = false;
      try {
        alreadyAuto = sessionStorage.getItem(AUTO_SEEN_KEY) === "1";
      } catch (e) {}
      if (!alreadyAuto) {
        setTimeout(function () {
          if (isUnlocked()) return;
          var anyOpenOverlay = document.querySelector("#discord-join-modal:not(.hidden), #notify-prompt-modal:not(.hidden)");
          if (anyOpenOverlay) return;
          try {
            sessionStorage.setItem(AUTO_SEEN_KEY, "1");
          } catch (e) {}
          openDialog("Support the creator's brand-new game! Click once to play [🧱] Block Hide & Seek! on Roblox and unlock every tool on EggStock for 12 hours.");
        }, 1400);
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
