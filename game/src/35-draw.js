/* ================= Draw ================= */
const S1 = V(1, 1, 1),
  SF1 = V(1, 1, 1),
  SL = V(),
  look = V(0, 0, 8),
  pj = V();
let crowdN = 0,
  mix = 0,
  camD = 60,
  signMix = -1,
  ltT = 0,
  lmKey = '';
const LTS = [];
const ln2 = (k, i) => LOOK[0][k][i] + (LOOK[1][k][i] - LOOK[0][k][i]) * mix;
const seatOf = r => ({ kart: [-0.42, -0.28, 1], hover: [0.02, -0.3, 1], truck: [0.35, 1.35, 1, 1], ship: [0.12, 0, 0] })[r];
const FOLK = touch ? 40 : 64,
  folkP = (() => {
    const mk = b => b.mesh('free').geometry,
      W1 = '#ffffff';
    return [
      mk(torso(new Batch(), W1, { b: '#3a3f47' })),
      mk(
        new Batch()
          .of('skin')
          .limb([0, 1.66, 0], [0, 1.82, 0.01], 0.062, 0.056, W1, 10)
          .add(new T.SphereGeometry(0.17, 18, 14).scale(0.86, 1.12, 0.96), 0, 2, 0.01, W1)
          .ball(0, 1.97, 0.185, 0.026, W1, 0, 0),
      ),
      mk(
        new Batch()
          .of('cloth')
          .add(new T.SphereGeometry(0.185, 18, 9, 0, 7, 0, 1.45).scale(0.9, 1.1, 1), 0, 2.01, -0.015, W1)
          .add(new T.SphereGeometry(0.178, 16, 8, 0, 7, 1.1, 0.9).scale(0.94, 1.05, 0.75), 0, 2.01, -0.045, W1),
      ),
      mk(
        new Batch()
          .of('cloth')
          .limb([0, 0, 0], [0, -0.46, 0.01], 0.105, 0.075, W1, 8)
          .limb([0, -0.46, 0.01], [0, -0.88, 0], 0.074, 0.052, W1, 8)
          .of('smooth')
          .rb(0, -0.96, 0.055, 0.13, 0.13, 0.3, 0.05, '#2a2420'),
      ),
      mk(
        new Batch()
          .of('cloth')
          .limb([0, 0, 0], [0, -0.29, 0], 0.07, 0.054, W1, 8)
          .limb([0, -0.29, 0], [0, -0.5, 0.06], 0.054, 0.042, W1, 8)
          .of('skin')
          .ball(0, -0.57, 0.08, 0.055, '#c98f6b', 0, 0),
      ),
    ].map((g, i) => {
      const m = new T.InstancedMesh(g, folkM, FOLK * (i > 2 ? 2 : 1));
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    });
  })();
const folk = Array.from({ length: FOLK }, (_, i) => {
  [
    ['#7a3b34', '#4d6272', '#b8a27a', '#5b4a63', '#56683f', '#9a5a62', '#c9c5b8', '#3f6361', '#2f3a4a', '#8a6a3e'][i % 10],
    ['#d9a884', '#7d5238', '#b98260', '#e6bd9c'][i % 4],
    ['#2b1b14', '#a3804a', '#5a4a42', '#16181c', '#7a3a22', '#9a958c'][i % 6],
  ].forEach((c, k) => {
    folkP[k].setColorAt(i, col.set(c));
    if (!k) for (const q of [0, 1]) folkP[4].setColorAt(i * 2 + q, col);
  });
  for (const q of [0, 1]) folkP[3].setColorAt(i * 2 + q, col.set(['#2f3a4a', '#3a352e', '#54595c', '#6b5c48', '#22272c'][i % 5]));
  return { p: V(rand(-6, 6), 0, rand(4, 8)), a: rand(0, 6), t: null, w: 0, sp: rand(1.25, 1.9), h: rand(0.93, 1.05) };
});
const scafM = std({ color: 0x8a8f91, metalness: 0.6, roughness: 0.5 }),
  SCAF = Array.from({ length: 8 }, () => {
    const g = new T.Group();
    for (const x of [-3, 3])
      for (const z of [-3, 3]) {
        const m = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 1, 8).translate(0, 0.5, 0), scafM);
        m.position.set(x, 0, z);
        g.add(m);
      }
    for (let k = 0; k < 3; k++)
      for (const [x, z, w, d] of [
        [0, -3, 6, 0.12],
        [0, 3, 6, 0.12],
        [-3, 0, 0.12, 6],
        [3, 0, 0.12, 6],
      ]) {
        const m = new T.Mesh(new T.BoxGeometry(w, 0.12, d), scafM);
        m.position.set(x, (k + 1) / 3, z);
        m.scale.y = 0.12;
        g.add(m);
      }
    g.visible = false;
    scene.add(g);
    return g;
  });
function draw(dt) {
  mix += (night - mix) * Math.min(1, dt * 2.5);
  U.uN.value = mix;
  const a = LOOK[0],
    b = LOOK[1],
    lc = (h, k) => h.set(a[k]).lerp(col.set(b[k]), mix),
    ln = k => a[k] + (b[k] - a[k]) * mix,
    dusk = Math.max(0, 1 - Math.abs(mix - 0.45) * 2.6) * 0.75;
  lc(sun.color, 'sun');
  sun.color.lerp(col.set('#ff9a5a'), dusk);
  lc(scene.fog.color, 'fog');
  scene.fog.color.lerp(col.set('#c99a80'), dusk * 0.45);
  lc(U.uE.value, 'sky')
    .lerp(col.set('#d8b09c'), dusk * 0.5)
    .multiplyScalar(ln('hi'));
  envI.v = U.uE.value.r * 0.3 + U.uE.value.g * 0.6 + U.uE.value.b * 0.1;
  sun.intensity = ln('si');
  mOut.uniforms.ex.value = ln('ex');
  clockM.emissiveIntensity = 0.8 * mix;
  U.uSc.value.copy(sun.color).multiplyScalar(sun.intensity);
  sea.material.uniforms.fc.value.copy(scene.fog.color);
  sea.material.uniforms.t.value = t;
  sea.material.uniforms.m.value = mix;
  if (signMs.length && Math.abs(mix - signMix) > 0.02) {
    signMix = mix;
    for (let i = signMs.length - 1; i >= 0; i--) {
      const m = signMs[i].deref();
      if (m) m.emissiveIntensity = 0.06 + mix * 0.8;
      else signMs.splice(i, 1);
    }
  }
  if (IN) {
    drawIn(dt);
    return;
  }
  if (play) {
    A.copy(P.p).addScaledVector(P.v, G.ride ? 0.3 : 0.12);
    look.lerp(A, 1 - Math.exp(-dt * (G.ride ? 4.5 : 5.5)));
    camD += ((place1 ? 68 : G.ride === 'ship' ? 86 : G.ride ? 68 : 54) * zoomU - camD) * Math.min(1, dt * 2.5);
  } else {
    const q = t * 0.05;
    look.set(Math.sin(q) * 30, 0, Math.cos(q) * 24 - 6);
    camD = 92;
  }
  $('hud').hidden = dressing || !play;
  const sideLook = touch ? W > H : W > 900;
  if (dressing) {
    pet.visible = false;
    look.copy(P.p);
    camD += ((sideLook ? 6.6 : 8) - camD) * Math.min(1, dt * 7);
    P.dir = Math.PI * 0.25 + Math.sin(t * 0.7) * 0.7;
  }
  cam.position.copy(look).addScaledVector(CD, camD * (dressing ? 1 : zoom));
  if (shake > 0) {
    shake -= dt;
    if (!calm) {
      cam.position.x += Math.sin(t * 91) * shake * 0.7;
      cam.position.y += Math.cos(t * 77) * shake * 0.7;
    }
  }
  cam.lookAt(look.x, look.y + 1, look.z);
  if (dressing) sideLook ? cam.setViewOffset(W, H, W * 0.2, 0, W, H) : cam.setViewOffset(W, H, 0, H * 0.25, W, H);
  else if (!play && W > 900) cam.setViewOffset(W, H, -W * 0.17, 0, W, H);
  else cam.clearViewOffset();
  cam.updateMatrixWorld();
  const arc = (((phase() + (window.__ph || 0)) % 1) / 0.95) * 1.6 - 0.8;
  {
    const g = (72 / sun.shadow.mapSize.x) * 8;
    SL.set(Math.round(look.x / g) * g, look.y, Math.round(look.z / g) * g);
  }
  sun.target.position.copy(SL);
  sun.position.set(SL.x + (mix > 0.5 ? -20 : -34 * Math.sin(arc) - 4), SL.y + (mix > 0.5 ? 50 : 34 + 20 * Math.cos(arc)), SL.z + 24);
  gather(dressing ? 16 : Math.min(120, camD * zoom * (W / H > 1 ? 0.72 : 0.62) + (touch ? 6 : 12)));
  U.uSd.value.copy(sun.position).sub(sun.target.position).normalize();
  /* the street lamps and lit doors closest to the camera give real light */
  if ((ltT -= dt) <= 0) {
    ltT = 0.35;
    LTS.length = 0;
    const add = (x, y, z, l) => {
      const d = Math.hypot(x - look.x, z - look.z);
      if (d < 78) LTS.push([d - l[3] * 1.2, x, y, z, l]);
    };
    if (mix > 0.02) {
      for (const l of LT0) add(l[0], l[1], l[2], l);
      for (const b of cur)
        if (b.g?.[0] && !(b.t > 0) && !(b.off > 0)) for (const l of b.g[0].userData.L || []) add(b.x + l[0], b.y + l[1], b.z + l[2], l);
      LTS.sort((p, q) => p[0] - q[0]);
    }
    const ox = Math.round((look.x - 80) / 8) * 8,
      oz = Math.round((look.z - 80) / 8) * 8,
      key = ox + ',' + oz + ',' + LTS.length + ',' + (LTS[0]?.[0] | 0);
    if (key !== lmKey) {
      lmKey = key;
      U.uLo.value.set(ox, oz, 1 / 160);
      const c = LMX;
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.fillStyle = '#000';
      c.fillRect(0, 0, 256, 256);
      c.globalCompositeOperation = 'lighter';
      for (const [, x, , z, l] of LTS) {
        const X = (x - ox) * 1.6,
          Z = (z - oz) * 1.6,
          R1 = l[3] * 1.6,
          g = c.createRadialGradient(X, Z, 0, X, Z, R1),
          h = '#' + col.set(l[4]).getHexString();
        for (const [p, a] of [
          [0, 'ff'],
          [0.12, 'e6'],
          [0.3, 'a8'],
          [0.5, '69'],
          [0.7, '36'],
          [0.86, '14'],
          [1, '00'],
        ])
          g.addColorStop(p, h + a);
        c.globalAlpha = Math.min(1, Math.sqrt(l[5] / 2.6));
        c.fillStyle = g;
        c.fillRect(X - R1, Z - R1, R1 * 2, R1 * 2);
      }
      lmT.needsUpdate = true;
    }
  }
  const mvg = Math.hypot(P.v.x, P.v.z);
  hero.visible = play && G.ride !== 'truck';
  for (const id in veh) {
    const m = veh[id];
    m.visible = play && G.ride === id;
    if (m.visible) {
      m.position.set(P.p.x, P.p.y + (id === 'hover' ? 0.25 + Math.sin(t * 4) * 0.1 : id === 'ship' ? Math.sin(t * 1.5) * 0.3 : 0), P.p.z);
      m.rotation.set(id === 'hover' ? -Math.min(0.12, mvg * 0.005) : 0, P.dir, -(P.lean || 0) * 0.28, 'YXZ');
    }
  }
  const seat = seatOf(G.ride);
  hero.position.set(
    P.p.x,
    P.p.y + (seat ? seat[0] + (G.ride === 'hover' ? 0.25 : 0) : Math.abs(Math.cos(P.ph * 1.5)) * Math.min(0.07, mvg * 0.01)),
    P.p.z,
  );
  if (seat) {
    hero.position.x += Math.sin(P.dir) * seat[1];
    hero.position.z += Math.cos(P.dir) * seat[1];
  }
  hero.rotation.set(P.dash > 0 ? 0.5 : P.swing > 0 ? Math.sin(P.swing * 22) * 0.12 : 0, P.dir, P.stun > 0 ? Math.sin(t * 40) * 0.3 : 0);
  if (P.inv > 0 && P.inv < 1.2 && P.dash <= 0 && P.stun <= 0 && !calm) hero.visible = play && G.ride !== 'truck' && Math.sin(t * 40) > -0.3;
  pose(hero, P.ph * 1.5, Math.min(1, mvg * 0.13), seat && seat[2]);
  if (SIT) {
    hero.position.set(SIT[0], height(SIT[0], SIT[1]) - 0.44, SIT[1]);
    hero.rotation.set(0, SIT[2], 0);
    pose(hero, 0, 0, 1);
    hero.arms.forEach(a => {
      a.rotation.x = -0.5;
      a.elbow.rotation.x = -0.7;
    });
  }
  if (P.swing > 0 && hero.arms) hero.arms[1].rotation.x = -1.6 + Math.sin(P.swing * 22) * 0.9;
  if (hero.scarf) hero.scarf.rotation.x = 0.5 - Math.min(0.6, mvg * 0.05) + Math.sin(t * 12) * 0.12;
  const crowd = (crowdN = play && cur.length ? Math.min(mix > 0.6 ? FOLK >> 1 : FOLK, 2 + Math.floor((home() ? city : vc).pop / 2.2)) : 0);
  for (let i = 0; i < crowd; i++) {
    const f = folk[i];
    f.w -= dt;
    if (!f.t || f.w < 0 || Math.hypot(f.t.x - f.p.x, f.t.z - f.p.z) < 0.6) {
      const q = cur[(Math.random() * cur.length) | 0];
      f.t =
        q && Math.random() < 0.8
          ? V(q.x + (Math.random() < 0.5 ? -3.5 : 3.5), 0, q.z + (Math.random() < 0.5 ? -3.5 : 3.5))
          : V(rand(-6, 6), 0, rand(-6, 6));
      f.w = rand(8, 18);
    }
    const dx = f.t.x - f.p.x,
      dz = f.t.z - f.p.z,
      l = Math.hypot(dx, dz) || 1,
      v = dt * f.sp;
    let x = f.p.x + (dx / l) * v,
      z = f.p.z + (dz / l) * v;
    const h = boxHit(x, z, 0.35);
    if (h) {
      if (Math.abs(x - h[0]) > Math.abs(z - h[1])) {
        x = f.p.x;
        z += Math.sign(z - h[1] || 1) * v;
      } else {
        z = f.p.z;
        x += Math.sign(x - h[0] || 1) * v;
      }
    }
    const mx = x - f.p.x,
      mz = z - f.p.z;
    f.p.x = x;
    f.p.z = z;
    const w = Math.atan2(mx, mz);
    f.a += (((w - f.a + 9.4248 * 3) % 6.2832) - 3.1416) * Math.min(1, dt * 7);
    const ph1 = t * f.sp * 3.1 + i,
      y = Math.max(0, height(x, z)) + Math.abs(Math.cos(ph1)) * 0.03,
      h1 = f.h;
    SF1.set(h1, h1, h1);
    Q.setFromEuler(E.set(0, f.a, 0, 'XYZ'));
    M.compose(A.set(x, y, z), Q, SF1);
    for (let k = 0; k < 3; k++) folkP[k].setMatrixAt(i, M);
    const sa = Math.sin(f.a),
      ca = Math.cos(f.a);
    for (let q = 0; q < 2; q++) {
      const w = ph1 + q * Math.PI,
        o = (q ? 1 : -1) * h1;
      Q.setFromEuler(E.set(-Math.sin(w) * 0.5, f.a, 0, 'YXZ'));
      M.compose(A.set(x + ca * o * 0.082, y + HIP * h1, z - sa * o * 0.082), Q, SF1);
      folkP[3].setMatrixAt(i * 2 + q, M);
      Q.setFromEuler(E.set(Math.sin(w) * 0.42, f.a, o * 0.1, 'YXZ'));
      M.compose(A.set(x + ca * o * 0.2, y + SHO * h1, z - sa * o * 0.2), Q, SF1);
      folkP[4].setMatrixAt(i * 2 + q, M);
    }
  }
  E.order = 'XYZ';
  folkP.forEach((m, k) => {
    m.count = crowd * (k > 2 ? 2 : 1);
    m.instanceMatrix.needsUpdate = true;
  });
  let n = 0;
  const co = (x, y, z, r) => {
    if (n >= 260) return;
    M.compose(A.set(x, y, z), Q.setFromEuler(E.set(0, r, 0)), S1);
    coinI.setMatrixAt(n++, M);
  };
  for (const c of coins) co(c.p.x, c.p.y, c.p.z, t * 3 + c.p.z);
  if (home())
    for (const b of G.b) {
      const q = Math.min(6, Math.ceil((b.st - 0.9) / 5));
      for (let k = 0; k < q; k++) co(b.x - 1.4 + k * 0.56, b.y + 1.1 + Math.sin(t * 3 + k * 0.6) * 0.14, b.z + 3.9, t * 2.5 + k * 0.4);
    }
  coinI.count = n;
  coinI.instanceMatrix.needsUpdate = true;
  // building sites grow with the clock
  let sc = 0;
  for (const b of cur) {
    if (!b.g?.[0]) continue;
    if (b.t > 0) {
      const k = 1 - b.t / b.t0;
      b.g[0].scale.y = (b.lv > 1 ? 0.55 + 0.45 * k : 0.06 + 0.94 * k) * (b.sy || 1);
      if (sc < 8) {
        const s = SCAF[sc++];
        s.visible = true;
        s.position.set(b.x, b.y, b.z);
        s.scale.set(1, Math.max(2.2, k * 7 + 1.5), 1);
      }
      if (Math.random() < dt * 3 && home()) burst(V(b.x + rand(-2, 2), b.y + 1, b.z + rand(-2, 2)), 1, ['#d8b984'], 2.5);
    }
  }
  for (; sc < 8; sc++) SCAF[sc].visible = false;
  for (let i = 0; i < FX; i++) {
    const f = fx[i];
    if (f && f.l > 0) {
      f.l -= dt;
      f.v.y -= 20 * dt;
      f.p.addScaledVector(f.v, dt);
      f.r += dt * 8;
      const s = Math.min(1, f.l * 2.5);
      M.compose(f.p, Q.setFromEuler(E.set(f.r, f.r * 0.7, 0)), A.set(s, s, s));
    } else M.makeScale(0, 0, 0);
    fxI.setMatrixAt(i, M);
  }
  fxI.instanceMatrix.needsUpdate = true;
  if (has('launch') && play && !dressing) {
    pet.visible = !G.ride;
    pet.position.lerp(
      A.set(P.p.x - Math.sin(P.dir) * 2.2, P.p.y + 0.5 + Math.abs(Math.sin(t * 4)) * 0.35, P.p.z - Math.cos(P.dir) * 2.2),
      Math.min(1, dt * 5),
    );
    pet.rotation.y = Math.atan2(P.p.x - pet.position.x, P.p.z - pet.position.z);
  }
  for (const [r, s, k] of spin) {
    r.rotation.z += dt * s;
    if (!k) r.position.y = 8 + Math.sin(t * 0.8 + r.id) * 3;
  }
  for (let i = grow.length - 1; i >= 0; i--) {
    const x = grow[i];
    if (!x.parent || x.userData.grow === undefined) {
      grow.splice(i, 1);
      continue;
    }
    const k = (x.userData.grow = Math.min(1, x.userData.grow + dt * 1.8)),
      q = 1 + Math.sin(k * Math.PI * 3) * 0.2 * (1 - k);
    x.scale.y = q * (x.userData.sy ??= x.scale.y);
    if (k >= 1) grow.splice(i, 1);
  }
  {
    const a1 = (wSlot() * Math.PI) / 30,
      a2 = phase() * Math.PI * 2;
    for (const [h] of hands) {
      h[0].rotation.z = -a1;
      h[1].rotation.z = -a2;
    }
  }
  if (rocket) {
    const L = cur.find(b => b.id === 'launch'),
      k = Math.max(0, launchT - 69);
    rocket.position.y = 0.2 + Math.pow(k, 3) * 0.4;
    if (L && k > 0 && k < 5 && Math.random() < 0.7) burst(V(L.x, rocket.position.y + L.y, L.z), 2, [YE, PK, '#fff'], 4);
  }
  if (chart) {
    if (!chart.b)
      chart.b = pool.c.map((_, i) => {
        const m = new T.Mesh(new T.BoxGeometry(0.3, 1, 0.3), new T.MeshBasicMaterial());
        m.position.x = (i - 6) * 0.42;
        chart.add(m);
        return m;
      });
    pool.c.forEach((c, i) => {
      const m = chart.b[i];
      if (!m) return;
      const l = i === pool.c.length - 1,
        cl = l ? price() : c.c,
        o = l ? pool.o : c.o;
      m.scale.y = Math.max(0.1, Math.abs(cl - o) * 6);
      m.position.y = 1 + Math.min(3, (o + cl) / 2) * 2.2;
      m.material.color.setRGB(...(cl >= o ? [0.4, 2.2, 0.2] : [2.2, 0.35, 0.9]));
    });
  }
  {
    const k = (t * 0.12) % 1,
      a2 = k * 6.283;
    whale.position.set(F.LAKE[0] + Math.cos(a2) * 11, -2.2 + Math.max(0, Math.sin(k * 18.85)) * 4.4, F.LAKE[1] + Math.sin(a2) * 9);
    whale.rotation.set(0, -a2 - Math.PI / 2, Math.cos(k * 18.85) * 0.5);
  }
  drawNet(dt);
  drawPlace();
  drawPeers(dt);
  drawRace();
  if (!play || dressing) {
    mark.visible = arrow.visible = false;
    return;
  }
  hud(dt);
}
