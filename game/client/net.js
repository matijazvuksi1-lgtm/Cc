// Connects the game to its own server. It offers the same three services the game already uses:
// a shared book of cities (db), who is here (room) and who you are (user).
(() => {
  window.__server = true;
  const hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  const idb = () =>
    new Promise((y, n) => {
      const r = indexedDB.open('classic-city-id', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('k');
      r.onsuccess = () => y(r.result);
      r.onerror = () => n(r.error);
    });
  async function identity() {
    // the private key never leaves this browser and cannot be exported. A recovery code lets another key open the same city
    const db = await idb(),
      ask = q =>
        new Promise((y, n) => {
          q.onsuccess = () => y(q.result);
          q.onerror = () => n(q.error);
        });
    let k = await ask(db.transaction('k').objectStore('k').get('me'));
    if (!k) {
      k = await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify']);
      await ask(db.transaction('k', 'readwrite').objectStore('k').put(k, 'me'));
    }
    return k;
  }
  const S = {
    ws: null,
    id: null,
    admin: false,
    docs: { players: new Map(), mod: new Map() },
    save: null,
    subs: [],
    rooms: new Map(),
    wait: new Map(),
    asks: new Map(),
    n: 0,
    peer: '',
    ready: null,
  };
  const snap = (id, d) => ({
    id,
    exists: d !== undefined && d !== null,
    data: () => d ?? undefined,
    metadata: { fromCache: false, hasPendingWrites: false },
  });
  const fire = c => {
    for (const f of S.subs) if (f.c === c) f.cb({ docs: [...S.docs[c]].map(([i, d]) => snap(i, d)), metadata: { fromCache: false } });
  };
  const me = r => ({
    peer: S.peer,
    by: S.id,
    isMe: true,
    sameTab: true,
    kind: 'viewer',
    guest: false,
    presence: r.mine,
    updatedAt: Date.now(),
  });
  const peers = r => [me(r), ...r.peers.values()],
    tell = r => {
      const p = peers(r);
      r.cbs.forEach(f => f({ peers: p, joined: [], left: [], updated: [] }));
    };
  const put = (r, m) =>
    r.peers.set(m.peer, {
      peer: m.peer,
      by: m.by,
      isMe: m.by === S.id,
      sameTab: false,
      kind: 'viewer',
      guest: false,
      presence: m.p || {},
      updatedAt: Date.now(),
    });
  const send = m => {
    if (S.ws?.readyState === 1) S.ws.send(JSON.stringify(m));
  };
  // the newest finalized block of Solana Classic, as the server read it
  const chain = m =>
    window.dispatchEvent(new CustomEvent('classic-chain', { detail: { s: m.s, h: m.h, own: !!m.own, t: Date.now() - (m.ago || 0) } }));
  function setWallet(value) {
    if (value?.addr === window.__linkedWallet?.addr) return;
    window.__linkedWallet = value;
    window.dispatchEvent(new CustomEvent('wallet-state'));
  }
  let tries = 0;
  async function open() {
    const key = await identity(),
      pub = hex(await crypto.subtle.exportKey('raw', key.publicKey));
    return new Promise((done, fail) => {
      const ws = (S.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'));
      ws.onmessage = async e => {
        const m = JSON.parse(e.data);
        if (m.t === 'hello') {
          S.peer = m.peer;
          send({
            t: 'auth',
            key: pub,
            sig: hex(await crypto.subtle.sign('Ed25519', key.privateKey, new TextEncoder().encode('classiccity-login:' + m.nonce))),
          });
        } else if (m.t === 'world') {
          tries = 0;
          S.id = m.id;
          setWallet(m.wallet);
          S.admin = m.admin;
          S.save = m.save;
          S.docs.players = new Map(Object.entries(m.players));
          S.docs.mod = new Map([['hidden', { ids: m.hidden }]]);
          for (const [n, r] of S.rooms) {
            r.peers.clear();
            send({ t: 'join', r: n });
            send({ t: 'here', r: n, p: r.mine });
          }
          fire('players');
          fire('mod');
          if (m.chain) chain(m.chain);
          done();
        } else if (m.t === 'wallet-state') setWallet(m.wallet);
        else if (m.t === 'chain') chain(m);
        else if (m.t === 'doc') {
          m.d ? S.docs.players.set(m.id, m.d) : S.docs.players.delete(m.id);
          fire('players');
        } else if (m.t === 'hidden') {
          S.docs.mod.set('hidden', { ids: m.ids });
          fire('mod');
        } else if (m.t === 'answer') {
          S.asks.get(m.n)?.(m.a);
          S.asks.delete(m.n);
        } else if (m.t === 'ack') {
          const w = S.wait.get(m.n);
          S.wait.delete(m.n);
          m.err ? w?.n({ code: m.err === 'slow down' ? 'unavailable' : 'refused', message: m.err }) : w?.y();
        } else {
          const r = S.rooms.get(m.r);
          if (!r) return;
          if (m.t === 'room') m.peers.forEach(p => put(r, p));
          if (m.t === 'peer') put(r, m);
          if (m.t === 'left') r.peers.delete(m.peer);
          tell(r);
        }
      };
      ws.onclose = e => {
        if (e.code === 4009) {
          const notice = document.createElement('dialog');
          notice.style.cssText='max-width:min(420px,90vw);padding:24px;color:white;background:#16252b;margin:auto;pointer-events:auto';
          notice.textContent='Another wallet is active on this browser or network. Close its game or unlink it, then retry. ';
          const retry=document.createElement('button');
          retry.textContent='Retry';
          retry.onclick=()=>location.reload();
          notice.oncancel=event=>event.preventDefault();
          notice.append(retry);document.body.append(notice);notice.showModal();
        }
        for (const w of S.wait.values()) w.n({ code: 'unavailable', message: 'offline' });
        S.wait.clear();
        for (const f of S.asks.values()) f({ err: 'The game server is offline.' });
        S.asks.clear();
        for (const r of S.rooms.values()) {
          r.peers.clear();
          tell(r);
        }
        fail(new Error('offline'));
        if (e.code !== 4009) setTimeout(() => open().catch(() => {}), Math.min(20000, 800 * 2 ** tries++) + Math.random() * 600);
      };
    });
  }
  const set = (path, data) =>
    new Promise((y, n) => {
      if (S.ws?.readyState !== 1) return n({ code: 'unavailable', message: 'offline' });
      const k = ++S.n;
      S.wait.set(k, { y, n });
      send({ t: 'set', n: k, path, data });
    });
  const db = {
    doc: p => ({
      set: d => set(p, d),
      get: async () => {
        const [c, i] = p.split('/');
        return snap(p.split('/').pop(), p.startsWith('data/users/') ? S.save : S.docs[c]?.get(i));
      },
    }),
    collection: c => ({
      limit() {
        return this;
      },
      onSnapshot(cb) {
        S.subs.push({ c, cb });
        setTimeout(() => fire(c));
        return () => {};
      },
    }),
  };
  function room(name) {
    const r = { mine: {}, peers: new Map(), cbs: [] };
    S.rooms.set(name, r);
    send({ t: 'join', r: name });
    let due = null;
    const push = () => {
      due = null;
      send({ t: 'here', r: name, p: r.mine });
    };
    return {
      presence: async q => {
        for (const k in q) q[k] === null && k !== 'w' && k !== 'q' ? delete r.mine[k] : (r.mine[k] = q[k]);
        due ??= setTimeout(push, 45);
      },
      peers: () => peers(r),
      onPeers(f) {
        r.cbs.push(f);
        setTimeout(() => tell(r));
        return () => {};
      },
      connected: () => S.ws?.readyState === 1,
      leave: async () => {
        S.rooms.delete(name);
        send({ t: 'leave', r: name });
      },
      join: async n => room(n),
    };
  }
  // questions about real wallets and the real chain
  window.__ask = (q, more = {}) =>
    new Promise(y => {
      if (S.ws?.readyState !== 1) return y({ err: 'The game server is offline.' });
      const n = ++S.n;
      S.asks.set(n, y);
      send({ ...more, t: 'ask', q, n });
    });
  let lobby = null;
  const start = (S.ready = open());
  window.claude = {
    use: async k => {
      try {
        await start;
      } catch {
        return null;
      }
      return { db, user: { id: async () => S.id, isOwner: async () => S.admin }, room: (lobby ??= room('lobby')) }[k] || null;
    },
  };
})();
