/* Badge 3D du portfolio (Three.js). Physique maison (XPBD) : ruban en particules + carte rigide.
   Unités = pixels CSS, y vers le haut, origine = crochet du rail.
   Compiler : voir src/README.md */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Shape, Path, ShapeGeometry, ExtrudeGeometry, PlaneGeometry,
  Texture, DataTexture, LinearFilter, LinearMipmapLinearFilter, CylinderGeometry, SphereGeometry, TubeGeometry, BoxGeometry, BufferGeometry, BufferAttribute, CatmullRomCurve3,
  MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, SRGBColorSpace, NoColorSpace, RepeatWrapping,
  PMREMGenerator, DirectionalLight, Color, Vector2, Vector3, Quaternion, Plane, CustomBlending, SrcAlphaFactor, OneFactor, ZeroFactor, DoubleSide, PCFShadowMap
} from 'three';
import { Rendu, photoEnv } from './rendu.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };   // canevas en mémoire centrale : certains pilotes transmettent du noir sinon
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---- Textures ---- */
function heightToNormal(h, w, hh, k) {
  const [c, x] = cv(w, hh), im = x.createImageData(w, hh), d = im.data;
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const a = h[j * w + (i + 1) % w] - h[j * w + (i + w - 1) % w], b = h[((j + 1) % hh) * w + i] - h[((j + hh - 1) % hh) * w + i];
    const nx = -a * k, ny = b * k, l = Math.hypot(nx, ny, 1), o = (j * w + i) * 4;
    d[o] = (nx / l * .5 + .5) * 255; d[o + 1] = (ny / l * .5 + .5) * 255; d[o + 2] = (1 / l * .5 + .5) * 255; d[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); return c;
}
function tex(c, srgb, aniso, viaImage) {
  let t;
  if (viaImage) t = new Texture(viaImage);
  else {                                                  // pixels copiés un à un (lignes retournées), sans passer par le canevas
    const w = c.width, h = c.height, a = c.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(a.length), l = w * 4;
    for (let j = 0; j < h; j++) d.set(a.subarray(j * l, j * l + l), (h - 1 - j) * l);
    t = new DataTexture(d, w, h); t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 4;
  }
  t.needsUpdate = true; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.anisotropy = aniso || 8; return t; }
/* film plastique : grandes ondulations molles */
function filmNormal() {
  const w = 256, h = new Float32Array(w * w), P = Math.PI * 2 / w, k = [];
  for (let i = 0; i < 9; i++) k.push([Math.round(rnd() * 6 - 3), Math.round(rnd() * 5 - 2), rnd() * 6.28, .5 + rnd()]);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let s = 0; for (const q of k) s += Math.sin((i * q[0] + j * q[1]) * P + q[2]) * q[3]; h[j * w + i] = s; }
  return heightToNormal(h, w, w, .42);
}
/* traces de doigts et micro-rayures : jouent sur la rugosité du film */
function filmRough() {
  const [c, x] = cv(512, 768); x.fillStyle = 'rgb(0,42,0)'; x.fillRect(0, 0, 512, 768);
  for (let i = 0; i < 9; i++) { const X = rnd() * 512, Y = rnd() * 768, R = 40 + rnd() * 90, g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(0,120,0,.4)'); g.addColorStop(1, 'rgba(0,120,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 768); }
  x.lineWidth = .7;
  for (let i = 0; i < 90; i++) { x.strokeStyle = 'rgba(0,190,0,' + (.1 + rnd() * .3) + ')'; const X = rnd() * 512, Y = rnd() * 768, a = rnd() * 6.28, L = 10 + rnd() * 70; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * L * .5 + 4, Y + Math.sin(a) * L * .5, X + Math.cos(a) * L, Y + Math.sin(a) * L); x.stroke(); }
  return c;
}
/* ruban : sergé tissé, liserés, texte imprimé dans la longueur */
function ribbon() {
  const w = 128, h = 1024, [c, x] = cv(w, h), H = new Float32Array(w * h);
  x.fillStyle = '#2148a6'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#17368a'; x.fillRect(0, 0, 9, h); x.fillRect(w - 9, 0, 9, h);
  x.save(); x.translate(w / 2, 0); x.rotate(Math.PI / 2); x.fillStyle = '#e9eefb'; x.font = '600 58px Archivo, Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText('INT. / EXT.', h * .25, 2); x.fillText('INT. / EXT.', h * .75, 2); x.restore();
  const im = x.getImageData(0, 0, w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const e = i < 9 || i > w - 10, t = e ? Math.sin(j * Math.PI / 4) : Math.sin((i + j) * Math.PI / 6) * .75 + Math.sin(i * Math.PI / 3) * .25;
    H[j * w + i] = t; const m = .82 + .18 * t + (rnd() - .5) * .07, o = (j * w + i) * 4; d[o] *= m; d[o + 1] *= m; d[o + 2] *= m;
  }
  x.putImageData(im, 0, 0); return [c, heightToNormal(H, w, h, .55)];
}
function rr(x, X, Y, W, H, R) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, R) : x.rect(X, Y, W, H); }
const CW = .9, CH = 1.335;                               // carte imprimée, en fraction de la largeur de la pochette
function face(img, en) {
  const S = 1100, w = Math.round(S * CW), h = Math.round(S * CH), [c, x] = cv(w, h), m = S * .05, pw = w - 2 * m;
  x.fillStyle = '#fbfbf8'; x.fillRect(0, 0, w, h);
  x.save(); rr(x, m, m, pw, pw, 14); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(img, m, m, pw, pw); x.restore();
  x.strokeStyle = 'rgba(16,28,51,.22)'; x.lineWidth = 1.5; rr(x, m, m, pw, pw, 14); x.stroke();
  x.fillStyle = '#101c33'; x.textBaseline = 'alphabetic';
  const f = s => { x.font = '650 ' + s + 'px Archivo, "Helvetica Neue", Arial, sans-serif'; try { x.fontStretch = 'expanded'; x.letterSpacing = '-1.5px'; } catch (e) {} };
  let s = 104; f(s); while (x.measureText('Yohann Ghellis').width > pw && s > 40) f(--s);
  let y = m + pw + 104; x.fillText('Yohann Ghellis', m - 3, y);
  try { x.fontStretch = 'normal'; x.letterSpacing = '0px'; } catch (e) {}
  x.font = '500 52px "IBM Plex Mono", Menlo, monospace'; x.fillStyle = 'rgba(16,28,51,.78)';
  y += 78; x.fillText(en ? 'Screenwriter' : 'Scénariste', m, y); y += 66; x.fillText('Narrative & game designer', m, y);
  const by = h - m - 34, bw = [1, 2, 1, .6], bc = ['#5f8240', '#101c33', '#2450c0', '#8b5a34'], u = (pw - 36) / 4.6; let bx = m;
  bw.forEach((b, i) => { x.fillStyle = bc[i]; rr(x, bx, by, b * u, 34, 4); x.fill(); bx += b * u + 12; });
  return c;
}
function backFace(en) {
  const S = 700, w = Math.round(S * CW), h = Math.round(S * CH), [c, x] = cv(w, h);
  x.fillStyle = '#f4f4ef'; x.fillRect(0, 0, w, h); x.fillStyle = '#191a1d'; x.fillRect(0, 70, w, 120);
  x.fillStyle = '#101c33'; x.font = '600 44px Archivo, Arial, sans-serif'; (en ? ['If found, please', 'return to', 'the author.'] : ['En cas de perte,', 'merci de le rendre', 'à son auteur.']).forEach((t, i) => x.fillText(t, 50, 320 + i * 54));
  let X = 50; while (X < w - 60) { const b = 2 + Math.floor(rnd() * 4) * 2; x.fillRect(X, h - 210, b, 120); X += b + 3 + Math.floor(rnd() * 3) * 2; }
  return c;
}
function softRect(ar, blur) {                            // ombre portée : rectangle flou
  const w = 256, h = Math.round(256 * ar), [c, x] = cv(w, h), g = x; const p = blur * w;
  const im = g.createImageData(w, h), d = im.data, s = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = s(Math.min(i, w - 1 - i) / p) * s(Math.min(j, h - 1 - j) / p); d[(j * w + i) * 4 + 3] = a * 255; }
  g.putImageData(im, 0, 0); return c;
}
function filmMask(sh, slot) {
  const w = 512, h = Math.round(w * sh), [c, x] = cv(w, h); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; rr(x, 4, 4, w - 8, h - 8, 28); x.fill();
  x.fillStyle = '#000'; rr(x, w * .372, (sh / 2 - slot - .027) * w, w * .256, .054 * w, .027 * w); x.fill(); return c;
}
/* Pièce fictive qui sert d'éclairage : la même trame de néons que le plafond du site */
async function envScene(url) {
  const s = await photoEnv(url, { room: [34, 8, 24], f: .72, v: .52, gain: .95, hdr: 6, sat: .35 });
  for (let i = -3; i <= 3; i++) for (let j = 0; j <= 4; j++) s.panneau(2.1, 1.9, i * 2.7, 3.93, j * 2.6, Math.PI / 2, 0, (i + j * 3) % 7 === 0 ? [1.4, 1.4, 1.3] : [5.1, 5.1, 4.95]);   // plafond lumineux au-dessus du visiteur (hors champ de la photo)
  s.panneau(34, 8, 0, 0, 11.9, 0, 0, [.07, .08, .075]);                                                    // derrière le visiteur : cloisons dans la pénombre
  for (let k = 0; k < 3; k++) s.panneau(1.5, 4.6, -5.6 + k * 1.75, .9, 11.7, 0, 0, [9, 9.2, 9.6]);   // baie vitrée derrière le visiteur
  s.panneau(3.4, 3.6, -9.6, 1.9, 11.6, 0, 0, [15, 15.4, 16]); s.panneau(1.6, 3.6, -13, 1.9, 11.6, 0, 0, [11, 11.3, 12]);          // grande fenêtre : son reflet glisse sur le film quand le badge bouge
  s.panneau(1.7, 5, 6, -.8, 11.7, 0, 0, [.16, .09, .05]);                                               // porte en noyer
  return s;
}

/* ---- Formes ---- */
function rrShape(w, h, r, T = Shape, ox = 0, oy = 0) {
  const s = new T(), a = ox - w / 2, b = oy - h / 2;
  s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.absarc(a + w - r, b + r, r, -Math.PI / 2, 0); s.lineTo(a + w, b + h - r); s.absarc(a + w - r, b + h - r, r, 0, Math.PI / 2);
  s.lineTo(a + r, b + h); s.absarc(a + r, b + h - r, r, Math.PI / 2, Math.PI); s.lineTo(a, b + r); s.absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5); return s;
}
function uvFit(g, w, h, oy = 0) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, (p.getY(i) - oy) / h + .5); return g; }

export async function mountBadge(o) {
  const { tag, card, dlg, stage, hooks } = o, still = o.still;
  const img = new Image(); img.src = o.photo; await img.decode();
  try { await Promise.all([document.fonts.load('650 40px Archivo'), document.fonts.load('500 40px "IBM Plex Mono"')]); } catch (e) {}
  const canvas = document.createElement('canvas'); canvas.className = 'tag-gl'; canvas.setAttribute('aria-hidden', 'true');
  const R = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  const doux = matchMedia('(pointer: coarse)').matches, F = new Rendu(R, { samples: doux ? 2 : 4, tone: 'neutral', exposure: 1, bloom: .07, seuil: 1.4 }); if (!F.ok) throw new Error('pas de HDR');
  R.shadowMap.enabled = true; R.shadowMap.type = PCFShadowMap; R.shadowMap.autoUpdate = false; R.localClippingEnabled = true; R.setClearColor(0, 0);
  const aniso = Math.min(8, R.capabilities.getMaxAnisotropy());
  const S = new Scene(), root = new Group(); S.add(root);
  const pm = new PMREMGenerator(R); S.environment = pm.fromScene(await envScene(o.env), .008, .1, 60).texture; pm.dispose(); S.environmentIntensity = .6;
  const key = new DirectionalLight(0xfffdf8, 1.05); key.position.set(-.45, 1, 1.25); S.add(key, key.target); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4; key.shadow.bias = -.002;
  const cam = new PerspectiveCamera(30, 1, 50, 6000), D = 1500;

  /* cotes : tout est construit pour une pochette de 1 de large, puis mis à l'échelle W */
  const SH = 1.56, SLOT = SH / 2 - .085, RW = .098, CLIP = .245, WALL = -.09;
  const body = new Group(), clip = new Group(); root.add(body, clip);
  const cardY = -SH / 2 + .05 + CH / 2;
  const edge = new MeshStandardMaterial({ color: 0xf1f1ec, roughness: .5 });
  let mode = 0; const q3 = o.fail || 0;                 // o.fail : essais, simule les pannes
  const load = async c => { const i = new Image(); i.src = c.toDataURL('image/png'); await i.decode(); return i; };
  const skin = async () => {
    const f = face(img, o.en()), b = backFace(o.en()); if (mode < q3) { const x = f.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 9999, 9999); }
    return mode ? [tex(f, true, aniso, await load(f)), tex(b, true, aniso, await load(b))] : [tex(f, true, aniso), tex(b, true, aniso)];
  };
  const [fTex, bTex] = await skin();
  const dress = async () => { const t = await skin(); [front, back].forEach((m, i) => { const old = m.material.map; m.material.map = t[i]; m.material.needsUpdate = true; old.dispose(); }); };
  const print = m => new MeshPhysicalMaterial({ map: m, roughness: .42, clearcoat: .35, clearcoatRoughness: .3, envMapIntensity: .95 });
  const cg = new ExtrudeGeometry(rrShape(CW, CH, .042), { depth: .008, bevelEnabled: true, bevelSize: .0025, bevelThickness: .0025, bevelSegments: 2, curveSegments: 10 });
  const core = new Mesh(cg, edge); core.position.set(0, cardY, -.004);
  const fg = uvFit(new ShapeGeometry(rrShape(CW, CH, .042), 10), CW, CH);
  const front = new Mesh(fg, print(fTex)); front.position.set(0, cardY, .0072);
  const back = new Mesh(fg, print(bTex)); back.position.set(0, cardY, -.0072); back.rotation.y = Math.PI;
  body.add(core, front, back);
  /* pochette vinyle : voile, soudure périphérique, film brillant */
  const outer = () => { const s = rrShape(1, SH, .06); s.holes.push(rrShape(.25, .048, .024, Path, 0, SLOT)); return s; };
  const nT = tex(filmNormal(), false, aniso), rT = tex(filmRough(), false, aniso); nT.wrapS = nT.wrapT = RepeatWrapping;
  const veil = new MeshPhysicalMaterial({ color: 0xc4d0d3, transparent: true, opacity: .2, roughness: .3, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false });
  const veilM = new Mesh(new ShapeGeometry(outer(), 12), veil); veilM.position.z = -.013; body.add(veilM);
  const band = rrShape(1, SH, .06); band.holes.push(rrShape(CW + .035, CH + .035, .05, Path, 0, cardY)); band.holes.push(rrShape(.25, .048, .024, Path, 0, SLOT));
  const weld = new Mesh(new ExtrudeGeometry(band, { depth: .012, bevelEnabled: true, bevelSize: .005, bevelThickness: .005, bevelSegments: 3, curveSegments: 12 }),
    new MeshPhysicalMaterial({ color: 0xb9c6ca, transparent: true, opacity: .4, roughness: .12, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.9, depthWrite: false }));
  weld.position.z = -.006; body.add(weld);
  /* le film est légèrement bombé : les reflets glissent dessus quand la carte bouge */
  function bulge() {
    const g = new PlaneGeometry(1, SH, 24, 36), p = g.attributes.position, n = g.attributes.normal, v = V();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, y = p.getY(i) * 2 / SH; v.set(x * .17 + x * x * x * .16, y * .13 + y * y * y * .14, 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    return g;
  }
  const film = new Mesh(bulge(), new MeshPhysicalMaterial({ color: 0, roughness: 1, roughnessMap: rT, normalMap: nT, normalScale: new Vector2(.2, .2), ior: 1.8, alphaMap: tex(filmMask(SH, SLOT), false, aniso), blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, transparent: true, depthWrite: false, envMapIntensity: 1.5 }));
  film.position.z = .02; film.renderOrder = 3; body.add(film);
  const film2 = film.clone(); film2.position.z = -.02; film2.rotation.y = Math.PI; body.add(film2);

  /* mousqueton nickelé : origine = anneau dans la fente, y vers le haut jusqu'au sertissage */
  const metal = new MeshPhysicalMaterial({ color: 0xc3c6c6, metalness: 1, roughness: .24, envMapIntensity: 1.6 });
  const dark = new MeshPhysicalMaterial({ color: 0x8b8f90, metalness: 1, roughness: .34, envMapIntensity: 1.2 });
  const loop = new CatmullRomCurve3([V(0, .004), V(.032, .014), V(.047, .05), V(.043, .098), V(.02, .132), V(-.02, .132), V(-.043, .098), V(-.047, .05), V(-.032, .014)], true, 'catmullrom', .6);
  const ring = new Mesh(new TubeGeometry(loop, 72, .0105, 14, true), metal), gate = new Mesh(new CylinderGeometry(.0125, .0125, .062, 16), dark); gate.position.set(.0455, .072, 0);
  const thumb = new Mesh(new SphereGeometry(.0125, 16, 12), metal); thumb.position.set(.06, .09, 0);
  const claw = new Group(); claw.add(ring, gate, thumb); claw.rotation.y = .62; clip.add(claw);
  const cyl = (a, b, h, y, m) => { const c = new Mesh(new CylinderGeometry(a, b, h, 28), m); c.position.y = y; clip.add(c); };
  cyl(.017, .025, .022, .146, metal); cyl(.012, .012, .02, .163, dark); cyl(.027, .027, .014, .177, metal);
  const cr = new ExtrudeGeometry(rrShape(RW * 1.2, .062, .01), { depth: .018, bevelEnabled: true, bevelSize: .005, bevelThickness: .006, bevelSegments: 4, curveSegments: 6 });
  const crimp = new Mesh(cr, metal); crimp.position.set(0, .214, -.009); clip.add(crimp);
  for (const s of [-1, 1]) { const d = new Mesh(new SphereGeometry(.0085, 16, 10), dark); d.position.set(s * .034, .214, .013); d.scale.z = .5; clip.add(d); }

  /* ruban : deux brins qui se rejoignent dans le sertissage */
  const [rc, rn] = ribbon(), rcT = tex(rc, true, aniso), rnT = tex(rn, false, aniso); for (const t of [rcT, rnT]) t.wrapS = t.wrapT = RepeatWrapping;
  const cloth = new MeshPhysicalMaterial({ map: rcT, normalMap: rnT, normalScale: new Vector2(1.2, 1.2), roughness: .78, sheen: .7, sheenRoughness: .45, sheenColor: new Color(0x7d9cf0), side: DoubleSide });
  const [gc, gx] = cv(64, 64), gi = gx.createImageData(64, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) gi.data[(j * 64 + i) * 4 + 3] = 255 * Math.pow(Math.sin(Math.PI * (i + .5) / 64), 1.5) * Math.min(1, j / 14, (63 - j) / 20);
  gx.putImageData(gi, 0, 0);
  const cut = new Plane(new Vector3(0, -1, 0), 0), shade = (t, op) => new MeshBasicMaterial({ map: t, color: 0x101c33, transparent: true, opacity: op, depthWrite: false, clippingPlanes: [cut], toneMapped: false });
  const ROW = 40;
  function strip(mat) {
    const g = new BufferGeometry(), n = ROW + 1, ix = []; g.setAttribute('position', new BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 4), 2));
    for (let i = 0; i < ROW; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setIndex(ix); const m = new Mesh(g, mat); m.frustumCulled = false; root.add(m); return m;
  }
  const bands = [strip(cloth), strip(cloth)], bandSh = strip(shade(tex(gc, false), .26)); bandSh.renderOrder = -2;
  const shA = new Mesh(new PlaneGeometry(1, 1), shade(tex(softRect(1.5, .2), false), .3)), shB = new Mesh(new PlaneGeometry(1, 1), shade(tex(softRect(1.5, .5), false), .34)); shA.renderOrder = shB.renderOrder = -2; root.add(shA, shB);

  for (const m of [core, ring, gate, thumb, crimp, bands[0], bands[1]]) m.castShadow = true; for (const m of [front, core, weld, crimp, bands[0], bands[1]]) m.receiveShadow = true;

  /* ---- Mesures ---- */
  let W = 180, CORD = 104, G = 6000;
  function measure() {
    const cs = getComputedStyle(tag); W = tag.offsetWidth; CORD = parseFloat(cs.getPropertyValue('--cordpx')) || tag.querySelector('.cord').offsetHeight || 90;
    G = 23 * (CORD + W * 1.05); body.scale.setScalar(W); clip.scale.setScalar(W);
    seg = CORD / (N - 1); sizeCanvas();
  }

  /* ---- Physique ---- */
  const N = 11; let seg = 10;
  const P = [], PP = [], PV = []; for (let i = 0; i < N; i++) { P.push(V()); PP.push(V()); PV.push(V()); }
  const X = V(), XP = V(), XV = V(), Q = new Quaternion(), QP = new Quaternion(), OM = V(), iq = new Quaternion();
  const wp = 60, wc = 1, t1 = V(), t2 = V(), t3 = V(), r = V(), I = V();
  const tilt = { x: 0, y: 0 }, grab = { on: false, p: V(), l: V() };
  let hooked = true;
  function place(kind) {
    hooked = true; XV.set(0, 0, 0); OM.set(0, 0, 0); Q.identity();
    const hang = CORD + (CLIP + SLOT) * W;
    if (kind === 'drop') { hooked = false; X.set(W * .22, H0 + SH * W * .55, W * .3); Q.set(.05, -.22, -.1, .97).normalize(); XV.set(-W * .3, -W * 3, 0); OM.set(.2, 1.2, .5); }
    else X.set(0, -hang, 0);
    const top = t1.set(0, (SLOT + CLIP) * W, 0).applyQuaternion(Q).add(X);
    for (let i = 0; i < N; i++) { const u = i / (N - 1); P[i].copy(top).multiplyScalar(u); if (kind === 'drop') { P[i].copy(top); P[i].y += (1 - u) * CORD * .97; P[i].x += Math.sin(u * 5) * W * .06; } PV[i].copy(XV); }
    if (hooked) P[0].set(0, 0, 0);
  }
  const invI = v => t3.copy(v).applyQuaternion(iq.copy(Q).conjugate()).multiply(I).applyQuaternion(Q);
  function pushBody(rw, d, w) {                          // déplace le point rw de la carte de d ; w = masse inverse de l'autre objet ; renvoie lambda
    const c = d.length(); if (c < 1e-7) return 0; const n = t2.copy(d).multiplyScalar(1 / c), k = t1.crossVectors(rw, n);
    const wk = k.dot(invI(k)), l = c / (wc + wk + w); X.addScaledVector(n, l * wc);
    const dr = invI(k.multiplyScalar(l)); iq.set(dr.x * .5, dr.y * .5, dr.z * .5, 0).multiply(Q); Q.x += iq.x; Q.y += iq.y; Q.z += iq.z; Q.w += iq.w; Q.normalize(); return l;
  }
  const dd = V(), cr2 = V();
  function sub(h) {
    I.set(12 / (SH * SH), 12, 12 / (1 + SH * SH)).multiplyScalar(1 / (W * W));
    if (!hooked) {                                        // chute libre, puis la boucle du ruban se prend dans le crochet
      const v = W * 9; if (XV.y < -v) XV.y = -v; PP[0].copy(P[0]); PV[0].y = Math.max(PV[0].y - G * h, -v); P[0].addScaledVector(PV[0], h); P[0].x *= 1 - 9 * h; P[0].z *= 1 - 9 * h;
      if (P[0].y <= 0) { hooked = true; P[0].set(0, 0, 0); XV.x -= W * 1.1; XV.z += W * .5; OM.y += 2.4; }
    }
    for (let i = 1; i < N; i++) { PV[i].y -= G * h; PV[i].multiplyScalar(1 - 1.6 * h); PP[i].copy(P[i]); P[i].addScaledVector(PV[i], h); }
    XV.y -= G * h; XV.multiplyScalar(1 - .85 * h);
    /* torsion du ruban : ramène toujours la photo face au visiteur */
    const e = t1.set(0, 0, 1).applyQuaternion(Q), yaw = Math.atan2(e.x, e.z), st = dlgOn ? 34 : 46;
    OM.y += (-(yaw - tilt.y) * st - OM.y * 2.4) * h; OM.x += (dlgOn ? tilt.x * 26 : 0) * h; OM.multiplyScalar(1 - .75 * h);
    XP.copy(X); QP.copy(Q); X.addScaledVector(XV, h);
    iq.set(OM.x * h * .5, OM.y * h * .5, OM.z * h * .5, 0).multiply(Q); Q.x += iq.x; Q.y += iq.y; Q.z += iq.z; Q.w += iq.w; Q.normalize();
    if (grab.on) { r.copy(grab.l).applyQuaternion(Q); dd.copy(grab.p).sub(X).sub(r).multiplyScalar(.12); pushBody(r, dd, 0); }
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < N; i++) { dd.copy(P[i]).sub(P[i - 1]); const L = dd.length(); if (L <= seg) continue; const w0 = i === 1 && hooked ? 0 : wp, k = (L - seg) / L / (w0 + wp); P[i - 1].addScaledVector(dd, w0 * k); P[i].addScaledVector(dd, -wp * k); }
      r.set(0, SLOT * W, 0).applyQuaternion(Q); dd.copy(P[N - 1]).sub(X).sub(r); const L = dd.length(), c = CLIP * W;
      if (L > 1e-4) { dd.multiplyScalar((L - c) / L); const n = cr2.copy(dd), l = pushBody(r, dd, wp), nl = n.length(); if (nl > 1e-7) P[N - 1].addScaledVector(n, -l * wp / nl); }
      if (!dlgOn) {
        for (let k = 0; k < 4; k++) { r.set((k & 1 ? .5 : -.5) * W, (k & 2 ? .5 : -.5) * SH * W, 0).applyQuaternion(Q); const z = X.z + r.z - WALL * W * .8; if (z < 0) { dd.set(0, 0, -z); pushBody(r, dd, 0); } }
        for (let i = 1; i < N; i++) if (P[i].z < WALL * W * .6) P[i].z = WALL * W * .6;
      }
    }
    /* du premier au dernier brin : garantit que le ruban ne s'étire pas */
    for (let i = 1; i < N; i++) PV[i].copy(P[i]).sub(PP[i]).multiplyScalar(1 / h);
    if (!hooked) PV[0].copy(P[0]).sub(PP[0]).multiplyScalar(1 / h);
    XV.copy(X).sub(XP).multiplyScalar(1 / h);
    iq.copy(QP).conjugate().premultiply(Q); const sg = iq.w < 0 ? -1 : 1; OM.set(iq.x, iq.y, iq.z).multiplyScalar(2 * sg / h);
    if (OM.length() > 9) OM.setLength(9);
  }

  /* ---- Rendu ---- */
  let av = null;                                        // état de l'image précédente, pour le flou de mouvement
  let slow = 0;                                         // appareil lent : on baisse la définition
  let H0 = 0, cw = 1, ch = 1, tall = false, dlgOn = false, en3 = 0;
  const view = { x: 0, y: 0, s: 1 };                    // position du crochet dans le canevas et échelle
  function sizeCanvas() {
    let px;
    if (dlgOn) { cw = innerWidth; ch = innerHeight; canvas.style.cssText = 'position:fixed;left:0;top:0'; }
    else {
      const rc = tag.getBoundingClientRect(), hx = rc.left + rc.width / 2, vw = document.documentElement.clientWidth, half = Math.min(W * 2.4, Math.max(vw - hx, W * .8));
      const l = Math.min(W * 2.4, hx); H0 = tall ? clamp(rc.top + 6, W * (grab.on ? 2.2 : .6), 900) : W * .25;
      cw = Math.round(l + half); ch = Math.round(H0 + CORD * 1.12 + W * 2.75); view.x = l; view.y = H0; view.s = 1;
      canvas.style.cssText = 'position:absolute;left:' + (tag.offsetWidth / 2 - l) + 'px;top:' + -H0 + 'px';
    }
    px = Math.min(devicePixelRatio || 1, 2, Math.sqrt((doux ? 1.8e6 : 3.6e6) / (cw * ch))); px = slow > 13 ? 1 : Math.max(px, dlgOn ? 1 : 1.5);
    R.setPixelRatio(px); R.setSize(cw, ch, true); F.size(canvas.width, canvas.height); av = null; cam.aspect = cw / ch; cam.fov = 2 * Math.atan(ch / 2 / D) * 180 / Math.PI; cam.updateProjectionMatrix(); cam.position.set(0, 0, D);
  }
  const A = V(), B = V(), Tn = V(), Sd = V(), Nm = V(), cx = V(), curve = new CatmullRomCurve3(P, false, 'centripetal');
  function fill(m, k, sh) {
    const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, uv = m.geometry.attributes.uv, ext = dlgOn && !sh ? 1 : 0;
    cx.set(1, 0, 0).applyQuaternion(Q); cx.y *= .3; const w = RW * W * (sh ? 1.7 : 1) / 2;
    for (let i = 0; i <= ROW; i++) {
      const u = i / ROW; curve.getPoint(u, A); curve.getTangent(u, Tn);
      if (ext && i === 0) A.y += 900;                   // dans la main du visiteur, le ruban sort du cadre
      const sp = (1 - u) * (1 - u); Sd.set(1, 0, 0).lerp(cx, u * u).addScaledVector(Tn, -Sd.dot(Tn)).normalize(); Nm.crossVectors(Sd, Tn).normalize(); if (Nm.z < 0) Nm.negate();
      A.addScaledVector(Sd, k * sp * W * .035).addScaledVector(Nm, (k > 0 ? .012 : -.006) * W);
      if (sh) { A.x += (A.z - WALL * W) * .5; A.y -= (A.z - WALL * W) * .9; A.z = WALL * W; Nm.set(0, 0, 1); Sd.set(1, 0, 0); }
      p.setXYZ(i * 2, A.x - Sd.x * w, A.y - Sd.y * w, A.z - Sd.z * w); p.setXYZ(i * 2 + 1, A.x + Sd.x * w, A.y + Sd.y * w, A.z + Sd.z * w);
      n.setXYZ(i * 2, Nm.x, Nm.y, Nm.z); n.setXYZ(i * 2 + 1, Nm.x, Nm.y, Nm.z);
      const v = sh ? u : -(u * CORD - (ext && i === 0 ? 900 : 0)) / (W * .78) + (k > 0 ? 0 : .37); uv.setXY(i * 2, 0, v); uv.setXY(i * 2 + 1, 1, v);
    }
    p.needsUpdate = n.needsUpdate = uv.needsUpdate = true;
  }
  const qa = new Quaternion(), up = V(0, 1, 0), ea = V();
  const now_ = { P: P.map(() => V()), X: V(), Q: new Quaternion(), v: {} };
  const copie = (d, x, q, v, p) => { d.X.copy(x); d.Q.copy(q); Object.assign(d.v, v); d.P.forEach((e, i) => e.copy(p[i])); };
  function draw(n0) {
    copie(now_, X, Q, view, P); const bouge = av && (av.X.distanceTo(X) + av.P[4].distanceTo(P[4])) * view.s + Math.abs(av.v.x - view.x) + Math.abs(av.v.y - view.y) > .25;
    const n = n0 || (slow > 13 ? 1 : doux ? 2 : 4); R.shadowMap.needsUpdate = true;
    F.frame(S, cam, n, k => {                            // obturateur à 180° : chaque sous-image est la vraie position du badge à cet instant
      if (bouge) { const u = .5 + .5 * k; X.lerpVectors(av.X, now_.X, u); Q.slerpQuaternions(av.Q, now_.Q, u); for (let i = 0; i < N; i++) P[i].lerpVectors(av.P[i], now_.P[i], u); for (const c of ['x', 'y', 's']) view[c] = av.v[c] + (now_.v[c] - av.v[c]) * u; }
      if (bouge || k === 1 / n) pose();
    });
    X.copy(now_.X); Q.copy(now_.Q); P.forEach((e, i) => e.copy(now_.P[i])); Object.assign(view, now_.v);
    if (!av) av = { P: P.map(() => V()), X: V(), Q: new Quaternion(), v: {} }; copie(av, X, Q, view, P); syncButton();
  }
  function pose() {
    body.position.copy(X); body.quaternion.copy(Q);
    A.set(0, SLOT * W, 0).applyQuaternion(Q).add(X); clip.position.copy(A); B.copy(P[N - 1]).sub(A).normalize();
    ea.set(0, 1, 0).applyQuaternion(Q); qa.setFromUnitVectors(ea, B); clip.quaternion.copy(qa).multiply(Q);
    fill(bands[0], -1); fill(bands[1], 1);
    const vis = !dlgOn; bandSh.visible = shA.visible = shB.visible = vis;
    if (vis) {
      fill(bandSh, 0, true); const gap = Math.max(0, X.z - WALL * W), rz = Math.atan2(ea.x, ea.y), f = Math.abs(t1.set(0, 0, 1).applyQuaternion(Q).z);
      for (const [m, g, k, op] of [[shA, .5, 1.06, .34], [shB, 1.25, 1.42, .36]]) {
        m.position.set(X.x + gap * g * .5, X.y - gap * g - W * .035 * g * 2, WALL * W); m.rotation.z = -rz; const gr = 1 + gap / W * .5; m.scale.set(W * k * gr * Math.max(.4, f), W * SH * (k > 1.2 ? 1.22 : 1.03) * gr, 1); m.material.opacity = op / (1 + gap / W * 2.4);
      }
    }
    root.scale.setScalar(view.s); root.position.set(view.x - cw / 2, ch / 2 - view.y, 0); cut.constant = root.position.y - 0;
    const s = W * view.s * 1.5, c = key.shadow.camera; key.target.position.set(root.position.x + X.x * view.s, root.position.y + (X.y + W * .3) * view.s, 0); key.position.set(-.45, 1, 1.25).multiplyScalar(s * 2).add(key.target.position); if (c.right !== s) { c.left = c.bottom = -s; c.right = c.top = s; c.near = s; c.far = s * 6; c.updateProjectionMatrix(); key.shadow.normalBias = s * .006; }
  }
  /* le vrai bouton (clavier, lecteur d'écran, clic) suit la carte dessinée */
  function syncButton() {
    if (dlgOn) return; const a = -Math.atan2(ea.x, ea.y) * -1;
    card.style.transform = 'translate(' + (X.x).toFixed(1) + 'px,' + (-X.y - W * SH / 2).toFixed(1) + 'px) rotate(' + a.toFixed(3) + 'rad)';
  }

  /* ---- Boucle ---- */
  let frozen = false, raf = 0, last = 0, acc = 0, calm = 0, inView = false, dropped = false, fly = null;
  function energy() { return XV.length() / W + OM.length() * .5; }
  function hookPx() { const b = tag.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top, s: 1 }; }
  function big() {
    const foot = 118, vh = innerHeight, w = Math.min(350, innerWidth * .78, (vh - foot - 40) / (SH + .34)), s = w / W, cy = (vh - foot) / 2 + w * .1;
    return { x: innerWidth / 2, y: cy - (CORD + (CLIP + SLOT) * W) * s, s };
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function step(now) {
    if (frozen) { raf = 0; return; }
    raf = 0; const el = now - last, dt = Math.min(.034, el / 1000 || .016); last = now;
    if (el > 32 && slow < 14 && ++slow === 14) sizeCanvas();
    if (dlgOn) {
      const a = hookPx(), b = big();
      if (fly) { fly.t = Math.min(1, fly.t + dt / fly.d); const k = ease(fly.dir > 0 ? fly.t : 1 - fly.t), m = (p, q) => p + (q - p) * k, x0 = view.x; view.x = m(a.x, b.x); view.y = m(a.y, b.y); view.s = Math.exp(m(Math.log(a.s), Math.log(b.s)));
        XV.x -= clamp((view.x - x0) / view.s, -40, 40) * 2.2; if (fly.t >= 1) { const e = fly.end; fly = null; if (e) e(); } }
      else Object.assign(view, b);
    }
    acc += dt; const h = 1 / 600; let g = 0; while (acc >= h && g++ < 24) { sub(h); acc -= h; } if (g >= 24) acc = 0;
    draw();
    calm = energy() < .012 && !grab.on && !fly && !(dlgOn && Math.abs(tilt.x) + Math.abs(tilt.y) > .01) ? calm + dt : 0;
    if (!dlgOn && tall && dropped && hooked && energy() < .5 && !grab.on) { tall = false; sizeCanvas(); draw(); }
    if ((inView || dlgOn) && calm < .5) go(); else if (calm >= .5) draw(slow > 13 ? 4 : 12);   // au repos : une dernière image très échantillonnée
  }
  function go() { if (!raf && !still && !frozen) { last = performance.now(); raf = requestAnimationFrame(step); } }
  function settle() { place('rest'); for (let i = 0; i < 500; i++) sub(1 / 600); XV.set(0, 0, 0); OM.set(0, 0, 0); draw(); }
  const kick = (x, y, z) => { calm = 0; XV.x += x * W; OM.y += y; XV.z += (z || 0) * W; go(); };

  tag.appendChild(canvas); canvas.badge = { sub, draw, prec: () => { av = null; }, place, energy, X, Q, view, size: () => [W, CORD, H0], drop: () => { tall = true; sizeCanvas(); place('drop'); draw(); }, freeze: v => { frozen = v; } }; measure(); settle();
  /* contrôle : on relit la zone blanche de la carte ; si elle sort noire, autre méthode, sinon badge classique */
  const seen = () => {
    draw(); const gl = R.getContext(), k = R.getPixelRatio(), n = 8, px = new Uint8Array(n * n * 4);
    gl.readPixels(Math.round((view.x + X.x) * k) - 4, Math.round((ch - view.y + X.y + (cardY - CH / 2 + .16) * W) * k) - 4, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let m = 0; for (let i = 0; i < px.length; i += 4) m += px[i] + px[i + 1] + px[i + 2]; return m / (n * n * 3);
  };
  canvas.badge.seen = seen;
  if (seen() < 110) { mode = 1; await dress(); if (seen() < 110) { canvas.remove(); card.style.transform = ''; R.dispose(); throw new Error('badge 3D noir'); } }
  if (!still) { canvas.style.visibility = 'hidden'; }
  function drop() { dropped = true; tall = true; sizeCanvas(); place('drop'); canvas.style.visibility = ''; calm = 0; go(); }
  let nudges = 0;
  new IntersectionObserver(es => { inView = es[0].isIntersecting; if (inView) { nudges = 0; if (!dropped && !still) drop(); else go(); } }, { rootMargin: '0px 0px -22% 0px' }).observe(tag.querySelector('.hook'));
  new IntersectionObserver(es => { if (!es[0].isIntersecting && !dlgOn) inView = false; else if (dropped) { inView = true; go(); } }).observe(canvas);
  if (!still) setInterval(() => { if (inView && !dlgOn && !document.hidden && nudges < 3 && !raf) { nudges++; kick((Math.random() < .5 ? -1 : 1) * .5, (Math.random() - .5) * 2.4, .15); } }, 6500);
  addEventListener('resize', () => { const w = W; measure(); if (w !== W) settle(); else draw(); if (dropped || still) go(); });
  hooks.lang(() => { dress().then(() => draw()); });
  hooks.scroll(dy => { if (inView && !dlgOn && dropped) { const d = clamp(dy, -90, 90); calm = 0; XV.x += d * W * .0035; XV.z += Math.abs(d) * W * .003; OM.y += d * .012; go(); } });

  /* ---- Souris : attraper, lancer, incliner ---- */
  let moved = 0, down = null, wasDrag = false;
  const toLocal = e => { const b = canvas.getBoundingClientRect(); return V((e.clientX - b.left - view.x) / view.s, -(e.clientY - b.top - view.y) / view.s, 0); };
  function start(e) {
    if (still || fly || e.button > 0 || (!dlgOn && e.pointerType !== 'mouse')) return; const p = toLocal(e), l = p.clone().sub(X); l.z = 0; l.applyQuaternion(iq.copy(Q).conjugate()); l.z = 0;
    if (Math.abs(l.x) > W * .55 || Math.abs(l.y) > W * SH * .55) return; down = { x: e.clientX, y: e.clientY }; moved = 0; wasDrag = false; grab.l.copy(l); grab.p.copy(p);
  }
  function move(e) {
    if (down) {
      moved = Math.max(moved, Math.hypot(e.clientX - down.x, e.clientY - down.y));
      if (moved > 6 && !grab.on) { grab.on = true; wasDrag = true; root0(); if (!dlgOn && !tall) { tall = true; sizeCanvas(); } }
      if (grab.on) { const p = toLocal(e), mx = CORD + W * (SH + CLIP); if (p.length() > mx) p.setLength(mx); grab.p.copy(p); grab.p.z = dlgOn ? 0 : W * .18; if (dlgOn) OM.y += (e.movementX || 0) * .05; calm = 0; go(); }
    } else if (dlgOn && e.pointerType === 'mouse') { tilt.y = clamp((e.clientX / innerWidth - .5) * 1.1, -.5, .5); tilt.x = clamp((e.clientY / innerHeight - .5) * .9, -.4, .4); calm = 0; go(); }
    else if (!dlgOn && e.pointerType === 'mouse' && inView && dropped && e.currentTarget === card) kick((e.movementX || 0) * .006, (e.movementX || 0) * .03);
  }
  const root0 = () => document.documentElement.classList.toggle('tag-grab', grab.on);
  function end() { down = null; if (grab.on) { grab.on = false; root0(); go(); setTimeout(() => { wasDrag = false; }, 60); } }
  card.addEventListener('pointerdown', start); card.addEventListener('pointermove', move); card.addEventListener('dragstart', e => e.preventDefault());
  stage.addEventListener('pointerdown', start); stage.addEventListener('pointermove', move);
  addEventListener('pointermove', e => { if (grab.on && !dlgOn) move(e); }); addEventListener('pointerup', end); addEventListener('pointercancel', end);

  return {
    destroy() { frozen = true; cancelAnimationFrame(raf); canvas.remove(); card.style.transform = ''; R.dispose(); },
    snap() { fly = null; grab.on = false; root0(); if (dlgOn) { dlgOn = false; tag.appendChild(canvas); sizeCanvas(); settle(); go(); } },
    dragged: () => wasDrag,
    open(done) {
      grab.on = false; root0(); tilt.x = tilt.y = 0; dlgOn = true; tall = false; stage.appendChild(canvas); canvas.style.visibility = ''; sizeCanvas();
      if (!dropped) { dropped = true; settle(); }
      if (still) { Object.assign(view, big()); draw(); done && done(); return; }
      Object.assign(view, hookPx()); kick(0, 1.6, .3); fly = { t: 0, d: .95, dir: 1, end: done }; draw(); go();
    },
    close(done) {
      tilt.x = tilt.y = 0; grab.on = false; root0();
      const back = () => { dlgOn = false; tag.appendChild(canvas); sizeCanvas(); draw(); done(); go(); };
      if (still) { back(); return; } fly = { t: fly ? 1 - fly.t : 0, d: .72, dir: -1, end: back }; calm = 0; go();
    },
  };
}
