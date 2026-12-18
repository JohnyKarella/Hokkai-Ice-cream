/* =============================================================
   HOKKAI — the menu
   About us · Flavours ▾ · LOGO · Enquiry · Find us
   + the "Explore our Hot Chocolate" button (top right)
   The Flavours lists (desktop dropdown + phone menu) are written in
   the HTML of each page; this file only opens and closes them.
   Desktop: opens on hover or click. Touch: tap to open.
   Phones: the same lists inside the full-screen menu.
============================================================= */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const drops = $$('[data-drop]');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function setDrop(dd, open) {
    dd.classList.toggle('is-open', open);
    $('.navlink--drop', dd).setAttribute('aria-expanded', open);
    if (!open) $$('[data-sub]', dd).forEach((s) => setSub(s, false));
  }
  function setSub(s, open) {
    s.classList.toggle('is-open', open);
    $('.drop__item--parent', s).setAttribute('aria-expanded', open);
  }
  drops.forEach((dd) => {
    const btn = $('.navlink--drop', dd);
    let t;
    btn.addEventListener('click', (e) => { e.preventDefault(); setDrop(dd, !dd.classList.contains('is-open')); });
    if (fine) {
      dd.addEventListener('pointerenter', () => { clearTimeout(t); setDrop(dd, true); });
      dd.addEventListener('pointerleave', () => { t = setTimeout(() => setDrop(dd, false), 260); });
    }
    $$('[data-sub]', dd).forEach((s) => {
      const parent = $('.drop__item--parent', s);
      if (fine) {
        s.addEventListener('pointerenter', () => setSub(s, true));
        s.addEventListener('pointerleave', () => setSub(s, false));
      }
      // touch: the first tap opens the second list, a tap inside it goes
      parent.addEventListener('click', (e) => { if (!fine && !s.classList.contains('is-open')) { e.preventDefault(); e.stopPropagation(); setSub(s, true); } });
      parent.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); setSub(s, true); $('.drop__subitem', s).focus(); } });
      $('.drop__sub', s).addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); setSub(s, false); parent.focus(); } });
    });
    dd.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setDrop(dd, false); btn.focus(); } });
    dd.addEventListener('focusout', (e) => { if (!dd.contains(e.relatedTarget)) setDrop(dd, false); });
  });
  document.addEventListener('click', (e) => drops.forEach((dd) => { if (!dd.contains(e.target)) setDrop(dd, false); }));
  // a choice in the list closes it
  $$('.drop a').forEach((a) => a.addEventListener('click', () => { if (!a.classList.contains('drop__item--parent') || fine) drops.forEach((dd) => setDrop(dd, false)); }));

  /* ---------- phone menu: flavours fold open in place ---------- */
  $$('.mflav__more').forEach((b) => b.addEventListener('click', () => {
    const li = b.closest('.mflav__has'), open = !li.classList.contains('is-open');
    li.classList.toggle('is-open', open); b.setAttribute('aria-expanded', open);
  }));
  const mt = $('.mnav__link--flav');
  if (mt) mt.addEventListener('click', () => {
    const g = mt.closest('.mnav__group'), open = !g.classList.contains('is-open');
    g.classList.toggle('is-open', open); mt.setAttribute('aria-expanded', open);
  });

  window.HokkaiNav = { closeAll() { drops.forEach((dd) => setDrop(dd, false)); } };
})();
