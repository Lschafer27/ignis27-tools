// Star Map Kit: the page script. starmap.py puts Planet Forge's core in front of this file (as PlanetForge), so it runs
// as a plain script, even from disk. The site works without it: worlds sit still and links still land.
// MIT licence, Ignis27 Studios.
(function () {
  "use strict";
  var root = document.documentElement;
  try {
    var m = localStorage.getItem("starmap-motion");
    root.dataset.motion = m || (matchMedia("(prefers-reduced-motion: reduce)").matches ? "off" : "on");
  } catch (e) { root.dataset.motion = "on"; }
  function moving() { return root.dataset.motion !== "off"; }

  // ---- planets: each .planet with a kind and seed gets a surface made here, a few per frame so the page stays smooth
  var cache = {};
  function paint(el) {
    var kind = el.dataset.kind, seed = el.dataset.seed, steps = Number(el.dataset.steps || 0);
    var key = kind + "|" + seed + "|" + steps;
    if (!cache[key]) {
      var s = PlanetForge.makeSurface({ kind: kind, seed: seed, width: 256, steps: steps });
      var c = document.createElement("canvas"); c.width = s.width; c.height = s.height;
      c.getContext("2d").putImageData(new ImageData(s.data, s.width, s.height), 0, 0);
      cache[key] = { url: c.toDataURL("image/png"), atmo: s.atmo };
    }
    el.style.setProperty("--tex", "url(" + cache[key].url + ")");
    el.style.setProperty("--atmo", cache[key].atmo);
  }
  var todo = Array.prototype.slice.call(document.querySelectorAll(".planet[data-kind]"));
  (function next() {
    var t0 = performance.now();
    while (todo.length && performance.now() - t0 < 24) paint(todo.shift());
    if (todo.length) requestAnimationFrame(next);
  })();

  // ---- motion switch (remembered on this device)
  var motionBtn = document.querySelector("[data-motion-toggle]");
  function markMotion() {
    if (!motionBtn) return;
    motionBtn.setAttribute("aria-pressed", String(moving()));
    motionBtn.textContent = moving() ? "Motion on" : "Motion off";
  }
  if (motionBtn) motionBtn.addEventListener("click", function () {
    root.dataset.motion = moving() ? "off" : "on";
    try { localStorage.setItem("starmap-motion", root.dataset.motion); } catch (e) { /* private mode */ }
    markMotion();
  });
  markMotion();

  // ---- the map: the disc turns slowly; drag to move, Ctrl+scroll / double-click / buttons to zoom; hovering a world
  // scans it; clicking lands on it.
  var map = document.querySelector("[data-map]"), dataEl = document.getElementById("map-data");
  if (!map || !dataEl) return;
  var DATA = JSON.parse(dataEl.textContent), C = DATA.config, W = DATA.worlds;
  var stage = map.querySelector(".map-world"), bg = map.querySelector(".map-bg"), tw = map.querySelector(".twinkles");
  var scan = map.querySelector("[data-scan]"), reticle = map.querySelector(".reticle");
  var readout = map.querySelector("[data-readout]"), heading = map.querySelector("[data-heading]");
  var els = {}, sats = {}, labels = {}, threads = [];
  map.querySelectorAll(".label").forEach(function (n) { labels[n.dataset.for] = n; });
  map.querySelectorAll(".world").forEach(function (el) { els[el.dataset.id] = el; });
  map.querySelectorAll(".sats").forEach(function (g) { sats[g.dataset.for] = g; });
  map.querySelectorAll(".thread").forEach(function (l) { threads.push({ el: l, a: l.dataset.a, b: l.dataset.b }); });
  var fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  var SPEED = 2 * Math.PI / (C.turn * 1000);
  var angle = 0, lastT = null, lit = null, visible = true;
  var z = 1, px = 0, py = 0, mouse = { x: 0.5, y: 0.5 }, par = { x: 0, y: 0 }, drag = null, suppressClick = false;

  function place() {
    var ca = Math.cos(angle), sa = Math.sin(angle);
    Object.keys(W).forEach(function (id) {
      var w = W[id], el = els[id];
      var u = w.u * ca - w.v * sa, v = w.u * sa + w.v * ca;
      w.x = C.cx + u; w.y = C.cy + v * C.tilt;
      var depth = v / C.r;
      el.style.left = (w.x / C.w * 100).toFixed(3) + "%";
      el.style.top = (w.y / C.h * 100).toFixed(3) + "%";
      el.style.setProperty("--depth", (1 + depth * 0.1).toFixed(3));
      el.style.setProperty("--dfade", (0.7 + 0.3 * (depth + 1) / 2).toFixed(3));
      el.style.setProperty("--zi", String(Math.round(20 + depth * 10)));
      var lb = labels[id];
      if (lb) { lb.style.left = el.style.left; lb.style.top = el.style.top; lb.style.setProperty("--depth", el.style.getPropertyValue("--depth")); lb.style.setProperty("--dfade", el.style.getPropertyValue("--dfade")); }
      if (sats[id]) sats[id].setAttribute("transform", "translate(" + w.x.toFixed(1) + " " + w.y.toFixed(1) + ")");
    });
    threads.forEach(function (t) {
      var a = W[t.a], b = W[t.b];
      t.el.setAttribute("x1", a.x.toFixed(1)); t.el.setAttribute("y1", a.y.toFixed(1));
      t.el.setAttribute("x2", b.x.toFixed(1)); t.el.setAttribute("y2", b.y.toFixed(1));
    });
    if (heading) heading.textContent = "BEARING " + ("00" + ((angle * 180 / Math.PI) % 360).toFixed(1)).slice(-5) + "°";
  }
  function applyView() {
    stage.style.transform = "translate(" + px.toFixed(1) + "px," + py.toFixed(1) + "px) scale(" + z.toFixed(3) + ")";
    map.style.touchAction = z > 1.02 ? "none" : "";
  }
  function clampView() {
    var ww = stage.offsetWidth, wh = stage.offsetHeight, m = 0.18;
    px = Math.min(ww * m, Math.max(ww * (1 - z) - ww * m, px));
    py = Math.min(wh * m, Math.max(wh * (1 - z) - wh * m, py));
    if (z <= 1.001) { z = 1; px = Math.max(-ww * m, Math.min(ww * m, px)); py = Math.max(-wh * m, Math.min(wh * m, py)); }
  }
  function zoomAt(f, cx, cy) {
    var nz = Math.max(1, Math.min(3.2, z * f)), lx = cx - stage.offsetLeft, ly = cy - stage.offsetTop;
    px = lx - (lx - px) * nz / z; py = ly - (ly - py) * nz / z; z = nz;
    if (z === 1) { px = 0; py = 0; }
    clampView(); applyView(); if (lit) aim();
  }
  function local(e) { var r = map.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function fillScan(id) {
    var w = W[id];
    scan.textContent = "";
    scan.style.setProperty("--c", w.color);
    if (w.img) { var fig = el("div", "scan-img"), im = document.createElement("img"); im.src = w.img; im.alt = ""; fig.appendChild(im); scan.appendChild(fig); }
    var body = el("div", "scan-body"), meta = el("div", "scan-meta");
    meta.appendChild(el("span", "", w.sector)); meta.appendChild(el("span", "", w.kind)); body.appendChild(meta);
    body.appendChild(el("h2", "", w.title));
    if (w.tag) body.appendChild(el("p", "tagline", w.tag));
    if (w.about) body.appendChild(el("p", "about", w.about));
    if (w.stage) body.appendChild(el("span", "scan-stage", w.stage));
    if (fine) body.appendChild(el("span", "scan-go", "Click to land →"));
    else { var go = el("a", "scan-go", "Land on this world →"); go.href = w.href; body.appendChild(go); }
    scan.appendChild(body);
    var r = els[id].getBoundingClientRect(), mr = map.getBoundingClientRect();
    scan.classList.toggle("left", r.left + r.width / 2 - mr.left > mr.width / 2);
    scan.hidden = false;
  }
  function aim() {
    if (!lit) return;
    var r = els[lit].querySelector(".planet").getBoundingClientRect(), mr = map.getBoundingClientRect();
    var s = Math.max(r.width, r.height) * 1.45 + 10;
    reticle.style.setProperty("--rs", s + "px");
    reticle.style.setProperty("--rx", (r.left - mr.left + r.width / 2 - s / 2) + "px");
    reticle.style.setProperty("--ry", (r.top - mr.top + r.height / 2 - s / 2) + "px");
    reticle.style.setProperty("--rc", W[lit].color);
  }
  function light(id) {
    if (lit === id) return;
    unlight(); lit = id;
    var sec = els[id].dataset.sector;
    map.classList.add("lit"); els[id].classList.add("on");
    if (labels[id]) labels[id].classList.add("on");
    Object.keys(els).forEach(function (k) { if (k !== id && els[k].dataset.sector === sec) { els[k].classList.add("rel"); if (labels[k]) labels[k].classList.add("rel"); } });
    if (sats[id]) sats[id].classList.add("on");
    threads.forEach(function (t) { if (t.a === id || t.b === id) t.el.classList.add("on"); });
    fillScan(id); aim();
  }
  function unlight() {
    if (!lit) return;
    map.classList.remove("lit");
    map.querySelectorAll(".world.on, .world.rel, .label.on, .label.rel, .sats.on, .thread.on").forEach(function (n) { n.classList.remove("on", "rel"); });
    scan.hidden = true; lit = null;
  }
  function land(id) {
    var href = W[id].href;
    if (!moving()) { location.href = href; return; }
    unlight(); els[id].classList.add("warp-target"); map.classList.add("warp");
    setTimeout(function () { location.href = href; }, 480);
  }
  addEventListener("pageshow", function () { map.classList.remove("warp"); map.querySelectorAll(".warp-target").forEach(function (n) { n.classList.remove("warp-target"); }); });
  Object.keys(els).forEach(function (id) {
    var a = els[id];
    a.addEventListener("mouseenter", function () { if (!drag || !drag.moved) light(id); });
    a.addEventListener("mouseleave", function () { if (fine) unlight(); });
    a.addEventListener("focus", function () { light(id); });
    a.addEventListener("blur", function () { if (fine) unlight(); });
    a.addEventListener("click", function (e) {
      if (suppressClick) { e.preventDefault(); return; }
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!fine && lit !== id) { light(id); return; }
      land(id);
    });
  });
  map.addEventListener("click", function (e) {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); return; }
    if (!fine && lit && !e.target.closest(".world") && !e.target.closest(".scan")) unlight();
  }, true);
  map.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || e.target.closest(".hud-controls, .scan")) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: px, py: py, moved: false, touch: e.pointerType === "touch" };
  });
  map.addEventListener("pointermove", function (e) {
    var p = local(e);
    if (e.pointerType === "mouse") {
      mouse.x = p.x / p.w; mouse.y = p.y / p.h;
      map.style.setProperty("--mx", p.x + "px"); map.style.setProperty("--my", p.y + "px"); map.classList.add("pointer");
      if (readout) {
        var ux = ((p.x - stage.offsetLeft - px) / z) / stage.offsetWidth * C.w, uy = ((p.y - stage.offsetTop - py) / z) / stage.offsetHeight * C.h;
        readout.textContent = "X " + ("000" + Math.max(0, Math.round(ux))).slice(-4) + " · Y " + ("000" + Math.max(0, Math.round(uy))).slice(-4);
      }
    }
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.touch && z <= 1.02) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; map.classList.add("dragging"); unlight(); try { map.setPointerCapture(e.pointerId); } catch (err) { /* gone */ } }
    if (drag.moved) { px = drag.px + dx; py = drag.py + dy; clampView(); applyView(); }
  });
  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.moved) suppressClick = true;
    setTimeout(function () { suppressClick = false; }, 0);
    drag = null; map.classList.remove("dragging");
  }
  map.addEventListener("pointerup", endDrag);
  map.addEventListener("pointercancel", endDrag);
  map.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { map.classList.remove("pointer"); mouse.x = 0.5; mouse.y = 0.5; } });
  map.addEventListener("wheel", function (e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); var p = local(e); zoomAt(Math.exp(-e.deltaY * 0.0022), p.x, p.y);
  }, { passive: false });
  map.addEventListener("dblclick", function (e) { if (e.target.closest(".hud-controls")) return; var p = local(e); zoomAt(e.shiftKey ? 1 / 1.6 : 1.6, p.x, p.y); });
  map.querySelectorAll("[data-zoom]").forEach(function (b) {
    b.addEventListener("click", function () {
      var k = Number(b.dataset.zoom), r = map.getBoundingClientRect();
      if (k === 0) { z = 1; px = 0; py = 0; applyView(); return; }
      zoomAt(k > 0 ? 1.4 : 1 / 1.4, r.width / 2, r.height / 2);
    });
  });
  if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(map);
  function frame(t) {
    if (lastT === null) lastT = t;
    var dt = Math.min(t - lastT, 100); lastT = t;
    if (visible) {
      if (moving() && !lit && !(drag && drag.moved)) { angle += dt * SPEED; place(); }
      var tx = moving() ? (mouse.x - 0.5) * -22 : 0, ty = moving() ? (mouse.y - 0.5) * -14 : 0;
      par.x += (tx - par.x) * 0.05; par.y += (ty - par.y) * 0.05;
      bg.style.transform = "translate(" + (par.x + px * 0.12).toFixed(1) + "px," + (par.y + py * 0.12).toFixed(1) + "px)";
      tw.style.transform = "translate(" + (par.x * 1.8 + px * 0.3).toFixed(1) + "px," + (par.y * 1.8 + py * 0.3).toFixed(1) + "px)";
      if (lit) aim();
    }
    requestAnimationFrame(frame);
  }
  place(); requestAnimationFrame(frame);
  addEventListener("resize", function () { clampView(); applyView(); });
  if (C.meteors) (function meteor() {
    setTimeout(function () {
      if (moving() && visible && !lit) {
        var mt = document.createElement("i"); mt.className = "meteor";
        mt.style.left = (5 + Math.random() * 55) + "%"; mt.style.top = (6 + Math.random() * 40) + "%";
        mt.style.setProperty("--a", (14 + Math.random() * 18).toFixed(0) + "deg");
        mt.addEventListener("animationend", function () { mt.remove(); });
        map.insertBefore(mt, stage);
      }
      meteor();
    }, 9000 + Math.random() * 16000);
  })();
  var focusSector = function (sid) {
    map.classList.toggle("has-focus", !!sid);
    map.querySelectorAll("[data-sector]").forEach(function (n) { n.classList.toggle("is-focus", !!sid && n.dataset.sector === sid); });
  };
  document.querySelectorAll("[data-sector-pick]").forEach(function (a) {
    a.addEventListener("mouseenter", function () { focusSector(a.dataset.sectorPick); });
    a.addEventListener("focus", function () { focusSector(a.dataset.sectorPick); });
    a.addEventListener("mouseleave", function () { focusSector(""); });
    a.addEventListener("blur", function () { focusSector(""); });
  });
})();
