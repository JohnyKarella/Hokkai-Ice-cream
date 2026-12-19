/* =============================================================
   HOKKAI — Take home (index.html): the sliding row of pints,
   the melting tag line and the "View all flavours" scoop button.
   Every word, price and photo is written in index.html — this file
   only moves things.
   • The row slides on its own every few seconds while it is on screen,
     stops while you hover or touch it, and can be swiped or dragged.
   • Clicking the tag line or the button throws a handful of sprinkles.
============================================================= */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLORS = ['#f4a7b9', '#b6c98a', '#7a4a33', '#f6d77a', '#fff6e6', '#e8879b', '#9ccbe0'];

  /* sprinkles from a point on screen */
  function sprinkles(x, y, n = 22) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'sprinkle';
      s.style.cssText = `left:${x}px;top:${y}px;background:${COLORS[i % COLORS.length]}`;
      document.body.appendChild(s);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
      const d = 60 + Math.random() * 110;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      const r = (Math.random() - 0.5) * 720;
      s.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${r / 2}deg) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 90}px)) rotate(${r}deg) scale(.6)`, opacity: 0 },
      ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => s.remove();
    }
  }

  window.HokkaiTakeHome = function (root) {
    const noop = { tick() {}, measure() {} };
    if (!root) return noop;
    const track = root.querySelector('[data-take-track]');
    const bar = root.querySelector('[data-take-bar]');
    const cone = root.querySelector('[data-take-cone]');   // the little cone riding the drag line
    let coneX = 0, coneTilt = 0;
    const cards = [...track.children];
    let step = 300, paused = false, visible = false, last = performance.now(), wait = 3600;

    function measure() {
      const c = cards[0], c2 = cards[1];
      step = c && c2 ? c2.offsetLeft - c.offsetLeft : (c ? c.offsetWidth : 300);
    }
    const max = () => track.scrollWidth - track.clientWidth;
    // where each pint sits when it is lined up at the left edge of the row
    const padL = () => parseFloat(getComputedStyle(track).scrollPaddingLeft) || parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const posOf = (c) => track.scrollLeft + c.getBoundingClientRect().left - track.getBoundingClientRect().left - padL();
    function current() {
      let best = 0, bd = Infinity;
      cards.forEach((c, i) => { const d = Math.abs(posOf(c) - track.scrollLeft); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    function go(dir) {
      const m = max();
      let i = current() + dir;
      let to;
      if (dir > 0 && track.scrollLeft >= m - 4) to = 0;          // after the last pint, glide back to the first
      else if (i < 0) to = m;
      else to = Math.min(m, Math.max(0, posOf(cards[Math.min(i, cards.length - 1)])));
      track.scrollTo({ left: to, behavior: reduce ? 'auto' : 'smooth' });
      last = performance.now();
    }
    root.querySelector('[data-take-prev]')?.addEventListener('click', () => go(-1));
    root.querySelector('[data-take-next]')?.addEventListener('click', () => go(1));

    // pause while the visitor is looking at a pint
    ['pointerenter', 'focusin', 'touchstart'].forEach((e) => track.addEventListener(e, () => (paused = true), { passive: true }));
    ['pointerleave', 'focusout'].forEach((e) => track.addEventListener(e, () => { paused = false; last = performance.now(); }));
    track.addEventListener('touchend', () => setTimeout(() => { paused = false; last = performance.now(); }, 2500), { passive: true });

    // drag with the mouse (touch already swipes natively)
    let down = null;
    track.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = { x: e.clientX, s: track.scrollLeft, moved: false }; });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 4) { down.moved = true; track.classList.add('is-drag'); }
      track.scrollLeft = down.s - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      const moved = down.moved; down = null; track.classList.remove('is-drag');
      if (moved) { track.scrollTo({ left: Math.min(max(), Math.max(0, posOf(cards[current()]))), behavior: 'smooth' }); track.addEventListener('click', (e) => e.preventDefault(), { once: true, capture: true }); }
    });

    // tilt a card toward the pointer
    cards.forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || reduce) return;
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        c.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg');
        c.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg');
      });
      c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
    });

    // cards rise in one after another; the tag line pours its highlight
    new IntersectionObserver((es) => es.forEach((e) => {
      visible = e.isIntersecting;
      if (e.isIntersecting) root.classList.add('is-in');
    }), { threshold: 0.2 }).observe(root);
    cards.forEach((c, i) => c.style.setProperty('--d', (i * 0.08).toFixed(2) + 's'));

    const line = root.querySelector('[data-scoopline]');
    if (line) {
      new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { line.classList.add('is-in'); o.disconnect(); } }), { threshold: 0.6 }).observe(line);
      line.addEventListener('click', (e) => {
        line.classList.remove('is-wobble'); void line.offsetWidth; line.classList.add('is-wobble');
        sprinkles(e.clientX, e.clientY, 16);
      });
    }

    const btn = root.querySelector('[data-scoop-btn]');
    if (btn) {
      btn.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        const r = btn.getBoundingClientRect();
        btn.classList.add('is-pop');
        sprinkles(r.left + r.width / 2, r.top + 6, 26);
        setTimeout(() => { window.location.href = btn.getAttribute('href'); }, reduce ? 0 : 520);
      });
    }

    /* ---------- pint pop-up: clicking a pint opens its details right here ---------- */
    const pop = document.querySelector('[data-pint]');
    if (pop) {
      const q = (k) => pop.querySelector(k);
      let at = 0, qty = 1;
      const lock = (on) => { document.documentElement.classList.toggle('hk-lock', on); window.HokkaiScroll && window.HokkaiScroll.lock && window.HokkaiScroll.lock(on); };
      function fill() {
        const c = cards[at];
        const img = c.querySelector('.tcard__media img');
        const name = c.querySelector('h3').textContent.trim();
        q('[data-pint-img]').src = img.getAttribute('src'); q('[data-pint-img]').alt = img.alt;
        q('[data-pint-name]').textContent = name;
        q('[data-pint-note]').textContent = c.querySelector('.tcard__note')?.textContent.trim() || '';
        q('[data-pint-desc]').textContent = c.querySelector('.tcard__desc')?.textContent.trim() || '';
        q('[data-pint-notes]').innerHTML = [...c.querySelectorAll('.tcard__notes li')].map((li) => `<li>${li.innerHTML}</li>`).join('');
        q('[data-pint-price]').innerHTML = c.querySelector('.price')?.innerHTML || '';
        q('[data-pint-count]').textContent = qty;
        const base = c.querySelector('.tcard__btn')?.dataset.product || name;
        q('[data-pint-order]').dataset.product = qty > 1 ? `${base} × ${qty}` : base;
        q('[data-pint-link]').href = c.querySelector('.tcard__link').getAttribute('href');
        pop.style.setProperty('--tint', getComputedStyle(c).getPropertyValue('--tint'));
      }
      function open(i) { at = (i + cards.length) % cards.length; qty = 1; fill(); pop.classList.add('is-open'); pop.setAttribute('aria-hidden', 'false'); lock(true); paused = true; setTimeout(() => q('.pint__x').focus({ preventScroll: true }), 60); }
      function close() { if (!pop.classList.contains('is-open')) return; pop.classList.remove('is-open'); pop.setAttribute('aria-hidden', 'true'); lock(false); paused = false; last = performance.now(); }
      cards.forEach((c, i) => c.querySelector('.tcard__link')?.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault(); open(i);
      }));
      pop.querySelectorAll('[data-pint-close]').forEach((b) => b.addEventListener('click', close));
      pop.querySelectorAll('[data-pint-qty]').forEach((b) => b.addEventListener('click', () => { qty = Math.min(20, Math.max(1, qty + +b.dataset.pintQty)); fill(); }));
      pop.querySelectorAll('[data-pint-step]').forEach((b) => b.addEventListener('click', () => { at = (at + +b.dataset.pintStep + cards.length) % cards.length; qty = 1; pop.classList.add('is-swap'); setTimeout(() => { fill(); pop.classList.remove('is-swap'); }, 220); }));
      q('[data-pint-order]').addEventListener('click', () => close());
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    }

    measure();
    return {
      measure,
      tick(now) {
        const m = max();
        if (bar) bar.style.transform = `scaleX(${m > 0 ? Math.max(0.08, track.scrollLeft / m) : 1})`;
        if (cone) {
          // sit at the end of the filled line, and lean the way the pints are moving
          const p = m > 0 ? Math.max(0.08, Math.min(1, track.scrollLeft / m)) : 1;
          const v = track.scrollLeft - coneX; coneX = track.scrollLeft;
          coneTilt += (Math.max(-22, Math.min(22, v * 0.9)) - coneTilt) * 0.18;
          cone.style.setProperty('--p', p.toFixed(4));
          cone.style.setProperty('--tilt', coneTilt.toFixed(2) + 'deg');
        }
        if (!reduce && visible && !paused && !down && now - last > wait) go(1);
      },
    };
  };
})();
