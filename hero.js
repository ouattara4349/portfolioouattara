/* ==========================================================
   hero.js — accueil en « cartes minutées »
   - un minuteur fait avancer les rôles (barre de progression)
   - la carte choisie s'agrandit jusqu'à devenir le fond
   - les autres cartes glissent, l'ancien rôle repart en fin de file
   - le texte (sous-titre, titre, numéro) « roule » vers le haut
   Pause : survol du dock, onglet caché, hero hors écran.
   ========================================================== */
(() => {
  "use strict";

  const hero = document.querySelector("[data-hero]");
  if (!hero) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DURATION = 6500;   // temps d'affichage d'un rôle (ms)
  const EXPAND = 950;      // durée de l'agrandissement de la carte (ms)

  const bgs = hero.querySelector(".hs-bgs");
  const layers = [...hero.querySelectorAll(".hs-bg")];
  const cardsBox = hero.querySelector(".hs-cards");
  const dock = hero.querySelector(".hs-dock");
  const fill = hero.querySelector(".hs-fill");
  const kicker = hero.querySelector("[data-hs-kicker]");
  const line1 = hero.querySelector("[data-hs-line1]");
  const line2 = hero.querySelector("[data-hs-line2]");
  const desc = hero.querySelector("[data-hs-desc]");
  const num = hero.querySelector("[data-hs-num]");
  const live = hero.querySelector("[data-hs-live]");

  const slides = layers.map((el) => {
    const img = el.querySelector("img");
    return {
      el,
      src: img.getAttribute("src"),
      pos: el.dataset.pos || "center",
      kicker: el.dataset.kicker || "",
      t1: el.dataset.title1 || "",
      t2: el.dataset.title2 || "",
      desc: el.dataset.desc || "",
      label: el.dataset.label || "",
      sub: el.dataset.sub || "",
    };
  });
  slides.forEach((s) => { s.el.querySelector("img").style.objectPosition = s.pos; });

  let order = slides.map((_, i) => i);   // order[0] = rôle affiché
  let t = 0, busy = false, inView = true, hover = false, ready = false, last = 0;

  const pad = (n) => String(n).padStart(2, "0");

  /* ---------- Cartes ---------- */
  function makeCard(i) {
    const s = slides[i];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "hs-card";
    b.dataset.i = i;
    b.setAttribute("aria-label", "Afficher : " + s.label);
    const img = document.createElement("img");
    img.src = s.src;
    img.alt = "";
    img.style.objectPosition = s.pos;
    img.draggable = false;
    const lab = document.createElement("span");
    lab.className = "hs-card-label";
    const sm = document.createElement("small");
    sm.textContent = s.sub;
    lab.append(sm, document.createTextNode(s.label));
    b.append(img, lab);
    b.addEventListener("click", () => goTo(order.indexOf(i)));
    return b;
  }

  function renderCards() {
    cardsBox.textContent = "";
    order.slice(1).forEach((i) => cardsBox.appendChild(makeCard(i)));
  }

  /* ---------- Titre : réduit la taille si un mot ne tient pas ---------- */
  const title = hero.querySelector(".hs-title");
  function fitTitle() {
    title.style.fontSize = "";
    const avail = title.clientWidth;
    let widest = 0;
    [line1, line2].forEach((l) => { widest = Math.max(widest, l.firstElementChild.offsetWidth); });
    if (widest > avail && avail > 0) {
      const fs = parseFloat(getComputedStyle(title).fontSize);
      title.style.fontSize = Math.floor(fs * (avail / widest) * 0.97) + "px";
    }
  }

  /* ---------- Texte qui roule ---------- */
  function setRoll(el, text, delay) {
    const inner = el.firstElementChild;
    if (reduce || !inner.animate) { inner.textContent = text; fitTitle(); return Promise.resolve(); }
    const out = inner.animate(
      [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-105%)", opacity: 0 }],
      { duration: 380, delay, easing: "cubic-bezier(.7,0,.84,0)", fill: "forwards" });
    return out.finished.then(() => {
      inner.textContent = text;
      if (el === line1 || el === line2) fitTitle();
      out.cancel();
      return inner.animate(
        [{ transform: "translateY(105%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 650, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" }).finished;
    }).catch(() => { inner.textContent = text; fitTitle(); });
  }

  function setText(i, animate) {
    const s = slides[i];
    const n = pad(i + 1);
    if (!animate) {
      kicker.firstElementChild.textContent = s.kicker;
      line1.firstElementChild.textContent = s.t1;
      line2.firstElementChild.textContent = s.t2;
      num.firstElementChild.textContent = n;
      desc.textContent = s.desc;
      fitTitle();
    } else {
      setRoll(kicker, s.kicker, 0);
      setRoll(line1, s.t1, 60);
      setRoll(line2, s.t2, 120);
      setRoll(num, n, 0);
      if (!reduce && desc.animate) {
        desc.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(10px)" }],
          { duration: 300, fill: "forwards" }).finished.then((a) => {
          desc.textContent = s.desc;
          desc.getAnimations().forEach((x) => x.cancel());
          desc.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
            { duration: 600, delay: 250, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
        });
      } else desc.textContent = s.desc;
    }
    live.textContent = s.t1 + " " + s.t2;
  }

  function showLayer(i, instant) {
    layers.forEach((l, k) => {
      if (instant) l.style.transition = "none";
      l.classList.toggle("is-active", k === i);
    });
    if (instant) { void bgs.offsetWidth; layers.forEach((l) => (l.style.transition = "")); }
  }

  /* ---------- Changement de rôle ---------- */
  // k = position dans la file (1 = carte suivante, order.length-1 = précédent)
  function goTo(k) {
    if (busy || k <= 0 || k >= order.length) return;
    busy = true;
    const target = order[k];
    const hr = hero.getBoundingClientRect();
    const card = cardsBox.querySelector(`.hs-card[data-i="${target}"]`);
    const cr = card && card.getBoundingClientRect();
    const visible = cr && cr.width > 0 && cr.left < hr.right - 20 && cr.right > hr.left;

    // positions avant (pour faire glisser les cartes)
    const before = new Map();
    cardsBox.querySelectorAll(".hs-card").forEach((c) => before.set(c.dataset.i, c.getBoundingClientRect()));

    order = order.slice(k).concat(order.slice(0, k));
    renderCards();
    setText(target, true);
    t = 0;
    fill.style.transform = "scaleX(0)";

    const done = () => {
      showLayer(target, true);
      busy = false;
    };

    if (reduce) { done(); return; }

    // Glissement des cartes (technique FLIP)
    cardsBox.querySelectorAll(".hs-card").forEach((c, idx) => {
      const b = before.get(c.dataset.i);
      const a = c.getBoundingClientRect();
      if (b && c.animate) {
        c.animate([{ transform: `translateX(${b.left - a.left}px)` }, { transform: "none" }],
          { duration: 800, easing: "cubic-bezier(.65,0,.35,1)" });
      } else if (c.animate) {
        c.animate([{ opacity: 0, transform: "translateX(60px)" }, { opacity: 1, transform: "none" }],
          { duration: 700, delay: 350 + idx * 20, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
      }
    });

    if (!visible || !document.createElement("div").animate) {
      // carte hors champ : simple fondu enchaîné
      showLayer(target, false);
      setTimeout(() => { busy = false; }, 900);
      return;
    }

    // La carte s'agrandit jusqu'à remplir le hero
    const ex = document.createElement("div");
    ex.className = "hs-expander";
    const img = document.createElement("img");
    img.src = slides[target].src;
    img.alt = "";
    img.style.objectPosition = slides[target].pos;
    ex.appendChild(img);
    const x = cr.left - hr.left, y = cr.top - hr.top;
    Object.assign(ex.style, { left: x + "px", top: y + "px", width: cr.width + "px", height: cr.height + "px" });
    bgs.appendChild(ex);
    const anim = ex.animate([
      { left: x + "px", top: y + "px", width: cr.width + "px", height: cr.height + "px", borderRadius: "16px" },
      { left: "0px", top: "0px", width: hr.width + "px", height: hr.height + "px", borderRadius: "0px" },
    ], { duration: EXPAND, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" });
    anim.finished.then(() => { done(); requestAnimationFrame(() => ex.remove()); })
      .catch(() => { done(); ex.remove(); });
  }

  const next = () => goTo(1);
  const prev = () => goTo(order.length - 1);

  hero.querySelector("[data-hs-next]").addEventListener("click", next);
  hero.querySelector("[data-hs-prev]").addEventListener("click", prev);

  // Clavier : flèches gauche/droite quand le focus est dans le hero
  hero.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
  });

  // Glissement du doigt (mobile)
  let sx = 0, sy = 0;
  hero.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  hero.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
  }, { passive: true });

  // Pause au survol du dock (souris)
  dock.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });
  dock.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hover = false; });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => { inView = es[0].isIntersecting; }, { threshold: 0.25 }).observe(hero);
  }

  /* ---------- Minuteur ---------- */
  function loop(now) {
    const dt = Math.min(100, now - (last || now));
    last = now;
    if (ready && !busy && !hover && inView && !document.hidden && !reduce) {
      t += dt;
      fill.style.transform = `scaleX(${Math.min(1, t / DURATION)})`;
      if (t >= DURATION) next();
    }
    requestAnimationFrame(loop);
  }

  /* ---------- Démarrage ---------- */
  let rz;
  addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(fitTitle, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);
  setText(order[0], false);
  showLayer(order[0], true);
  renderCards();

  const intro = () => {
    if (ready) return;
    ready = true;
    hero.classList.add("hs-intro");
    hero.classList.remove("hs-pre");
    // entrée en cascade des éléments
    hero.querySelectorAll(".hs-text > *").forEach((el, i) => { el.style.transitionDelay = 120 + i * 90 + "ms"; });
    hero.querySelectorAll(".hs-card").forEach((el, i) => { el.style.transitionDelay = 450 + i * 110 + "ms"; });
    setTimeout(() => {
      hero.querySelectorAll(".hs-text > *, .hs-card").forEach((el) => { el.style.transitionDelay = ""; });
      hero.classList.remove("hs-intro");
    }, 2200);
  };

  if (reduce) { ready = true; }
  else {
    hero.classList.add("hs-pre");
    // le loader de motion.js ajoute .is-ready au <body> quand il disparaît
    if (document.body.classList.contains("is-ready")) requestAnimationFrame(intro);
    else {
      const mo = new MutationObserver(() => {
        if (document.body.classList.contains("is-ready")) { mo.disconnect(); requestAnimationFrame(intro); }
      });
      mo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      setTimeout(intro, 3500); // filet de sécurité
    }
  }
  requestAnimationFrame(loop);
})();
