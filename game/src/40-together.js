/* ================= Together ================= */
const el = (t, p = {}, ...c) => {
  const n = document.createElement(t);
  for (const k in p)
    k === 'class' ? (n.className = p[k]) : k.startsWith('on') ? (n[k] = p[k]) : k in n ? (n[k] = p[k]) : n.setAttribute(k, p[k]);
  n.append(...c);
  return n;
};
let tab = 'people';
/* name, and how far a city has to be before the page shows up by itself */
const TABS = {
  people: ['People', 0],
  race: ['Race', 0],
  crew: ['Community', 4],
  give: ['Genesis', 10],
  board: ['Board', 4],
  proof: ['Proof of History', 5],
  real: ['Wallet', 0],
  sat: ['Sat Rush', 0],
  chain: ['Blocks', 16],
  eco: ['Economy', 12],
  note: ['Notary', 20],
  art: ['Art', 20],
  vote: ['Votes', 20],
};
function social(t) {
  if (!play) return;
  if (place1) endPlace();
  shutAll();
  if (t) tab = t;
  halt();
  $('soc').hidden = false;
  drawSoc();
  refreshRewardPanel();
  $('soc').scrollTop = 0;
}
const btn = (x, f, d, c = '') => el('button', { onclick: f, disabled: !!d, class: c }, x),
  cap1 = s => s[0].toUpperCase() + s.slice(1),
  online = k => N.lobby.filter(p => p.presence.b === k && !p.sameTab).length;
function drawSoc() {
  $('tabs').replaceChildren(
    ...Object.entries(TABS)
      .filter(([k, [, n]]) => (k !== 'real' || !window.__solo) && (k !== 'sat' || myWallet()) && (G.step >= n || k === tab))
      .map(([k, [n]]) =>
        btn(
          n,
          () => {
            tab = k;
            drawSoc();
            refreshRewardPanel();
          },
          false,
          k === tab ? 'on' : '',
        ),
      ),
  );
  const B = $('socB'),
    o = others(),
    solo = !N.db || !N.uid;
  const say1 = t => el('p', { class: 'fine' }, t),
    off = say1(
      solo
        ? window.__server
          ? 'The game server cannot be reached. Your city is saved on this device.'
          : window.__solo
            ? 'Offline mode saves in this browser. Choose Save & exit under Your city to return to the start screen.'
            : 'You are playing alone right now. Sign in to Claude and have the owner share this page with you to join the common world.'
        : N.write
          ? ''
          : 'You can look around, but this page only lets invited editors save to the common world.',
    );
  if (tab === 'race') return raceTab(B);
  if (tab === 'chain') return chainTab(B);
  if (tab === 'vote') return voteTab(B, off);
  if (tab === 'art') return artTab(B, off);
  if (tab === 'note') return noteTab(B);
  if (tab === 'sat') return satTab(B);
  if (tab === 'real') return realTab(B);
  if (tab === 'people') {
    B.replaceChildren(
      el(
        'p',
        {},
        `${N.lobby.length > 1 ? N.lobby.length + ' players online' : 'Nobody else is online right now'}. ${o.length + 1} ${o.length ? 'cities' : 'city'} on the chain.${G.step < 20 ? ' More pages open here as your city grows.' : ''}`,
      ),
      off,
      ...(window.__server && N.uid ? [btn('Invite a friend', invite, false, 'go')] : []),
      ...newsList(),
      el(
        'div',
        { class: 'cols' },
        ...o
          .sort((a, b) => b.pop - a.pop)
          .slice(0, 60)
          .map(p => {
            const s = validSigns(p.id, p.hs, p.len),
              q = Math.max(1, Math.min(3, o.length)),
              did = G.signs[p.id]?.i === p.len,
              on = N.lobby.some(x => x.by === p.id || x.presence.u === p.id);
            return el(
              'div',
              { class: 'cd' },
              el('b', {}, `${p.n}${p.dn ? ` · ${p.dn}.classic` : ''}${on ? ' · online' : ''}`),
              el(
                'em',
                {},
                `Block ${p.k}. Level ${p.lv}, ${p.pop} people${p.in && crewOf(p.in) ? `, ${crewOf(p.in).n}` : ''}. ${s >= q ? 'Verified by others.' : `${s} of ${q} signatures.`}${p.sl ? ` Sealed on ${cName()} in slot ${n1(p.sl.slot)}.` : ''}`,
              ),
              el(
                'div',
                { class: 'two' },
                btn('Visit', () => go(p.k)),
                btn(
                  did ? 'Signed' : 'Check and sign',
                  () => {
                    if (!p.len || !checkCity(p)) return say('Their history does not add up.', 'Do not sign it.');
                    G.signs[p.id] = { i: p.len, h: p.head.slice(0, 16) };
                    tick('sign', 1);
                    xp(20);
                    publish();
                    drawSoc();
                    say(
                      'Signed',
                      `You replayed ${p.tail.l.reduce((a, e) => a + e.d, 0).toLocaleString('en')} hashes of ${p.n}'s history.`,
                      4,
                    );
                  },
                  did || !p.len,
                ),
                btn('Send 10 wood', () => gift(p, 'wood', 10), G.res.wood < 10),
                btn('Send 20 SOLC', () => gift(p, 'solc', 20), G.res.solc < 20),
                btn(
                  'Mute',
                  () => {
                    G.mut.push(p.id);
                    drawSoc();
                  },
                  G.mut.includes(p.id),
                ),
                ...sealBit(p),
                ...(N.own
                  ? [
                      btn('Hide for all', async () => {
                        try {
                          await N.db.doc('mod/hidden').set({ ids: [...N.hid, p.id] });
                        } catch {}
                        drawSoc();
                      }),
                    ]
                  : []),
              ),
            );
          }),
      ),
    );
  }
  if (tab === 'crew') {
    const all = [...o.filter(p => p.crew).map(p => [p.id, p.crew]), ...(G.crew && N.uid ? [[N.uid, G.crew]] : [])],
      mem = id => o.filter(p => p.in === id).length + (G.in === id ? 1 : 0),
      pts = id => o.filter(p => p.in === id).reduce((a, p) => a + points(p.give), 0) + (G.in === id ? points(G.give) : 0),
      me = G.in && crewOf(G.in);
    const name = el('input', { id: 'cn', maxLength: 22, placeholder: 'Community name' }),
      mot = el('input', { id: 'cm', maxLength: 80, placeholder: 'What are you building together?' });
    B.replaceChildren(
      el(
        'p',
        {},
        me
          ? `You belong to ${me.n}. Each fellow member adds 4% to your city income, up to 20%.`
          : 'Join a community, or start one. Each fellow member adds 4% to your city income, up to 20%.',
      ),
      off,
      ...(me
        ? [
            btn('Leave ' + me.n, () => {
              if (G.in === N.uid) G.crew = null;
              G.in = '';
              publish();
              drawSoc();
            }),
          ]
        : [
            el(
              'div',
              { class: 'form' },
              name,
              mot,
              btn(
                'Start a community',
                () => {
                  const n = noLinks(str(name.value, 22)).trim();
                  if (n.length < 3 || !N.uid) return;
                  G.crew = { n, c: (Math.random() * 4) | 0, m: noLinks(str(mot.value, 80)) };
                  G.in = N.uid;
                  xp(30);
                  entry('found community');
                  publish();
                  drawSoc();
                },
                !N.uid,
                'go',
              ),
            ),
          ]),
      el(
        'div',
        { class: 'cols' },
        ...all
          .sort((a, b) => pts(b[0]) - pts(a[0]))
          .map(([id, c]) =>
            el(
              'div',
              { class: 'cd' },
              el('b', {}, el('i', { style: 'background:' + NE[c.c] }), ' ' + c.n),
              el(
                'em',
                {},
                `${c.m || 'No motto yet.'} ${mem(id)} ${mem(id) === 1 ? 'member' : 'members'}, ${Math.round(pts(id))} points given to Genesis.`,
              ),
              btn(
                G.in === id ? 'Your community' : 'Join',
                () => {
                  if (G.crew && G.in === N.uid) G.crew = null;
                  G.in = id;
                  xp(20);
                  publish();
                  drawSoc();
                },
                G.in === id,
              ),
            ),
          ),
      ),
    );
  }
  if (tab === 'give') {
    const l = worldLv(),
      p = worldPts(),
      a = needPts(l),
      b = needPts(l + 1);
    B.replaceChildren(
      el(
        'p',
        {},
        `Genesis is level ${l}. Everyone gives, everyone earns: +${Math.round(100 * lawV('gen') * Math.min(10, l))}% income for every city. Next level at ${b} points.`,
      ),
      el('div', { class: 'barr' }, el('i', { style: `width:${Math.max(2, Math.min(100, ((p - a) / (b - a)) * 100))}%` })),
      el(
        'p',
        { class: 'fine' },
        `${Math.round(p)} points given by all, ${Math.round(points(G.give))} by you.${HERE.k ? ' Go to Genesis to give.' : ''}`,
      ),
      el(
        'div',
        { class: 'cols' },
        ...Object.keys(WT).map(k =>
          el(
            'div',
            { class: 'cd' },
            el('b', {}, cap1(RES[k].n)),
            el('em', {}, `You have ${Math.floor(G.res[k])}. Each is worth ${WT[k]}.`),
            el(
              'div',
              { class: 'two' },
              ...[10, 50].map(n =>
                btn(
                  'Give ' + n,
                  () => {
                    if (G.res[k] < n || HERE.k) return;
                    G.res[k] -= n;
                    G.give[k] = (G.give[k] || 0) + n;
                    xp((n * WT[k]) / 3);
                    tick('give', n);
                    const L = worldLv();
                    if (L > l) {
                      monument(L);
                      sfx.build();
                      entry(`genesis level ${L}`);
                      say(`Genesis is level ${L}`, 'Everyone earns more now.', 4);
                    } else sfx.coin(3);
                    publish();
                    save();
                    drawSoc();
                  },
                  G.res[k] < n || HERE.k !== 0,
                ),
              ),
            ),
          ),
        ),
      ),
      ...(HERE.k ? [btn('Go to Genesis', () => go(0), false, 'go')] : []),
    );
  }
  if (tab === 'board') {
    const inp = el('input', { id: 'bp', maxLength: 160, placeholder: 'Write one note for everybody', value: G.post?.x || '' }),
      ps = o
        .filter(p => p.post?.x)
        .map(p => [p.n, p.post])
        .concat(G.post?.x ? [[G.name, G.post]] : [])
        .sort((a, b) => b[1].t - a[1].t);
    B.replaceChildren(
      el('p', {}, 'One note per player. A new note replaces your old one.'),
      off,
      el(
        'div',
        { class: 'form' },
        inp,
        btn(
          'Pin it',
          () => {
            const x = noLinks(str(inp.value, 160)).trim();
            G.post = x ? { t: Date.now(), x } : null;
            publish();
            drawSoc();
          },
          !N.uid,
          'go',
        ),
      ),
      el('p', { class: 'fine' }, 'Links are removed. Nobody here needs your seed phrase or private key.'),
      el('ul', { class: 'notes' }, ...ps.slice(0, 60).map(([n, p]) => el('li', {}, el('b', {}, n + ' '), p.x))),
    );
  }
  if (tab === 'eco') {
    B.replaceChildren(
      el(
        'p',
        {},
        "One fixed supply of 10 million. No SOLC is ever made up: every coin sits in the reserve, in somebody's hands or in a pool. The reserve supports small cities and thin purses first, and what people spend out of town goes back to it. So it never runs dry.",
      ),
      ...budget(),
      ...worldMoney(),
      el('h3', {}, 'Real SOLC'),
      el('p', {}, 'SOLC in the game is play money with no value. Your real SOLC stays in your wallet.'),
      btn('Open the real chain', () => social('real')),
      el('p', { class: 'fine' }, 'SOLC mint shown on solanaclassic.io: 9Dhqtqn6CbMobNBcEZVDD6MUNJjsxdx4RNrtKWAUSoLC'),
    );
  }
  if (tab === 'proof') {
    const r = worldRoot(),
      inp = el('input', { id: 'pf', placeholder: 'Paste a published proof here' }),
      out = el('p', { class: 'fine' }, ' '),
      res = el('p', { class: 'fine' }, ' '),
      N1 = n => n.toLocaleString('en');
    B.replaceChildren(
      el(
        'div',
        { class: 'cd' },
        el(
          'b',
          {},
          liveNow() ? (CH.own ? 'In step with a practice chain' : 'In step with Solana Classic') : 'Estimated Solana Classic time',
        ),
        el(
          'em',
          {},
          liveNow()
            ? `Finalized slot ${N1(CH.real)}. Every minute its block hash goes into your own chain. So everything you do after it provably happened after that block.`
            : `Last real reading: slot ${N1(CH.real)}, ${new Date(CH.at).toUTCString().slice(5, 22)} UTC. This page cannot reach the chain, so it counts on from there. The online server version reads the chain live.`,
        ),
        ...(CH.h && liveNow() ? [el('code', { class: 'root' }, CH.h)] : []),
        el('em', {}, 'Day and night and stake rewards follow these slots. A city day is 1,600 slots.'),
      ),
      el(
        'p',
        {},
        'Your browser runs a real hash chain, 1,000 SHA-256 hashes a second, each made from the one before. What you do is mixed in. So anyone can see in which order it happened, and how much work lies in between.',
      ),
      el(
        'div',
        { class: 'cols n' },
        ...[
          ['Your hashes', G.poh.n.toLocaleString('en')],
          ['Your slots', G.poh.t.toLocaleString('en')],
          ['Entries', G.len],
          ['Blocks mixed in', G.ledger.filter(e => /^block /.test(e.w)).length],
        ].map(([a, b]) => el('div', { class: 'cd' }, el('b', {}, String(b)), el('em', {}, a))),
      ),
      el(
        'div',
        { class: 'form' },
        btn(
          'Replay my last entries',
          () => {
            const [L, h] = lastOf(12);
            if (!L.length || !h) return (res.textContent = 'Do something first, or wait a minute.');
            const t0 = performance.now(),
              q = replay(L, h);
            res.textContent = q.ok
              ? `${q.n.toLocaleString('en')} hashes replayed in ${Math.round(performance.now() - t0)} ms. Every one is correct.`
              : 'The history does not match its hashes.';
          },
          false,
          'go',
        ),
      ),
      res,
      el(
        'ul',
        { class: 'notes' },
        ...G.ledger
          .slice(-8)
          .reverse()
          .map((e, i) =>
            el(
              'li',
              {},
              el('b', {}, `#${G.len - i} `),
              `${label(e.w)}, after ${e.d.toLocaleString('en')} hashes`,
              el('code', { class: 'root' }, e.h),
            ),
          ),
      ),
      el('h3', {}, 'The whole world in one line'),
      el(
        'p',
        {},
        `The fingerprint of ${heads().length} ${heads().length === 1 ? 'city' : 'cities'}. Once it is published in a memo on Solana Classic, nobody can quietly change the past.${o.length ? ` Your city has ${mine1()} of ${quorum()} signatures from others${final1() ? ', which adds 10% to your income' : ''}.` : ''}`,
      ),
      el('code', { class: 'root' }, r ? memo() : 'Build something first.'),
      btn(
        'Copy the memo',
        async e => {
          const b = e.target;
          try {
            await navigator.clipboard.writeText(memo());
            b.textContent = 'Copied';
          } catch {
            b.textContent = 'Could not copy';
          }
        },
        !r,
      ),
      el(
        'div',
        { class: 'form' },
        inp,
        btn('Compare', () => {
          const v = inp.value.trim();
          out.textContent =
            v === memo()
              ? 'It matches. The world is exactly as published.'
              : /^classiccity:v1:\d+:[0-9a-f]{64}$/.test(v)
                ? 'It differs. The world has changed since that proof, as it does all the time.'
                : 'That is not a proof from this game.';
        }),
      ),
      out,
      window.__server
        ? el('div', { id: 'anch' })
        : el(
            'p',
            { class: 'fine' },
            'This page cannot send transactions. The memo is published by the game server, or by you from your own wallet.',
          ),
    );
    if (window.__server)
      fetch('/proof')
        .then(r => r.json())
        .then(p => {
          const h = $('anch');
          if (h)
            h.replaceChildren(
              el('h3', {}, 'Published proofs'),
              el(
                'p',
                { class: 'fine' },
                p.mode === 'send'
                  ? 'The server writes each proof to the chain.'
                  : 'The server is in dry run: proofs are saved, not sent to the chain yet.',
              ),
              el(
                'ul',
                { class: 'notes' },
                ...p.anchors
                  .slice(-8)
                  .reverse()
                  .map(a =>
                    el(
                      'li',
                      {},
                      el('b', {}, new Date(a.t).toLocaleString() + ' '),
                      `${a.n} cities. ${a.sig ? 'Transaction ' + a.sig : 'Not sent.'}`,
                      el('code', { class: 'root' }, a.memo),
                    ),
                  ),
              ),
            );
        })
        .catch(() => {});
  }
}
const checkCity = p => headOk(p) && replay(p.tail.l, p.tail.f).ok;
function gift(p, k, n) {
  if (G.res[k] < n || !N.uid) return;
  G.res[k] -= n;
  const g = G.gift[p.id] || (G.gift[p.id] = {});
  g[k] = (g[k] || 0) + n;
  xp(5);
  tick('gift', 1);
  publish();
  save();
  drawSoc();
  say('Sent', `${n} ${RES[k].n} for ${p.n}.`, 2);
}
$('socX').onclick = () => shutAll();
$('togB').onclick = () => social(G0?.btn === 'togB' ? G0.tab : undefined);
