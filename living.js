/* living.js — PLAN-008 (1 Jan 2027): shared, dependency-free motion layer for every page.
   Adds only non-focusable, pointer-transparent decoration:
     1) a 2px scroll-progress bar (skipped where the page already draws its own #scrollProg)
     2) a slow drifting aurora wash (CSS disables it under prefers-reduced-motion)
     3) a pointer spotlight on fine pointers (skipped on the home hero, which has its own #cursorGlow)
   No text nodes, no controls, no layout changes. */
(function () {
  "use strict";
  if (window.__living__) return;
  var doc = document;
  var root = doc.documentElement;
  var reduce = false, fine = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  try { fine = window.matchMedia("(pointer: fine)").matches; } catch (e) {}
  root.classList.add("living");
  var body = doc.body || root;
  var api = { reduced: reduce, progress: false, aura: false, glow: false };

  /* 1) scroll progress */
  try {
    if (!doc.getElementById("scrollProg") && !doc.getElementById("livingProgress")) {
      var bar = doc.createElement("div");
      bar.id = "livingProgress";
      bar.setAttribute("aria-hidden", "true");
      body.appendChild(bar);
      var ticking = false;
      var paint = function () {
        ticking = false;
        var max = root.scrollHeight - window.innerHeight;
        var p = max > 0 ? (window.scrollY || root.scrollTop || 0) / max : 0;
        if (p < 0) p = 0; else if (p > 1) p = 1;
        bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
      };
      var onScroll = function () {
        if (!ticking) { ticking = true; window.requestAnimationFrame(paint); }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      paint();
      api.progress = true;
    }
  } catch (e) {}

  /* 2) drifting aurora wash */
  try {
    var aura = doc.createElement("div");
    aura.className = "living-aura";
    aura.setAttribute("aria-hidden", "true");
    body.appendChild(aura);
    api.aura = true;
  } catch (e) {}

  /* 3) pointer spotlight — fine pointers only, never doubles the home hero's own glow */
  try {
    if (fine && !reduce && !doc.getElementById("cursorGlow")) {
      var glow = doc.createElement("div");
      glow.className = "living-glow";
      glow.setAttribute("aria-hidden", "true");
      body.appendChild(glow);
      var px = 0, py = 0, queued = false;
      var moveGlow = function () {
        queued = false;
        glow.style.transform = "translate3d(" + px.toFixed(0) + "px," + py.toFixed(0) + "px,0)";
      };
      window.addEventListener("pointermove", function (e) {
        if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        px = e.clientX; py = e.clientY;
        if (!glow.classList.contains("on")) glow.classList.add("on");
        if (!queued) { queued = true; window.requestAnimationFrame(moveGlow); }
      }, { passive: true });
      api.glow = true;
    }
  } catch (e) {}

  window.__living__ = api;
})();
