/* ================= Renderer ================= */
const ren = new T.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
ren.shadowMap.enabled = true;
ren.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(30, 1, 4, 330),
  CD = V(1, 1.42, 1).normalize();
const hemi = new T.HemisphereLight(0xffffff, 0x888888, 0),
  sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 170 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.045;
sun.shadow.radius = 2.4;
scene.add(hemi, sun, sun.target);
scene.fog = new T.Fog(0xb9c7cf, 95, 215);
/* day and night: sun, colour of the sky light, haze, exposure */
const LOOK = [
  { sky: 0xc4d6ec, gnd: 0, hi: 0.88, sun: 0xffe4c2, si: 4.9, fog: 0xb7c6cf, ex: 0.86, bl: 0.1 },
  { sky: 0x5f7ba6, gnd: 0, hi: 0.72, sun: 0xb9cdf2, si: 1.35, fog: 0x15263b, ex: 1.35, bl: 0.4 },
];
const q2 = new T.PlaneGeometry(2, 2),
  oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  qs = new T.Scene(),
  qm = new T.Mesh(q2);
qs.add(qm);
qm.frustumCulled = false;
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const sm = (f, un) =>
  new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false });
const mBright = sm(
  'uniform sampler2D a;void main(){vec3 c=min(texture2D(a,u).rgb,vec3(8.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.5,3.2,l),1.);}',
  { a: { value: null } },
);
const mBlur = sm(
  'uniform sampler2D a;uniform vec2 d;void main(){vec3 c=texture2D(a,u).rgb*.227;c+=(texture2D(a,u+d*1.385).rgb+texture2D(a,u-d*1.385).rgb)*.316;c+=(texture2D(a,u+d*3.23).rgb+texture2D(a,u-d*3.23).rgb)*.07;gl_FragColor=vec4(c,1.);}',
  { a: { value: null }, d: { value: new T.Vector2() } },
);
/* contact shade: how much of the sky each spot can see, from the depth picture */
const mAO = sm(
  `uniform sampler2D d;uniform vec2 nf,th,px;float lz(vec2 q){float z=texture2D(d,q).x;return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}vec3 vp(vec2 q){float z=lz(q);return vec3((q*2.-1.)*th*z,-z);}
void main(){vec3 p=vp(u);if(-p.z>200.){gl_FragColor=vec4(1.);return;}vec3 r=vp(u+vec2(px.x,0.))-p,l=p-vp(u-vec2(px.x,0.)),t=vp(u+vec2(0.,px.y))-p,b=p-vp(u-vec2(0.,px.y));vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(t.z)<abs(b.z)?t:b;vec3 n=normalize(cross(dx,dy));
 float a=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2832,o=0.;for(int i=0;i<11;i++){float k=(float(i)+.5)/11.;float w=a+float(i)*2.39996;float R=1.9*k*k+.12;vec2 q=u+vec2(cos(w),sin(w))*R/(-p.z)/th*.5;vec3 v=vp(q)-p;float m=dot(v,v);o+=max(0.,dot(v,n)-.035)*max(0.,1.-m/5.5)/(sqrt(m)+.06);}gl_FragColor=vec4(vec3(clamp(1.-o*.21,0.,1.)),1.);}`,
  { d: { value: null }, nf: { value: new T.Vector2(4, 330) }, th: { value: new T.Vector2() }, px: { value: new T.Vector2() } },
);
const mAB = sm(
  'uniform sampler2D a;uniform vec2 px;void main(){float s=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)s+=texture2D(a,u+(vec2(float(i),float(j))-1.5)*px).r;gl_FragColor=vec4(vec3(s/16.),1.);}',
  { a: { value: null }, px: { value: new T.Vector2() } },
);
const mOut = sm(
  `uniform sampler2D a,b,b2,ao;uniform float ex,k,fl,sh,nt,ak;uniform vec2 px;vec3 tm(vec2 q){vec3 s=texture2D(a,q).rgb;float o=mix(1.,texture2D(ao,q).r,ak*(1.-smoothstep(1.2,2.6,max(s.r,max(s.g,s.b)))));vec3 c=s*o+(texture2D(b,u).rgb*.6+texture2D(b2,u).rgb*.8)*k;c*=ex;
 // a film curve that keeps colours natural
 c=mat3(.842479,.0423283,.0423756,.0784336,.878469,.0784336,.0792237,.0791661,.879142)*c;c=clamp((log2(max(c,1e-6))+12.47393)/16.5,0.,1.);vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(1.16))*1.04;c=mix(vec3(l),c,1.22);return clamp(mat3(1.19688,-.0528968,-.0529716,-.0980208,1.1519,-.0980434,-.0990297,-.0989611,1.15107)*c,0.,1.);}
void main(){vec3 c=tm(u);if(sh>0.){vec3 n=tm(u+vec2(px.x,0.))+tm(u-vec2(px.x,0.))+tm(u+vec2(0.,px.y))+tm(u-vec2(0.,px.y));c=clamp(c+(c-n*.25)*sh,0.,1.);}c=mix(c,vec3(1.),fl);vec2 q=u-.5;c*=1.-dot(q,q)*.36;gl_FragColor=vec4(c,1.);}`,
  {
    a: { value: null },
    b: { value: null },
    b2: { value: null },
    ao: { value: null },
    ak: { value: 0.9 },
    ex: { value: 1 },
    k: { value: 1 },
    fl: { value: 0 },
    sh: { value: 0 },
    nt: { value: 0 },
    px: { value: new T.Vector2() },
  },
);
let rt,
  b1,
  b2,
  b3,
  b4,
  a1,
  a2,
  bloom = true,
  aoOn = true,
  W = 1,
  H = 1,
  zoom = 1;
const hdrTarget = ren.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
const FULL = Math.min(2, devicePixelRatio || 1),
  QL = [...new Set([...(touch ? [2, 1.75] : []), 1.5, 1.25, 1, 0.85, 0.7, 0.55].map(v => Math.min(v, FULL)))];
let ql = QL.length > 2 ? 1 : 0,
  shEvery = 1,
  graphicsMode = 'auto';
const qualityIndex = v =>
  Math.max(
    0,
    QL.findIndex(q => q <= v),
  );
function changeGraphics(mode, saveChoice = true) {
  graphicsMode = mode;
  const battery = mode === 'battery',
    high = mode === 'high';
  ql = qualityIndex(high ? 2 : battery ? 1 : 1.5);
  bloom = aoOn = !battery;
  shEvery = high ? 1 : battery ? 4 : 2;
  sun.castShadow = !battery;
  if (!saveChoice) return;
  try {
    localStorage.setItem('harbor-graphics', mode);
  } catch {}
  slow = cnt = good = tryAt = 0;
  targets();
}
if (touch) {
  let pref;
  try {
    pref = localStorage.getItem('harbor-graphics');
  } catch {}
  changeGraphics(['battery', 'high'].includes(pref) ? pref : 'auto', false);
}
const tgt = (w, h, o = {}) =>
  new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: hdrTarget, depthBuffer: false, ...o });
function targets() {
  [rt, b1, b2, b3, b4, a1, a2].forEach(x => {
    x?.depthTexture?.dispose();
    x?.dispose();
  });
  // Bound GPU memory on large, high-DPI phones and tablets. Keep DOM text at native resolution.
  const pixels = graphicsMode === 'battery' ? 480000 : graphicsMode === 'high' ? 2100000 : 1250000;
  const ratio = touch ? Math.min(QL[ql], Math.sqrt(pixels / (W * H))) : QL[ql];
  const output = touch ? Math.min(FULL, Math.max(1, ratio), Math.sqrt(2350000 / (W * H))) : FULL;
  if (ren.getPixelRatio() !== output) ren.setPixelRatio(output);
  const w = Math.max(1, (W * ratio) | 0),
    h = Math.max(1, (H * ratio) | 0),
    dt = new T.DepthTexture(w, h, T.UnsignedIntType);
  rt = tgt(w, h, { depthBuffer: true, samples: touch && graphicsMode !== 'high' ? (aoOn ? 2 : 0) : 4, depthTexture: dt });
  b1 = bloom ? tgt(w / 3, h / 3) : null;
  b2 = bloom ? tgt(w / 3, h / 3) : null;
  b3 = bloom ? tgt(w / 9, h / 9) : null;
  b4 = bloom ? tgt(w / 9, h / 9) : null;
  a1 = aoOn ? tgt(w / 2, h / 2, { type: T.UnsignedByteType }) : null;
  a2 = aoOn ? tgt(w / 2, h / 2, { type: T.UnsignedByteType }) : null;
  mAO.uniforms.d.value = dt;
  mAO.uniforms.px.value.set(2 / w, 2 / h);
  mAB.uniforms.px.value.set(2 / w, 2 / h);
  mOut.uniforms.px.value.set(1 / w, 1 / h);
  mOut.uniforms.sh.value = touch ? (graphicsMode === 'battery' ? 0 : 0.21) : QL[ql] < FULL - 0.05 ? 0.4 : 0.22;
}
function size() {
  // Mobile browser bars can change the visible area without resizing the layout viewport.
  // Leave native page zoom alone. The canvas and all touch layers share CSS pixel coordinates.
  const view = touch && window.visualViewport;
  const visible = view && Math.abs(view.scale - 1) < 0.01;
  const width = visible ? Math.round(view.width) : innerWidth;
  const height = visible ? Math.round(view.height) : innerHeight;
  if (!width || !height || (rt && W === width && H === height)) return;
  W = width;
  H = height;
  if (touch) {
    clearInput();
    const root = document.documentElement;
    const editing = document.activeElement?.matches('input, textarea');
    // Keep portrait forms upright when the soft keyboard shortens the viewport.
    const landscape = editing && width === innerWidth ? innerWidth > innerHeight : W > H;
    const turned = root.classList.contains('landscape') !== landscape;
    root.classList.toggle('landscape', landscape);
    root.style.setProperty('--view-w', W + 'px');
    root.style.setProperty('--view-h', H + 'px');
    if (editing) document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    else if (turned && !$('start').hidden) $('start').scrollTop = 0;
  }
  if (!touch) ren.setPixelRatio(FULL);
  ren.setSize(W, H, false);
  targets();
  cam.aspect = W / H;
  zoom = W / H < 0.8 ? 1.32 : W / H < 1.2 ? 1.14 : 1;
  cam.updateProjectionMatrix();
}
const pass = (m, o) => {
  qm.material = m;
  ren.setRenderTarget(o);
  ren.render(qs, oc);
};
function render() {
  ren.setRenderTarget(rt);
  ren.render(IN ? scI : scene, cam);
  const o = mOut.uniforms;
  if (aoOn) {
    const k = Math.tan((cam.fov * Math.PI) / 360);
    mAO.uniforms.th.value.set(k * cam.aspect, k);
    pass(mAO, a1);
    mAB.uniforms.a.value = a1.texture;
    pass(mAB, a2);
  }
  if (bloom) {
    mBright.uniforms.a.value = rt.texture;
    pass(mBright, b1);
    const bl = (s, o, x, y) => {
      mBlur.uniforms.a.value = s.texture;
      mBlur.uniforms.d.value.set(x / o.width, y / o.height);
      pass(mBlur, o);
    };
    bl(b1, b2, 1, 0);
    bl(b2, b1, 0, 1);
    bl(b1, b3, 1, 0);
    bl(b3, b4, 0, 1);
    bl(b4, b3, 1.6, 0);
    bl(b3, b4, 0, 1.6);
  }
  o.a.value = rt.texture;
  o.b.value = bloom ? b1.texture : rt.texture;
  o.b2.value = bloom ? b4.texture : rt.texture;
  o.ao.value = aoOn ? a2.texture : rt.texture;
  o.ak.value = aoOn ? 0.92 : 0;
  o.k.value = bloom ? LOOK[0].bl + (LOOK[1].bl - LOOK[0].bl) * mix : 0;
  o.nt.value = mix;
  pass(mOut, null);
}
