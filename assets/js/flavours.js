/* =============================================================
   HOKKAI — Flavours page (flavours.html)
   hero (scoop turntable) · how we serve · the flavour hall ·
   perfect pairs · footer
   • The 3D hall itself lives in assets/js/flavours-hall.js.
   • Menu links like flavours.html#coffee (or #classic--pista)
     walk you to that counter and open its details.
   main.js runs the loop and calls these through window.HokkaiPage.
============================================================= */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const w = $('[data-world]'), k = w.dataset.world;   // every word and picture is written in flavours.html
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sections = new window.HokkaiSections(w);   // same hero motion as the home page
  const foot = new window.HokkaiFooter($('[data-foot]', w), k);
  window.HokkaiReveals(w);

  /* ---------- hero: the scoops turn slowly on an oval turntable ---------- */
  const turn = $('.fturn', w);
  const orbs = $$('[data-orb]', w);
  let ang = 0, spin = 1, hover = false, lastT = performance.now(), R = { x: 300, y: 70 };
  function layoutTurn() {
    const r = turn.getBoundingClientRect();
    const phone = window.innerWidth <= 860;
    R = { x: Math.min(r.width * (phone ? 0.36 : 0.36), 620), y: phone ? Math.min(50, r.height * 0.08) : Math.min(84, r.height * 0.1) };
    turn.style.setProperty('--rx', R.x + 'px');
    turn.style.setProperty('--ry', R.y + 'px');
    // keep the turntable below the words: centre it under the buttons, inside the hero
    const hero = turn.closest('.hero'), copy = $('.hero__copy', hero), inner = copy.offsetParent;
    const orb = orbs[0] ? orbs[0].offsetWidth : 140;
    const copyBottom = (inner ? inner.offsetTop : 0) + copy.offsetTop + copy.offsetHeight;
    const hh = hero.offsetHeight;
    const cy = Math.min(Math.max(hh * 0.66, copyBottom + R.y + orb * 0.3 + 14), hh - R.y - orb * 0.5 - (phone ? 96 : 120));
    turn.style.setProperty('--cy', Math.round(cy) + 'px');
  }
  function placeTurn(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    spin += ((hover ? 0.18 : 1) - spin) * Math.min(1, dt * 3);
    if (!reduce) ang += dt * 0.16 * spin;
    const n = orbs.length;
    orbs.forEach((o, i) => {
      const a = ang + (i / n) * Math.PI * 2;
      const depth = (Math.sin(a) + 1) / 2;               // 0 = far side, 1 = front
      const x = Math.cos(a) * R.x, y = Math.sin(a) * R.y;
      const s = 0.56 + depth * 0.44;
      o.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
      o.style.zIndex = Math.round(depth * 100);
      o.style.setProperty('--depth', depth.toFixed(3));
    });
  }
  turn.addEventListener('pointerenter', () => (hover = true));
  turn.addEventListener('pointerleave', () => (hover = false));
  layoutTurn();

  /* ---------- talking to the 3D hall (it may still be loading) ---------- */
  const hall = () => new Promise((res) => {
    if (window.HKHall) res(window.HKHall);
    else document.addEventListener('hk:hall', () => res(window.HKHall), { once: true });
  });
  const pinTop = () => {
    const pin = $('#ice-hall'), stage = $('.hk-hall', pin);
    return pin.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(stage).top) || 0);
  };

  // pairs: tapping a scoop walks to it in the hall
  $$('.pair__ball', w).forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    window.HokkaiPage.go(a.getAttribute('href'));
  }));
  orbs.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    window.HokkaiPage.go(a.getAttribute('href'));
  }));

  window.HokkaiPage = {
    // keep the site loader up until the 3D hall is built (flavours-hall.js sends 'hk:hall-built')
    ready: new Promise((res) => document.addEventListener('hk:hall-built', res, { once: true })),
    loaderMax: 9000,
    intro() { sections.intro(); },
    tick(now) { sections.tick(now); placeTurn(now); foot.tick(now); },
    resize() { layoutTurn(); foot.resize(); },
    go(hash, fromLoad) {
      const slug = decodeURIComponent(hash.slice(1));
      if (slug === 'ice-hall' || slug === 'hall') { window.HokkaiScroll.to(pinTop()); return true; }
      const ids = $$('#hk-flavours > [data-flavour]').map((el) => el.dataset.id);
      if (!ids.includes(slug.split('--')[0])) return false;
      hall().then((h) => { const f = h.find(slug); if (f) h.show(f[0], f[1], fromLoad); });
      return true;
    },
  };
})();
