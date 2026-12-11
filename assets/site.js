/* Yohann Ghellis - portfolio. Langue, copie, et moteur des pièces (parallaxe pilotée par le scroll). */
(function () {
  'use strict';
  var root = document.documentElement;
  var q = new URLSearchParams(location.search);
  var shot = q.get('screenshot') === '1';
  var reduced = q.get('motion') === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };

  /* Langue --------------------------------------------------------------- */
  var bFr = document.getElementById('b-fr'), bEn = document.getElementById('b-en'), main = document.querySelector('main');
  function applyLang(l) {
    if (l === 'en') root.setAttribute('data-lang', 'en'); else root.removeAttribute('data-lang');
    root.lang = l === 'en' ? 'en' : 'fr';
    if (bFr) { bFr.setAttribute('aria-pressed', String(l !== 'en')); bEn.setAttribute('aria-pressed', String(l === 'en')); }
  }
  function setLang(l) {
    try { localStorage.setItem('yg-lang', l); } catch (e) {}
    if (reduced || !main) { applyLang(l); measure(); return; }
    main.classList.add('swap');
    setTimeout(function () { applyLang(l); main.classList.remove('swap'); measure(); }, 180);
  }
  if (bFr) {
    bFr.addEventListener('click', function () { setLang('fr'); });
    bEn.addEventListener('click', function () { setLang('en'); });
  }
  var saved = null; try { saved = localStorage.getItem('yg-lang'); } catch (e) {}
  applyLang(q.get('lang') || saved || 'fr');

  /* Copier --------------------------------------------------------------- */
  document.querySelectorAll('.copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var prev = btn.innerHTML, en = root.getAttribute('data-lang') === 'en';
      function done(ok) {
        btn.textContent = ok ? (en ? 'Copied' : 'Copié') : (en ? 'Select and copy' : 'Sélectionnez et copiez');
        btn.classList.toggle('ok', ok);
        setTimeout(function () { btn.innerHTML = prev; btn.classList.remove('ok'); }, 1800);
      }
      try { navigator.clipboard.writeText(btn.getAttribute('data-copy')).then(function () { done(true); }, function () { done(false); }); }
      catch (e) { done(false); }
    });
  });

  /* Pièces --------------------------------------------------------------- */
  var bar = document.getElementById('bar');
  var tones = [].slice.call(document.querySelectorAll('main .room, main .panel'));
  var rooms = [].slice.call(document.querySelectorAll('.room')).map(function (el, i) {
    return { el: el, frame: el.querySelector('.frame'), first: i === 0, p: 0, t: 0, on: false, loaded: i === 0 };
  });
  var vh = innerHeight, mx = 0, my = 0, mxT = 0, myT = 0, raf = 0, lastY = window.scrollY || 0, onScrollDelta = null;

  function load(r) {
    if (r.loaded) return;
    r.loaded = true;
    r.el.querySelectorAll('img[data-srcset]').forEach(function (im) {
      im.sizes = im.getAttribute('data-sizes');
      im.srcset = im.getAttribute('data-srcset');
    });
  }
  function measure() {
    vh = innerHeight;
    var sy = window.scrollY || 0;
    if (onScrollDelta && sy !== lastY) onScrollDelta(sy - lastY);
    lastY = sy;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i], b = r.el.getBoundingClientRect();
      var on = b.bottom > -1 && b.top < vh + 1;
      if (b.top < vh * 2.5 && b.bottom > -vh) load(r);
      if (on) {
        r.t = reduced ? (r.first ? 0 : 0.5) : clamp(r.first ? -b.top / b.height : (vh - b.top) / (b.height + vh));
        if (!r.on) r.p = r.t;
      }
      if (on !== r.on) { r.on = on; r.el.classList.toggle('on', on); }
    }
    if (bar) {
      bar.classList.toggle('scrolled', (window.scrollY || 0) > vh * 0.3);
      var tone = 'dark', under = null;
      for (var j = 0; j < tones.length; j++) {
        var tb = tones[j].getBoundingClientRect();
        if (tb.top <= 34 && tb.bottom > 34) { under = tones[j]; tone = under.getAttribute('data-tone') || 'dark'; }
      }
      if (bar.getAttribute('data-tone') !== tone) bar.setAttribute('data-tone', tone);
      var solid = !!under && under.classList.contains('panel');
      if (solid && bar.__under !== under) { bar.__under = under; bar.style.setProperty('--bar-bg', getComputedStyle(under).backgroundColor); }
      bar.classList.toggle('solid', solid);
    }
    tick();
  }
  function frame() {
    raf = 0;
    var moving = false, k = reduced || shot ? 1 : 0.13;
    mx += (mxT - mx) * 0.07; my += (myT - my) * 0.07;
    if (Math.abs(mxT - mx) > 0.002 || Math.abs(myT - my) > 0.002) moving = true;
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i];
      if (!r.on) continue;
      r.p += (r.t - r.p) * k;
      if (Math.abs(r.t - r.p) > 0.0004) moving = true; else r.p = r.t;
      r.frame.style.setProperty('--p', r.p.toFixed(4));
      r.frame.style.setProperty('--mx', mx.toFixed(3));
      r.frame.style.setProperty('--my', my.toFixed(3));
    }
    if (moving) tick();
  }
  function tick() { if (!raf) raf = requestAnimationFrame(frame); }

  addEventListener('scroll', measure, { passive: true });
  addEventListener('resize', measure, { passive: true });
  if (fine && !reduced && !shot) {
    addEventListener('pointermove', function (e) {
      mxT = (e.clientX / innerWidth - 0.5) * -2; myT = (e.clientY / innerHeight - 0.5) * -2; tick();
    }, { passive: true });
  }
  measure();

  /* Badge à dragonne ----------------------------------------------------- */
  (function () {
    var tag = document.getElementById('tag'), swing = document.getElementById('tag-swing'), card = document.getElementById('tag-open');
    var dlg = document.getElementById('tag-dialog'), flip = document.getElementById('tag-flip'), closeBtn = document.getElementById('tag-close');
    if (!tag || !dlg || !dlg.showModal) { if (tag) tag.style.display = 'none'; return; }
    var a = 0, w = 0, b = 0, run = 0, last = 0, seen = false, inView = false, busy = false, nudges = 0;
    function step(now) {
      run = 0;
      var dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
      var open = tag.classList.contains('open');
      var k = open ? 42 : 15.5, c = open ? 2.2 : 0.95;          // dragonne seule : plus nerveuse
      w += (-k * Math.sin(a) - c * w) * dt; a += w * dt;
      b += ((-w * 0.07) - b) * Math.min(1, dt * 9);             // la carte suit avec un léger retard
      swing.style.setProperty('--a', a.toFixed(4) + 'rad');
      card.style.setProperty('--b', b.toFixed(4) + 'rad');
      if (inView && (Math.abs(a) > 0.0015 || Math.abs(w) > 0.004)) go();
    }
    function go() { if (!run && !reduced && !shot) { last = performance.now(); run = requestAnimationFrame(step); } }
    function push(v) { w += v; if (w > 3.2) w = 3.2; if (w < -3.2) w = -3.2; go(); }
    onScrollDelta = function (dy) { if (inView) push(Math.max(-90, Math.min(90, dy)) * 0.0045); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        inView = es[0].isIntersecting;
        if (inView && !seen) { seen = true; a = 0.3; }
        if (inView) { nudges = 0; go(); }
      }).observe(tag);
    } else { inView = true; }
    if (fine) tag.addEventListener('pointermove', function (e) { if (!busy) push((e.movementX || 0) * 0.004); }, { passive: true });
    setInterval(function () { if (inView && !document.hidden && nudges < 3 && Math.abs(w) < 0.05) { nudges++; push((Math.random() < 0.5 ? -1 : 1) * 0.22); } }, 6500);

    var T = function (x, y, sc, rz, ry) { return 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + sc + ') rotateZ(' + rz + 'rad) rotateY(' + ry + 'deg)'; };
    function path() {
      var s = card.getBoundingClientRect(), f = flip.getBoundingClientRect();
      var dx = s.left + s.width / 2 - (f.left + f.width / 2), dy = s.top + s.height / 2 - (f.top + f.height / 2), sc = card.offsetWidth / f.width;
      return [
        { transform: T(dx, dy, sc, a + b, -180), offset: 0 },
        { transform: T(dx * 0.42, dy * 0.42 - 26, sc + (1 - sc) * 0.6, -0.07, -78), offset: 0.55 },
        { transform: T(0, 0, 1, 0, 0), offset: 1 }
      ];
    }
    function open() {
      if (busy || dlg.open) return;
      dlg.showModal();
      if (reduced || shot || !flip.animate) { tag.classList.add('open'); return; }
      busy = true;
      var kf = path();
      tag.classList.add('open'); push(1.1);
      flip.animate(kf, { duration: 950, easing: 'cubic-bezier(.22,.8,.2,1)' }).onfinish = function () { busy = false; };
    }
    function close() {
      if (busy || !dlg.open) return;
      var done = function () { dlg.classList.remove('closing'); dlg.close(); tag.classList.remove('open'); busy = false; push(-1.4); card.focus({ preventScroll: true }); };
      if (reduced || shot || !flip.animate) { done(); return; }
      busy = true; a = 0; w = 0; b = 0; swing.style.setProperty('--a', '0rad'); card.style.setProperty('--b', '0rad');
      dlg.classList.add('closing');
      var kf = path().reverse().map(function (k, i) { return { transform: k.transform, offset: [0, 0.45, 1][i] }; });
      flip.animate(kf, { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).onfinish = function () { this.cancel(); done(); };
    }
    card.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    if (q.get('badge') === '1') setTimeout(open, 300);
  })();

  /* Allumage des néons sur la première pièce, une fois l'image prête */
  var cover = document.querySelector('.room.cover .stage');
  if (cover) {
    var img = cover.querySelector('img.scene');
    var light = function () { cover.classList.add('lit'); };
    if (reduced || shot) light();
    else if (img && !(img.complete && img.naturalWidth)) { img.addEventListener('load', light); img.addEventListener('error', light); setTimeout(light, 2500); }
    else light();
  }

  /* Repère pour les captures automatiques */
  if (shot) {
    root.style.scrollBehavior = 'auto';
    var ready = function () {
      var imgs = [].slice.call(document.querySelectorAll('.room.on img'));
      Promise.all(imgs.map(function (im) { return im.complete ? 0 : new Promise(function (res) { im.onload = im.onerror = res; }); }))
        .then(function () { return document.fonts ? document.fonts.ready : 0; })
        .then(function () { requestAnimationFrame(function () { requestAnimationFrame(function () { document.body.id = 'screenshot-ready'; }); }); });
    };
    window.__ready = ready; ready();
  }
})();
