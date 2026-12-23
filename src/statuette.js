/* Statuette dorée de la salle des Awards : modèle calculé en 3D, or poli, rotation lente.
   assets/statuette.bin : "STA2", nb sommets, nb triangles, nb triangles du visage, positions (int16), uv (uint16), occlusion (uint8), indices (uint16)
   assets/statuette-visage.webp : traits du portrait, gravés dans l'or du visage */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, Group, BufferGeometry, BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, MeshBasicMaterial, PlaneGeometry,
  PMREMGenerator, DirectionalLight, Color, PCFShadowMap, ShadowMaterial
} from 'three';
import { Rendu, photoEnv, grain, triplanaire } from './rendu.js';

async function room(url) {                               // la salle des Awards elle-même, reconstruite en HDR depuis sa photo
  const s = await photoEnv(url, { room: [18.7, 9, 22], f: 1.17, v: .54, gain: .62, hdr: 7, sat: 1 });
  s.panneau(6, 6, 0, -2.2, 0, Math.PI / 2, 0, [1, 1, .94]);                           // dessus du socle blanc : éclaire par dessous
  s.panneau(3.2, 6, -8.9, .4, 5, 0, Math.PI / 2, [3.2, 3.1, 2.8]); s.panneau(1.6, 6, 8.9, .4, 3.4, 0, Math.PI / 2, [2.6, 2.7, 2.9]);   // boîtes à lumière
  for (const x of [-7.2, -3.4, 3.1, 7]) s.panneau(1.5, 9, x, 0, 10.8, 0, 0, [.04, .05, .04]);   // drapeaux noirs : dessinent le métal
  s.panneau(2.2, 5, 5.1, .8, 10.7, 0, 0, [3.6, 3.6, 3.4]);
  return s;
}

export async function mountStatuette(o) {
  let buf = null;                                                       // modèle compressé (gzip) quand le navigateur sait le décompresser
  if (typeof DecompressionStream === 'function') try { const r = await fetch(o.model.replace('.bin', '.bin.gz')); if (r.ok) { const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); if (b.byteLength > 1e5) buf = b; } } catch (e) {}
  if (!buf) buf = await (await fetch(o.model)).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x32415453) throw new Error('statuette');
  const nv = dv.getUint32(4, true), nt = dv.getUint32(8, true), nf = dv.getUint32(12, true), al = x => x + (4 - x % 4) % 4; let p = 16;
  const q = new Int16Array(buf, p, nv * 3); p = al(p + nv * 6); const uq = new Uint16Array(buf, p, nv * 2); p += nv * 4; const ao = new Uint8Array(buf, p, nv); p = al(p + nv);
  const idx = new Uint16Array(buf, p, nt * 3);
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 32767;                          // hauteur totale : de -1 à 1
  for (let i = 0; i < nv; i++) { const a = ao[i] / 255; col[i * 3] = Math.pow(a, .9); col[i * 3 + 1] = Math.pow(a, 1.15); col[i * 3 + 2] = Math.pow(a, 1.5); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('uv', new BufferAttribute(uq, 2, true)); g.addGroup(0, nf * 3, 0); g.addGroup(nf * 3, (nt - nf) * 3, 1); g.setIndex(new BufferAttribute(idx, 1)); g.computeVertexNormals();

  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
  const R = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' }); R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = PCFShadowMap; R.shadowMap.autoUpdate = false;
  const doux = matchMedia('(pointer: coarse)').matches, F = new Rendu(R, { samples: doux ? 2 : 4, tone: 'aces', exposure: 1.42, bloom: .16, seuil: 1.5 }); if (!F.ok) throw new Error('pas de HDR');
  const S = new Scene(), pm = new PMREMGenerator(R); S.environment = pm.fromScene(await room(o.env), .006, .1, 60).texture; pm.dispose();
  const key = new DirectionalLight(0xfff6e4, 2.2); key.position.set(-1.5, 4.8, 3.6); S.add(key); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 9; key.shadow.bias = -.0012; key.shadow.normalBias = .012; Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1.3, bottom: -1.3, near: 2, far: 9.5 });
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = o.face; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 1024, 1024);
  const px4 = x.getImageData(0, 0, 1024, 1024).data, rows = new Uint8Array(px4.length); for (let j = 0; j < 1024; j++) rows.set(px4.subarray(j * 4096, j * 4096 + 4096), (1023 - j) * 4096);
  const tx = new DataTexture(rows, 1024, 1024); tx.magFilter = LinearFilter; tx.minFilter = LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.anisotropy = 8; tx.needsUpdate = true;
  const gold = k => ({ color: new Color(0xeeaa38).multiplyScalar(k), metalness: 1, roughness: .24, vertexColors: true, envMapIntensity: 1.1, clearcoat: .25, clearcoatRoughness: .1 }), gT = grain();
  const M = new Mesh(g, [new MeshPhysicalMaterial({ ...gold(1.25), map: tx, roughness: .31 }), new MeshPhysicalMaterial(gold(1))]); M.castShadow = M.receiveShadow = true; triplanaire(M.material[0], gT, { scale: 3.2, rough: .1, normal: .02 }); triplanaire(M.material[1], gT, { scale: 2.6, rough: .2, normal: .05 });
  const T = new Group(); T.add(M); S.add(T);
  /* socle : ombre portée douce + ombre de contact teintée par l'or */
  const sol = new Mesh(new PlaneGeometry(4, 4), new ShadowMaterial({ color: 0x1c1408, opacity: .4 })); sol.rotation.x = -Math.PI / 2; sol.position.y = -1.001; sol.receiveShadow = true; S.add(sol);
  const ct = new DataTexture((() => { const n = 128, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.hypot(i - 63.5, j - 63.5) / 64, q = (j * n + i) * 4, k = r < .5 ? 1 : Math.max(0, 1 - (r - .5) / .5); d[q] = 60; d[q + 1] = 38; d[q + 2] = 8; d[q + 3] = 255 * k * k * k; } return d; })(), 128, 128); ct.magFilter = ct.minFilter = LinearFilter; ct.needsUpdate = true;
  const contact = new Mesh(new PlaneGeometry(1.05, 1.05), new MeshBasicMaterial({ map: ct, transparent: true, opacity: .62, depthWrite: false })); contact.rotation.x = -Math.PI / 2; contact.position.y = -1.0005; S.add(contact);
  const KW = 2.4, KH = 1.16; canvas.style.cssText = 'left:' + (1 - KW) * 50 + '%;top:' + (1 - KH) * 50 + '%;width:' + KW * 100 + '%;height:' + KH * 100 + '%;pointer-events:none';   // marge pour l'ombre et le bloom
  const cam = new PerspectiveCamera(2 * Math.atan(Math.tan(7 * Math.PI / 180) * KH) * 180 / Math.PI, 1, .1, 50), D = 9.2, EL = 8 * Math.PI / 180; cam.position.set(0, Math.sin(EL) * D, Math.cos(EL) * D); cam.lookAt(0, 0, 0);
  o.host.appendChild(canvas);

  let w = 0, h = 0, raf = 0, last = 0, a = o.still ? -.35 : -.5, v = o.still ? 0 : .7, on = false, grab = null, av = null, n = doux ? 2 : 4, lent = 0;
  function size() { const r = o.host.getBoundingClientRect(), W = Math.round(o.host.offsetWidth), H = Math.round(o.host.offsetHeight); if (!W || (W === w && H === h)) return; w = W; h = H; const k = lent > 9 ? 1 : Math.min(doux ? 1.5 : 2, Math.max(1.5, devicePixelRatio || 1)); canvas.width = Math.round(w * KW * k); canvas.height = Math.round(h * KH * k); R.setViewport(0, 0, canvas.width, canvas.height); F.size(canvas.width, canvas.height); cam.aspect = canvas.width / canvas.height; cam.updateProjectionMatrix(); }
  function draw(q) { const de = av === null ? a : av + (a - av) * .5; R.shadowMap.needsUpdate = true; F.frame(S, cam, q || n, (k, i) => { T.rotation.y = de + (a - de) * k; const r = .55 * Math.sqrt((i + .5) / (q || n)), g = i * 2.4; key.position.set(-1.5 + Math.cos(g) * r, 4.8, 3.6 + Math.sin(g) * r); R.shadowMap.needsUpdate = true; }); av = a; }   // obturateur à 180° : le flou suit la vitesse réelle
  function step(t) { raf = 0; const dt = Math.min(.05, (t - last) / 1000 || .016); if (t - last > 30 && lent < 10 && ++lent === 10) { n = 1; w = 0; size(); } last = t; if (!grab) { v += (.7 - v) * Math.min(1, dt * 1.2); a += v * dt; } draw(); go(); }
  function go() { if (on && !raf && !o.still && !document.hidden) raf = requestAnimationFrame(step); }
  size(); draw(o.still ? 16 : 0);
  new ResizeObserver(() => { size(); draw(o.still ? 16 : 0); }).observe(o.host);
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; last = performance.now(); if (on) go(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(o.room);
  document.addEventListener('visibilitychange', () => { last = performance.now(); go(); });
  /* on peut la faire tourner à la main */
  o.host.addEventListener('pointerdown', e => { if (o.still || e.pointerType !== 'mouse') return; e.preventDefault(); grab = { x: e.clientX, t: performance.now() }; o.host.setPointerCapture(e.pointerId); });
  o.host.addEventListener('pointermove', e => { if (!grab) return; const n = performance.now(), d = (e.clientX - grab.x) * .012; a += d; v = Math.max(-9, Math.min(9, d / Math.max(.008, (n - grab.t) / 1000))); grab.x = e.clientX; grab.t = n; });
  const up = () => { grab = null; }; o.host.addEventListener('pointerup', up); o.host.addEventListener('pointercancel', up);
  /* contrôle : si le métal sort noir, on garde l'image fixe */
  draw(); const gl = R.getContext(), m0 = 16, px = new Uint8Array(m0 * m0 * 4); gl.readPixels(canvas.width / 2 - 8, canvas.height * .45, m0, m0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let m = 0; for (let i = 0; i < px.length; i += 4) m += px[i]; if (m / (m0 * m0) < 25) { canvas.remove(); R.dispose(); throw new Error('statuette noire'); }
  canvas.spin = (x, d) => { on = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } a = x; av = x - (d || 0); draw(8); };
}
