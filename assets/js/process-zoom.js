/* =============================================================
   HOKKAI — The process: your film in a soft frame
   • Opening (zoom-in parallax): the film starts in a small window
     in the middle with stills of the steps floating around it;
     scroll and it grows into its frame while the stills fly out.
   • Scrolling plays the film: down = forwards, up = backwards. It is
     tied to the scroll position, so the page never feels stuck.
   • The frame is not full screen. Its edges are feathered; while
     you scroll they soften further into a pale, see-through rim.
   • Layout: Ice Cream — film left, step card right;
             Hot Chocolate — card left, film right;
             phones — film on top, card below.
============================================================= */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const pad3 = (n) => String(n).padStart(3, '0');
  const FPS = 24;

  // frame numbers where each step of the film begins
  const FILMS = {
    ice: { count: 360, from: 0, to: 359, cuts: [0, 30, 60, 92, 108, 168, 228, 287] },
  };
  const FLOATS = [
    { x: -0.31, y: -0.25, w: 0.19, m: 2.6 }, { x: 0.3, y: -0.27, w: 0.16, m: 3.2 },
    { x: -0.34, y: 0.22, w: 0.16, m: 3.0 }, { x: 0.32, y: 0.24, w: 0.2, m: 2.4 },
    { x: -0.37, y: -0.02, w: 0.08, m: 3.8 }, { x: 0.375, y: -0.04, w: 0.08, m: 3.5 },
  ];
  const FLOATS_P = [
    { x: -0.27, y: -0.25, w: 0.3, m: 2.6 }, { x: 0.28, y: -0.26, w: 0.27, m: 3.2 },
    { x: -0.4, y: 0.0, w: 0.15, m: 3.0 }, { x: 0.4, y: -0.01, w: 0.15, m: 2.4 },
    { x: -0.02, y: -0.3, w: 0.14, m: 3.8 }, { x: 0.02, y: 0.12, w: 0.0001, m: 3.5 },
  ];

  /* frames load coarse-to-fine, so the film is watchable early */
  class Frames {
    constructor(dir, count, onProgress) {
      this.dir = dir; this.count = count; this.imgs = new Array(count); this.ok = new Uint8Array(count);
      this.done = 0; this.onProgress = onProgress; this.started = false;
    }
    start() {
      if (this.started) return; this.started = true;
      // wait until the page itself has loaded and the browser is idle — the first screen comes first
      const go = () => this.pump0();
      const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 300));
      if (document.readyState === 'complete') idle(go); else window.addEventListener('load', () => idle(go), { once: true });
    }
    pump0() {
      const order = [], seen = new Uint8Array(this.count);
      [24, 12, 6, 3, 2, 1].forEach((st) => { for (let i = 0; i < this.count; i += st) if (!seen[i]) { seen[i] = 1; order.push(i); } });
      let next = 0;
      const pump = () => {
        if (next >= order.length) return;
        const i = order[next++], im = new Image();
        im.decoding = 'async';
        const done = () => { this.ok[i] = 1; this.imgs[i] = im; this.done++; this.onProgress && this.onProgress(this.done / this.count); pump(); };
        // decode off the main thread before the frame is ever drawn — no stutter while scrolling
        im.onload = () => (im.decode ? im.decode().then(done, done) : done());
        im.onerror = () => { this.done++; pump(); };
        im.src = `${this.dir}/f${pad3(i + 1)}.webp`;
      };
      for (let k = 0; k < 4; k++) pump();
    }
    near(i) {
      i = clamp(Math.round(i), 0, this.count - 1);
      if (this.ok[i]) return this.imgs[i];
      for (let d = 1; d < this.count; d++) {
        if (i - d >= 0 && this.ok[i - d]) return this.imgs[i - d];
        if (i + d < this.count && this.ok[i + d]) return this.imgs[i + d];
      }
      return null;
    }
  }

  class ProcFilm {
    constructor(sec) {
      // the words of each step are written in the HTML, on the step buttons (.pz__steps):
      // button text = title, data-line = sentence, data-stat / data-stat2 = the big figure
      const items = [...sec.querySelectorAll('[data-pz-go]')].map((b) => ({
        name: (b.querySelector('span b') || b).textContent.trim(),
        line: b.dataset.line || '', stat: [b.dataset.stat || '', b.dataset.stat2 || ''],
      }));
      this.sec = sec; this.items = items; this.N = items.length;
      this.key = sec.dataset.pz; this.F = FILMS[this.key];
      this.span = this.F.to - this.F.from;
      this.stage = sec.querySelector('.pz__stage');
      this.win = sec.querySelector('.pz__win');
      this.canvas = sec.querySelector('.pz__canvas');
      this.ctx = this.canvas.getContext('2d');
      this.floats = [...sec.querySelectorAll('.pz__float')];
      this.intro = sec.querySelector('.pz__intro');
      this.card = sec.querySelector('.pz__card');
      this.loadEl = sec.querySelector('.pz__load');
      this.dots = [...sec.querySelectorAll('[data-pz-go]')];
      this.q = (c) => sec.querySelector(c);
      this.dots.forEach((b) => b.addEventListener('click', () => this.jumpTo(this.F.cuts[+b.dataset.pzGo] + 2)));
      this.sets = {};
      this.f = this.F.from;            // the playhead (in frames)
      this.fade = null;                // soft cross-fade when the playhead jumps (loop / dot)
      this.soft = 0;                   // how much the rim is softened (follows scroll speed)
      this.lastY = window.scrollY; this.ys = null;
      this.idx = -1; this.active = false; this.near = false;
      this.lastT = performance.now();
      new IntersectionObserver((es) => es.forEach((e) => {
        this.near = e.isIntersecting;
        if (e.isIntersecting) { this.layout(); this.frames.start(); }
      }), { rootMargin: '100% 0px 100% 0px' }).observe(sec);
      new IntersectionObserver((es) => es.forEach((e) => { this.active = e.isIntersecting; if (e.isIntersecting) { this.layout(); this.lastY = window.scrollY; } }),
        { rootMargin: '10% 0px 10% 0px' }).observe(sec);
      this.layout();
    }

    layout() {
      const vw = this.stage.clientWidth || window.innerWidth, vh = this.stage.clientHeight || window.innerHeight;
      this.vw = vw; this.vh = vh;
      this.mobile = vw <= 860;
      this.portrait = vh > vw;
      this.top = this.sec.getBoundingClientRect().top + window.scrollY;
      this.len = Math.max(1, this.sec.offsetHeight - window.innerHeight);
      this.introPx = vh * 0.9;
      this.docH = document.documentElement.scrollHeight;
      const head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--head-h')) || 66;
      const pad = clamp(vw * 0.04, 18, 64);
      // full screen: the film runs edge to edge, right up behind the logo and the menu bar
      const fx = 0, fy = 0, fw = vw, fh = vh;
      Object.assign(this, { fx, fy, fw, fh });
      const st = this.sec.style;
      st.setProperty('--fx', fx + 'px'); st.setProperty('--fy', fy + 'px');
      st.setProperty('--fw', fw + 'px'); st.setProperty('--fh', fh + 'px');
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = Math.round(fw * dpr), ch = Math.round(fh * dpr);
      if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; this.drawn = ''; }
      // the small 16:9 opening window in the middle, and how far it grows to fill the screen
      this.w0 = this.portrait ? vw * 0.62 : Math.min(vw * 0.3, vh * 0.42 * 16 / 9);
      this.h0 = this.w0 * 9 / 16;
      this.cover = Math.max(vw / this.w0, vh / this.h0);
      this.floats.forEach((f, k) => {
        const F = (this.portrait ? FLOATS_P : FLOATS)[k], w = F.w * vw;
        f.style.width = w + 'px';
        f.style.height = (this.portrait ? w * 1.25 : w * 0.75) + 'px';
      });
      // narrow frames use the upright crop of the film
      const dir = `assets/video-frames/${this.key}${vh > vw * 1.05 ? '_m' : ''}`;
      if (!this.sets[dir]) {
        this.sets[dir] = new Frames(dir, this.F.count, (p) => {
          if (this.frames !== this.sets[dir]) return;
          this.loadEl.lastElementChild.textContent = Math.min(100, Math.round((p / 0.25) * 100)) + '%';
          if (p >= 0.25) this.loadEl.classList.add('is-done');
        });
      }
      if (this.frames !== this.sets[dir]) { this.frames = this.sets[dir]; this.drawn = ''; if (this.near) this.frames.start(); }
    }

    snap() { this.layout(); this.lastY = window.scrollY; this.ys = window.scrollY; }

    wrap(f) { const a = this.F.from, n = this.span; return a + ((((f - a) % n) + n) % n); }

    // scroll progress (0–1) → film frame, with the 8 steps spread evenly
    frameAt(fp) {
      const c = this.F.cuts, n = c.length, x = clamp(fp) * n;
      const i = Math.min(n - 1, Math.floor(x)), a = c[i], b = i + 1 < n ? c[i + 1] : this.F.to;
      return a + (b - a) * (x - i);
    }
    progressOf(f) {
      const c = this.F.cuts, n = c.length;
      let i = 0; while (i + 1 < n && f >= c[i + 1]) i++;
      const a = c[i], b = i + 1 < n ? c[i + 1] : this.F.to;
      return (i + (b > a ? (f - a) / (b - a) : 0)) / n;
    }

    jumpTo(f) {
      f = clamp(f, this.F.from, this.F.to);
      const filmLen = Math.max(1, this.len - this.introPx * 0.7);
      const y = this.top + this.introPx * 0.6 + this.progressOf(f) * filmLen + 2;
      window.HokkaiScroll ? window.HokkaiScroll.to(y) : window.scrollTo(0, y);
    }

    setStep(i) {
      const it = this.items[i];
      this.q('.js-pz-num').textContent = pad(i + 1);
      this.q('.js-pz-title').textContent = it.name;
      this.q('.js-pz-line').textContent = it.line;
      this.q('.js-pz-stat').textContent = it.stat[0];
      this.q('.js-pz-stat2').textContent = it.stat[1];
      this.card.classList.remove('is-swap'); void this.card.offsetWidth; this.card.classList.add('is-swap');
      this.dots.forEach((d, k) => { d.classList.toggle('is-on', k === i); d.classList.toggle('is-past', k < i); });
    }

    drawFrame(f, alpha, zoom = this.zoom || 1) {
      const a = Math.floor(f), frac = f - a;
      const A = this.frames.near(a), B = frac > 0.04 ? this.frames.near(a + 1 > this.F.to ? this.F.from : a + 1) : null;
      if (!A) return false;
      const c = this.ctx, W = this.canvas.width, H = this.canvas.height;
      const s = Math.max(W / A.naturalWidth, H / A.naturalHeight) * zoom;
      const w = A.naturalWidth * s, h = A.naturalHeight * s, x = (W - w) / 2, y = (H - h) / 2;
      c.globalAlpha = alpha; c.drawImage(A, x, y, w, h);
      if (B && B !== A) { c.globalAlpha = alpha * frac; c.drawImage(B, x, y, w, h); }
      c.globalAlpha = 1;
      return true;
    }

    paint() {
      const fd = this.fade;
      const tag = this.f.toFixed(2) + (fd ? '|' + fd.t.toFixed(2) : '') + '|' + this.frames.done + '|' + (this.zoom || 1).toFixed(3);
      if (tag === this.drawn) return;
      this.drawn = tag;
      const c = this.ctx;
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      if (!this.drawFrame(this.f, 1)) return;
      if (fd) this.drawFrame(fd.from, 1 - smooth(0, 1, fd.t)); // the old moment melts away
    }

    tick(now) {
      const dts = Math.min(0.1, (now - this.lastT) / 1000);
      const dt = dts * 60;
      this.lastT = now;
      if (!this.active || this.sec.closest('[hidden]') || !this.vw) return;
      if (document.documentElement.scrollHeight !== this.docH) this.layout();

      const y = window.scrollY;
      const dy = y - this.lastY; this.lastY = y;
      if (this.ys == null) this.ys = y;
      this.ys += (y - this.ys) * (reduce ? 1 : 1 - Math.pow(1 - 0.12, dt));
      const rel = this.ys - this.top;
      const e = ease(rel / this.introPx);                 // 0 → 1 through the opening

      // the playhead follows the scroll exactly: down = forwards, up = backwards.
      // The whole film fits the section's length, so every bit of scroll moves it —
      // nothing waits, nothing locks, and the page carries on as soon as it ends.
      const filmLen = Math.max(1, this.len - this.introPx * 0.7);
      const fp = clamp((y - this.top - this.introPx * 0.6) / filmLen);
      const fTarget = this.frameAt(fp);              // every step gets an equal share of the scroll
      this.f = reduce ? fTarget : this.f + (fTarget - this.f) * (1 - Math.pow(1 - 0.14, dt));   // glides, never jumps
      if (Math.abs(fTarget - this.f) < 0.02) this.f = fTarget;
      if (this.fade) { this.fade.t += dts / 0.6; if (this.fade.t >= 1) this.fade = null; }

      // softness of the rim follows how fast you scroll
      const target = clamp(Math.abs(dy) / 22);
      this.soft += (target - this.soft) * (target > this.soft ? 0.25 : 0.05) * dt;
      this.sec.style.setProperty('--soft', this.soft.toFixed(3));

      // the opening: small centre window → its frame; stills fly past
      if (e < 1) {
        const S = 1 + (this.cover - 1) * e;
        const w = Math.min(this.vw, this.w0 * S), h = Math.min(this.vh, this.h0 * S);
        this.win.style.clipPath = `inset(${((this.vh - h) / 2).toFixed(1)}px ${((this.vw - w) / 2).toFixed(1)}px round ${(26 * (1 - e)).toFixed(1)}px)`;
      } else if (this.win.style.clipPath !== 'none') this.win.style.clipPath = 'none';
      this.zoom = 1.3 - 0.3 * e;
      this.floats.forEach((fl, k) => {
        const F = (this.portrait ? FLOATS_P : FLOATS)[k], m = 1 + F.m * e;
        fl.style.transform = `translate(-50%,-50%) translate3d(${(F.x * this.vw * m).toFixed(1)}px,${(F.y * this.vh * m).toFixed(1)}px,0) scale(${m.toFixed(3)})`;
        fl.style.opacity = (1 - smooth(0.4, 0.8, e)).toFixed(3);
      });
      const io = 1 - smooth(0.04, 0.4, e);
      this.intro.style.opacity = io.toFixed(3);
      this.intro.style.transform = `translateY(${(-40 * e).toFixed(1)}px)`;
      this.intro.style.visibility = io < 0.01 ? 'hidden' : '';
      const co = smooth(0.75, 1, e);
      this.card.style.opacity = co.toFixed(3);
      this.card.style.visibility = co < 0.01 ? 'hidden' : '';
      this.sec.style.setProperty('--open', e.toFixed(3));

      this.paint();
      const c = this.F.cuts;
      let i = 0; while (i + 1 < c.length && this.f >= c[i + 1] - 1) i++;
      if (i !== this.idx) { this.idx = i; this.setStep(i); }
      this.sec.style.setProperty('--pp', ((this.f - this.F.from) / this.span).toFixed(4));
    }
  }

  window.HokkaiProcZoom = ProcFilm;
})();
