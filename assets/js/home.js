/* =============================================================
   HOKKAI — Home page (index.html)
   hero (cone video) · the promise · the process film ·
   take home (pint carousel) · footer
   main.js runs the loop and calls these through window.HokkaiPage.
============================================================= */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const w = $('[data-world]'), k = w.dataset.world;   // every word and picture is written in index.html
  const sections = new window.HokkaiSections(w);
  const hero = window.HokkaiHero(document);
  const proc = new window.HokkaiProcZoom($('[data-pz]', w));
  const take = window.HokkaiTakeHome($('[data-take]', w));
  const foot = new window.HokkaiFooter($('[data-foot]', w), k);
  window.HokkaiPromise($('[data-promise]', w));
  window.HokkaiReveals(w);

  window.HokkaiPage = {
    intro() { sections.intro(); },
    tick(now) { sections.tick(now); hero.tick(now); proc.tick(now); take.tick(now); foot.tick(now); },
    resize() { proc.layout(); take.measure(); foot.resize(); hero.resize(); },
    // "About us" from the other page lands on the promise
    go(hash) {
      if (hash === '#about') { const el = $('#' + k + '-promise'); window.HokkaiScroll.to(el.getBoundingClientRect().top + window.scrollY); return true; }
      return false;
    },
  };
})();
