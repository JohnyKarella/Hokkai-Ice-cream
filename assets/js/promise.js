/* =============================================================
   HOKKAI — The promise (the section right under the toggle)
   • Ice Cream     – a cone builds itself scoop by scoop, with the
                     four promises around it; numbers count up
   • Hot Chocolate – a cup fills from a pour; the three varieties
                     (100 / 80 / 50 %) change the colour of the cup
                     and take turns on their own
============================================================= */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const LIQ = {
    100: { liq: '#2a1007', hi: '#5c2c17', milkO: 0, steam: 'rgba(120, 80, 60, .35)' },
    80: { liq: '#4b2111', hi: '#81452a', milkO: 0.3, steam: 'rgba(140, 100, 80, .32)' },
    50: { liq: '#7c4a2d', hi: '#b07a55', milkO: 0.75, steam: 'rgba(160, 120, 100, .3)' },
  };

  function countUp(el) {
    const to = +el.dataset.to || 0;
    if (reduce) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 1500;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(to * easeOut(t));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = to; }, dur + 120); // always land on the real number
  }

  function Promise(sec) {
    if (!sec) return;
    const kind = sec.dataset.promise;
    let seen = false;
    new IntersectionObserver((es, io) => es.forEach((e) => {
      if (!e.isIntersecting || seen) return;
      seen = true;
      sec.classList.add('is-in');
      sec.querySelectorAll('.js-count').forEach((el, i) => setTimeout(() => countUp(el), 250 + i * 120));
      io.disconnect();
    }), { threshold: 0.25 }).observe(sec);

    // gentle tilt of the visual under the pointer
    const vis = sec.querySelector('.promise__visual');
    if (vis && window.matchMedia('(pointer: fine)').matches && !reduce) {
      sec.addEventListener('pointermove', (e) => {
        const r = vis.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        vis.style.setProperty('--tx', (x * 10).toFixed(2) + 'deg');
        vis.style.setProperty('--ty', (y * -8).toFixed(2) + 'deg');
      });
      sec.addEventListener('pointerleave', () => { vis.style.setProperty('--tx', '0deg'); vis.style.setProperty('--ty', '0deg'); });
    }

    if (kind !== 'choc') {
      // the photo stack: the front scoop slips to the back every few seconds
      const shots = [...sec.querySelectorAll('.pshot')];
      if (shots.length < 2) return;
      let front = 0, hover = false;
      const place = () => shots.forEach((el, i) => { el.dataset.pos = String((i - front + shots.length) % shots.length); });
      place();
      shots.forEach((el) => el.addEventListener('click', () => { front = (front + 1) % shots.length; place(); }));
      sec.addEventListener('pointerenter', () => { hover = true; });
      sec.addEventListener('pointerleave', () => { hover = false; });
      setInterval(() => { if (!hover && !reduce && !sec.closest('[hidden]') && seen) { front = (front + 1) % shots.length; place(); } }, 3400);
      return;
    }
    // (hot chocolate site only) varieties are read from the buttons: data-pvar, data-pct, data-name
    const vars = [...sec.querySelectorAll('[data-pvar]')].map((b) => ({ pct: +b.dataset.pct, name: b.dataset.name || '' }));
    const btns = [...sec.querySelectorAll('[data-pvar]')];
    const big = [...sec.querySelectorAll('.pbig span')];
    const tag = sec.querySelector('.pcup__tag');
    let cur = 0, timer = 0, paused = false;
    function set(i) {
      cur = (i + vars.length) % vars.length;
      const v = vars[cur], L = LIQ[v.pct] || LIQ[80];
      sec.style.setProperty('--liq', L.liq);
      sec.style.setProperty('--liq-hi', L.hi);
      sec.style.setProperty('--milk-o', L.milkO);
      sec.style.setProperty('--steam', L.steam);
      btns.forEach((b, k) => {
        const on = k === cur;
        b.classList.remove('is-on'); void b.offsetWidth; // restart the little timer bar
        b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on);
      });
      big.forEach((s, k) => s.classList.toggle('is-on', k === cur));
      tag.innerHTML = `<b>${v.pct}%</b> ${v.name}`;
      sec.dataset.pct = v.pct;
      sec.classList.remove('is-pouring'); void sec.offsetWidth; sec.classList.add('is-pouring');
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => { if (!paused && !sec.closest('[hidden]')) set(cur + 1); schedule(); }, 4200);
    }
    btns.forEach((b) => b.addEventListener('click', () => { set(+b.dataset.pvar); schedule(); }));
    sec.addEventListener('pointerenter', () => { paused = true; sec.classList.add('is-paused'); });
    sec.addEventListener('pointerleave', () => { paused = false; sec.classList.remove('is-paused'); });
    set(0);
    schedule();
  }

  window.HokkaiPromise = Promise;
})();
