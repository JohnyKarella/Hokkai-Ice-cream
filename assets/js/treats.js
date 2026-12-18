/* Background treats: fade in when their section comes into view, drift with the
   scroll (deeper ones move more), and lean a little toward the mouse on desktop.
   Nothing to edit here — the treats themselves are written in the HTML. */
(function () {
  var boxes = [].slice.call(document.querySelectorAll('.treats'));
  if (!boxes.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var live = new Set();
  var items = boxes.map(function (box) {
    return [].slice.call(box.querySelectorAll('.treat')).map(function (el) {
      return { el: el, d: parseFloat(el.getAttribute('data-d') || getComputedStyle(el).getPropertyValue('--d')) || 0.15, x: 0, y: 0 };
    });
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var i = boxes.indexOf(e.target);
      if (e.isIntersecting) { e.target.classList.add('is-in'); live.add(i); kick(); }
      else live.delete(i);
    });
  }, { rootMargin: '10% 0px 10% 0px', threshold: 0.01 });
  boxes.forEach(function (b) { io.observe(b); });
  if (reduce) return;

  var mx = 0, my = 0, cmx = 0, cmy = 0, raf = 0;
  if (fine) window.addEventListener('pointermove', function (e) {
    mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; kick();
  }, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);

  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    var vh = window.innerHeight, moving = false;
    cmx += (mx - cmx) * 0.06; cmy += (my - cmy) * 0.06;
    if (Math.abs(mx - cmx) > 0.001 || Math.abs(my - cmy) > 0.001) moving = true;
    live.forEach(function (i) {
      var r = boxes[i].getBoundingClientRect();
      var off = Math.max(-vh, Math.min(vh, (r.top + r.height / 2) - vh / 2)) * 0.6; // section centre vs screen centre
      items[i].forEach(function (t) {
        var ty = -off * t.d + cmy * t.d * 90, tx = cmx * t.d * 110;
        var ny = t.y + (ty - t.y) * 0.14, nx = t.x + (tx - t.x) * 0.14;
        if (Math.abs(ny - ty) > 0.3 || Math.abs(nx - tx) > 0.3) moving = true;
        t.y = ny; t.x = nx;
        t.el.style.setProperty('--py', ny.toFixed(1) + 'px');
        t.el.style.setProperty('--px', nx.toFixed(1) + 'px');
      });
    });
    if (moving) kick();
  }
  kick();
})();
