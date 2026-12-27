/* A little coastal town for the mobile title screen. Bake the light and combine static
   geometry once so the whole scene draws in a handful of calls, then release it on play. */
let harbor = null;
function makeHarbor() {
  const town = new T.Scene(),
    view = new T.OrthographicCamera(-1, 1, 1, -1, 1, 120);
  view.position.set(0, 18, 42);
  view.lookAt(0, 0, 0);
  const random = seed(748),
    light = V(-0.65, 1, 0.48).normalize();
  let positions = [],
    colors = [];
  const bake = (geometry, color, x, y, z, w = 1, h = 1, d = 1, yaw = 0, roll = 0) => {
    const source = geometry.index ? geometry.toNonIndexed() : geometry;
    source.scale(w, h, d).rotateZ(roll).rotateY(yaw).translate(x, y, z);
    const attr = source.attributes.position,
      rgb = new T.Color(color);
    const a = V(),
      b = V(),
      c = V();
    for (let i = 0; i < attr.count; i += 3) {
      a.fromBufferAttribute(attr, i);
      b.fromBufferAttribute(attr, i + 1);
      c.fromBufferAttribute(attr, i + 2);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      const sunlit = Math.max(0, b.sub(a).cross(c.sub(a)).normalize().dot(light));
      for (let j = 0; j < 3; j++)
        colors.push(rgb.r * (0.43 + 0.89 * sunlit), rgb.g * (0.58 + 0.66 * sunlit), rgb.b * (0.79 + 0.32 * sunlit));
    }
    source.dispose();
    if (source !== geometry) geometry.dispose();
  };
  const batch = () => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const obj = new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true }));
    positions = [];
    colors = [];
    town.add(obj);
    return obj;
  };
  const block = (color, ...args) => bake(new T.BoxGeometry(), color, ...args);
  const rock = (color, ...args) => bake(new T.DodecahedronGeometry(1), color, ...args);
  const round = (color, x, y, z, top, bottom, h, n = 12, d = 1) => bake(new T.CylinderGeometry(top, bottom, h, n), color, x, y, z, 1, 1, d);
  const navy = '#193950',
    ivory = '#fff5d5',
    red = '#ff5437',
    sand = '#ffce80',
    darkWood = '#8f4c38';
  const pine = (x, y, z, k) => {
    round('#557851', x + 0.19 * k, y + 0.025, z, 0.82 * k, 0.82 * k, 0.04, 8, 0.64);
    round(darkWood, x, y + 0.51 * k, z, 0.12 * k, 0.17 * k, k, 7);
    for (let i = 0; i < 3; i++)
      round(['#126455', '#168367', '#2eb87d'][i], x, y + (1.08 + i * 0.62) * k, z, 0.025 * k, (0.91 - i * 0.17) * k, 1.52 * k, 7);
  };
  // Sheltered bay, headlands and a ring of surf.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = sign * (6 + i * 2.7),
        z = -9 - random() * 6;
      rock('#52a5aa', x, 0, z, 2.4 + random() * 3, 2 + random() * 3.8, 3);
      rock('#378990', x + sign, 0, z + 4, 3.8, 1 + random() * 2, 3.8);
    }
  }
  round('#b4fff1', 0, -0.12, 0, 8.34, 8.34, 0.26, 19, 0.74);
  round('#50d2c0', 0, 0.02, 0, 8.08, 8.08, 0.04, 18, 0.74);
  round(sand, 0, 0.24, 0, 7.36, 7.92, 0.44, 18, 0.74);
  round('#c48058', 0, 0.65, 0, 6.85, 7.06, 0.54, 17, 0.72);
  round('#9fd654', 0, 1.03, 0, 6.81, 6.98, 0.31, 17, 0.72);
  round('#87ba43', 0.2, 1.19, 1.1, 3.64, 3.8, 0.04, 13, 0.77);
  for (let i = 0; i < 36; i++) {
    const angle = i * 2.4,
      x = Math.sin(angle) * 7.08,
      z = Math.cos(angle) * 5.13,
      r = 0.37 + random() * 0.72;
    if (Math.abs(x - 0.5) < 2.6 && z > 0) continue;
    rock(['#936c54', '#c88554', '#e8a56a', '#89776b'][i % 4], x, 0.55, z, r, r * 0.79, r * 0.86, angle);
  }
  for (const [x, z, k] of [
    [-5, -2, 1.4],
    [-3.4, -2, 1.88],
    [-1.9, -2, 1.35],
    [5.3, -1.7, 1.22],
    [3.6, -2.8, 1.55],
    [-6, 0.6, 1.16],
    [-4.5, 2.2, 0.88],
    [5.9, 0.65, 0.95],
    [4.9, 2.1, 0.72],
    [-1.1, 2.25, 0.67],
  ])
    pine(x, 1.17, z, k);
  function cottage(x, z, yaw, roof, walls) {
    const part = (col, a, b, c, w, h, d, r = 0) =>
      block(col, x + a * Math.cos(yaw) + c * Math.sin(yaw), 1.2 + b, z + c * Math.cos(yaw) - a * Math.sin(yaw), w, h, d, yaw, r);
    part(walls, 0, 0.91, 0, 2.26, 1.82, 1.95);
    part('#fff4da', 0, 1.77, 0, 1.42, 1.42, 1.94, 0.785);
    for (const dir of [-1, 1]) {
      part(roof, dir * 0.68, 2.19, 0, 1.76, 0.22, 2.45, -dir * 0.62);
      part(ivory, dir * 0.68, 2.19, 1.215, 1.76, 0.14, 0.12, -dir * 0.62);
      part(navy, dir * 0.73, 0.96, 0.99, 0.47, 0.68, 0.1);
      part('#7edce9', dir * 0.73, 0.97, 1.06, 0.31, 0.48, 0.06);
      part(ivory, dir * 0.73, 0.95, 1.1, 0.33, 0.06, 0.04);
      part(ivory, dir * 1.13, 0.97, 0, 0.06, 0.85, 0.66);
      part('#346278', dir * 1.17, 0.98, 0, 0.05, 0.67, 0.5);
    }
    part('#883d32', 0, 0.65, 1, 0.57, 1.3, 0.14);
    part('#fff4dc', 0, 0.12, 1.24, 0.84, 0.24, 0.46);
    part(navy, 0, 2, 1, 0.33, 0.39, 0.09);
    part('#d26e4b', 0.68, 2.58, -0.54, 0.34, 1, 0.42);
    part(roof, 0.68, 3.12, -0.54, 0.44, 0.17, 0.52);
  }
  cottage(-3.1, 0.38, 0.38, '#ee5030', '#ffc44c');
  cottage(3.35, 0.61, -0.41, '#276389', '#ff9758');
  // Red and cream lighthouse with a copper gallery and lantern.
  const tower = (col, y, top, bottom, h, n = 14) => round(col, 0.26, y, -0.55, top, bottom, h, n);
  tower('#806052', 1.42, 1.72, 1.92, 0.5);
  tower(ivory, 1.72, 1.74, 1.72, 0.24);
  for (let i = 0; i < 5; i++) tower(i % 2 ? red : ivory, 2.28 + i * 0.93, 1.34 - (i + 1) * 0.112, 1.34 - i * 0.112, 0.94);
  for (let i = 0; i < 3; i++) {
    const z = 0.76 - i * 0.225;
    block(navy, 0.23, 2.38 + 1.86 * i, z, i ? 0.27 : 0.62, i ? 0.48 : 1.28, 0.18);
    block(i ? '#97e6ff' : '#bc643d', 0.23, 2.36 + 1.86 * i, z + 0.105, i ? 0.14 : 0.45, i ? 0.32 : 1.09, 0.06);
  }
  tower(navy, 6.53, 1.23, 0.86, 0.27);
  tower('#ffaa33', 6.73, 1.28, 1.28, 0.15);
  tower(navy, 6.85, 1.27, 1.28, 0.13);
  tower('#ffdf56', 7.4, 0.74, 0.74, 1.08);
  tower('#ffffcf', 7.38, 0.75, 0.75, 0.54);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    for (const r of [0.76, 1.16])
      round(navy, 0.26 + r * Math.sin(a), r < 1 ? 7.4 : 7.13, -0.55 + r * Math.cos(a), 0.045, 0.045, r < 1 ? 1.18 : 0.57, 5);
    block(navy, 0.26 + 1.125 * Math.sin(a + 0.314), 7.4, -0.55 + 1.125 * Math.cos(a + 0.314), 0.77, 0.075, 0.08, a + 0.314);
  }
  tower(navy, 8, 0.97, 0.97, 0.17);
  tower(red, 8.39, 0.14, 1.08, 0.68);
  tower(navy, 8.93, 0.035, 0.07, 0.63, 7);
  block('#ffc637', 0.69, 9.12, -0.56, 0.86, 0.37, 0.09);
  for (let i = 0; i < 5; i++) block('#ffdea0', 0.26, 1.29 + 0.12 * i, 2.62 - 0.37 * i, 1.15, 0.18, 0.44);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) block(ivory, sign * (1.9 + i * 0.65), 1.62, 3.35 - i * 0.2, 0.12, 0.87, 0.14);
    block(ivory, sign * 2.58, 1.76, 3.13, 1.67, 0.11, 0.11, sign * 0.28);
  }
  // Timber jetty, bollards and mooring buoys.
  for (let i = 0; i < 12; i++) block(i % 2 ? '#b46c37' : '#ce8449', 0.32, 0.66, 4 + i * 0.38, 1.64, 0.18, 0.34);
  for (let i = 0; i < 4; i++)
    for (const x of [-0.47, 1.12]) {
      round(darkWood, x, 0.49, 4.24 + i * 1.33, 0.11, 0.13, 1.14, 8);
      round(ivory, x, 0.91, 4.24 + i * 1.33, 0.13, 0.13, 0.09, 8);
    }
  for (const [x, z] of [
    [-6.1, 6.7],
    [5.68, 5.25],
    [-2, 8.6],
  ]) {
    round('#95fcef', x, 0.04, z, 0.59, 0.59, 0.06, 9, 0.72);
    round(red, x, 0.24, z, 0.19, 0.28, 0.41, 8);
    round(ivory, x, 0.42, z, 0.17, 0.22, 0.21, 8);
    round(red, x, 0.62, z, 0.06, 0.14, 0.23, 8);
  }
  batch();
  // One moving boat and its wake.
  round('#95f1e4', 0, 0.03, 0, 1.68, 1.7, 0.05, 12, 0.46);
  round(navy, 0, 0.31, 0, 1.36, 0.98, 0.46, 10, 0.5);
  round(ivory, 0, 0.59, 0, 1.43, 1.34, 0.2, 10, 0.49);
  round('#ad6233', 0, 0.7, 0, 1.2, 1.2, 0.04, 10, 0.42);
  round(navy, 0, 1.94, 0, 0.05, 0.07, 2.69, 6);
  for (let i = 0; i < 14; i++) {
    const w = 1.05 - i * 0.074;
    block(ivory, -w / 2 - 0.06, 1 + i * 0.15, 0, w, 0.156, 0.095);
    if (i < 11) block(i < 3 ? red : '#ffc335', w / 2 + 0.065, 1 + i * 0.15, 0.03, w, 0.156, 0.1);
  }
  const boat = batch();
  boat.position.set(3.42, 0.03, 7.52);
  boat.rotation.y = -0.28;
  // Screen-space horizon with wave glints. It fills only the menu viewport.
  const sky = new T.ShaderMaterial({
    depthWrite: false,
    vertexShader: VS,
    uniforms: { time: { value: 0 }, horizon: { value: 0.56 }, aspect: { value: 1 } },
    fragmentShader: `
      varying vec2 u; uniform float time,horizon,aspect;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(16.82,41.25)))*3141.53);}
      float cloud(vec2 p) {
        float a=length(p)-.049;
        a=min(a,length(p-vec2(.047,-.013))-.035);
        a=min(a,length(p+vec2(.055,.016))-.03);
        return (1.-smoothstep(-.002,.002,a))*smoothstep(-.023,-.019,p.y);
      }
      float gull(vec2 p) {
        float x=abs(p.x);
        return (1.-smoothstep(.001,.003,abs(p.y-.011*sin(94.*x))))*(1.-smoothstep(.021,.027,x));
      }
      void main(){
        float h=u.y-horizon;
        vec3 c=mix(vec3(1.,.79,.44),vec3(.11,.65,.93),smoothstep(0.,.35,h));
        if(h>0.){
          vec2 pos=vec2(u.x*aspect,h);
          float drift=sin(.12*time)*.054;
          float cloud1=cloud((pos-vec2(.15*aspect+drift,.164))*.86);
          float cloud2=cloud((pos-vec2(.87*aspect+drift,.21))*1.13);
          c=mix(c,vec3(1.,.98,.86),.84*max(cloud1,cloud2));
          vec2 g=pos-vec2(aspect*.63+.03*cos(.21*time),.195+.013*sin(.6*time));
          c=mix(c,vec3(.11,.29,.45),max(gull(g),gull(1.48*(g-vec2(.058,.034)))));
        }
        if(h<0.){
          vec2 uv=vec2(u.x*17.,u.y*97.);
          uv.x+=sin(time+uv.y)*.17;
          float d=rnd(floor(uv)),k=smoothstep(.04,.36,-h);
          c=mix(vec3(.09,.74,.81),vec3(.0,.32,.50),k)+d*.018;
          c+=smoothstep(.88,.96,d)*step(.72,fract(uv.y))*vec3(.38,.47,.44);
        }
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const horizon = new T.Mesh(q2, sky);
  horizon.frustumCulled = false;
  horizon.renderOrder = -5;
  town.add(horizon);
  return {
    show(time) {
      const area = $('harborHero').getBoundingClientRect();
      if (area.height < 1 || area.width < 1) return;
      const ratio = area.width / area.height;
      const h = Math.max(18, 18.3 / ratio);
      view.left = (-h * ratio) / 2;
      view.right = -view.left;
      view.top = 8.7 + (h - 12) * 0.81;
      view.bottom = view.top - h;
      view.updateProjectionMatrix();
      sky.uniforms.horizon.value = (5.4 - view.bottom) / h;
      sky.uniforms.aspect.value = ratio;
      sky.uniforms.time.value = time;
      boat.rotation.z = Math.sin(time * 1.38) * 0.061;
      boat.position.y = 0.056 + Math.sin(time * 1.8) * 0.04;
      boat.position.x = 3.45 + Math.sin(time * 0.49) * 0.53;
      ren.setRenderTarget(null);
      ren.setViewport(area.left, H - area.bottom, area.width, area.height);
      ren.render(town, view);
      ren.setViewport(0, 0, W, H);
    },
    dispose() {
      for (const obj of town.children) {
        if (obj.geometry !== q2) obj.geometry.dispose();
        obj.material.dispose();
      }
    },
  };
}
