/* Statuette dorée de la salle des Awards : modèle calculé en 3D, or poli, rotation lente.
   assets/statuette.bin : "STA2", nb sommets, nb triangles, nb triangles du visage, positions (int16), uv (uint16), occlusion (uint8), indices (uint16)
   assets/statuette-visage.webp : traits du portrait, gravés dans l'or du visage */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, Group, BufferGeometry, BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, MeshBasicMaterial, PlaneGeometry, BoxGeometry,
  PMREMGenerator, DirectionalLight, Color, BackSide, DoubleSide, ACESFilmicToneMapping
} from 'three';

function room() {                                        // la salle elle-même, vue depuis la cloche
  const s = new Scene(); s.add(new Mesh(new BoxGeometry(20, 9, 22), new MeshBasicMaterial({ color: new Color(.46, .47, .42), side: BackSide })));
  const add = (w, h, x, y, z, rx, ry, c) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: c, side: DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) add(2.3, 1.9, i * 2.75, 4.45, j * 2.45, Math.PI / 2, 0, new Color(5, 5, 4.7));
  add(20, 22, 0, -4.45, 0, Math.PI / 2, 0, new Color(.13, .17, .07));
  add(6, 6, 0, -2.2, 0, Math.PI / 2, 0, new Color(1.0, 1.0, .94));                   // dessus du socle blanc : éclaire par dessous
  add(3.2, 6, -9.9, .4, 5, 0, Math.PI / 2, new Color(3.2, 3.1, 2.8)); add(1.6, 6, 9.9, .4, 3.4, 0, Math.PI / 2, new Color(2.6, 2.7, 2.9));
  for (const x of [-7.5, -3.4, 3.1, 7.2]) add(1.5, 9, x, 0, 10.9, 0, 0, new Color(.05, .06, .05));  // montants sombres : dessinent le métal
  add(2.2, 5, 5.2, .8, 10.8, 0, 0, new Color(3.6, 3.6, 3.4));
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
  const R = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); R.toneMapping = ACESFilmicToneMapping; R.toneMappingExposure = .78; R.setClearColor(0, 0);
  const S = new Scene(), pm = new PMREMGenerator(R); S.environment = pm.fromScene(room(), .006, .1, 60).texture; pm.dispose();
  const key = new DirectionalLight(0xfff6e4, 1.5); key.position.set(-.5, 1.6, 1.2); S.add(key);
  const im = new Image(); im.src = o.face; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 1024, 1024);
  const px4 = x.getImageData(0, 0, 1024, 1024).data, rows = new Uint8Array(px4.length); for (let j = 0; j < 1024; j++) rows.set(px4.subarray(j * 4096, j * 4096 + 4096), (1023 - j) * 4096);
  const tx = new DataTexture(rows, 1024, 1024); tx.magFilter = LinearFilter; tx.minFilter = LinearMipmapLinearFilter; tx.generateMipmaps = true; tx.anisotropy = 8; tx.needsUpdate = true;
  const gold = k => ({ color: new Color(0xeeaa38).multiplyScalar(k), metalness: 1, roughness: .27, vertexColors: true, envMapIntensity: 1.1, clearcoat: .25, clearcoatRoughness: .12 });
  const M = new Mesh(g, [new MeshPhysicalMaterial({ ...gold(1.25), map: tx, roughness: .33 }), new MeshPhysicalMaterial(gold(1))]);
  const T = new Group(); T.add(M); S.add(T);
  const cam = new PerspectiveCamera(14, 1, .1, 50), D = 9.2, EL = 8 * Math.PI / 180; cam.position.set(0, Math.sin(EL) * D, Math.cos(EL) * D); cam.lookAt(0, 0, 0);
  o.host.appendChild(canvas);

  let w = 0, h = 0, raf = 0, last = 0, a = o.still ? -.35 : -.5, v = o.still ? 0 : .7, on = false, grab = null;
  function size() { const r = o.host.getBoundingClientRect(), W = Math.round(o.host.offsetWidth), H = Math.round(o.host.offsetHeight); if (!W || (W === w && H === h)) return; w = W; h = H; R.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio || 1))); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  function draw() { T.rotation.y = a; R.render(S, cam); }
  function step(t) { raf = 0; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!grab) { v += (.7 - v) * Math.min(1, dt * 1.2); a += v * dt; } draw(); go(); }
  function go() { if (on && !raf && !o.still && !document.hidden) raf = requestAnimationFrame(step); }
  size(); draw();
  new ResizeObserver(() => { size(); draw(); }).observe(o.host);
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; last = performance.now(); if (on) go(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(o.room);
  document.addEventListener('visibilitychange', () => { last = performance.now(); go(); });
  /* on peut la faire tourner à la main */
  o.host.addEventListener('pointerdown', e => { if (o.still || e.pointerType !== 'mouse') return; e.preventDefault(); grab = { x: e.clientX, t: performance.now() }; o.host.setPointerCapture(e.pointerId); });
  o.host.addEventListener('pointermove', e => { if (!grab) return; const n = performance.now(), d = (e.clientX - grab.x) * .012; a += d; v = Math.max(-9, Math.min(9, d / Math.max(.008, (n - grab.t) / 1000))); grab.x = e.clientX; grab.t = n; });
  const up = () => { grab = null; }; o.host.addEventListener('pointerup', up); o.host.addEventListener('pointercancel', up);
  /* contrôle : si le métal sort noir, on garde l'image fixe */
  draw(); const gl = R.getContext(), n = 16, px = new Uint8Array(n * n * 4); gl.readPixels(canvas.width / 2 - 8, canvas.height * .45, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let m = 0; for (let i = 0; i < px.length; i += 4) m += px[i]; if (m / (n * n) < 25) { canvas.remove(); R.dispose(); throw new Error('statuette noire'); }
  canvas.spin = x => { a = x; draw(); };
}
