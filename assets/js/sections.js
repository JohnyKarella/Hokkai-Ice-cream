/* =============================================================
   HOKKAI — section motion (Nirvella-style)
   • hero: slow parallax push + copy lift
   • reveals: content rises in softly
============================================================= */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class Sections {
    constructor(world) {
      this.world = world;
      this.hero = world.querySelector('[data-hero]');
      this.heroImg = this.hero.querySelector('.hero__media');
      this.heroWord = this.hero.querySelector('.hero__marquee');
      this.heroCopy = this.hero.querySelector('.hero__copy');
      this.sy = window.scrollY;
      this.lastT = performance.now();
    }

    intro() {
      this.hero.classList.remove('is-in');
      void this.hero.offsetWidth;
      this.hero.classList.add('is-in');
    }

    tick(now) {
      if (this.world.hidden) return;
      const dt = Math.min(3, (now - this.lastT) / 16.67);
      this.lastT = now;
      const y = window.scrollY;
      this.sy += (y - this.sy) * (reduce ? 1 : 1 - Math.pow(1 - 0.2, dt));
      if (Math.abs(y - this.sy) < 0.2) this.sy = y;
      const vh = window.innerHeight, vw = window.innerWidth;

      // hero
      if (this.sy < vh * 1.2) {
        const h = clamp(this.sy / vh);
        this.heroImg.style.transform = `translate3d(0, ${(h * 16).toFixed(2)}vh, 0) scale(${(1 + h * 0.06).toFixed(4)})`;
        if (this.heroWord) this.heroWord.style.transform = `translate3d(0, ${(h * 8).toFixed(2)}vh, 0)`;
        this.heroCopy.style.transform = `translate3d(0, ${(h * -9).toFixed(2)}vh, 0)`;
        this.heroCopy.style.opacity = (1 - smooth(0.1, 0.6, h)).toFixed(3);
      }

    }
  }

  /* soft reveal for everything marked data-reveal */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  function reveals(root) {
    root.querySelectorAll('[data-reveal]').forEach((el, i) => {
      const sib = [...el.parentElement.children].filter((c) => c.hasAttribute('data-reveal'));
      el.style.setProperty('--d', (sib.indexOf(el) * 0.09).toFixed(2) + 's');
      io.observe(el);
    });
  }

  window.HokkaiSections = Sections;
  window.HokkaiReveals = reveals;
})();
