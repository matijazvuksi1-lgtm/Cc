// CLASSIC CITY game server: one shared world, live players, in step with Solana Classic.
// Players prove who they are with an Ed25519 key made in their browser. There are no passwords.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { worldMemo, heads, memoOf, merklePath, noteLine } from './proof.js';
import { follow, publishProof, readProof, status, PRACTICE } from './chain.js';
import { checkPlayer, checkBlocks, HEX, isObj } from './rules.js';
import { race, week } from './race.js';
import { ADDR, balance, checkSigned, linkText, prepare, readSeal, signedBy, submit } from './wallet.js';

import { vaultReader } from './reward-vault.js';
import { tokenShop } from './token-shop.js';
import { demoConfig, simulateSOLC } from './solc-demo.js';
const env = process.env;
const publicDemo = demoConfig(env);
const readVault = vaultReader(env, publicDemo);
const PORT = +(env.PORT || 8080),
  HOST = env.HOST || (env.RAILWAY_ENVIRONMENT || env.RENDER ? '0.0.0.0' : '127.0.0.1');
const ROOT = path.join(import.meta.dirname, '..');
const DATA = env.RAILWAY_VOLUME_MOUNT_PATH || env.DATA_DIR || path.join(ROOT, 'data');
const PUBLIC = path.join(ROOT, 'dist');
if (!fs.existsSync(path.join(PUBLIC, 'index.html'))) {
  console.error('The game is not built yet. Run: npm run build');
  process.exit(1);
}
const ORIGINS = (env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const ADMINS = new Set(
  (env.ADMIN_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
);
const MODE = env.ANCHOR_MODE === 'send' ? 'send' : 'dry-run';
const EVERY = Math.max(1, +(env.ANCHOR_MINUTES || 60)) * 60_000;
const MAX_PLAYERS = +(env.MAX_PLAYERS || 5000),
  MAX_PER_IP = +(env.MAX_PER_IP || 24);

fs.mkdirSync(DATA, { recursive: true });
const shop = tokenShop(DATA, publicDemo, env);
// inside a container only a mounted disk survives a restart
if ((env.RAILWAY_ENVIRONMENT || env.RENDER || fs.existsSync('/.dockerenv')) && fs.statSync(DATA).dev === fs.statSync('/').dev)
  console.warn('WARNING: no permanent disk. Every city is lost at the next restart. See docs/DEPLOY.md');
const FILE = path.join(DATA, 'world.json'),
  ANCHORS = path.join(DATA, 'anchors.jsonl');
const world = { players: {}, saves: {}, hidden: [], usernames: {}, wallets: {}, seals: {}, late: {}, stamps: {}, race: {}, codes: {}, keys: {} };
if (fs.existsSync(FILE)) Object.assign(world, JSON.parse(fs.readFileSync(FILE, 'utf8')));
// A username belongs to the wallet, even after unlink or city recovery.
const reservedNames = new Map(Object.entries(world.usernames).map(([addr,name])=>[name.toLowerCase(),addr]));
const guestName = id => 'Guest ' + id.slice(0,8);
function publicName(id, proposed) {
  const name = world.usernames[world.wallets[id]];
  if (name) return name;
  return typeof proposed === 'string' && !reservedNames.has(proposed.trim().normalize('NFC').toLowerCase()) ? proposed : guestName(id);
}
// Old links have no signed username. Preserve the city and ask to reconnect.
for (const [id,address] of Object.entries(world.wallets)) {
  if (!world.usernames[address]) {
    delete world.wallets[id];
    if (world.players[id]) delete world.players[id].wa;
  }
}
function usernameFor(addr, raw) {
  if (typeof addr !== 'string' || !ADDR.test(addr)) return {err:'Select a valid wallet.'};
  const known = world.usernames[addr];
  if (known) return raw !== undefined && raw !== known ? {err:'This wallet already has a username.'} : {username:known};
  if (raw === undefined) return {needsName:true};
  const username = typeof raw === 'string' ? raw.trim().normalize('NFC') : '';
  if (!/^[\p{L}0-9_]{3,16}$/u.test(username) || username.length > 16)
    return {err:'Use 3–16 letters, numbers or underscores.'};
  if (reservedNames.has(username.toLowerCase())) return {err:'Username taken. Choose another.'};
  return {username};
}
const walletMessage = (w, username) => linkText(w.id,w.nonce) + '\nPermanent username: ' + username;
/* Proofs stay on disk. Memory holds only where each one starts, or a year of proofs would fill it. */
const anchors = [],
  inProof = new Map(); // document -> number of the proof that holds it
let anchorEnd = 0;
function remember({ heads: list, ...a }, size) {
  for (const l of list || []) if (l.startsWith('note:') && !inProof.has(l.slice(5))) inProof.set(l.slice(5), anchors.length);
  anchors.push({ a, at: anchorEnd, size });
  anchorEnd += size + 1;
}
function headsOf(i) {
  const { at, size } = anchors[i],
    b = Buffer.alloc(size),
    f = fs.openSync(ANCHORS, 'r');
  try {
    fs.readSync(f, b, 0, size, at);
  } finally {
    fs.closeSync(f);
  }
  return JSON.parse(b.toString()).heads;
}
if (fs.existsSync(ANCHORS)) {
  const text = fs.readFileSync(ANCHORS, 'utf8');
  if (text && !text.endsWith('\n')) fs.appendFileSync(ANCHORS, '\n'); // the power went out in the middle of a line
  for (const l of text.split('\n').filter(Boolean)) {
    const size = Buffer.byteLength(l);
    try {
      remember(JSON.parse(l), size);
    } catch {
      anchorEnd += size + 1;
    }
  }
}
let dirty = false;
function flush() {
  if (!dirty) return;
  const tmp = FILE + '.tmp';
  try {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(world), { mode: 0o600 });
    fs.renameSync(tmp, FILE); // atomic: a crash never leaves half a world
    dirty = false;
  } catch (e) {
    console.error('Could not save the world, trying again:', e.message);
  }
}
setInterval(flush, 4000).unref();

/* one copy a day, the last seven are kept */
const BACKUPS = path.join(DATA, 'backups');
function backup() {
  if (!fs.existsSync(FILE)) return;
  const to = path.join(BACKUPS, `world-${new Date().toISOString().slice(0, 10)}.json`);
  if (fs.existsSync(to)) return;
  try {
    fs.mkdirSync(BACKUPS, { recursive: true });
    fs.copyFileSync(FILE, to);
    fs.readdirSync(BACKUPS)
      .filter(f => /^world-[\d-]+\.json$/.test(f))
      .sort()
      .slice(0, -7)
      .forEach(f => fs.rmSync(path.join(BACKUPS, f)));
  } catch (e) {
    console.error('Could not make a backup:', e.message);
  }
}
backup();
setInterval(backup, 3_600_000).unref();

/* ---------- Solana Classic is the clock of this world ---------- */
const classic =
  env.FOLLOW_CHAIN === '0'
    ? { now: () => null, knows: () => null, stop() {} }
    : follow(b => all({ t: 'chain', s: b.s, h: b.h, ago: 0, own: PRACTICE }), Math.max(2, +(env.CHAIN_SECONDS || 5)) * 1000);
const chainMsg = () => {
  const b = classic.now();
  return b && { t: 'chain', s: b.s, h: b.h, ago: Date.now() - b.t, own: PRACTICE };
};

/* ---------- the notary: fingerprints of documents, never the documents ---------- */
const MAX_STAMPS = +(env.MAX_STAMPS || 50_000),
  quota = new Map();
function within(key, max) {
  const h = Math.floor(Date.now() / 3_600_000),
    q = quota.get(key);
  if (quota.size > 50_000) quota.clear();
  if (!q || q.h !== h) {
    quota.set(key, { h, n: 1 });
    return true;
  }
  return ++q.n <= max;
}
function stampDoc(h, who, max) {
  if (!HEX.test(h)) return { err: 'That is not a SHA-256 fingerprint.' };
  if (inProof.has(h) || world.stamps[h]) return receiptOf(h);
  if (!within(who, max)) return { err: 'That is enough for this hour.' };
  if (Object.keys(world.stamps).length >= MAX_STAMPS) return { err: 'The book is full until the next proof.' };
  world.stamps[h] = Date.now();
  dirty = true;
  return receiptOf(h);
}
function receiptOf(h) {
  if (!HEX.test(h)) return { err: 'That is not a SHA-256 fingerprint.' };
  const i = inProof.get(h);
  if (i === undefined)
    return world.stamps[h]
      ? { sha256: h, pending: true, since: world.stamps[h], every: EVERY / 60_000 }
      : { err: 'This fingerprint is not in the book.' };
  const a = anchors[i].a,
    line = noteLine(h),
    list = headsOf(i);
  return {
    sha256: h,
    line,
    path: merklePath(list, list.indexOf(line)),
    memo: a.memo,
    proof: a.t,
    state: a.state,
    sig: a.sig || '',
    slot: a.slot || 0,
    chain: PRACTICE ? 'practice chain' : 'Solana Classic',
    block: a.block,
  };
}

/* ---------- real wallets ---------- */
const jobs = new Map(),
  LATER = 'Solana Classic does not answer right now. Nothing was sent.';
const busyUntil = { t: 0, n: 0 }; // one address shares the public RPC, so everybody together makes at most 3 wallet requests a second
const room4 = () => {
  const t = Math.floor(Date.now() / 1000);
  if (busyUntil.t !== t) Object.assign(busyUntil, { t, n: 0 });
  return ++busyUntil.n <= 3;
};
function walletState(id) {
  const addr = world.wallets[id];
  return addr ? {addr, username:world.usernames[addr]} : null;
}
function stamp(id) {
  for (const peer of socks) if (peer.id === id) tell(peer,{t:'wallet-state', wallet:walletState(id)});
  const p = world.players[id];
  dirty = true;
  if (!p) return;
  p.wa = world.wallets[id];
  p.n = publicName(id, p.n);
  p.sl = world.seals[id];
  p.rc = world.race[id] || null;
  all({ t: 'doc', id, d: p });
}
/* the empty city that a new browser started with, before its owner came back to the real one */
function forget(id) {
  for (const k of ['players', 'saves', 'wallets', 'seals', 'late', 'race']) delete world[k][id];
  for (const h in world.codes) if (world.codes[h] === id) delete world.codes[h];
  all({ t: 'doc', id, d: null });
}
/* somebody who came, built nothing and left gives the block back after an hour */
const EMPTY = Math.max(1, +(env.EMPTY_MINUTES || 60)) * 60_000;
setInterval(() => {
  const here = new Set([...socks].map(w => w.id));
  for (const [id, p] of Object.entries(world.players))
    if (!p.b.length && p.len <= 20 && !here.has(id) && !world.race[id] && !world.wallets[id] && Date.now() - p.at > EMPTY) {
      forget(id);
      dirty = true;
    }
}, 20_000).unref();
const walletBusy = 'Another wallet is active on this browser or network. Disconnect it or close its game first.';
// Linking is city-wide, so check every open tab for that city before changing the binding.
function walletConflict(w, addr) {
  const ips = new Set([w.ip]), keys = new Set([w.key]);
  for (const peer of socks) if (peer.id === w.id) {
    ips.add(peer.ip);
    keys.add(peer.key);
  }
  for (const peer of socks) {
    const active = world.wallets[peer.id];
    if (!active || peer.readyState !== 1 || peer.id === w.id) continue;
    if (active === addr || ips.has(peer.ip) || keys.has(peer.key)) return true;
  }
  return false;
}
async function ask(w, m) {
  const mine = world.wallets[w.id],
    city = world.players[w.id];
  if (m.q === 'reward-vault') return readVault(w,mine);
  if (m.q === 'token-shop') return shop(w, mine, m);
  if (m.q === 'solc-demo') return { config: publicDemo, ...simulateSOLC(w, m.action) };
  if (m.q === 'race') {
    const { race: next, err, ms } = race(w.race, m, rooms.get('block-0')?.get(w));
    w.race = next || null;
    if (err) return { err };
    if (!ms) return {};
    const old = world.race[w.id];
    if (old?.[0] !== week() || ms < old[1]) {
      world.race[w.id] = [week(), ms];
      stamp(w.id);
    }
    return { ms };
  }
  /* A recovery code moves a city to a new browser. The code itself stays with the player: here is only its fingerprint. */
  if (m.q === 'keep') {
    if (!HEX.test(m.h) || !within('keep:' + w.id, 20)) return { err: 'Try again later.' };
    for (const h in world.codes) if (world.codes[h] === w.id) delete world.codes[h];
    world.codes[m.h] = w.id;
    dirty = true;
    return {};
  }
  if (m.q === 'back') {
    if (!within('back:' + w.ip, 20)) return { err: 'Too many tries. Wait an hour.' };
    const id = world.codes[crypto.createHash('sha256').update(String(m.code)).digest('hex')];
    if (!id) return { err: 'No city has this code.' };
    if (id !== w.id) {
      const mine = world.players[w.id];
      if (w.id === w.key && mine && (mine.len > 40 || mine.b.length > 8))
        return { err: 'This browser already has a grown city. Use another browser.' };
      if (world.wallets[id] && walletConflict(w,world.wallets[id])) return {err:walletBusy};
      if (w.id === w.key) forget(w.id);
      world.keys[w.key] = id;
      dirty = true;
    }
    return { k: world.players[id]?.k || 1 };
  }
  if (m.q === 'link-text' || m.q === 'link') {
    if (mine && mine !== m.addr) return {err:'Unlink your current wallet first.'};
    if (walletConflict(w,m.addr)) return {err:walletBusy};
  }
  if (m.q === 'link-text') {
    const result = usernameFor(m.addr,m.username);
    return result.username ? {...result,text:walletMessage(w,result.username)} : result;
  }
  if (m.q === 'link') {
    const {username,err} = usernameFor(m.addr,m.username);
    if (!username) return {err:err || 'A username is required.'};
    if (
      !ADDR.test(m.addr) ||
      !/^[0-9a-f]{128}$/.test(m.sig) ||
      !signedBy(m.addr, Buffer.from(walletMessage(w,username)), Buffer.from(m.sig, 'hex'))
    )
      return { err: 'The signature does not match this wallet.' };
    if (!world.usernames[m.addr]) {
      world.usernames[m.addr] = username;
      dirty = true;
      flush();
      if (dirty) {
        delete world.usernames[m.addr];
        return {err:'Could not save your username. Please retry.'};
      }
      reservedNames.set(username.toLowerCase(),m.addr);
      for (const [id,p] of Object.entries(world.players)) if (p.n !== publicName(id,p.n)) stamp(id);
    }
    w.nonce = crypto.randomBytes(32).toString('hex');
    for (const [id, a] of Object.entries(world.wallets))
      if (a === m.addr && id !== w.id) {
        delete world.wallets[id];
        stamp(id);
      } // one wallet, one city
    world.wallets[w.id] = m.addr;
    jobs.delete(w.id);
    stamp(w.id);
    flush();
    return { addr: m.addr, username };
  }
  if (m.q === 'unlink') {
    delete world.wallets[w.id];
    jobs.delete(w.id);
    stamp(w.id);
    return {};
  }
  if (m.q === 'stamp') return stampDoc(String(m.h), w.id, 60);
  if (m.q === 'receipt') return receiptOf(String(m.h));
  if (!room4()) return { err: 'Many players are asking. Try again in a moment.' };
  if (m.q === 'check') {
    const p = world.players[m.id],
      s = world.seals[m.id];
    if (!p || !s) return { err: 'This city has no seal.' };
    const r = await readSeal(s.sig, s);
    return { ...r, sig: s.sig };
  }
  if (!mine) return { err: 'Link a wallet first.' };
  if (m.q === 'balance') return { addr: mine, lamports: await balance(mine) };
  if (m.q === 'seal') {
    if (!city?.len) return { err: 'Build something first.' };
    if (jobs.get(w.id)?.sent) return { err: 'Your last seal is still on its way.' };
    const j = await prepare(mine, city);
    jobs.set(w.id, j);
    return { tx: j.tx, from: mine, to: j.to, fee: j.fee, len: j.city.len };
  }
  if (m.q === 'sealed') {
    const j = jobs.get(w.id);
    if (!j || j.sent || Date.now() - j.t > 90_000) {
      if (!j?.sent) jobs.delete(w.id);
      return { err: 'This took too long. Start again.' };
    }
    const c = checkSigned(String(m.tx), j, mine);
    if (c.err) return { err: `Not sent: ${c.err}.` };
    j.sent = true;
    const seal = { ...j.city, sig: c.sig, by: mine, t: Date.now(), slot: 0 };
    console.log('seal', w.id.slice(0, 8), c.sig);
    let st;
    try {
      st = await submit(String(m.tx), c.sig);
    } catch (e) {
      jobs.delete(w.id);
      console.error('A seal was refused:', e.message);
      return { err: 'The chain refused it. Does this wallet hold a little native SOLC for the fee?' };
    }
    jobs.delete(w.id);
    if (st === 'failed') return { err: 'The transaction failed on the chain.' };
    if (st === 'finalized') {
      const r = await readSeal(c.sig, seal).catch(() => null);
      if (r?.ok) {
        seal.slot = r.slot;
        world.seals[w.id] = seal;
        stamp(w.id);
        return { sig: c.sig, slot: r.slot };
      }
    }
    world.late[w.id] = seal;
    dirty = true;
    return {
      sig: c.sig,
      slot: 0,
      err: 'The chain has not confirmed it yet. It will show up here by itself if it arrives. Look up the signature in the explorer before you try again.',
    };
  }
  return { err: 'Unknown question' };
}

// seals that took longer than usual
setInterval(async () => {
  for (const [id, s] of Object.entries(world.late).slice(0, 5)) {
    const r = await readSeal(s.sig, s).catch(() => null);
    if (r?.ok) {
      world.seals[id] = { ...s, slot: r.slot };
      stamp(id);
    }
    if (r?.ok || Date.now() - s.t > 1_800_000) {
      delete world.late[id];
      dirty = true;
    }
  }
}, 60_000).unref();

/* ---------- web ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
/* Behind a proxy every player seems to have the same address. The proxy tells the real one in a header, and only
   the proxy you run may be believed. Railway and Render are known, for your own proxy set TRUST_PROXY=1. */
const IP_HEADER = (
  env.IP_HEADER ||
  (env.RAILWAY_ENVIRONMENT ? 'x-real-ip' : env.RENDER ? 'cf-connecting-ip' : env.TRUST_PROXY === '1' ? 'x-forwarded-for' : '')
).toLowerCase();
const rawIp = q =>
  (IP_HEADER &&
    String(q.headers[IP_HEADER] || '')
      .split(',')
      .at(-1)
      .trim()) ||
  q.socket.remoteAddress;
const ipOf = q => {
  const raw = rawIp(q).toLowerCase().replace(/^::ffff:(?=\d+\.)/,'');
  if (!raw.includes(':')) return raw;
  try {return new URL('http://['+raw+']/').hostname;} catch {return q.socket.remoteAddress;}
};
/* the game's own files, read once and kept ready, small and with a mark so that browsers load them only once */
const files = new Map();
for (const f of fs.readdirSync(PUBLIC, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  const full = path.join(f.parentPath, f.name),
    body = fs.readFileSync(full),
    ext = path.extname(f.name),
    url = '/' + path.relative(PUBLIC, full).split(path.sep).join('/');
  files.set(url === '/index.html' ? '/' : url, {
    type: TYPES[ext] || 'application/octet-stream',
    body,
    gz: ['.html', '.js', '.css', '.txt'].includes(ext) ? gzipSync(body, { level: 9 }) : null,
    tag: '"' + crypto.createHash('sha256').update(body).digest('hex').slice(0, 20) + '"',
  });
}
const parse = (u, base) => {
  try {
    return new URL(u, base);
  } catch {
    return null; // strangers send all kinds of nonsense
  }
};
const server = http.createServer((q, r) => {
  const url = parse(q.url, 'http://x');
  if (!url) return void r.writeHead(400).end();
  const send = (code, type, body, more = {}) => {
    r.writeHead(code, {
      'cache-control': 'no-cache',
      'content-type': type,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': CSP,
      ...more,
    });
    r.end(q.method === 'HEAD' ? undefined : body);
  };
  const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }; // other projects may use the notary too
  if (url.pathname === '/stamp' && q.method === 'OPTIONS') return send(204, 'text/plain', '', open);
  if (url.pathname === '/stamp' && q.method === 'POST') {
    let b = '';
    q.on('data', c => {
      b += c;
      if (b.length > 500) q.destroy();
    });
    return void q.on('end', () => {
      let h = '';
      try {
        h = String(JSON.parse(b).sha256).toLowerCase();
      } catch {}
      const a = stampDoc(h, 'ip:' + ipOf(q), 60);
      send(a.err ? 400 : 200, 'application/json', JSON.stringify(a), open);
    });
  }
  const rc = url.pathname.match(/^\/receipt\/([0-9a-f]{64})$/);
  if (rc) {
    const a = receiptOf(rc[1]);
    return send(a.err ? 404 : 200, 'application/json', JSON.stringify(a), open);
  }
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed');
  if (url.pathname === '/health')
    return send(
      200,
      'application/json',
      JSON.stringify({ ok: true, players: Object.keys(world.players).length, online: socks.size, chain: chainMsg() }),
    );
  if (url.pathname === '/proof')
    return send(
      200,
      'application/json',
      JSON.stringify({ mode: MODE, now: worldMemo(world.players), anchors: anchors.slice(-50).map(x => x.a) }),
    );
  const c = url.pathname.match(/^\/city\/(\d{1,6})$/);
  if (c) {
    const e = Object.entries(world.players).find(([, p]) => p.k === +c[1]);
    return e
      ? send(
          200,
          'application/json',
          JSON.stringify({ k: e[1].k, len: e[1].len, head: e[1].head, hs: e[1].hs, seal: world.seals[e[0]] || null }),
        )
      : send(404, 'application/json', '{}');
  }
  const m = url.pathname.match(/^\/proof\/(\d{10,16})$/);
  if (m) {
    const i = anchors.findIndex(x => x.a.t === +m[1]);
    return i >= 0
      ? send(200, 'application/json', JSON.stringify({ ...anchors[i].a, heads: headsOf(i) }))
      : send(404, 'text/plain', 'Not found');
  }
  const f = files.get(url.pathname);
  if (!f) return send(404, 'text/plain', 'Not found');
  if (q.headers['if-none-match'] === f.tag) return send(304, f.type, undefined, { etag: f.tag });
  const zip = f.gz && /\bgzip\b/.test(q.headers['accept-encoding'] || '');
  send(200, f.type, zip ? f.gz : f.body, { etag: f.tag, vary: 'accept-encoding', ...(zip ? { 'content-encoding': 'gzip' } : {}) });
});

/* ---------- live connections ---------- */
const socks = new Set(),
  rooms = new Map(),
  perIp = new Map();
const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024, perMessageDeflate: { threshold: 4096, concurrencyLimit: 4 } });
server.on('upgrade', (q, s, h) => {
  const o = q.headers.origin || '',
    same = o && parse(o)?.host === q.headers.host;
  const ip = ipOf(q);
  if (q.url !== '/ws' || !(same || ORIGINS.includes(o)) || (perIp.get(ip) || 0) >= MAX_PER_IP) return s.destroy();
  wss.handleUpgrade(q, s, h, w => {
    perIp.set(ip, (perIp.get(ip) || 0) + 1);
    w.on('close', () => {
      const n = perIp.get(ip) - 1;
      n > 0 ? perIp.set(ip, n) : perIp.delete(ip);
    });
    connect(w, ip);
  });
});
const tell = (w, m) => {
  if (w.readyState === 1 && w.bufferedAmount < 2e6) w.send(JSON.stringify(m));
};
const all = m => {
  const s = JSON.stringify(m);
  for (const w of socks) if (w.readyState === 1) w.send(s);
};
function leave(w, name) {
  const r = rooms.get(name);
  if (!r?.delete(w)) return;
  w.in.delete(name);
  for (const o of r.keys()) tell(o, { t: 'left', r: name, peer: w.peer });
  if (!r.size) rooms.delete(name);
}

function connect(w, ip) {
  Object.assign(w, {
    ip,
    id: null,
    key: null,
    race: null,
    peer: crypto.randomBytes(9).toString('hex'),
    nonce: crypto.randomBytes(32).toString('hex'),
    in: new Set(),
    alive: true,
    tokens: 120,
    last: Date.now(),
    wrote: 0,
  });
  tell(w, { t: 'hello', nonce: w.nonce, peer: w.peer });
  const late = setTimeout(() => w.id || w.close(4001, 'sign in'), 15_000);
  w.on('pong', () => {
    w.alive = true;
  });
  w.on('close', () => {
    clearTimeout(late);
    socks.delete(w);
    for (const n of [...w.in]) leave(w, n);
  });
  w.on('error', () => {});
  w.on('message', raw => {
    const now = Date.now();
    w.tokens = Math.min(120, w.tokens + ((now - w.last) / 1000) * 45);
    w.last = now;
    if (--w.tokens < 0) return w.tokens < -200 ? w.close(4008, 'too fast') : undefined;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!isObj(m)) return;
    if (!w.id) {
      if (m.t !== 'auth' || !/^[0-9a-f]{64}$/.test(m.key) || !/^[0-9a-f]{128}$/.test(m.sig)) return w.close(4001, 'sign in');
      const key = crypto.createPublicKey({
        key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(m.key, 'hex')]),
        format: 'der',
        type: 'spki',
      });
      if (!crypto.verify(null, Buffer.from('classiccity-login:' + w.nonce), key, Buffer.from(m.sig, 'hex')))
        return w.close(4001, 'bad signature');
      w.key = m.key;
      w.id = world.keys[m.key] || m.key; // a browser that came back with a recovery code
      if (world.wallets[w.id] && walletConflict(w,world.wallets[w.id])) {
        return w.close(4009,'One wallet per browser or network');
      }
      socks.add(w);
      return tell(w, {
        t: 'world',
        id: w.id,
        wallet: walletState(w.id),
        admin: ADMINS.has(w.id),
        players: world.players,
        save: world.saves[w.id] || null,
        hidden: world.hidden,
        chain: chainMsg(),
      });
    }
    if (m.t === 'ask' && Number.isInteger(m.n))
      return void ask(w, m)
        .catch(e => {
          console.error('Wallet request failed:', e.message);
          return { err: LATER };
        })
        .then(a => tell(w, { t: 'answer', n: m.n, a }));
    if (m.t === 'set') return tell(w, { t: 'ack', n: m.n, err: safeWrite(w, String(m.path), m.data) });
    if (m.t === 'join' && /^[a-z0-9][a-z0-9_.-]{0,47}$/.test(m.r) && w.in.size < 4) {
      const r = rooms.get(m.r) || rooms.set(m.r, new Map()).get(m.r);
      r.set(w, {});
      w.in.add(m.r);
      return tell(w, { t: 'room', r: m.r, peers: [...r].filter(([o]) => o !== w).map(([o, p]) => ({ peer: o.peer, by: o.id, p })) });
    }
    if (m.t === 'leave') return leave(w, m.r);
    if (m.t === 'here' && w.in.has(m.r) && isObj(m.p) && JSON.stringify(m.p).length < 4096) {
      const r = rooms.get(m.r);
      if ('n' in m.p) m.p.n = publicName(w.id,m.p.n);
      r.set(w, m.p);
      const s = JSON.stringify({ t: 'peer', r: m.r, peer: w.peer, by: w.id, p: m.p });
      for (const o of r.keys()) if (o !== w && o.readyState === 1 && o.bufferedAmount < 5e5) o.send(s);
    }
  });
}
// one odd message must never take the world down
function safeWrite(w, path, data) {
  try {
    return write(w, path, data);
  } catch (e) {
    console.error('A write failed:', e);
    return 'something went wrong';
  }
}
function write(w, p, d) {
  if (p === 'players/' + w.id) {
    if (Date.now() - w.wrote < 400) return 'slow down';
    if (!world.players[w.id] && Object.keys(world.players).length >= MAX_PLAYERS) return 'the chain is full';
    if (JSON.stringify(d)?.length > 48_000) return 'too large';
    const e = checkPlayer(w.id, d, world.players) || checkBlocks(d, classic.knows);
    if (e) {
      console.warn('refused', w.id.slice(0, 8), e);
      return e;
    }
    const old = world.players[w.id];
    w.wrote = Date.now();
    world.players[w.id] = {
      ...d,
      n: publicName(w.id,d.n),
      born: old?.born || Date.now(),
      at: Date.now(),
      wa: world.wallets[w.id],
      sl: world.seals[w.id],
      rc: world.race[w.id] || null,
    };
    dirty = true;
    all({ t: 'doc', id: w.id, d: world.players[w.id] });
    return '';
  }
  if (p === `data/users/${w.id}/save`) {
    if (!isObj(d) || typeof d.s !== 'string' || d.s.length > 220_000) return 'bad save';
    world.saves[w.id] = { s: d.s, t: +d.t || 0 };
    dirty = true;
    return '';
  }
  if (p === 'mod/hidden' && ADMINS.has(w.id)) {
    world.hidden = (Array.isArray(d?.ids) ? d.ids : []).filter(i => HEX.test(i)).slice(0, 5000);
    dirty = true;
    all({ t: 'hidden', ids: world.hidden });
    return '';
  }
  return 'not yours';
}
setInterval(() => {
  for (const w of wss.clients) {
    if (!w.alive) {
      w.terminate();
      continue;
    }
    w.alive = false;
    w.ping();
  }
}, 30_000).unref();

/* ---------- proofs ---------- */
async function anchor() {
  const notes = Object.keys(world.stamps),
    list = [...heads(world.players), ...notes.map(noteLine)].sort(),
    memo = memoOf(list);
  if (!memo || memo === anchors.at(-1)?.a.memo) return null;
  const a = { t: Date.now(), n: list.length, memo, heads: list, block: classic.now(), sig: '', state: MODE };
  if (MODE === 'send')
    try {
      a.state = (
        await publishProof(memo, s => {
          a.sig = s;
        })
      ).state;
    } catch (e) {
      console.error(e.refused || !a.sig ? 'The proof was not sent:' : 'The proof may not have arrived:', e.message);
      if (!a.sig || e.refused) return null;
      a.state = await status(a.sig, 5);
    }
  if (a.state === 'failed') return null;
  if (a.sig) a.slot = (await readProof(a.sig, memo).catch(() => null))?.slot || 0;
  const line = JSON.stringify(a);
  fs.appendFileSync(ANCHORS, line + '\n'); // first on disk, then in memory
  remember(a, Buffer.byteLength(line));
  for (const h of notes) delete world.stamps[h];
  dirty = true;
  console.log(a.state, memo, a.sig);
  return a;
}
setInterval(() => anchor().catch(e => console.error(e)), EVERY).unref();
for (const s of ['SIGINT', 'SIGTERM'])
  process.on(s, () => {
    flush();
    for (const w of wss.clients) w.close(1001, 'restart'); // players come back by themselves
    process.exit(0);
  });
server.listen(PORT, HOST, () => console.log(`HARBOR BLOCKS on http://${HOST}:${PORT} (proofs: ${MODE}, every ${EVERY / 60_000} min)`));
