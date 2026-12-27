/* ================= Rules ================= */
const keys = {},
  mv = { x: 0, y: 0 };
let wipe = 1,
  shake = 0,
  stop = 0,
  wait = 0,
  ch = 0,
  hitT = 0,
  saveT = 0,
  boost = 0,
  zoomU = 1,
  launchT = 0,
  night = 0,
  sT = 0,
  far = 0,
  safe = V(0, 0, 9),
  stand = '';
const trail = [],
  hot1 = new Set();
const say = (a, b = '', s = 3.4) => {
  const m = $('msg');
  m.replaceChildren();
  if (a) {
    const x = document.createElement('b');
    x.textContent = a;
    m.append(x);
  }
  m.append(b);
  m.className = 'on';
  wait = s;
};
const pack = () => ({
    ...G,
    poh: { ...G.poh, h: w2h(ph) },
    x: P.p.x,
    z: P.p.z,
    b: G.b.map(b => ({
      id: b.id,
      i: b.i,
      j: b.j,
      lv: b.lv,
      t: +b.t.toFixed(1),
      st: +b.st.toFixed(1),
      ...(b.co ? { co: b.co } : {}),
      ...(b.pr ? { pr: b.pr } : {}),
      ...(b.bo > 0 ? { bo: +b.bo.toFixed(1) } : {}),
    })),
    at: HERE.k,
  }),
  save = () => {
    if (wiped) return false;
    if (window.__server) return cloudSave();
    G.t = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify(pack()));
      saveMessage('Saved in this browser');
      return true;
    } catch {
      saveMessage('Browser storage is full or disabled.');
      say('Could not save offline', 'Allow browser storage and try again.', 5);
      return false;
    }
  };
const note = entry,
  chainOk = () => {
    const [L, h] = lastOf(6);
    return !L.length || !h || replay(L, h).ok;
  };
const onBridge = (x, z) => brOpen() && Math.abs(z) < 2.1 && x > 36.5 && x < 55.5,
  ground = (x, z) => (onBridge(x, z) ? Math.max(0.35, height(x, z)) : height(x, z));
const hover = () => !!RIDE[G.ride]?.water,
  fly = () => G.ride === 'ship';
function canGo(x, z, px, pz) {
  const e = Math.pow(x ** 6 + z ** 6, 1 / 6);
  if (e > 163) return false;
  if (fly()) return true;
  if (onBridge(x, z)) return true;
  const h = height(x, z);
  if (h < -0.75) return hover();
  const d = Math.hypot(x - px, z - pz) || 0.01,
    s = (h - Math.max(-0.75, height(px, pz))) / d;
  return s < 1.5 && h < 11;
}
const inside = (x, z) => height(x, z) > -0.75 || onBridge(x, z);
const SOFT = new Set(['road', 'park', 'trees', 'garden', 'lamp', 'flag', 'farm', 'solar']);
function boxHit(x, z, r) {
  const i = Math.round(x / TS),
    j = Math.round(z / TS);
  for (let a = -1; a < 2; a++)
    for (let b = -1; b < 2; b++) {
      const q = at(i + a, j + b);
      if (!q || SOFT.has(q.id)) continue;
      if (Math.abs(x - q.x) < 2.35 + r && Math.abs(z - q.z) < 2.35 + r) return [q.x, q.z, 2.35];
    }
  for (const o of old) if (Math.abs(x - o.x) < 2.5 + r && Math.abs(z - o.z) < 2.5 + r) return [o.x, o.z, 2.5];
  for (const p of POI) if (p.k !== 'whale' && Math.abs(x - p.x) < 2.8 + r && Math.abs(z - p.z) < 2.8 + r) return [p.x, p.z, 2.8];
  const c = HERE.k ? 2.3 : 5;
  if (Math.abs(x) < c + r && Math.abs(z) < c + r) return [0, 0, c];
  return null;
}
const gain1 = (k, n) => {
  G.res[k] += n;
  xp(k === 'solc' ? 0.12 * n : n);
  if (k === 'wood' || k === 'stone') tick(k, n);
  if (k === 'solc') {
    G.total += n;
    sfx.coin(ch++);
  } else tone({ wood: 240, stone: 180, crystal: 880, chips: 640 }[k], 0.09, 'triangle', 0.1);
  bump(k);
};
function dash() {
  if (!play || paused || P.cd > 0 || P.stun > 0 || IN) return;
  SIT = null;
  if (G.ride) {
    boost = 0.55;
    P.cd = 1.3;
  } else {
    P.dash = 0.2;
    P.cd = 0.65;
    P.inv = Math.max(P.inv, 0.3);
  }
  sfx.dash();
  burst(P.p.clone().add(V(0, 0.4, 0)), 6, ['#fff', GR], 3);
}
function ride() {
  if (!play || paused || RC.on) return;
  if (IN) return say('Not in here.', 'Go outside first.', 2);
  SIT = null;
  const o = ['', ...Object.keys(RIDE).filter(k => G.tools[k])];
  if (o.length < 2) return say('No vehicle yet.', 'Craft a kart in the workshop.');
  if (!inside(P.p.x, P.p.z) || (fly() && height(P.p.x, P.p.z) > 8)) return say('Not here.', 'Move to flat land first.', 2);
  G.ride = o[(o.indexOf(G.ride) + 1) % o.length];
  burst(P.p.clone().add(V(0, 1, 0)), 14, ['#fff', YE], 5);
  tone(G.ride ? 330 : 220, 0.2, 'sawtooth', 0.05, 0, G.ride ? 660 : 110);
  say(G.ride ? CRAFT[G.ride].n : 'On foot', '', 1.2);
}
function craft(id) {
  const c = CRAFT[id];
  if (G.tools[id] || lack(c.c)) return;
  pay(c.c);
  G.tools[id] = 1;
  xp(25);
  sfx.build();
  entry('craft ' + id);
  say(`${c.n} ready`, RIDE[id] ? `${c.d} Press R to ride.` : c.d, 4.5);
  if (RIDE[id]) G.ride = id;
  shutAll();
}
