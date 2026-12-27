/* ================= Other players =================
   Everyone writes only their own page of the book: city, gifts, votes and signatures live in
   players/<my id>. Totals are added up by each reader, so nobody can overwrite anybody else. */
const N = {
    db: null,
    room: null,
    uid: null,
    lobby: [],
    peers: [],
    rm: null,
    all: new Map(),
    ready: false,
    write: true,
    hid: new Set(),
    own: false,
    state: 'alone',
  },
  AV = new Map();
const str = (v, n) =>
    typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').slice(0, n) : '',
  num = (v, a, b) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : a),
  hexs = v => (/^[0-9a-f]{16,64}$/.test(v) ? v : '');
const isO = v => !!v && typeof v === 'object' && !Array.isArray(v);
const noLinks = s =>
  s.replace(/(https?:\/\/|www\.)\S+|\b\S+\.(com|io|net|org|xyz|app|gg|fun|me|co|ru|sol|link|site)\b\S*/gi, '[link removed]');
const four = o => ({
  wood: num(o?.wood, 0, 1e7),
  stone: num(o?.stone, 0, 1e7),
  crystal: num(o?.crystal, 0, 1e7),
  chips: num(o?.chips, 0, 1e7),
  solc: num(o?.solc, 0, 1e7),
});
function clean(id, d) {
  const o = {
    id,
    n: noLinks(str(d.n, 16)) || 'Player',
    k: Math.round(num(d.k, 1, 1e5)),
    born: num(d.born, 0, 9e15),
    l: fixLook(d.l),
    b: [],
    m: Array.isArray(d.m) && d.m.length === 64 ? d.m.map(v => num(v, 0, 5) | 0) : null,
    pop: num(d.pop, 0, 5000) | 0,
    hold: num(d.hold, 0, SUPPLY),
    give: four(d.give),
    gift: {},
    signs: {},
    crew: null,
    in: str(d.in, 80),
    post: null,
    len: num(d.len, 0, 1e6) | 0,
    head: hexs(d.head),
    hs: Array.isArray(d.hs) ? d.hs.slice(-40).map(hexs) : [],
    lv: num(d.lv, 1, 999) | 0,
    bridge: !!d.bridge,
    tk: null,
    tt: {},
    wa: window.__server && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(d.wa) ? d.wa : null,
    sl:
      window.__server && d.sl && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(d.sl.sig)
        ? { sig: d.sl.sig, slot: num(d.sl.slot, 0, 1e13), len: num(d.sl.len, 0, 1e6) }
        : null,
    mk: {},
    rate: num(d.rate, 0, 1e5),
    sk: num(d.sk, 0, SUPPLY),
    dg: str(d.dg, 80),
    vo: {},
    lp: {},
    fv: {},
    dn: typeof d.dn === 'string' && nameOk(d.dn) ? d.dn : '',
    ed: null,
    co: {},
    rc: Array.isArray(d.rc) && d.rc[1] >= 13000 ? [num(d.rc[0], 0, 1e5) | 0, num(d.rc[1], 13000, 120000) | 0] : null,
    n0: num(d.pn, 0, 1e13),
    tail: null,
  };
  if (d.tk && /^[A-Z0-9]{2,8}$/.test(d.tk.n)) o.tk = { n: d.tk.n, t: num(d.tk.t, 0, 9e15), s: 100 };
  for (const [k, v] of Object.entries(d.tt || {}).slice(0, 60))
    if (Array.isArray(v)) o.tt[k] = [num(v[0], -1e6, 1e6), num(v[1], -1e9, 1e9)];
  for (const k in MB)
    if (Array.isArray(d.mk?.[k])) o.mk[k] = [num(d.mk[k][0], -2e4, 2e4), num(d.mk[k][1], -2e4, 2e4), num(d.mk[k][2], 0, 9e15)];
  if (d.tail && hexs(d.tail.f) && Array.isArray(d.tail.l))
    o.tail = { f: hexs(d.tail.f), l: d.tail.l.slice(-6).map(e => ({ d: num(e?.d, 0, CHECK + PER) | 0, w: str(e?.w, 90), h: hexs(e?.h) })) };
  for (const q of LAWS) if (Number.isInteger(d.vo?.[q.k]) && q.o[d.vo[q.k]]) o.vo[q.k] = d.vo[q.k];
  for (const k in MB) {
    const a = d.lp?.[k];
    if (Array.isArray(a)) o.lp[k] = [num(a[0], 0, 2e4), num(a[1], 0, 2e4)];
    o.fv[k] = num(d.fv?.[k], 0, 1e6);
  }
  if (isO(d.ed) && /^[0-5]{64}$/.test(d.ed.im))
    o.ed = { t: num(d.ed.t, 0, 9e15), n: noLinks(str(d.ed.n, 20)) || 'Untitled', p: num(d.ed.p, 1, 200) | 0, im: d.ed.im };
  for (const [k, v] of Object.entries(d.co || {}).slice(0, 40)) o.co[k] = num(v, 0, 9e15);
  if (Array.isArray(d.b)) {
    const seen = new Set();
    for (const q of d.b.slice(0, 200)) {
      if (!Array.isArray(q) || !Object.hasOwn(TYPE, q[0])) continue;
      const i = num(q[1], -22, 22) | 0,
        j = num(q[2], -22, 22) | 0;
      if (seen.has(gk(i, j))) continue;
      seen.add(gk(i, j));
      o.b.push([q[0], i, j, num(q[3] ?? 1, 1, TYPE[q[0]].max) | 0]);
    }
  }
  if (d.crew && typeof d.crew === 'object')
    o.crew = { n: noLinks(str(d.crew.n, 22)) || 'Community', c: num(d.crew.c, 0, 3) | 0, m: noLinks(str(d.crew.m, 80)) };
  if (d.post && typeof d.post === 'object') o.post = { t: num(d.post.t, 0, 9e15), x: noLinks(str(d.post.x, 160)) };
  for (const [k, v] of Object.entries(d.gift || {}).slice(0, 60)) o.gift[k] = four(v);
  for (const [k, v] of Object.entries(d.signs || {}).slice(0, 120)) if (v && hexs(v.h)) o.signs[k] = { i: num(v.i, 1, 1e6) | 0, h: v.h };
  return o;
}
const SUPPLY = 10000000,
  HERE = { k: 1 },
  home = () => HERE.k === G.k,
  ownerOf = k => {
    let b = null;
    for (const p of N.all.values()) if (p.id !== N.uid && p.k === k && (!b || p.born < b.born)) b = p;
    return b;
  };
const others = () => [...N.all.values()].filter(p => p.id !== N.uid && !N.hid.has(p.id)),
  pname = id => (id === N.uid ? G.name : N.all.get(id)?.n || 'Someone');
const holdings = () =>
    G.res.solc +
    (G.staked || 0) +
    (G.hh || 0) +
    lpHeld() +
    (G.dn ? 20 : 0) +
    NW.pot +
    G.br.reduce((a, q) => a + (q.k === 'solc' ? q.n : 0), 0) +
    G.b.reduce((a, b) => a + b.st, 0),
  inHands = () => others().reduce((a, p) => a + p.hold, 0) + holdings(),
  treasury = () => Math.max(0, SUPPLY - inHands() - pools());
const WT = { wood: 1, stone: 1, crystal: 3, chips: 3, solc: 0.5 },
  points = g => Object.keys(WT).reduce((a, k) => a + (g[k] || 0) * WT[k], 0),
  worldPts = () => others().reduce((a, p) => a + points(p.give), 0) + points(G.give),
  needPts = l => Math.round(80 * l ** 1.7),
  worldLv = () => {
    const p = worldPts();
    let l = 0;
    while (needPts(l + 1) <= p && l < 400) l++;
    return l;
  };
const crewId = () => G.in,
  crewOf = id => (id === N.uid ? G.crew : N.all.get(id)?.crew),
  mates = () => (G.in ? others().filter(p => p.in === G.in).length : 0),
  perk = () => 1 + lawV('gen') * Math.min(10, worldLv()) + 0.04 * Math.min(5, mates());
/* a signature says: I recomputed this city's history and it matched */
const validSigns = (id, hs, len) => {
  let n = 0;
  const ok = s => s && s.i <= len && s.i > len - hs.length && hs[hs.length - 1 - (len - s.i)]?.slice(0, 16) === s.h.slice(0, 16);
  for (const p of N.all.values()) if (p.id !== id && ok(p.id === N.uid ? G.signs[id] : p.signs[id])) n++;
  if (id !== N.uid && !N.all.has(N.uid) && ok(G.signs[id])) n++;
  return n;
};
const mine1 = () =>
    validSigns(
      N.uid,
      G.ledger.slice(-40).map(b => b.h),
      G.len,
    ),
  quorum = () => Math.max(1, Math.min(3, others().length)),
  final1 = () => others().length > 0 && mine1() >= quorum();
const heads = () =>
  [...N.all.values()]
    .filter(p => p.id !== N.uid && p.head)
    .map(p => `${p.k}:${p.len}:${p.head}`)
    .concat(G.ledger.length ? `${G.k}:${G.len}:${G.ledger.at(-1).h}` : [])
    .sort();
function worldRoot() {
  let l = heads().map(sha);
  if (!l.length) return '';
  while (l.length > 1) {
    const o = [];
    for (let i = 0; i < l.length; i += 2) o.push(sha(l[i] + (l[i + 1] || l[i])));
    l = o;
  }
  return l[0];
}
const memo = () => `classiccity:v1:${heads().length}:${worldRoot()}`;
const doc = () => ({
  n: G.name,
  k: G.k,
  born: G.born,
  l: G.look,
  b: G.b.filter(b => done(b) || b.lv > 1).map(b => [b.id, b.i, b.j, done(b) ? b.lv : b.lv - 1]),
  m: G.mural,
  pop: city.pop,
  hold: Math.floor(holdings()),
  give: G.give,
  gift: G.gift,
  signs: G.signs,
  crew: G.crew,
  in: G.in,
  post: G.post,
  len: G.len,
  mk: G.mk,
  rate: +rawRate().toFixed(1),
  pn: G.poh.n,
  tail: tail1(),
  head: G.ledger.at(-1)?.h || '',
  hs: G.ledger.slice(-40).map(b => b.h),
  lv: level(),
  bridge: !!G.bridge,
  tk: G.tk,
  tt: G.tt,
  sk: Math.round(G.staked),
  dg: G.dg,
  vo: G.vo,
  lp: Object.fromEntries(Object.entries(G.lp).map(([k, v]) => [k, v.map(x => +x.toFixed(2))])),
  fv: Object.fromEntries(Object.entries(G.fv).map(([k, v]) => [k, +v.toFixed(2)])),
  dn: G.dn,
  rc: G.rc,
  ed: G.ed,
  co: Object.fromEntries(
    Object.entries(G.co)
      .slice(-40)
      .map(([k, v]) => [k, v.t]),
  ),
});
const tail1 = () => {
  const L = G.ledger.slice(-6),
    p = G.ledger.at(-7);
  return G.ledger.length > 6 ? { f: p.h, l: L } : G.len === G.ledger.length && L.length ? { f: GEN, l: L } : null;
};
let lastDoc = '',
  pubT = 0,
  busy = false,
  cloudT = 6,
  lastSave = '';
async function publish() {
  if (!play || !N.db || !N.uid || !N.ready || !N.write || busy) return; // who only looks at the first page takes no block
  const d = doc(),
    s = JSON.stringify({
      ...d,
      hold: 0,
      rate: 0,
      pn: 0,
      len: 0,
      head: '',
      hs: 0,
      tail: 0,
      x: d.hs.length && G.ledger.at(-1).w === 'clock' ? 0 : d.head,
    }),
    big = Math.abs(d.hold - (publish.h || 0)) > Math.max(25, (publish.h || 0) * 0.15);
  if (s === lastDoc && !big) return;
  busy = true;
  try {
    // Queue the matching private snapshot first on the same ordered connection.
    if (window.__server && !(await cloudSave())) return;
    await N.db.doc('players/' + N.uid).set(d);
    lastDoc = s;
    publish.h = d.hold;
  } catch (e) {
    if (e?.code === 'refused' && publish.e !== e.message) {
      publish.e = e.message;
      say('The server refused this change', e.message + '.', 5);
    }
    if (e?.code === 'invalid_argument' || e?.code === 'revoked') {
      N.write = false;
      say('You are a visitor here', 'Your city is saved on this device only.', 4);
    }
  } finally {
    busy = false;
  }
}
async function cloudSave(sync = false) {
  if (!N.db || !N.uid || !N.ready || !N.write || wiped || !play) return false;
  G.t = Date.now();
  const s = JSON.stringify({ ...pack(), ledger: G.ledger.slice(-300) });
  if (!sync && s === lastSave) return true;
  try {
    const pending = N.db.doc(`data/users/${N.uid}/save`).set({ s, t: G.t, sync });
    if (sync) {
      let timer;
      try {
        await Promise.race([
          pending,
          new Promise((_, fail) => {
            timer = setTimeout(fail, 10000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    } else await pending;
    lastSave = s;
    saveMessage('Saved online');
    return true;
  } catch {
    if (saveNotice !== 'Waiting to save online. Keep this page open.' && play && !interrupted)
      say('City not saved', 'Keep this page open and retry from Your city.', 6);
    saveMessage('Waiting to save online. Keep this page open.');
    return false;
  }
}
async function netStart() {
  const C = window.claude;
  if (!C?.use) return;
  const get = k => C.use(k).catch(() => null),
    [user, db, room] = await Promise.all(['user', 'db', 'room'].map(get));
  N.uid = (await user?.id?.().catch(() => null)) || null;
  N.own = (await user?.isOwner?.().catch(() => false)) || false;
  N.db = db;
  if (room) {
    N.room = room;
    const pr = () => room.presence({ b: HERE.k, n: G.name, u: N.uid }).catch(() => {});
    N.pr = pr;
    pr();
    room.onPeers(
      c => {
        N.lobby = c.peers.filter(p => p.kind === 'viewer');
        N.state = N.lobby.length > 1 ? 'online' : 'waiting';
      },
      () => {
        N.lobby = [];
        N.state = 'alone';
      },
    );
    enter();
  }
  if (!db) return;
  if (!window.__server && N.uid) {
    try {
      const q = await db.doc(`data/users/${N.uid}/save`).get(),
        d = q.exists && q.data();
      if (d && d.t > (G.t || 0) + 2000 && typeof d.s === 'string') {
        const s = JSON.parse(d.s);
        if (s.v >= 5 && s.v <= 7 && (s.b?.length || 0) + (s.v === 7 ? s.step || 0 : 99) >= G.b.length + G.step) {
          restore(s);
          say('Welcome back', 'Your city was loaded from your account.', 3);
        }
      }
    } catch {}
  }
  db.collection('mod').onSnapshot(
    s => {
      N.hid = new Set();
      for (const d of s.docs)
        if (d.id === 'chain') chainRead(d.data() || {});
        else for (const i of d.data()?.ids || []) N.hid.add(String(i));
      refreshAtlas();
    },
    () => {},
  );
  db.collection('players')
    .limit(600)
    .onSnapshot(
      s => {
        const m = new Map();
        for (const d of s.docs) {
          try {
            m.set(d.id, clean(d.id, d.data() || {}));
          } catch {}
        }
        const was = N.ready ? N.all : new Map();
        N.all = m;
        const me = m.get(N.uid);
        const boundName =
          window.__linkedWallet?.username || (me && (was.get(N.uid)?.wa || me.n === 'Guest ' + N.uid.slice(0, 8)) ? me.n : null);
        if (boundName && G.name !== boundName) {
          G.name = boundName;
          if (play) save();
          N.pr?.();
        }
        newsFrom(was, m);
        if (!s.metadata.fromCache) settle();
        fresh1();
        refreshAtlas();
        if (!$('soc').hidden && document.activeElement?.tagName !== 'INPUT') drawSoc();
      },
      () => {
        N.db = null;
      },
    );
}
/* take a free block on the chain, once the real list is known */
function settle() {
  const first = !N.ready;
  N.ready = true;
  if (!N.uid) return;
  if (G.tt.me) {
    G.tt[N.uid] ??= G.tt.me;
    delete G.tt.me;
  }
  if (!G.born) G.born = Date.now();
  const used = p => p.k === G.k && (p.born < G.born || (p.born === G.born && p.id < N.uid));
  if (!window.__server && (others().some(used) || (!N.all.has(N.uid) && others().some(p => p.k === G.k)))) {
    const t = new Set(others().map(p => p.k)),
      was = HERE.k === G.k;
    let k = 1;
    while (t.has(k)) k++;
    G.k = k;
    if (was && play) go(k, 0, true);
    else if (was) ((HERE.k = k), go(k, 0, true));
  }
  for (const p of others()) {
    const g = p.gift[N.uid];
    if (!g) continue;
    const c = G.claim[p.id] || (G.claim[p.id] = {});
    let got = '';
    for (const k in g) {
      const n = Math.min(500, Math.floor(g[k] - (c[k] || 0)));
      if (n > 0) {
        c[k] = g[k];
        G.res[k] += n;
        got += (got ? ', ' : '') + `${n} ${RES[k].n}`;
      }
    }
    if (got && play) {
      say(`${p.n} sent you a gift`, got, 4);
      sfx.build();
    }
  }
  if (first) publish();
}
let viewKey = '';
function fresh1() {
  if (home()) return;
  const o = ownerOf(HERE.k),
    k = o ? JSON.stringify([o.b, o.m]) : '';
  if (k !== viewKey) go(HERE.k, 0, true, true);
}
async function enter() {
  if (!N.room) return;
  const w = HERE.k;
  try {
    const o = N.rm;
    N.rm = null;
    for (const a of AV.values()) dropAv(a);
    AV.clear();
    N.peers = [];
    if (o) await o.leave();
    const r = await N.room.join('block-' + w);
    if (HERE.k !== w) {
      r.leave();
      return;
    }
    N.rm = r;
    N.pr?.();
    r.onPeers(
      c => {
        if (N.rm === r) N.peers = c.peers.filter(p => !p.sameTab && p.kind === 'viewer');
      },
      () => {},
    );
    wave(true);
  } catch {
    setTimeout(() => {
      if (HERE.k === w && !N.rm) enter();
    }, 6000);
  }
}
let wv = '',
  wvT = 0,
  sayT = 0;
const SAY = { t: 0, x: '' },
  EM = { t: 0, k: 0 },
  EMO = ['Hello', 'Follow me', 'Thank you', 'Help!'];
function wave(force) {
  if (!N.rm) return;
  const d = {
      x: +P.p.x.toFixed(2),
      y: +P.p.y.toFixed(2),
      z: +P.p.z.toFixed(2),
      d: +P.dir.toFixed(2),
      e: 0,
      r: G.ride,
      v: +Math.hypot(P.v.x, P.v.z).toFixed(1),
      n: G.name,
      l: G.look,
      u: N.uid,
      s: SAY,
      i: IN ? 1 : 0,
      c: G.crew || crewOf(G.in) ? (crewOf(G.in)?.c ?? 0) : -1,
      lv: level(),
      w: wb.id ? { e: wb.id, d: wb.my } : null,
    },
    s = JSON.stringify(d);
  if (s === wv && !force) return;
  wv = s;
  N.rm.presence(d).catch(() => {});
}
function dropAv(a) {
  scene.remove(a.g);
  a.g.traverse(o => o.geometry?.dispose());
  for (const v of a.v || []) scene.remove(v);
  a.el.remove();
  a.bub.remove();
}
function chat(x) {
  x = noLinks(str(x, 90)).trim();
  if (!x || Date.now() - SAY.t < 1200) return;
  SAY.t = Date.now();
  SAY.x = x;
  wave(true);
  logLine(G.name, x);
}
function logLine(n, x) {
  const l = document.createElement('div'),
    b = document.createElement('b');
  b.textContent = n + ' ';
  l.append(b, x);
  $('log').append(l);
  while ($('log').children.length > 5) $('log').firstChild.remove();
  setTimeout(() => l.remove(), 14000);
}
function drawPeers(dt) {
  const seen = new Set();
  for (const p of N.peers) {
    const d = p.presence;
    if (!Number.isFinite(d.x) || N.hid.has(p.by || d.u) || G.mut.includes(p.by || String(d.u))) continue;
    seen.add(p.peer);
    let a = AV.get(p.peer);
    const lk = JSON.stringify(fixLook(d.l));
    if (!a) {
      const el = document.createElement('div'),
        bub = document.createElement('div');
      el.className = 'tag nm';
      bub.className = 'tag bub';
      bub.hidden = true;
      $('names').append(el, bub);
      a = { g: avatar(d.l), lk, el, bub, p: V(d.x, d.y, d.z), ph: 0, t0: Date.now(), v: null, r: '' };
      scene.add(a.g);
      AV.set(p.peer, a);
    }
    if (a.lk !== lk) {
      scene.remove(a.g);
      a.g.traverse(o => o.geometry?.dispose());
      a.g = avatar(d.l);
      a.lk = lk;
      scene.add(a.g);
    }
    const x = num(d.x, -HALF, HALF),
      z = num(d.z, -HALF, HALF),
      y = num(d.y, -3, 40),
      q = Math.min(1, dt * 10);
    if (Math.hypot(a.p.x - x, a.p.z - z) > 18) a.p.set(x, y, z);
    a.p.x += (x - a.p.x) * q;
    a.p.y += (y - a.p.y) * q;
    a.p.z += (z - a.p.z) * q;
    const sp = num(d.v, 0, 45),
      same = true,
      rd = Object.hasOwn(RIDE, d.r) ? d.r : '';
    a.ph += sp * dt;
    let u = ((num(d.d, -99, 99) - (a.dir || 0) + 9.4248 * 9) % 6.2832) - 3.1416;
    a.dir = (a.dir || 0) + u * q;
    if (a.r !== rd) {
      for (const v of a.v || []) scene.remove(v);
      a.v = rd ? [veh[rd].clone()] : null;
      if (a.v) {
        a.v[0].visible = true;
        scene.add(a.v[0]);
      }
      a.r = rd;
    }
    a.g.visible = same && rd !== 'truck' && !d.i;
    const seat = seatOf(rd);
    a.g.position.set(
      a.p.x + (seat ? Math.sin(a.dir) * seat[1] : 0),
      a.p.y + (seat ? seat[0] + (rd === 'hover' ? 0.25 : 0) : Math.abs(Math.cos(a.ph * 1.5)) * Math.min(0.07, sp * 0.01)),
      a.p.z + (seat ? Math.cos(a.dir) * seat[1] : 0),
    );
    a.g.rotation.y = a.dir;
    pose(a.g, a.ph * 1.5, Math.min(1, sp * 0.13), seat && seat[2]);
    if (a.g.scarf) a.g.scarf.rotation.x = 0.5 - Math.min(0.6, sp * 0.05);
    if (a.v) {
      a.v[0].visible = same;
      a.v[0].position.set(a.p.x, a.p.y + (rd === 'hover' ? 0.3 : 0), a.p.z);
      a.v[0].rotation.set(0, a.dir, 0);
    }
    const nm = noLinks(str(d.n, 16)) || 'Player',
      lv = num(d.lv, 1, 999) | 0;
    put(a.el, `${nm} · ${lv}`);
    a.el.style.color = d.c >= 0 ? NE[num(d.c, 0, 3) | 0] : '';
    place(a.el, a.p, rd === 'ship' ? 5.5 : 3.1);
    const s = d.s;
    if (s && num(s.t, 0, 9e15) > a.t0 && s.t !== a.st) {
      a.st = s.t;
      a.sx = noLinks(str(s.x, 90));
      a.sT = 6;
      if (a.sx) logLine(nm, a.sx);
    }
    a.sT = (a.sT || 0) - dt;
    if (a.sT > 0 && a.sx) {
      put(a.bub, a.sx);
      place(a.bub, a.p, rd === 'ship' ? 7.4 : 5);
    } else a.bub.hidden = true;
  }
  for (const [k, a] of AV)
    if (!seen.has(k)) {
      dropAv(a);
      AV.delete(k);
    }
  const m = $('me');
  if (SAY.x && Date.now() - SAY.t < 6000) {
    put(m, SAY.x);
    place(m, P.p, 3.4);
  } else m.hidden = true;
}

G = fresh();
const drop = (p, n) => {
  for (let i = 0; i < n; i++)
    coins.push({ p: p.clone().add(V(0, 0.6, 0)), v: V(rand(-5, 5), rand(5, 9), rand(-5, 5)), e: 0, val: 1, age: 0, loose: true });
};
