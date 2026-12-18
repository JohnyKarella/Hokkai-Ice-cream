/* =============================================================
   HOKKAI — Footer
   A calm, professional close for each world: an invitation
   band, four columns (brand + newsletter · visit · contact ·
   explore) and a slim legal bar.
   • the invitation band settles into place as you arrive
============================================================= */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class Footer {
    constructor(el, kind) {
      this.el = el; this.kind = kind;
      this.cta = el.querySelector('.foot__main');
      this.active = false;
      this.cur = null;
      new IntersectionObserver((es) => es.forEach((e) => {
        this.active = e.isIntersecting;
      }), { threshold: 0.05 }).observe(el);
    }

    resize() {}

    tick() {
      if (!this.active || this.el.closest('[hidden]') || reduce) return;
      const vh = window.innerHeight;
      const r = this.el.getBoundingClientRect();
      // 0 when the footer top meets the bottom of the screen, 1 at the very end of the page
      const p = clamp((vh - r.top) / Math.max(1, r.height));
      if (this.cur !== null && Math.abs(p - this.cur) < 0.001) return;
      this.cur = p;
      const e = 1 - Math.pow(1 - p, 3);
      this.cta.style.transform = `translate3d(0, ${((1 - e) * -40).toFixed(1)}px, 0)`;
    }
  }

  window.HokkaiFooter = Footer;
})();
