/* Yohann Ghellis - portfolio. Langue, copie, et moteur des pièces (parallaxe pilotée par le scroll). */
(function () {
  'use strict';
  var root = document.documentElement;
  var q = new URLSearchParams(location.search);
  var shot = q.get('screenshot') === '1';
  /* Essai de rendu : ?rendu=0 remet les décors et la 3D du site en ligne */
  var aaa = q.get('rendu') !== '0'; root.classList.toggle('aaa', aaa);
  if (!aaa) document.querySelectorAll('source').forEach(function (s) { ['srcset', 'data-srcset'].forEach(function (a) { var v = s.getAttribute(a); if (v) s.setAttribute(a, v.replace(/assets\/rendu\//g, 'assets/rooms/')); }); });
  (function () {
    var b = document.getElementById('essai'); if (!b) return; if (shot || q.get('essai') === '0') { b.remove(); return; }
    b.classList.toggle('apres', aaa); b.setAttribute('aria-label', aaa ? 'Voir le rendu actuel du site' : 'Voir le nouveau rendu');
    b.addEventListener('click', function () { try { sessionStorage.setItem('yg-y', scrollY); } catch (e) {} q.set('rendu', aaa ? '0' : '1'); location.search = q.toString(); });
    try { var y = sessionStorage.getItem('yg-y'); if (y !== null) { sessionStorage.removeItem('yg-y'); addEventListener('load', function () { scrollTo({ top: +y, behavior: 'instant' }); }); } } catch (e) {}
  })();
  var reduced = q.get('motion') === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* Le soir, le plateau de box est éteint : il ne reste qu'une lampe (?night=1 ou 0 pour forcer) */
  var nq = q.get('night'), hr = new Date().getHours();
  if (nq === '1' || (nq !== '0' && (hr >= 20 || hr < 7))) {
    document.documentElement.classList.add('night');
    var rmer = document.querySelector('.room[data-room="mer"]'); if (rmer) rmer.setAttribute('data-tone', 'light');
  }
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
    if (reduced || !main) { applyLang(l); measure(); langHooks.forEach(function (f) { f(); }); return; }
    main.classList.add('swap');
    setTimeout(function () { applyLang(l); main.classList.remove('swap'); measure(); langHooks.forEach(function (f) { f(); }); }, 180);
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
    return { el: el, id: el.getAttribute('data-room'), frame: el.querySelector('.frame'), first: i === 0, p: 0, t: 0, on: false, loaded: i === 0, hook: null };
  });
  var vh = innerHeight, mx = 0, my = 0, mxT = 0, myT = 0, raf = 0, lastY = window.scrollY || 0, onScrollDelta = null;

  /* Images demandées par le script : en AVIF quand le navigateur le lit, sinon en WebP */
  var avif = false, pic = function (u) { return avif ? (aaa && !/lampe/.test(u) ? u.replace('/rooms/', '/rendu/') : u).replace('.webp', '.avif') : u; };
  (function () { var t = new Image(); t.onload = function () { avif = t.width === 2; }; t.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIAAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAAgAAAAIAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAKG1kYXQSAAoIGAA2iAhoNCAyEhxHh4Xd0000wsAAAJA1jhblIg=='; })();

  function load(r) {
    if (r.loaded) return;
    r.loaded = true; if (r.lazy) r.lazy();
    r.el.querySelectorAll('source[data-srcset]').forEach(function (s) { s.sizes = s.getAttribute('data-sizes') || ''; s.srcset = s.getAttribute('data-srcset'); });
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
      if (r.hook) r.hook(r.p);
      r.frame.style.setProperty('--mx', mx.toFixed(3));
      r.frame.style.setProperty('--my', my.toFixed(3));
    }
    if (moving) tick();
  }
  function tick() { if (!raf) raf = requestAnimationFrame(frame); }
  function room(id) { for (var i = 0; i < rooms.length; i++) if (rooms[i].id === id) return rooms[i]; return null; }
  // texte visible d'un élément bilingue, dans la langue courante
  function lt(el) { var c = el.cloneNode(true), en = root.getAttribute('data-lang') === 'en'; [].forEach.call(c.querySelectorAll(en ? '.fr' : '.en'), function (n) { n.remove(); }); return c.textContent.replace(/\s+/g, ' ').trim(); }
  var langHooks = [];

  addEventListener('scroll', measure, { passive: true });
  addEventListener('resize', measure, { passive: true });
  if (fine && !reduced && !shot) {
    addEventListener('pointermove', function (e) {
      mxT = (e.clientX / innerWidth - 0.5) * -2; myT = (e.clientY / innerHeight - 0.5) * -2; tick();
    }, { passive: true });
  }
  measure();

  /* Statuette de la salle des Awards : 3D chargée à l'approche ------------- */
  (function () {
    var host = document.getElementById('statuette'), f = q.get('statuette');
    if (!host || f === '0' || !('IntersectionObserver' in window)) return;
    try { if (!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: f !== '1' })) return; } catch (e) { return; }
    var room = host.closest('.room'), io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return; io.disconnect();
      var u = function (p) { return new URL('assets/' + p, document.baseURI).href; };
      import(u(aaa ? 'statuette.js?v=3' : 'avant/statuette.js')).then(function (m) {
        return m.mountStatuette({ host: host, room: room, model: u('statuette.bin?v=3'), face: u('statuette-visage.webp?v=1'), env: u('rendu/env-vitrine.webp'), still: reduced || shot });
      }).then(function () { host.classList.add('on3d'); }).catch(function () {});
    }, { rootMargin: '900px 0px' });
    io.observe(room);
  })();

  /* Apparitions : de temps en temps, Yohann passe dans le décor.
     Vidéo H.264 : couleur en haut, transparence en bas ; un nuanceur recolle les deux.
     ?moi=1 : tout de suite et en boucle ; ?moi=0 : jamais. */
  (function () {
    var f = q.get('moi'); if (f === '0' || reduced || shot || !('IntersectionObserver' in window)) return;
    document.querySelectorAll('canvas[data-moi]').forEach(function (cv) {
      var room = cv.closest('.room'), v = null, gl = null, on = false, timer = 0, playing = false, ready = false, fails = 0, glisse = +cv.getAttribute('data-glisse') || 0, uD = null, lastT = -1, t0 = 0, moved = 0, vite = false, pret = false;
      function make() {
        gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return false;
        var sh = function (t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }, p = gl.createProgram();
        gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 u;uniform sampler2D t;uniform float d,q;vec3 tn(vec3 x){vec3 y=x+(x*x*(3.-2.*x)-x)*.34;vec3 W=vec3(.2126,.7152,.0722);float l=dot(y,W);y=l+(y-l)*1.02;float k=(1.-l)*(1.-l)*l;return clamp(y+k*vec3(-.05,0.,.045)+l*l*(1.-l)*vec3(.03,.012,-.012),0.,1.);}void main(){float x=u.x+d,y=clamp(u.y,.003,.997)*.5;float a=smoothstep(.03,.97,texture2D(t,vec2(x,y+.5)).g)*step(x,1.);vec3 c=min(texture2D(t,vec2(x,y)).rgb,vec3(a));if(q>.5&&a>.01)c=tn(c/a)*a;gl_FragColor=vec4(c,a);}'));
        gl.linkProgram(p); gl.useProgram(p); uD = gl.getUniformLocation(p, 'd'); gl.uniform1f(gl.getUniformLocation(p, 'q'), aaa ? 1 : 0); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'a'), 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
        v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto';
        fetch(cv.getAttribute('data-moi')).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { v.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); ready = true; amorce(); }).catch(function () { fails = 9; });
        v.addEventListener('ended', stop); return true;
      }
      // Le navigateur ne prépare une vidéo hors page qu'à la première lecture : on la lance une fois à vide, pour que l'apparition parte ensuite sans délai.
      function amorce() { var fin = function () { if (!playing) { v.pause(); try { v.currentTime = 0; } catch (e) {} } pret = true; }, p; try { p = v.play(); } catch (e) {} if (p && p.then) p.then(fin, function () { pret = true; }); else pret = true; setTimeout(function () { pret = true; }, 4000); }
      function paint() {
        if (!playing) return; var now = performance.now(), t = v.currentTime;
        if (v.readyState >= 2 && t > .001) {
          if (t !== lastT) { lastT = t; moved = now; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); if (!t0) t0 = now; }
          // l'entrée glisse sur l'horloge de l'écran, pas sur celle de la vidéo : rien ne dépasse de la cloison tant que ça n'a pas démarré
          gl.uniform1f(uD, glisse ? glisse * Math.pow(1 - Math.min((now - t0) / (vite ? 240 : 420), 1), 2.4) : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); cv.classList.add('la');
        }
        if (now - moved > (t0 ? 2000 : 8000)) { stop(); return; }          // vidéo bloquée en cours de route (ou qui ne démarre jamais) : on range tout, le bouton reste utilisable
        requestAnimationFrame(paint);
      }
      function stop() { playing = false; vite = false; cv.classList.remove('la'); if (v) { v.pause(); try { v.currentTime = 0; } catch (e) {} } plan(); }   // rembobinée d'avance : le prochain appel part sans attendre
      function show() {
        timer = 0; if (!on || document.hidden || playing) { plan(); return; }
        if (!v && !make()) return;
        if (!ready || !pret) { if (fails < 9) timer = setTimeout(show, 60); return; }
        playing = true; lastT = -1; t0 = 0; moved = performance.now(); try { if (v.currentTime > 0) v.currentTime = 0; } catch (e) {}
        var p = v.play(); if (p && p.then) p.then(function () { moved = performance.now(); paint(); }, function () { playing = false; if (++fails < 3) plan(); }); else paint();
      }
      function calme() {                                                  // premier passage : on attend que la page ait fini de s'installer (images fluides), 2,5 s au plus
        var n = 0, last = 0, lim = performance.now() + 2500;
        timer = requestAnimationFrame(function step(now) {
          n = last && now - last < 40 ? n + 1 : 0; last = now;
          if (n >= 5 || now > lim) show(); else timer = requestAnimationFrame(step);
        });
      }
      function plan(first) { if (timer || !on) return; timer = setTimeout(first && f !== '1' ? function () { timer = 0; calme(); } : show, f === '1' ? 1200 : first ? Math.max(0, 1000 - performance.now()) : 16000 + Math.random() * 20000); }
      var call = cv.classList.contains('moi-coucou') && document.querySelector('.appel-btn');   // le bouton « Appeler le stagiaire »
      if (call) { call.classList.add('pret'); call.addEventListener('click', function () { if (playing) return; clearTimeout(timer); cancelAnimationFrame(timer); timer = 0; on = true; vite = true; show(); }); }
      new IntersectionObserver(function (es) {
        on = es[es.length - 1].isIntersecting; if (on) { if (!v) make(); plan(true); } else { clearTimeout(timer); cancelAnimationFrame(timer); timer = 0; if (playing) stop(); }
      }, { rootMargin: '-25% 0px -25% 0px' }).observe(room);
    });
  })();

  /* Objets du bureau : la lampe s'allume, la tasse bleue se renverse et le café s'étale.
     Tout est dessiné dans un canevas posé sur la photo (repère : pixels du décor 3840 x 2160, origine 2180,1460). */
  (function () {
    var box = document.querySelector('.props'); if (!box) return;
    var lampImg = box.querySelector('.lampe-on');
    var lb = box.querySelector('.lampe-btn'), tb = box.querySelector('.tasse-btn'), cv = box.querySelector('.tasse-cv');
    var relight = function () {}, lampSrc = function () { var s = lampImg && lampImg.getAttribute('data-src'); if (s) { lampImg.removeAttribute('data-src'); lampImg.src = pic(s); } };
    if (document.readyState === 'complete') setTimeout(lampSrc, 2500); else addEventListener('load', function () { setTimeout(lampSrc, 2500); });
    if (lb) ['pointerenter', 'focus', 'touchstart', 'click'].forEach(function (e) { lb.addEventListener(e, lampSrc, { passive: true }); });
    if (lb) lb.addEventListener('click', function () { var o = !box.classList.contains('allume'); box.classList.toggle('allume', o); lb.setAttribute('aria-pressed', o ? 'true' : 'false'); relight(); });
    if (!tb || !cv || !cv.getContext) return;
    var g = cv.getContext('2d'), W = 700, H = 560, plate = new Image(), mug = new Image(), want = 0, got = 0, asked = false;
    var down = false, t0 = 0, raf = 0, tw = 0, a0 = 0;
    var PX = 450, PY = 208, MX = 436, MY = 46;                       // pivot (pied gauche de la tasse), coin de son image
    var A = [1, .221], B = [1, -.3];                                    // les deux directions du plateau
    var lamp = 0, SAFE = [[0, 0], [700, 0], [700, 560], [0, 560]];
    var DRIP = [[172, 1.6, 74, 5.5], [214, 2.2, 38, 4.5], [118, 2.6, 96, 6], [246, 1.9, 22, 4], [146, 3, 30, 4.2]], born = [];
    var DESK = [[0, 199], [563, 323], [700, 282], [700, 60], [596, 70], [465, 104], [177, 157], [0, 131]];
    function load() { if (asked) return; asked = true; [[plate, pic('assets/rooms/plateau-table.webp?v=1')], [mug, pic('assets/rooms/plateau-tasse.webp?v=1')]].forEach(function (x) { x[0].onload = function () { if (++got === 2 && want) go(); }; x[0].src = x[1]; }); }
    function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x); }
    function angle(t) {                                                 // chute, puis deux petits rebonds
      if (t < .52) return -90 * Math.pow(t / .52, 2.5);
      var u = t - .52; if (u < .2) return -90 + 9 * Math.sin(Math.PI * u / .2);
      u -= .2; if (u < .13) return -90 + 3 * Math.sin(Math.PI * u / .13); return -90;
    }
    function blob(t) {                                                  // contour de la flaque, dans le plan du plateau
      var k = ease(t / 3.8), k2 = ease((t - .3) / 5.5), pts = [], n = 56, i, f, r, u, v;
      for (i = 0; i < n; i++) {
        f = i / n * 6.2832;
        r = (22 + 78 * k) * (1 + .17 * Math.sin(3 * f + 1.1) + .12 * Math.sin(5 * f + 4) + .06 * Math.sin(9 * f + 2.2));
        u = Math.cos(f) * r * (1 + .35 * k2) - 62 * k - 22 * k2;        // le café file vers la gauche...
        v = Math.sin(f) * r - 16 * k - 70 * k2 * (Math.sin(f) < 0 ? 1.2 : .12); // ...et vers le bord avant
        pts.push([300 + u * A[0] * .8 + v * B[0] * .65, 206 + u * A[1] * .8 + v * B[1] * .65]);
      }
      return pts;
    }
    function hit(p, x) { return p.some(function (q) { return Math.abs(q[0] - x) < 9 && q[1] > 199 + q[0] * .2204 + 2; }); }
    function trace(p) { var n = p.length, i, a, b; g.beginPath(); g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (i = 0; i < n; i++) { a = p[i]; b = p[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } g.closePath(); }
    function poly(p) { g.beginPath(); p.forEach(function (q, i) { g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }); g.closePath(); }
    function draw(t, fade, tcf) {
      var th = angle(t) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), k = Math.min(1, -th / 1.5708), i, gr;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.drawImage(plate, 0, 0, W, H);
      if (lamp > .01 && lampImg && lampImg.complete && lampImg.naturalWidth) { g.save(); poly(SAFE); g.clip(); g.globalAlpha = lamp; g.drawImage(lampImg, -540, -400, 980, 620); g.restore(); }
      var tc = (tcf === undefined ? t : tcf) - .34;                                                 // le café sort quand la tasse penche assez
      if (tc > 0 && fade > 0) {
        var p = blob(tc);
        g.save(); poly(DESK); g.clip(); trace(p); g.clip();
        g.globalCompositeOperation = 'multiply'; g.globalAlpha = fade;
        var cx = 0, cy = 0; p.forEach(function (q) { cx += q[0] / p.length; cy += q[1] / p.length; });
        g.save(); g.translate(cx, cy); g.transform(1, .221, 1, -.3, 0, 0); gr = g.createRadialGradient(0, 0, 4, 0, 0, 150); gr.addColorStop(0, '#553319'); gr.addColorStop(.5, '#6e4424'); gr.addColorStop(1, '#8f6038'); g.fillStyle = gr; g.fillRect(-300, -300, 600, 600); g.restore();
        [[13, .1], [9, .14], [5, .2]].forEach(function (w) { g.lineWidth = w[0]; g.strokeStyle = 'rgba(84,46,20,' + w[1] + ')'; trace(p); g.stroke(); });
        g.globalCompositeOperation = 'screen'; g.globalAlpha = fade;      // reflets du plafond lumineux dans le café
        [[150, 70, .34], [262, 20, .26], [84, 14, .18]].forEach(function (b) { g.save(); g.transform(1, .221, -1.3, .39, b[0], 160); gr = g.createLinearGradient(0, 0, b[1], 0); gr.addColorStop(0, 'rgba(232,238,228,0)'); gr.addColorStop(.35, 'rgba(232,238,228,' + b[2] + ')'); gr.addColorStop(.65, 'rgba(232,238,228,' + b[2] + ')'); gr.addColorStop(1, 'rgba(232,238,228,0)'); g.fillStyle = gr; g.fillRect(0, -80, b[1], 400); g.restore(); });
        g.restore();
        g.save(); poly(DESK); g.clip(); g.globalAlpha = fade;             // bord : liseré sombre devant, filet clair derrière
        g.globalCompositeOperation = 'multiply'; g.lineWidth = 2; g.strokeStyle = 'rgba(70,38,16,.55)'; trace(p); g.stroke();
        g.globalCompositeOperation = 'screen'; g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,250,240,.5)'; g.translate(.8, -2); trace(p); g.stroke(); g.restore();
        // coulures sur le chant du bureau, là où la flaque a passé le bord
        g.save(); g.lineCap = 'round';
        DRIP.forEach(function (e, n) {
          var x = e[0], y = 199 + x * .2204; if (born[n] < 0 && hit(p, x)) born[n] = tc; if (born[n] < 0 || tc < born[n]) return;
          var q = 1 - Math.exp(-(tc - born[n]) / e[1]), L = e[2] * q, w = e[3];
          g.globalCompositeOperation = 'multiply'; g.globalAlpha = fade * .8; g.strokeStyle = '#7b4c29'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + .5, y + L); g.stroke();
          g.fillStyle = '#6a3e1f'; g.beginPath(); g.ellipse(x + .5, y + L + w * .4, w * .72, w * 1.05, 0, 0, 6.2832); g.fill();
          g.globalCompositeOperation = 'screen'; g.globalAlpha = fade * .55; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - w * .2, y + L + w * .1, w * .2, w * .42, 0, 0, 6.2832); g.fill();
        });
        g.restore();
      }
      // ombre de contact
      var sx = 507 - 131 * k, rx = 64 + 20 * k;
      g.save(); g.translate(sx, 210 + 2 * k); g.transform(1, .06, 0, .13, 0, 0); gr = g.createRadialGradient(0, 0, rx * .25, 0, 0, rx); gr.addColorStop(0, 'rgba(40,42,38,.34)'); gr.addColorStop(1, 'rgba(40,42,38,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
      // filet de café entre le bec et le plateau, pendant la chute
      if (tc > 0 && t < .62 && tcf === undefined) {
        var lx = PX + 2 * c + 138 * s, ly = PY + 2 * s - 138 * c, q2 = Math.min(1, tc / .14), gy = ly + (206 - ly) * q2;
        g.save(); g.lineCap = 'round'; g.strokeStyle = '#4e2c14'; g.lineWidth = 6; g.beginPath(); g.moveTo(lx, ly); g.quadraticCurveTo(lx - 10, (ly + gy) / 2, lx - 16, gy); g.stroke();
        g.strokeStyle = 'rgba(255,240,220,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(lx - 1.5, ly + 2); g.quadraticCurveTo(lx - 11.5, (ly + gy) / 2, lx - 17, gy - 2); g.stroke(); g.restore();
      }
      g.save(); g.translate(PX - 5 * k, PY); g.rotate(th); g.drawImage(mug, MX - PX, MY - PY); g.restore();
    }
    function frame(now) {
      raf = 0; var t = Math.max(0, (now - t0) / 1000), tg = box.classList.contains('allume') ? 1 : 0; lamp += (tg - lamp) * .22; if (Math.abs(tg - lamp) < .01) lamp = tg;
      if (down) { draw(t, 1); if (t < 12 || lamp !== tg) raf = requestAnimationFrame(frame); return; }
      var u = (now - tw) / 420, e = ease(u);                            // on la redresse : la tasse remonte, le café s'efface
      draw(Math.min(a0, .52) * (1 - e), 1 - e, a0);
      if (u < 1) raf = requestAnimationFrame(frame); else cv.classList.remove('la');
    }
    function go() {
      want = 0; cancelAnimationFrame(raf); cv.classList.add('la');
      lamp = box.classList.contains('allume') ? 1 : 0;
      if (down) { born = DRIP.map(function () { return -1; }); t0 = performance.now() - (reduced ? 20000 : 0); draw(reduced ? 20 : 0, 1); if (!reduced) raf = requestAnimationFrame(frame); }
      else if (reduced) cv.classList.remove('la'); else { a0 = (performance.now() - t0) / 1000; tw = performance.now(); raf = requestAnimationFrame(frame); }
    }
    relight = function () { if (reduced) { lamp = box.classList.contains('allume') ? 1 : 0; if (down && got === 2) draw(20, 1); } else if (down && got === 2 && !raf) raf = requestAnimationFrame(frame); };
    tb.addEventListener('click', function () { down = !down; box.classList.toggle('renverse', down); box.classList.toggle('releve', !down); tb.setAttribute('aria-pressed', down ? 'true' : 'false'); want = 1; load(); if (got === 2) go(); });
    ['pointerenter', 'focus', 'touchstart'].forEach(function (e) { tb.addEventListener(e, load, { passive: true }); });
    cv.cafe = function (t) { if (got === 2) { lamp = box.classList.contains('allume') ? 1 : 0; born = DRIP.map(function () { return -1; }); for (var z = .4; z < t; z += .05) { var pp = blob(z - .34); DRIP.forEach(function (e, n) { if (born[n] < 0 && hit(pp, e[0])) born[n] = z - .34; }); } cv.classList.add('la'); draw(t, 1); } return got; };   // pour les essais
  })();

  /* Badge à dragonne ----------------------------------------------------- */
  (function () {
    var tag = document.getElementById('tag'), swing = document.getElementById('tag-swing'), card = document.getElementById('tag-open');
    var dlg = document.getElementById('tag-dialog'), flip = document.getElementById('tag-flip'), closeBtn = document.getElementById('tag-close');
    if (!tag || !dlg || !dlg.showModal) { if (tag) tag.style.display = 'none'; return; }

    /* Version 3D (assets/badge3d.js, chargée à l'approche) ; le badge CSS plus bas reste la solution de repli */
    var gl = false; try { var force = q.get('badge3d'); gl = force !== '0' && !!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: force !== '1' }); } catch (e) {}
    if (!gl || !('IntersectionObserver' in window)) { classic(); return; }
    var state = 0, wantOpen = q.get('badge') === '1';
    tag.classList.add('d3');
    function fallback() { if (state) return; state = 2; tag.classList.remove('d3'); classic(); }
    function load() {
      setTimeout(fallback, 12000);
      import(new URL(aaa ? 'assets/badge3d.js?v=5' : 'assets/avant/badge3d.js', document.baseURI).href).then(function (m) {
        if (state) return;
        return m.mountBadge({ tag: tag, card: card, dlg: dlg, stage: document.getElementById('tag-stage'), photo: 'assets/portrait-badge-cravate.webp', env: 'assets/rendu/env-plateau.webp', still: reduced || shot, fail: +q.get('badgefail') || 0,
          en: function () { return root.getAttribute('data-lang') === 'en'; },
          hooks: { lang: function (f) { langHooks.push(f); }, scroll: function (f) { onScrollDelta = f; } } });
      }).then(function (api) {
        if (!api) return;
        if (state) { api.destroy(); return; }
        state = 1; tag.classList.add('d3-on'); dlg.classList.add('d3'); wire(api);
      }).catch(function () { fallback(); });
    }
    var lo = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { lo.disconnect(); load(); } }, { rootMargin: '500px 0px' });
    lo.observe(tag);
    function wire(api) {
      var busy = false, closing = false;
      function open3() { if (busy || dlg.open || api.dragged()) return; busy = true; dlg.showModal(); tag.classList.add('open'); api.open(function () { busy = false; if (!closing) dlg.classList.add('ready'); }); }
      function close3() { if (closing || !dlg.open) return; busy = closing = true; dlg.classList.remove('ready'); dlg.classList.add('closing'); api.close(function () { dlg.classList.remove('closing'); closing = false; busy = false; tag.classList.remove('open'); dlg.close(); card.focus({ preventScroll: true }); }); }
      /* fermeture forcée par le navigateur (deux fois Échap) : on raccroche le badge */
      dlg.addEventListener('close', function () { if (!tag.classList.contains('open')) return; closing = busy = false; dlg.classList.remove('closing', 'ready'); tag.classList.remove('open'); api.snap(); });
      card.addEventListener('click', open3); closeBtn.addEventListener('click', close3);
      dlg.addEventListener('cancel', function (e) { e.preventDefault(); close3(); });
      var dx = 0, dy = 0; dlg.addEventListener('pointerdown', function (e) { dx = e.clientX; dy = e.clientY; });
      dlg.addEventListener('click', function (e) {
        if (e.target.closest('a,button') || Math.hypot(e.clientX - dx, e.clientY - dy) > 6) return;
        var w = Math.min(350, innerWidth * 0.78) * 0.55; if (Math.abs(e.clientX - innerWidth / 2) > w) close3();
      });
      if (wantOpen) setTimeout(open3, 300);
    }

    function classic() {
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
        { transform: T(dx, dy, sc, a + b, 0), offset: 0 },
        { transform: T(dx * 0.4, dy * 0.4 - 30, sc + (1 - sc) * 0.62, -0.09, -42), offset: 0.5 },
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
    }
  })();

  /* Terminal du bureau : il tape les rôles puis des loglines ----------------- */
  (function () {
    var el = document.getElementById('term'), r0 = rooms[0];
    if (!el || !r0) return;
    var rows = el.querySelectorAll('tspan'), COLS = 15, lines = [''], timer = 0, seq = 0, pos = 0, blink = true;
    var SCRIPT = {
      fr: [['> scénariste', '> narrative', '  designer', '> game designer'],
        '> modulor|Quand on a un tueur pour voisin, le danger n’est pas à votre porte, il est de l’autre côté du mur.',
        '> maire courage|Mère d’un seul ado, maire de mille grands enfants.',
        '> ropes|Émilie infiltre un Paris secret de cordes et de désir pour retrouver son mari disparu.',
        '> élisabeth|Le premier résistant était une femme.'],
      en: [['> screenwriter', '> narrative', '  designer', '> game designer'],
        '> modulor|When your neighbour is a killer, the danger isn’t at your door, it’s on the other side of the wall.',
        '> maire courage|Mother of one teen, mayor of a thousand big kids.',
        '> ropes|Émilie infiltrates a secret Paris of rope and desire to find her missing husband.',
        '> élisabeth|The first Resistance fighter was a woman.']
    };
    function wrap(str) {
      var out = [];
      str.split('|').forEach(function (part) {
        var cur = '';
        part.split(' ').forEach(function (w) { if ((cur + ' ' + w).trim().length > COLS) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
        out.push(cur);
      });
      return out;
    }
    function page() { var sc = SCRIPT[root.getAttribute('data-lang') === 'en' ? 'en' : 'fr'], it = sc[seq % sc.length]; return typeof it === 'string' ? wrap(it) : it; }
    function draw(cursor) {
      var vis = lines.slice(-rows.length);
      for (var i = 0; i < rows.length; i++) rows[i].textContent = (vis[i] || '') + (cursor && i === vis.length - 1 ? '_' : '') || ' ';
    }
    function step() {
      var pg = page(), li = lines.length - 1;
      if (pos < pg[li].length) { lines[li] = pg[li].slice(0, ++pos); draw(true); timer = setTimeout(step, 34 + Math.random() * 70); return; }
      if (li < pg.length - 1) { lines.push(''); pos = 0; draw(true); timer = setTimeout(step, 240); return; }
      var n = 0; (function wait() { blink = !blink; draw(blink); if (++n < 7) timer = setTimeout(wait, 420); else { seq++; lines = ['']; pos = 0; draw(true); timer = setTimeout(step, 500); } })();
    }
    function start() { clearTimeout(timer); lines = ['']; pos = 0; if (reduced || shot) { lines = page().slice(); draw(false); } else { draw(true); timer = setTimeout(step, 1900); } }
    var running = false;
    r0.hook = function () { if (!running) { running = true; start(); } };
    addEventListener('scroll', function () { if (running && !r0.on) { running = false; clearTimeout(timer); } }, { passive: true });
    langHooks.push(function () { if (running) { seq = 0; start(); } });
  })();

  /* Néons : dans chaque pièce, les dalles du plafond grésillent souvent ------ */
  if (!reduced && !shot) {
    rooms.forEach(function (r) {
      var ns = [].slice.call(r.el.querySelectorAll('.fx .neon')); if (!ns.length || !ns[0].animate) return;
      function seen(n) { var b = n.getBoundingClientRect(); return b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight; }
      function pick() { for (var i = 0; i < 8; i++) { var n = ns[Math.floor(Math.random() * ns.length)]; if (!n._b && seen(n)) return n; } return null; }
      function play(n) {
        var x = Math.random(), o, d;
        if (x < 0.6) { o = [0, 0.5, 0.08, 0.62, 0.2, 0.7, 0, 0.35, 0]; d = 450 + Math.random() * 520; }                      /* grésille */
        else if (x < 0.85) { o = [0, 0.66, 0.74, 0.7, 0.74, 0.1, 0.6, 0, 0.4, 0]; d = 1100 + Math.random() * 1500; }         /* s'éteint, puis repart */
        else { o = [0, 0.6, 0]; d = 130 + Math.random() * 90; }                                                               /* clin d'œil */
        n._b = true;
        var an = n.animate(o.map(function (v) { return { opacity: v, easing: 'step-end' }; }), { duration: d });
        an.onfinish = an.oncancel = function () { n._b = false; };
      }
      (function loop() {
        setTimeout(function () {
          if (r.on && !document.hidden) {
            var n = pick(); if (n) play(n);
            if (Math.random() < 0.3) setTimeout(function () { var m = pick(); if (m) play(m); }, 90 + Math.random() * 180);
          }
          loop();
        }, 420 + Math.random() * 1150);
      })();
    });
  }

  /* Horloge de l'accueil, à l'heure ---------------------------------------- */
  (function () {
    var c = document.getElementById('clock'); if (!c) return;
    var hh = c.querySelector('.hh'), mh = c.querySelector('.mh'), sh = c.querySelector('.sh'), rc = room('accueil');
    function set() {
      var d = new Date(), sec = d.getSeconds(), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
      hh.style.setProperty('--r', (hr * 30).toFixed(2) + 'deg'); mh.style.setProperty('--r', (min * 6).toFixed(2) + 'deg'); sh.style.setProperty('--r', (sec * 6) + 'deg');
    }
    set();
    if (reduced) { sh.style.display = 'none'; setInterval(set, 30000); } else setInterval(function () { if (!rc || rc.on) set(); }, 1000);
  })();

  /* Télé des Awards : une chaîne par prix ---------------------------------- */
  (function () {
    var tv = document.getElementById('tv'), rv = room('vitrine'); if (!tv || !rv) return;
    var items = [].slice.call(document.querySelectorAll('#awards .aw article')), ch = 0, auto = 0, touched = false;
    var eCh = tv.querySelector('.tv-ch'), eSt = tv.querySelector('.tv-st'), eTi = tv.querySelector('.tv-ti');
    try {
      var cv = document.createElement('canvas'); cv.width = cv.height = 96; var g = cv.getContext('2d'), im = g.createImageData(96, 96);
      for (var i = 0; i < im.data.length; i += 4) { var v = (Math.random() * 255) | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      g.putImageData(im, 0, 0); tv.style.setProperty('--snow', 'url(' + cv.toDataURL() + ')');
    } catch (e) {}
    function show() {
      var a = items[ch]; if (!a) return;
      eCh.textContent = 'CH ' + (ch + 1) + '/' + items.length; eSt.textContent = lt(a.querySelector('.s')); eTi.textContent = lt(a.querySelector('h3'));
    }
    function zap() {
      ch = (ch + 1) % items.length;
      if (reduced || shot) { show(); return; }
      tv.classList.remove('zap'); void tv.offsetWidth; tv.classList.add('zap');
      setTimeout(show, 120); setTimeout(function () { tv.classList.remove('zap'); }, 460);
    }
    tv.addEventListener('click', function () { touched = true; zap(); });
    show(); langHooks.push(show);
    if (!reduced && !shot) setInterval(function () { if (rv.on && !touched && !document.hidden) zap(); }, 5200);
  })();

  /* Plateau infini : un écran s'allume par projet -------------------------- */
  (function () {
    var box = document.getElementById('screens'), rm = room('mer'), count = document.getElementById('mer-count'); if (!box || !rm) return;
    var POS = [[9.32,37.59,.89],[26.56,38.29,.78],[19.82,39.31,1.56],[11.48,40.32,1.15],[32.27,40.69,1.56],[24.09,41.62,1.04],[51.95,41.85,.73],[14.58,42.87,1.2],[39.61,43.84,1.04],[30.31,45.37,1.2],[65.55,45.69,.83],[19.04,47.78,1.46],[51.8,49.26,1.15],[40.99,51.99,1.51],[90.18,52.41,.73],[27.06,55.56,1.88],[75.47,60.05,1.3],[63.15,66.39,1.77],[45.63,75.56,2.66]];
    // les projets, du plus ancien (écran lointain) au plus récent (écran proche)
    var rows = [].slice.call(document.querySelectorAll('#experiences .reg li')).map(function (li, i) { return { li: li, y: parseInt(li.querySelector('.y').textContent, 10) || 0, i: i }; })
      .sort(function (a, b) { return a.y - b.y || b.i - a.i; }).slice(-POS.length);
    var tip = document.createElement('div'); tip.className = 'tip'; var lit = -1, active = -1, btns = [], shownAt = 0;
    rm.lazy = function () { box.style.setProperty('--on', 'url("' + new URL(pic('assets/rooms/mer-on-' + (innerWidth > 1100 && (window.devicePixelRatio || 1) * Math.max(innerWidth, innerHeight * 1.78) > 2500 ? 3200 : 1920) + '.webp'), document.baseURI).href + '")'); };
    if (rm.loaded) rm.lazy();   // l'image des écrans allumés n'est demandée qu'à l'approche de la salle
    function label(k) { var r = rows[k]; return r ? [lt(r.li.querySelector('.y')), lt(r.li.querySelector('strong'))] : ['', '']; }
    function showTip(k) {
      if (active !== k) shownAt = Date.now();
      active = k; var p = POS[k], l = label(k);
      tip.style.setProperty('--x', p[0]); tip.style.setProperty('--y', p[1]); tip.style.setProperty('--d', Math.max(p[2] * 3.4, 3));
      tip.innerHTML = ''; var sm = document.createElement('small'); sm.textContent = l[0]; tip.appendChild(sm); tip.appendChild(document.createTextNode(l[1]));
      tip.classList.add('show');
    }
    function hideTip() { active = -1; tip.classList.remove('show'); }
    function go(k) {
      var r = rows[k]; if (!r) return;
      r.li.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      r.li.classList.remove('flash'); void r.li.offsetWidth; r.li.classList.add('flash');
    }
    POS.forEach(function (p, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'scr'; b.tabIndex = -1;
      b.style.setProperty('--x', p[0]); b.style.setProperty('--y', p[1]); b.style.setProperty('--d', Math.max(p[2] * 3.4, 3));
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') showTip(k); });
      b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hideTip(); });
      b.addEventListener('focus', function () { showTip(k); }); b.addEventListener('blur', hideTip);
      b.addEventListener('click', function () { if (!fine && (active !== k || Date.now() - shownAt < 600)) { showTip(k); return; } go(k); });
      box.appendChild(b); btns.push(b);
    });
    box.appendChild(tip);
    function names() { btns.forEach(function (b, k) { var l = label(k); b.setAttribute('aria-label', l[0] + ', ' + l[1]); }); }
    names(); langHooks.push(function () { names(); hideTip(); });
    rm.hook = function (p) {
      var n = reduced || shot ? POS.length : Math.max(0, Math.min(POS.length, Math.round(((p - 0.12) / 0.34) * POS.length)));
      if (n === lit) return; lit = n;
      btns.forEach(function (b, k) { var on = k < n; if (on !== b.classList.contains('lit')) { b.classList.toggle('lit', on); b.tabIndex = on ? 0 : -1; } });
      if (count) count.textContent = n + ' / ' + POS.length;
    };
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
