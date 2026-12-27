// What the server accepts from a player. Everything else is refused.
import { createHash } from 'node:crypto';
/* ---------- rules for a player's public page ---------- */
export const HEX = /^[0-9a-f]{64}$/,
  RES = ['wood', 'stone', 'crystal', 'chips', 'solc'];
export const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const sumRes = g => RES.reduce((a, k) => a + (g?.[k] || 0), 0);
const okRes = g => isObj(g) && Object.entries(g).every(([k, v]) => RES.includes(k) && Number.isFinite(v) && v >= 0 && v <= 1e7);
const grows = (a, b) => RES.every(k => (b?.[k] || 0) >= (a?.[k] || 0));

// A harbor number doubles as the existing block number. Keep the terrain, buildings,
// public links and travel destinations of every city that predates the world map.
const validHarbor = k => Number.isInteger(k) && k >= 1 && k <= 100000;
function savedHarbor(save) {
  try {
    return save && JSON.parse(save.s).k;
  } catch {
    return null;
  }
}
export function harborRegistry(world) {
  const taken = new Set(Object.values(world.players).map(p => p.k));
  const homes = {};
  const ids = Object.keys(world.wallets).filter(id => world.wallets[id]);
  // Reserve all existing published and saved locations before assigning any gaps.
  for (const id of ids) if (world.players[id]) homes[id] = world.players[id].k;
  const claim = (id, k) => {
    if (!homes[id] && validHarbor(k) && !taken.has(k)) {
      taken.add(k);
      homes[id] = k;
    }
  };
  for (const id of ids) claim(id, world.harbors?.[id]);
  for (const id of ids) if (!homes[id]) claim(id, savedHarbor(world.saves[id]));
  let next = 1;
  for (const id of ids) if (!homes[id]) {
    while (taken.has(next)) next++;
    claim(id, next);
  }
  return homes;
}

export function freeHarbor(world, id) {
  if (world.harbors[id]) return world.harbors[id];
  if (world.players[id]) return world.players[id].k;
  const taken = new Set([...Object.values(world.harbors), ...Object.values(world.players).map(p => p.k)]);
  const preferred = savedHarbor(world.saves[id]);
  if (validHarbor(preferred) && !taken.has(preferred)) return preferred;
  let k = 1;
  while (taken.has(k)) k++;
  return validHarbor(k) ? k : null;
}

export function checkPlayer(id, d, all, now = Date.now(), harbor = all[id]?.k) {
  if (!isObj(d)) return 'not an object';
  const old = all[id];
  if (typeof d.n !== 'string' || d.n.length > 16) return 'bad name';
  if (!validHarbor(d.k)) return 'bad block';
  if (harbor !== undefined && d.k !== harbor) return 'wrong harbor';
  for (const [o, p] of Object.entries(all)) if (o !== id && p.k === d.k) return 'block taken';
  if (
    !Array.isArray(d.b) ||
    d.b.length > 200 ||
    !d.b.every(
      q =>
        Array.isArray(q) &&
        typeof q[0] === 'string' &&
        q[0].length < 12 &&
        Number.isInteger(q[1]) &&
        Number.isInteger(q[2]) &&
        [1, 2, 3, 4].includes(q[3]),
    )
  )
    return 'bad city';
  if (!Number.isInteger(d.len) || d.len < 0 || !Array.isArray(d.hs) || d.hs.length !== Math.min(40, d.len) || !d.hs.every(h => HEX.test(h)))
    return 'bad history';
  if (d.len && d.hs.at(-1) !== d.head) return 'bad head';
  if (!Number.isFinite(d.hold) || d.hold < 0 || d.hold > 1e7) return 'bad balance';
  if (!okRes(d.give || {})) return 'bad gifts to Genesis';
  if (!isObj(d.gift || {}) || !Object.values(d.gift || {}).every(okRes)) return 'bad gifts';
  if (
    !Number.isFinite(d.pn) ||
    d.pn < 0 ||
    !isObj(d.mk || {}) ||
    !Object.entries(d.mk || {}).every(
      ([k, v]) =>
        RES.includes(k) && Array.isArray(v) && v.length === 3 && Math.abs(v[0]) <= 2e4 && Math.abs(v[1]) <= 2e4 && v[2] <= now + 60_000,
    )
  )
    return 'bad trades';
  if (d.tk != null && !(isObj(d.tk) && /^[A-Z0-9]{2,8}$/.test(d.tk.n) && d.tk.s === 100 && Number.isFinite(d.tk.t))) return 'bad coin';
  if (old?.tk && d.tk?.n !== old.tk.n) return 'a coin cannot be changed';
  if (d.tk && !old?.tk && Object.entries(all).some(([i, p]) => i !== id && p.tk?.n === d.tk.n)) return 'this coin name is taken';
  if (
    d.tt != null &&
    !(
      isObj(d.tt) &&
      Object.keys(d.tt).length <= 60 &&
      Object.values(d.tt).every(v => Array.isArray(v) && v.length === 2 && Math.abs(v[0]) <= 1e6 && Math.abs(v[1]) <= 1e9)
    )
  )
    return 'bad trades';
  if (d.dn != null && d.dn !== '' && !/^[a-z][a-z0-9]{2,11}$/.test(d.dn)) return 'bad name';
  if (d.dn && Object.entries(all).some(([i, p]) => i !== id && p.dn === d.dn)) return 'this name is taken';
  if (d.sk != null && !(Number.isFinite(d.sk) && d.sk >= 0 && d.sk <= d.hold + 2)) return 'bad stake';
  if (d.dg != null && !(typeof d.dg === 'string' && d.dg.length <= 80)) return 'bad stake';
  if (d.vo != null && !(isObj(d.vo) && Object.keys(d.vo).length <= 8 && Object.values(d.vo).every(v => [0, 1, 2].includes(v))))
    return 'bad vote';
  if (
    d.lp != null &&
    !(
      isObj(d.lp) &&
      Object.entries(d.lp).every(
        ([k, v]) => RES.includes(k) && Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(x) && x >= 0 && x <= 2e4),
      ) &&
      Object.values(d.lp).reduce((a, v) => a + v[0], 0) <= d.hold + 5
    )
  )
    return 'bad pool';
  if (d.fv != null && !(isObj(d.fv) && Object.entries(d.fv).every(([k, v]) => RES.includes(k) && Number.isFinite(v) && v >= 0 && v <= 1e6)))
    return 'bad fees';
  if (
    d.ed != null &&
    !(
      isObj(d.ed) &&
      /^[0-5]{64}$/.test(d.ed.im) &&
      typeof d.ed.n === 'string' &&
      d.ed.n.length <= 20 &&
      Number.isFinite(d.ed.t) &&
      d.ed.p >= 1 &&
      d.ed.p <= 200
    )
  )
    return 'bad art';
  if (d.co != null && !(isObj(d.co) && Object.keys(d.co).length <= 40 && Object.values(d.co).every(Number.isFinite))) return 'bad art';
  const t = d.tail;
  if (
    d.len &&
    !(
      isObj(t) &&
      HEX.test(t.f) &&
      Array.isArray(t.l) &&
      t.l.length &&
      t.l.length <= 6 &&
      t.l.at(-1).h === d.head &&
      t.l.every(
        e =>
          isObj(e) && HEX.test(e.h) && typeof e.w === 'string' && e.w.length <= 120 && Number.isInteger(e.d) && e.d >= 0 && e.d <= 60_400,
      )
    )
  )
    return 'bad Proof of History';
  if (old) {
    // history is append-only: what others have seen can never change
    if (d.len < old.len) return 'history got shorter';
    const add = d.len - old.len;
    if (add < d.hs.length)
      for (let i = 0; i < d.hs.length - add; i++) {
        const was = old.hs[old.hs.length - (d.hs.length - add) + i];
        if (was && was !== d.hs[i]) return 'history was rewritten';
      }
    else if (old.len) return 'too much history at once';
    const min = Math.max(0.1, (now - (old.at || 0)) / 60_000);
    if (d.pn < old.pn || d.pn - old.pn > 1150 * min * 60 + 8000) return 'that many hashes do not fit in that time';
    for (const k in old.fv || {}) if ((d.fv?.[k] || 0) < old.fv[k] - 0.02) return 'fees cannot be taken back';
    if (RES.some(k => (d.fv?.[k] || 0) - (old.fv?.[k] || 0) > 40 + 60 * min)) return 'too many trades at once';
    if (d.hold - old.hold > 400 + 1500 * min) return 'balance grew too fast';
    if (!grows(old.give, d.give) || sumRes(d.give) - sumRes(old.give) > 600 + 1200 * min) return 'gifts to Genesis do not add up';
    let sent = 0;
    for (const k in old.gift || {}) if (!grows(old.gift[k], d.gift?.[k])) return 'gifts cannot be taken back';
    for (const k in d.gift || {}) sent += sumRes(d.gift[k]) - sumRes(old.gift?.[k]);
    if (sent > 300 + 300 * min) return 'too many gifts at once';
  } else if (d.hold > 5000 || sumRes(d.give) > 3000 || d.len > 40) return 'start here, not with a finished city';
  return checkHistory(d, old);
}

/* ---------- Proof of History ---------- */
const sha = (x, out) => createHash('sha256').update(x).digest(out);
export function spin(h, n) {
  let b = Buffer.from(h, 'hex');
  while (n-- > 0) b = sha(b);
  return b.toString('hex');
}
export const link = (h, e) => sha(spin(h, e.d) + '|' + e.w, 'hex');
/* Repeats the hashing behind the newest entries. A player makes 1,000 hashes a second, so this stays cheap. */
function checkHistory(d, old) {
  if (!d.len || d.head === old?.head) return '';
  let left = 125_000;
  const l = d.tail.l,
    add = d.len - (old?.len || 0),
    from = Math.max(0, l.length - add);
  if (old?.len && add <= l.length && (from ? l[from - 1].h : d.tail.f) !== old.head) return 'history does not continue';
  for (let i = l.length - 1; i >= from && l[i].d <= left; i--) {
    left -= l[i].d;
    if (link(i ? l[i - 1].h : d.tail.f, l[i]) !== l[i].h) return 'the hashes are wrong';
  }
  return '';
}
/* Entries that quote a Solana Classic block must quote a real one. */
export function checkBlocks(d, knows) {
  for (const e of d.tail?.l || []) {
    const m = /^block (\d{1,15}) (\w{32,44})$/.exec(e.w);
    if (m && knows(+m[1], m[2]) === false) return 'that is not a Solana Classic block';
  }
  return '';
}

// Private game progress is only a save. Public state and token receipts have their own rules.
export function checkSave(d, harbor) {
  if (!isObj(d) || typeof d.s !== 'string' || Buffer.byteLength(d.s) > 220000) return 'bad save';
  try {
    const city = JSON.parse(d.s);
    if (
      city.v !== 7 ||
      !isObj(city.res) ||
      !validHarbor(city.k) ||
      !Array.isArray(city.b) ||
      !city.b.every(b => isObj(b) && typeof b.id === 'string' && Number.isInteger(b.i) && Number.isInteger(b.j))
    )
      return 'invalid city';
    if (harbor !== undefined && city.k !== harbor) return 'wrong harbor';
    return '';
  } catch {
    return 'invalid city';
  }
}

// A player publishes a layout, never a trusted income or wallet balance.
// Snapshot only completed income plots that the operator independently verified.
const rewardTypes = new Set(['house', 'rows', 'tower', 'farm', 'cafe', 'shop', 'arena', 'gallery', 'school', 'clinic', 'docs', 'launch', 'faucet']);
export function rewardPlots(city, reviewed = []) {
  const allowed = new Set((Array.isArray(reviewed) ? reviewed : []).map(row => JSON.stringify(row)));
  const seen = new Set(), candidates = [], verified = [];
  for (const [type, i, j, level] of city?.b || []) {
    if (!Number.isInteger(i) || !Number.isInteger(j) || Math.abs(i) > 22 || Math.abs(j) > 22 ||
        ![1, 2, 3, 4].includes(level) || !rewardTypes.has(type) || (type === 'launch' && !city.tk)) continue;
    const plot = [type, i, j], key = i + ',' + j;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(plot);
    if (allowed.has(JSON.stringify(plot))) verified.push(plot);
  }
  return { candidates, verified };
}
