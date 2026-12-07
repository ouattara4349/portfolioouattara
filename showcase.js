/* ==========================================================
   showcase.js — vitrine animée des projets
   Une capture pleine page défile dans le cadre, section par section,
   avec une pause sur chacune ; à la fin, on passe au projet suivant.
   Les écrans uniques (pages de connexion) reçoivent un zoom lent.
   Pause : survol du cadre, cadre hors écran, onglet du navigateur caché.
   ========================================================== */
(() => {
  "use strict";

  const root = document.querySelector("[data-showcase]");
  if (!root) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tabs = [...root.querySelectorAll(".showcase-tab")];
  const frame = root.querySelector(".showcase-frame");
  const stage = root.querySelector(".showcase-stage");
  const vp = root.querySelector(".showcase-viewport");
  const img = root.querySelector(".showcase-shot");
  const urlEl = root.querySelector(".showcase-url");
  const info = root.querySelector(".showcase-info");
  const kickerEl = root.querySelector(".showcase-kicker");
  const titleEl = root.querySelector(".showcase-title");
  const descEl = root.querySelector(".showcase-desc");
  const tagsEl = root.querySelector(".showcase-tags");
  const linkEl = root.querySelector(".showcase-link");

  const items = tabs.map((t) => ({ ...t.dataset }));

  // Réglages du rythme (ms)
  const HOLD_FIRST = 1400;   // pause sur le haut de page
  const MOVE = 900;          // durée d'un défilement vers la section suivante
  const HOLD = 950;          // pause sur chaque section
  const HOLD_LAST = 1500;    // pause sur le bas de page
  const STILL = 6500;        // durée d'un écran unique (zoom lent)
  const STEP = 1.0;          // taille d'un pas, en hauteur de fenêtre

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let cur = -1;
  let plan = null;     // { segs: [{dur, from, to}], total, still }
  let t = 0;           // temps écoulé dans le projet courant (ms)
  let inView = false, hover = false, busy = false, started = false;
  let last = 0;

  const preload = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = im.onerror = () => res();
    im.src = src;
  });

  function buildPlan() {
    const vpH = vp.clientHeight;
    const imgH = img.getBoundingClientRect().height;
    const max = Math.max(0, imgH - vpH);
    if (max < 40) return { segs: [{ dur: STILL, from: 0, to: 0 }], total: STILL, still: true };
    const n = Math.max(1, Math.round(max / (vpH * STEP)));
    const segs = [{ dur: HOLD_FIRST, from: 0, to: 0 }];
    for (let k = 1; k <= n; k++) {
      const a = (max * (k - 1)) / n, b = (max * k) / n;
      segs.push({ dur: MOVE, from: a, to: b, move: true });
      segs.push({ dur: k === n ? HOLD_LAST : HOLD, from: b, to: b });
    }
    return { segs, total: segs.reduce((s, x) => s + x.dur, 0), still: false };
  }

  function render() {
    if (!plan || reduce) return;
    if (plan.still) {
      const p = Math.min(1, t / plan.total);
      img.style.transformOrigin = "50% 30%";
      img.style.transform = `scale(${1 + 0.07 * ease(p)})`;
    } else {
      let acc = 0, y = 0;
      for (const s of plan.segs) {
        if (t <= acc + s.dur) {
          const p = (t - acc) / s.dur;
          y = s.move ? s.from + (s.to - s.from) * ease(p) : s.to;
          break;
        }
        acc += s.dur;
        y = s.to;
      }
      img.style.transform = `translate3d(0, ${-y.toFixed(1)}px, 0)`;
    }
    const bar = tabs[cur] && tabs[cur].querySelector(".sc-tab-progress");
    if (bar) bar.style.transform = `scaleX(${Math.min(1, t / plan.total)})`;
  }

  function playing() {
    return started && inView && !hover && !busy && !document.hidden && !reduce;
  }

  function loop(now) {
    const dt = Math.min(100, now - (last || now));
    last = now;
    if (playing() && plan) {
      t += dt;
      if (t >= plan.total) { go((cur + 1) % items.length); }
      else render();
    }
    root.classList.toggle("is-paused", started && hover && !reduce);
    requestAnimationFrame(loop);
  }

  function fillInfo(it) {
    kickerEl.textContent = it.kicker || "";
    titleEl.textContent = it.title || "";
    descEl.textContent = it.desc || "";
    tagsEl.textContent = "";
    (it.tags || "").split("|").filter(Boolean).forEach((tag) => {
      const s = document.createElement("span");
      s.textContent = tag.trim();
      tagsEl.appendChild(s);
    });
    linkEl.href = it.href;
    urlEl.textContent = it.href.replace(/^https?:\/\//, "").replace(/\/$/, "");
  }

  async function go(i, first) {
    if (busy || i === cur) return;
    busy = true;
    const it = items[i];
    tabs.forEach((tb, k) => {
      const on = k === i;
      tb.classList.toggle("is-active", on);
      tb.setAttribute("aria-selected", on ? "true" : "false");
      const bar = tb.querySelector(".sc-tab-progress");
      if (bar) bar.style.transform = "scaleX(0)";
    });

    const loading = preload(it.src);
    if (!first) {
      img.classList.add("is-hidden");
      info.classList.add("is-leaving");
      await wait(reduce ? 0 : 380);
    }
    await loading;

    cur = i;
    t = 0;
    img.style.transform = "";
    img.src = it.src;
    img.alt = "Aperçu du site " + it.title;
    if (img.decode) { try { await img.decode(); } catch (e) { /* image déjà affichable */ } }
    fillInfo(it);
    if (reduce) vp.scrollTop = 0;
    plan = buildPlan();
    render();

    img.classList.remove("is-hidden");
    info.classList.remove("is-leaving");
    frame.classList.remove("is-switching");
    void frame.offsetWidth; // relance l'animation CSS
    if (!first) frame.classList.add("is-switching");

    // précharge le projet suivant pendant que celui-ci défile
    preload(items[(i + 1) % items.length].src);
    busy = false;
  }

  // Onglets : clic + flèches gauche/droite
  tabs.forEach((tb, i) => {
    tb.addEventListener("click", () => { start(); go(i); });
    tb.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const n = (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      tabs[n].focus();
      start(); go(n);
    });
  });

  // Pause au survol (souris) ; tap sur le cadre pour basculer (tactile)
  stage.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });
  stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hover = false; });
  stage.addEventListener("click", (e) => { if (e.pointerType && e.pointerType !== "mouse") hover = !hover; });

  // Recalcul du plan si la taille change (en gardant la position relative)
  let rz;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (!plan) return;
      const ratio = t / plan.total;
      plan = buildPlan();
      t = ratio * plan.total;
      render();
    }, 150);
  });

  function start() {
    if (started) return;
    started = true;
    go(0, true);
  }

  // Ne charge les captures (lourdes) qu'à l'approche de la section
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        inView = e.isIntersecting;
        if (inView) start();
      });
    }, { rootMargin: "200px 0px", threshold: 0.01 }).observe(root);
    // Entrée du cadre : seulement quand il est réellement visible
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { root.classList.add("is-in"); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(frame);
  } else {
    inView = true;
    root.classList.add("is-in");
    start();
  }

  requestAnimationFrame(loop);
})();
