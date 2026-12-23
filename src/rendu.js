/* Chaîne de rendu commune au badge et à la statuette :
   scène en HDR (demi-flottants, MSAA) -> accumulation temporelle (anticrénelage par décalage sous-pixel + flou de mouvement par temps d'obturation)
   -> bloom multi-échelle -> mappage tonal -> sRGB. Le fond reste transparent.
   photoEnv() reconstruit un éclairage HDR à partir de la photo du décor où se trouve l'objet. */
import {
  WebGLRenderTarget, HalfFloatType, LinearFilter, Scene, OrthographicCamera, Mesh, PlaneGeometry, BoxGeometry, ShaderMaterial, CustomBlending, NoBlending, AddEquation, OneFactor,
  Vector2, NoToneMapping, BackSide, DoubleSide, MeshBasicMaterial, Color, DataTexture, RepeatWrapping, LinearMipmapLinearFilter
} from 'three';

const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const TONE = {
  /* Khronos Neutral : respecte les couleurs imprimées (photo du badge) */
  neutral: 'vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}',
  /* ACES filmique (approximation de Hill) : pour le métal */
  aces: 'vec3 tone(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}'
};

export class Rendu {
  constructor(R, o) {
    this.R = R; this.o = o; R.toneMapping = NoToneMapping; const gl = R.getContext();
    this.ok = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const rt = (s, depth) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: s, depthBuffer: !!depth, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.scene = rt(o.samples, true); this.acc = rt(0); this.mips = [0, 1, 2, 3].map(() => rt(0)); this.ups = [0, 1, 2].map(() => rt(0));
    this.fs = new Scene(); this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new Mesh(new PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.fs.add(this.quad);
    const mat = (fs, un, x) => new ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, uniforms: un, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false, ...x });
    this.add = mat('uniform sampler2D t;uniform float k;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(min(c.rgb,vec3(40.)),c.a)*k;}', { t: { value: null }, k: { value: 1 } }, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor, transparent: true });
    this.down = mat('uniform sampler2D t;uniform vec2 e;uniform float s;vec3 g(vec2 o){vec3 c=texture2D(t,u+o*e).rgb;if(s>0.){float m=max(c.r,max(c.g,c.b));c*=max(0.,m-s)/max(m,1e-4);c/=1.+max(c.r,max(c.g,c.b))*.12;}return c;}void main(){gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))/8.,1.);}', { t: { value: null }, e: { value: new Vector2() }, s: { value: 0 } });
    this.up = mat('uniform sampler2D t,b;uniform vec2 e;uniform float k;void main(){vec3 c=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float w=(2.-abs(float(i)))*(2.-abs(float(j)));c+=texture2D(t,u+vec2(i,j)*e).rgb*w;}gl_FragColor=vec4(texture2D(b,u).rgb+c/16.*k,1.);}', { t: { value: null }, b: { value: null }, e: { value: new Vector2() }, k: { value: 1 } });
    this.out = mat('uniform sampler2D t,b;uniform float k,x;' + TONE[o.tone] + 'vec3 s(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}void main(){vec4 c=texture2D(t,u);vec3 h=texture2D(b,u).rgb*k;vec3 p=c.a>.002?c.rgb/c.a:vec3(0.);p=s(tone((p+h)*x))*c.a+s(tone(h*x*.7))*(1.-c.a)*.5;float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(clamp(p+n/255.*c.a,0.,1.),c.a);}', { t: { value: null }, b: { value: null }, k: { value: o.bloom }, x: { value: o.exposure } });
    this.w = this.h = 0;
  }
  pass(m, target) { this.quad.material = m; this.R.setRenderTarget(target); this.R.render(this.fs, this.cam); }
  size(w, h) {                                            // en pixels réels
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.scene.setSize(w, h); this.acc.setSize(w, h);
    this.mips.forEach((m, i) => { const a = Math.max(2, w >> (i + 1)), b = Math.max(2, h >> (i + 1)); m.setSize(a, b); if (this.ups[i]) this.ups[i].setSize(a, b); });
  }
  /* n sous-images : pose(k) place les objets à l'instant k (0 = début de l'obturation, 1 = maintenant) */
  frame(S, cam, n, pose) {
    const R = this.R, ac = R.autoClear; R.setRenderTarget(this.acc); R.setClearColor(0, 0); R.clear();
    for (let i = 0; i < n; i++) {
      if (pose) pose((i + 1) / n, i);
      const jx = halton(i + 1, 2) - .5, jy = halton(i + 1, 3) - .5; if (n > 1) cam.setViewOffset(this.w, this.h, jx, jy, this.w, this.h);
      R.autoClear = true; R.setRenderTarget(this.scene); R.render(S, cam); R.shadowMap.needsUpdate = false;
      R.autoClear = false; this.add.uniforms.t.value = this.scene.texture; this.add.uniforms.k.value = 1 / n; this.pass(this.add, this.acc);
    }
    if (n > 1) cam.clearViewOffset(); R.autoClear = true;
    let src = this.acc;
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.e.value.set(1 / src.width, 1 / src.height); this.down.uniforms.s.value = i ? 0 : this.o.seuil; this.pass(this.down, m); src = m; });
    for (let i = 2; i >= 0; i--) { this.up.uniforms.t.value = src.texture; this.up.uniforms.b.value = this.mips[i].texture; this.up.uniforms.e.value.set(1 / src.width, 1 / src.height); this.up.uniforms.k.value = 1.1; this.pass(this.up, this.ups[i]); src = this.ups[i]; }
    this.out.uniforms.t.value = this.acc.texture; this.out.uniforms.b.value = src.texture; this.pass(this.out, null); R.autoClear = ac;
  }
}
function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

const pixels = async (url, w, h) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, o = new Uint8Array(d.length), l = w * 4; for (let j = 0; j < h; j++) o.set(d.subarray(j * l, j * l + l), (h - 1 - j) * l); return o; };

/* La photo est projetée sur les murs d'une pièce depuis le point de vue de l'appareil, puis ses hautes lumières sont redéployées (HDR) : l'objet reflète son vrai décor.
   Derrière le visiteur, la pièce est repliée en miroir. */
export async function photoEnv(url, o) {
  const t = new DataTexture(await pixels(url, 512, 288), 512, 288); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true;
  const s = new Scene(), [X, Y, Z] = o.room;
  s.add(new Mesh(new BoxGeometry(X, Y, Z, 1, 1, 1), new ShaderMaterial({
    side: BackSide, toneMapped: false, uniforms: { t: { value: t }, z: { value: Z / 2 }, f: { value: o.f }, v: { value: o.v }, g: { value: o.gain }, h: { value: o.hdr }, a: { value: o.sat } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;uniform sampler2D t;uniform float z,f,v,g,h,a;void main(){float d=z+abs(p.z)*.94+.6;vec2 q=vec2(p.x/d*f*.5625+.5,p.y/d*f+v);q=abs(q);q=1.-abs(1.-q);vec3 c=pow(texture2D(t,clamp(q,.004,.996)).rgb,vec3(2.2));float m=max(c.r,max(c.g,c.b));c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,a);gl_FragColor=vec4(c*g*(1.+h*smoothstep(.62,.95,m)),1.);}'
  })));
  s.panneau = (w, h, x, y, zz, rx, ry, c) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(...c), side: DoubleSide })); m.position.set(x, y, zz); m.rotation.set(rx, ry, 0); s.add(m); };
  return s;
}

/* Grain de surface : normales (rouge, vert) et rugosité (bleu) d'un métal coulé puis poli, en texture répétable */
export function grain(n = 256) {
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, H = new Float32Array(n * n), Q = new Float32Array(n * n), P = Math.PI * 2 / n;
  const oct = (T, f, a, k) => { for (let q = 0; q < k; q++) { const u = Math.round((rnd() * 2 - 1) * f), v = Math.round((rnd() * 2 - 1) * f), ph = rnd() * 6.283, A = a * (.4 + rnd()); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) T[j * n + i] += Math.sin((i * u + j * v) * P + ph) * A; } };
  oct(H, 6, 1, 8); oct(H, 22, .22, 10); oct(H, 60, .05, 10); oct(Q, 3, 1, 6); oct(Q, 12, .5, 8); oct(Q, 40, .25, 8);
  let q0 = 1e9, q1 = -1e9; for (const v of Q) { q0 = Math.min(q0, v); q1 = Math.max(q1, v); }
  const d = new Uint8Array(n * n * 4), at = (i, j) => H[((j + n) % n) * n + (i + n) % n];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (at(i - 1, j) - at(i + 1, j)) * .5, y = (at(i, j - 1) - at(i, j + 1)) * .5, o = (j * n + i) * 4; d[o] = 128 + 127 * Math.max(-1, Math.min(1, x)); d[o + 1] = 128 + 127 * Math.max(-1, Math.min(1, y)); d[o + 2] = 255 * (Q[j * n + i] - q0) / (q1 - q0); d[o + 3] = 255; }
  const t = new DataTexture(d, n, n); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/* applique le grain à un matériau sans dépliage UV (projection sur les trois axes, dans le repère de l'objet) */
export function triplanaire(m, t, o) {
  m.onBeforeCompile = s => {
    s.uniforms.gT = { value: t };
    s.vertexShader = 'varying vec3 gP,gN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngP=position;gN=normal;');
    s.fragmentShader = 'varying vec3 gP,gN;uniform sampler2D gT;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 gw=pow(abs(normalize(gN)),vec3(4.));gw/=gw.x+gw.y+gw.z;vec3 gc=gP*' + o.scale.toFixed(1) + ';vec3 gx=texture2D(gT,gc.zy).xyz,gy=texture2D(gT,gc.xz).xyz,gz=texture2D(gT,gc.xy).xyz;float gr=dot(vec3(gx.z,gy.z,gz.z),gw);roughnessFactor=clamp(roughnessFactor+(gr-.5)*' + o.rough.toFixed(3) + '+(1.-vColor.g)*.22,.06,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 gn=vec3(0.,gx.y*2.-1.,gx.x*2.-1.)*gw.x+vec3(gy.x*2.-1.,0.,gy.y*2.-1.)*gw.y+vec3(gz.x*2.-1.,gz.y*2.-1.,0.)*gw.z;normal=normalize(normal+normalMatrix*gn*' + o.normal.toFixed(3) + ');')
      .replace('void main() {', 'uniform mat3 normalMatrix;\nvoid main() {');
  };
}
