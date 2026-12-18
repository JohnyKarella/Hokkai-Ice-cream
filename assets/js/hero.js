/* =============================================================
   HOKKAI — Hero cone (a real video, playing in the hero)
   The cone film plays as a normal <video> with a see-through background,
   in the same place and size as the old 3D cone, on every screen size.

   • Chrome, Edge, Firefox, Android: plays hero-ice.webm (the video file itself
     is transparent) — works even when index.html is opened by double-click.
   • iPhone, iPad, Mac Safari: Safari can't show see-through WebM, so it plays
     hero-ice.mp4 (picture on top, cut-out below) and a tiny WebGL step joins
     the two on a canvas. Needs the site to be hosted or opened through a local
     server (Live Server); opened straight from the folder, Safari shows the still.

   Smooth loop: the film's end was blended into its start when it was made,
   so the repeat never jumps or blinks. The video pauses when off screen.

   Settings in index.html on <div class="hero__cone" ...>:
     data-speed  how fast it plays (1 = normal, 0.85 = a little slower)
     data-size   cone size compared with the old 3D cone (1 = the same)
============================================================= */
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ua = navigator.userAgent;
  const iOS = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(ua);
  const webkitOnly = iOS || safari;   // these can't show transparent WebM

  /* where the cone stands inside the video picture (only change these if the video changes) */
  const CONE = { cx: 0.4895, top: 0.097, bottom: 0.878, aspect: 1094 / 1310 };

  /* where the old 3D cone stood in the hero — same maths as before, in pixels */
  function target(r) {
    const aspect = r.width / r.height, halfH = 0.5 * 8.5 / 2.0, halfW = halfH * aspect;
    const mobile = aspect < 0.95;
    const off = mobile ? [0, halfH * 0.56] : [halfW * 0.42, 0.25];
    let sc = mobile ? Math.min(0.42, halfW / 2.3) : Math.min(0.86, halfW * 0.25);
    if (mobile && aspect > 0.6) { sc = Math.min(0.5, halfW / 3.0); off[1] = halfH * 0.44; }
    const k = 2.0 / (8.5 - 0.85 * sc) * r.height;
    const top = off[1] + 1.23 * sc, bottom = off[1] - 2.14 * sc;   // scoop top → cone tip
    return { cx: r.width / 2 + off[0] * k, top: r.height / 2 - top * k, bottom: r.height / 2 - bottom * k, mobile };
  }

  /* the video's box, so that its cone lands exactly on the target */
  function frameBox(r, size) {
    const T = target(r);
    let top = T.top, bottom = T.bottom;
    const mid = (top + bottom) / 2, half = ((bottom - top) / 2) * size;
    top = mid - half; bottom = mid + half;
    // keep the top of the scoop clear of the floating header (phones, short screens)
    const hdr = document.getElementById('header');
    if (hdr) {
      const minTop = hdr.getBoundingClientRect().bottom - r.top + 6;
      if (top < minTop) {
        const room = Math.max(0, r.height * (T.mobile ? 0.62 : 0.97) - bottom);
        const push = Math.min(minTop - top, room);
        top += push; bottom += push;
        if (top < minTop) top = Math.min(minTop, top + (bottom - top) * 0.2);   // shrink a little, tip stays
      }
    }
    const h = (bottom - top) / (CONE.bottom - CONE.top), w = h * CONE.aspect;
    return { x: T.cx - CONE.cx * w, y: top - CONE.top * h, w, h };
  }

  const VS = 'attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p,0.0,1.0); }';
  const FS = `precision mediump float; varying vec2 v; uniform sampler2D t;
void main(){
  vec3 c = texture2D(t, vec2(v.x, v.y*0.5)).rgb;
  float a = clamp((texture2D(t, vec2(v.x, 0.5 + v.y*0.5)).r - 0.02) / 0.98, 0.0, 1.0);
  gl_FragColor = vec4(min(c, vec3(a)), a);
}`;

  class Cone {
    constructor(wrap) {
      this.wrap = wrap;
      this.hero = wrap.closest('.hero');
      this.media = wrap.parentElement;
      this.video = wrap.querySelector('video');
      this.canvas = wrap.querySelector('canvas');
      this.speed = parseFloat(wrap.dataset.speed) || 1;
      this.size = parseFloat(wrap.dataset.size) || 1;
      this.mx = 0; this.my = 0; this.tx = 0; this.ty = 0; this.visible = true;
      window.addEventListener('pointermove', (e) => { this.tx = e.clientX / window.innerWidth - 0.5; this.ty = e.clientY / window.innerHeight - 0.5; }, { passive: true });
      this.layout();
      this.start();
    }

    layout() {
      const r = this.media.getBoundingClientRect();
      if (!r.width) return;
      const b = frameBox(r, this.size);
      Object.assign(this.wrap.style, { left: b.x.toFixed(1) + 'px', top: b.y.toFixed(1) + 'px', width: b.w.toFixed(1) + 'px', height: b.h.toFixed(1) + 'px' });
    }

    start() {
      const v = this.video;
      if (!v) return;
      if (reduce) { v.removeAttribute('autoplay'); return; }        // reduced motion: the still stays
      const small = Math.min(window.innerWidth, window.innerHeight) < 700 || window.innerWidth <= 860;
      const pick = (a, b) => (small && v.dataset[b]) || v.dataset[a];
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');

      const webm = !webkitOnly && v.canPlayType('video/webm; codecs="vp9"') !== '';
      if (webm) {
        v.src = pick('webm', 'webmMobile');                            // plays right in the hero
      } else if (this.initGL()) {
        this.wrap.classList.add('is-gl');
        v.src = pick('mp4', 'mp4Mobile');
      } else {
        return;                                                        // nothing can show it see-through: keep the still
      }
      v.addEventListener('playing', () => { v.playbackRate = this.speed; this.hero.classList.add('is-live'); });
      v.addEventListener('loadeddata', () => this.play());
      v.load();
      this.play();
      // play only while the hero is on screen
      new IntersectionObserver((es) => es.forEach((e) => { this.visible = e.isIntersecting; this.visible ? this.play() : v.pause(); })).observe(this.hero);
      document.addEventListener('visibilitychange', () => (document.hidden ? v.pause() : this.visible && this.play()));
      // some phones block autoplay until the first touch
      const kick = () => { this.play(); };
      ['touchstart', 'pointerdown', 'scroll'].forEach((ev) => window.addEventListener(ev, kick, { once: true, passive: true }));
    }

    play() {
      const v = this.video;
      if (!this.visible || !v.paused && !v.ended) { v.playbackRate = this.speed; return; }
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
      v.playbackRate = this.speed;
    }

    /* Safari only: join the picture and its cut-out on a canvas */
    initGL() {
      const c = this.canvas;
      const gl = c && c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
      if (!gl) return false;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, val]) => gl.texParameteri(gl.TEXTURE_2D, k, val));
      gl.clearColor(0, 0, 0, 0);
      this.gl = gl;
      const v = this.video;
      v.addEventListener('loadedmetadata', () => { c.width = v.videoWidth; c.height = Math.round(v.videoHeight / 2); gl.viewport(0, 0, c.width, c.height); });
      if ('requestVideoFrameCallback' in v) {
        const onFrame = () => { this.draw(); v.requestVideoFrameCallback(onFrame); };
        v.requestVideoFrameCallback(onFrame);
        this.rvfc = true;
      }
      return true;
    }

    draw() {
      const gl = this.gl, v = this.video;
      if (!gl || this.blocked || v.readyState < 2 || !this.canvas.width) return;
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
      } catch (e) {                                   // opened from the folder: Safari blocks it → keep the still
        this.blocked = true; this.wrap.classList.remove('is-gl'); v.pause(); v.removeAttribute('src'); v.load();
        return;
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.wrap.classList.add('is-drawn');
    }

    tick(now) {
      if (!this.visible) return;
      if (this.gl && !this.rvfc && this.video.currentTime !== this.lastT) { this.lastT = this.video.currentTime; this.draw(); }
      if (reduce) return;
      // a gentle float and a slight lean toward the pointer
      this.mx += (this.tx - this.mx) * 0.04; this.my += (this.ty - this.my) * 0.04;
      const y = Math.sin(now / 1000 * 0.9) * 0.008 * this.wrap.offsetHeight;
      this.wrap.style.transform = `translate3d(${(this.mx * 14).toFixed(2)}px, ${(y + this.my * 10).toFixed(2)}px, 0) rotate(${(this.mx * 2.2).toFixed(3)}deg)`;
    }
  }

  function HeroScenes(root) {
    const cones = [...root.querySelectorAll('[data-hero-cone]')].map((el) => new Cone(el));
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => cones.forEach((c) => c.layout()), 100); });
    return {
      tick(now) { cones.forEach((c) => c.tick(now)); },
      resize() { cones.forEach((c) => c.layout()); },
    };
  }
  window.HokkaiHero = HeroScenes;
})();
