/* =============================================================
   HOKKAI — main
============================================================= */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const body = document.body;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const absTop = (el) => el.getBoundingClientRect().top + window.scrollY;

  /* ---------- smooth scrolling (mouse / trackpad / keys); touch stays native ---------- */
  const Scroll = (() => {
    const html = document.documentElement;
    const fine = window.matchMedia('(pointer: fine)').matches;
    let target = window.scrollY, cur = window.scrollY, running = false, locked = false, last = 0;
    const max = () => html.scrollHeight - window.innerHeight;
    const clampY = (y) => Math.max(0, Math.min(max(), y));
    function step(now) {
      const dt = last ? Math.min(3, (now - last) / 16.67) : 1;
      last = now;
      const d = target - cur;
      cur += d * (1 - Math.pow(1 - 0.085, dt));
      if (Math.abs(d) < 0.4) { cur = target; running = false; last = 0; }
      window.scrollTo(0, cur);
      if (running) requestAnimationFrame(step);
    }
    function start() { if (!running) { running = true; last = 0; requestAnimationFrame(step); } }
    function to(y, instant) {
      target = clampY(y);
      if (instant || reduce) { cur = target; running = false; window.scrollTo(0, cur); return; }
      cur = window.scrollY; start();
    }
    if (fine && !reduce) {
      window.addEventListener('wheel', (e) => {
        if (locked || e.ctrlKey || e.defaultPrevented) return;
        if (e.target.closest && e.target.closest('.panel, .detail, .mnav, .drop, .hk-modal, .hk-cart, textarea, select')) return;
        e.preventDefault();
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 36; else if (e.deltaMode === 2) dy *= window.innerHeight;
        if (!running) { cur = window.scrollY; target = cur; }
        target = clampY(target + dy * (Math.abs(dy) >= 60 ? 0.9 : 1.1));
        start();
      }, { passive: false });
    }
    window.addEventListener('scroll', () => { if (!running) cur = target = window.scrollY; }, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (!fine || locked || /input|textarea|select|button/i.test(document.activeElement.tagName)) return;
      const vh = window.innerHeight;
      const map = { ArrowDown: 100, ArrowUp: -100, PageDown: vh * 0.85, PageUp: -vh * 0.85, ' ': e.shiftKey ? -vh * 0.85 : vh * 0.85 };
      if (e.key in map) { e.preventDefault(); if (!running) cur = target = window.scrollY; to(target + map[e.key]); }
      if (e.key === 'Home') { e.preventDefault(); to(0); }
      if (e.key === 'End') { e.preventDefault(); to(max()); }
    });
    return { to, lock(v) { locked = v; }, smooth: fine && !reduce };
  })();
  window.HokkaiScroll = Scroll;

  /* ---------- this page's own modules (home.js / flavours.js) ---------- */
  const page = window.HokkaiPage || {};

  /* ---------- loader ---------- */
  const loader = $('#loader');
  const hide = () => {
    if (loader.classList.contains('is-hidden')) return;
    loader.classList.add('is-hidden');
    body.classList.add('is-ready');
    page.intro && page.intro();
    if (location.hash) setTimeout(() => goHash(location.hash, true), 350);
  };
  const bar = $('#loaderBar');
  bar.style.width = '40%';
  // the same loader on every page. A page that needs a moment more (flavours.html builds its
  // 3D hall) gives page.ready and moves the bar with HokkaiLoader.set(0…1)
  window.HokkaiLoader = { set(p) { if (!loader.classList.contains('is-hidden')) bar.style.width = Math.round(40 + Math.min(1, p) * 55) + '%'; } };
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([fontsReady, page.ready || Promise.resolve()]).then(() => {
    bar.style.width = '100%';
    setTimeout(hide, 450);
  });
  setTimeout(hide, page.loaderMax || 3500);   // never wait longer than this

  /* ---------- header ---------- */
  const header = $('#header');
  const onHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 40);
  window.addEventListener('scroll', onHeader, { passive: true });
  onHeader();

  /* ---------- links: same-page anchors glide; menu links work across both pages ---------- */
  function goHash(hash, fromLoad) {
    if (!hash || hash === '#') return false;
    if (page.go && page.go(hash, fromLoad)) return true;      // e.g. a flavour on flavours.html
    if (hash === '#top') { Scroll.to(0); return true; }
    let el = null;
    try { el = $(hash); } catch (e) { return false; }
    if (!el) return false;
    Scroll.to(absTop(el) - (hash === '#find-us' ? 0 : 10));
    return true;
  }
  window.HokkaiGo = goHash;
  const samePage = (a) => {
    const u = new URL(a.href, location.href);
    const strip = (p) => p.replace(/index\.html$/, '');
    return u.origin === location.origin && strip(u.pathname) === strip(location.pathname) ? u : null;
  };
  document.addEventListener('click', (e) => {
    const top = e.target.closest('[data-top]');
    if (top) { e.preventDefault(); window.HokkaiMenu && window.HokkaiMenu.close(); Scroll.to(0); return; }
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
    const raw = a.getAttribute('href');
    if (raw === '#') { e.preventDefault(); return; }
    const u = samePage(a);
    if (!u) return;                                           // another page: let the browser go
    if (!u.hash) { if (a.classList.contains('logo')) { e.preventDefault(); window.HokkaiMenu && window.HokkaiMenu.close(); Scroll.to(0); } return; }
    e.preventDefault();
    window.HokkaiMenu && window.HokkaiMenu.close();
    window.HokkaiNav && window.HokkaiNav.closeAll();
    if (goHash(u.hash)) history.replaceState(null, '', u.hash);
  });
  window.addEventListener('hashchange', () => goHash(location.hash));

  /* ---------- header: mark the section you are in ---------- */
  const tabs = $$('.header [data-spy]');
  function spy() {
    const mid = window.innerHeight * 0.45;
    let on = null;
    tabs.forEach((a) => {
      const el = document.getElementById(a.dataset.spy);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < mid && r.bottom > mid) on = a;
    });
    tabs.forEach((a) => a.classList.toggle('is-on', a === on));
  }
  window.addEventListener('scroll', spy, { passive: true });

  /* ---------- magnetic buttons (footer icons) ---------- */
  document.addEventListener('pointermove', (e) => {
    const m = e.target.closest && e.target.closest('[data-magnet]');
    $$('[data-magnet].is-pull').forEach((b) => { if (b !== m) { b.classList.remove('is-pull'); b.style.transform = ''; } });
    if (!m) return;
    const r = m.getBoundingClientRect();
    m.classList.add('is-pull');
    m.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.35).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * 0.35).toFixed(1)}px)`;
  }, { passive: true });

  /* ---------- enquiry pop-up ---------- */
  const scrim = $('#scrim');
  function openPanel(id, product) {
    window.HokkaiDetailApi && window.HokkaiDetailApi.close();
    window.HokkaiNav && window.HokkaiNav.closeAll();
    $$('.panel').forEach((p) => p.classList.remove('is-open'));
    const p = $('#' + id);
    if (!p) return;
    p.classList.add('is-open');
    p.setAttribute('aria-hidden', 'false');
    body.classList.add('panel-open');
    Scroll.lock(true);
    if (id === 'enquiry') {
      const ef = $('#enquiryForm');
      $('#enqInterest').value = ef.dataset.interest || '';
      $('#enqMessage').value = product ? `${ef.dataset.order || ''} ${product}`.trim() : '';
      setTimeout(() => p.querySelector('input').focus({ preventScroll: true }), 500);
    }
  }
  function closePanels() {
    $$('.panel').forEach((p) => { p.classList.remove('is-open'); p.setAttribute('aria-hidden', 'true'); });
    body.classList.remove('panel-open');
    Scroll.lock(false);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (!b) return;
    window.HokkaiMenu && window.HokkaiMenu.close();
    openPanel(b.dataset.open, b.dataset.product);
  });
  $$('[data-close-panel]').forEach((b) => b.addEventListener('click', closePanels));
  scrim.addEventListener('click', closePanels);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanels(); });

  const form = $('#enquiryForm');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = form.querySelector('.enquiry__ok');
    const d = Object.fromEntries(new FormData(form));
    if (!d.name.trim() || !d.phone.trim()) { ok.textContent = form.dataset.msgMissing || ''; ok.classList.add('is-error'); return; }
    ok.classList.remove('is-error');
    const txt = `Name: ${d.name}\nPhone: ${d.phone}\nEmail: ${d.email}\nInterested in: ${d.interest}\n\n${d.message}`;
    window.location.href = `mailto:${form.dataset.email}?subject=${encodeURIComponent(`${form.dataset.subject || ''} ${d.interest}`.trim())}&body=${encodeURIComponent(txt)}`;
    ok.textContent = form.dataset.msgThanks || '';
    form.reset();
  });

  /* ---------- main loop ---------- */
  function loop(now) {
    page.tick && page.tick(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => page.resize && page.resize(), 150); });
  window.addEventListener('load', () => page.resize && page.resize());
})();
