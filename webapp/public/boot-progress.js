(function () {
  var STAGES = { js: 30, auth: 55, profile: 85, ui: 100 };
  var stageDone = { js: false, auth: false, profile: false, ui: false };
  var target = 8;
  var display = 0;
  var raf = 0;
  var reduced = false;
  var dismissed = false;
  var lastError = "";
  var STUCK_MS = 15000;

  function el(id) {
    return document.getElementById(id);
  }

  function applyThemeBg() {
    document.documentElement.setAttribute("data-theme", "ocean");
    var boot = el("wu-boot");
    if (boot) boot.style.background = "#060A12";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", "#060A12");
  }

  function pctNode() {
    return el("wu-boot-pct");
  }

  function barNode() {
    return el("wu-boot-bar-i");
  }

  function tick() {
    cancelAnimationFrame(raf);
    var step = function () {
      if (display < target) {
        display += Math.max(0.45, (target - display) * 0.12);
        if (display > target) display = target;
      }
      var p = Math.floor(display);
      var pct = pctNode();
      var bar = barNode();
      if (pct) pct.textContent = p + "%";
      if (bar) bar.style.width = p + "%";
      if (display < target - 0.2) raf = requestAnimationFrame(step);
    };
    if (reduced) {
      var p = Math.floor(target);
      var pct = pctNode();
      var bar = barNode();
      if (pct) pct.textContent = p + "%";
      if (bar) bar.style.width = p + "%";
      display = target;
      return;
    }
    raf = requestAnimationFrame(step);
  }

  function setTarget(stage) {
    var cap = STAGES[stage];
    if (cap == null) return;
    if (!stageDone[stage]) {
      var prevKeys = Object.keys(STAGES);
      var idx = prevKeys.indexOf(stage);
      var prevCap = idx > 0 ? STAGES[prevKeys[idx - 1]] : 0;
      var softMax = prevCap + (cap - prevCap) * 0.92;
      if (target < softMax) target = softMax;
      tick();
      return;
    }
    target = cap;
    tick();
  }

  function complete(stage) {
    if (!STAGES[stage]) return;
    stageDone[stage] = true;
    target = STAGES[stage];
    tick();
  }

  function showError() {
    if (dismissed) return;
    var boot = el("wu-boot");
    if (!boot) return;
    boot.classList.add("wu-boot--err");
    var msg = el("wu-boot-err");
    if (msg) msg.hidden = false;
    var detail = el("wu-boot-err-detail");
    if (detail) detail.textContent = lastError;
  }

  function finish() {
    if (dismissed) return;
    dismissed = true;
    complete("ui");
    var boot = el("wu-boot");
    if (!boot) {
      var root = el("root");
      if (root) root.style.visibility = "visible";
      return;
    }
    boot.classList.add("wu-boot--out");
    boot.style.pointerEvents = "none";
    window.setTimeout(function () {
      boot.remove();
      var root = el("root");
      if (root) root.style.visibility = "visible";
    }, reduced ? 0 : 300);
  }

  window.__wuBoot = {
    stage: function (name) {
      setTarget(name);
    },
    complete: complete,
    finish: finish,
    fail: showError,
  };

  try {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    reduced = false;
  }

  applyThemeBg();
  tick();

  // ошибки после старта React не должны оставлять человека на вечной заставке
  window.addEventListener("error", function (e) {
    if (e && e.message) lastError = e.message;
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e && e.reason;
    if (r) lastError = r.message || String(r);
  });
  window.setTimeout(function () {
    if (!dismissed) showError();
  }, STUCK_MS);

  window.addEventListener("DOMContentLoaded", function () {
    var btn = el("wu-boot-retry");
    if (btn) {
      btn.addEventListener("click", function () {
        window.location.reload();
      });
    }
  });

})();