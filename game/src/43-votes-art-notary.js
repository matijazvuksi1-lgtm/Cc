/* ================= Votes, art and the notary ================= */
function voteTab(B, off) {
  B.replaceChildren(
    para(
      'Everybody decides how the common world works. Each vote weighs 10 plus the SOLC you have at stake. The result applies to all cities at once.',
    ),
    off,
    ...LAWS.map(q => {
      const w = tally(q.k),
        s = w.reduce((a, b) => a + b, 0) || 1,
        on = lawOf(q.k);
      return el(
        'div',
        { class: 'cd' },
        el('b', {}, q.n),
        el('em', {}, q.t),
        ...q.o.map((o, i) =>
          el(
            'div',
            { class: 'opt' },
            btn(
              o + (G.vo[q.k] === i ? ' · your vote' : ''),
              () => {
                vote(q.k, i);
                drawSoc();
              },
              G.vo[q.k] === i,
              i === on ? 'go' : '',
            ),
            el('div', { class: 'barr' }, el('i', { style: `width:${(w[i] / s) * 100}%` })),
            el('span', {}, Math.round(w[i]).toLocaleString('en')),
          ),
        ),
      );
    }),
    fineP('The green button is in force right now. The first settings start with a weight of 100.'),
  );
}
function artTab(B, off) {
  const o = others()
      .filter(p => p.ed)
      .sort((a, b) => b.ed.t - a.ed.t)
      .slice(0, 60),
    mine = Object.values(G.co),
    i = el('input', { id: 'edn', maxLength: 20, placeholder: 'Title' }),
    p = el('input', { id: 'edp', type: 'number', min: 1, max: 200, value: 20, 'aria-label': 'Price in SOLC' });
  B.replaceChildren(
    para(
      `Mint the painting on your gallery wall as an edition of ${EDN}. Others collect a copy and hang it in their own gallery. The artist gets 95%.`,
    ),
    off,
    has('gallery')
      ? G.mural
        ? el(
            'div',
            { class: 'cd row' },
            picture(imS(G.mural)),
            el(
              'div',
              {},
              el(
                'b',
                {},
                G.ed ? `"${G.ed.n}", ${copies(N.uid || 'me', G.ed.t)} of ${EDN} sold at ${G.ed.p} SOLC` : 'Your wall is not minted yet',
              ),
              el(
                'div',
                { class: 'form' },
                i,
                p,
                btn(
                  G.ed ? 'Mint a new edition' : 'Mint it',
                  () => {
                    mintArt(i.value, p.value);
                    drawSoc();
                  },
                  !N.uid,
                  'go',
                ),
              ),
            ),
          )
        : fineP('Paint your wall first: go inside your Gallery.')
      : fineP('Build a Gallery to paint and to hang what you collect.'),
    el('h3', {}, 'On the market'),
    o.length
      ? el(
          'div',
          { class: 'cols' },
          ...o.map(q => {
            const c = copies(q.id, q.ed.t),
              own = G.co[q.id]?.t === q.ed.t;
            return el(
              'div',
              { class: 'cd' },
              picture(q.ed.im, 120),
              el('b', {}, `"${q.ed.n}"`),
              el('em', {}, `By ${q.n}. ${c} of ${EDN} sold.`),
              btn(
                own ? 'Yours' : c >= EDN ? 'Sold out' : `Collect for ${q.ed.p} SOLC`,
                () => {
                  collect(q);
                  drawSoc();
                },
                own || c >= EDN || G.res.solc < q.ed.p || !N.uid,
                'go',
              ),
            );
          }),
        )
      : fineP('Nobody has minted anything yet.'),
    ...(mine.length
      ? [
          el('h3', {}, 'Your collection'),
          el(
            'div',
            { class: 'cols' },
            ...mine.map(c => el('div', { class: 'cd' }, picture(c.im, 96), el('b', {}, `"${c.n}"`), el('em', {}, `By ${c.by}`))),
          ),
        ]
      : []),
  );
}
/* the notary: the fingerprint of any file goes into your hash chain, and on the server version onto Solana Classic */
const NTR = { last: null, note: '', rc: {} };
async function hashOf(data) {
  const b = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  if (window.crypto?.subtle) return hexOf(await crypto.subtle.digest('SHA-256', b));
  return sha(b);
}
const hexOf = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join('');
function stampNote(h, name) {
  if (!/^[0-9a-f]{64}$/.test(h)) return null;
  const old = G.nt.find(q => q.h === h);
  if (old) return old;
  const prev = G.ledger.at(-1)?.h || GEN;
  entry('notary ' + h);
  const e = G.ledger.at(-1),
    r = { h, n: str(name, 40), t: Date.now(), e: G.len, s: wSlot(), p: prev, d: e.d, x: e.h };
  G.nt.push(r);
  if (G.nt.length > 60) G.nt.shift();
  xp(12);
  tick('note', 1);
  save();
  pubT = Math.min(pubT, 1);
  if (window.__server) askStamp(r);
  return r;
}
async function askStamp(r) {
  const a = await window.__ask('stamp', { h: r.h });
  NTR.rc[r.h] = a;
  redrawNote();
}
async function askReceipt(h) {
  const a = await window.__ask('receipt', { h });
  NTR.rc[h] = a;
  redrawNote();
  return a;
}
const redrawNote = () => {
  if (!$('soc').hidden && tab === 'note') drawSoc();
};
function receipt(r) {
  const a = NTR.rc[r.h],
    o = {
      what: 'Harbor Blocks notary receipt',
      sha256: r.h,
      file: r.n || undefined,
      city: G.k,
      time: new Date(r.t).toISOString(),
      solanaClassicSlot: r.s,
      slotIsEstimated: !liveNow() || undefined,
      entry: { number: r.e, previous: r.p, hashes: r.d, text: 'notary ' + r.h, hash: r.x },
      howToCheck: 'Take "previous", apply SHA-256 "hashes" times to the raw 32 bytes, then SHA-256 of "<hex>|<text>". The result must be "hash".',
      ...(a && a.path ? { proof: a } : {}),
    },
    u = URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' })),
    l = el('a', { href: u, download: `receipt-${r.h.slice(0, 10)}.json` });
  document.body.append(l);
  l.click();
  l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
function noteTab(B) {
  const f = el('input', { id: 'ntf', type: 'file', 'aria-label': 'Choose a file' }),
    x = el('input', { id: 'ntx', maxLength: 2000, placeholder: 'Or type a sentence' }),
    can = has('docs'),
    run = async (get, name) => {
      NTR.note = 'Working out the fingerprint';
      drawSoc();
      try {
        const h = await hashOf(await get()),
          was = G.nt.find(q => q.h === h);
        NTR.last = h;
        if (was) {
          NTR.note = `Already in your book since ${new Date(was.t).toLocaleString('en')}. The content has not changed by a single letter.`;
        } else if (!can) NTR.note = 'Not in your book. Build a Library to add it.';
        else {
          stampNote(h, name);
          NTR.note = 'In your book.';
        }
      } catch {
        NTR.note = 'This file could not be read.';
      }
      drawSoc();
    };
  f.onchange = () => {
    const q = f.files[0];
    if (!q) return;
    if (q.size > 2e8) {
      NTR.note = 'Files up to 200 MB.';
      return drawSoc();
    }
    run(() => q.arrayBuffer(), q.name);
  };
  const ok = window.__server;
  B.replaceChildren(
    para(
      'Prove that a file existed today: a contract, a design, a piece of code. Your browser works out its fingerprint. Only the fingerprint is kept, the file never leaves your device.',
    ),
    el(
      'div',
      { class: 'cd' },
      el('b', {}, 'Stamp or check'),
      el(
        'em',
        {},
        can
          ? 'Choose the same file again at any time to see when you stamped it.'
          : 'You can check here. To stamp something new, build a Library.',
      ),
      el('div', { class: 'form' }, f),
      el(
        'div',
        { class: 'form' },
        x,
        btn(
          'Stamp the text',
          () => {
            if (x.value.trim()) run(() => x.value, '');
          },
          false,
          'go',
        ),
      ),
      NTR.note ? el('p', { role: 'status' }, NTR.note) : '',
      NTR.last ? el('code', { class: 'root' }, NTR.last) : '',
    ),
    fineP(
      ok
        ? 'The server puts all new fingerprints together into one line and writes it to the chain. Your receipt then proves your file with a handful of hashes, and anyone can check it without this game.'
        : 'On this page the fingerprint goes into your own hash chain, which other cities check and sign. The online server version also writes it to Solana Classic.',
    ),
    ...(G.nt.length
      ? [
          el('h3', {}, 'Your book'),
          el(
            'ul',
            { class: 'notes' },
            ...G.nt
              .slice()
              .reverse()
              .map(r => {
                const a = NTR.rc[r.h];
                return el(
                  'li',
                  {},
                  el('b', {}, (r.n || 'A text') + ' '),
                  `Entry ${r.e}, ${new Date(r.t).toLocaleString('en')}. ${ok ? (a?.sig ? `On ${cName()}${a.slot ? `, slot ${n1(a.slot)}` : ''}.` : a?.path ? 'In a proof of the server.' : a?.err ? a.err : a?.pending ? 'Waiting for the next proof.' : '') : ''}`,
                  el('code', { class: 'root' }, r.h),
                  el(
                    'div',
                    { class: 'two' },
                    btn('Download the receipt', () => receipt(r)),
                    ok ? btn('Ask the server', () => askReceipt(r.h)) : '',
                  ),
                );
              }),
          ),
        ]
      : []),
  );
}
/* where the money of your city goes, minute by minute */
function budget() {
  if (!FW) return [];
  const m = x => `${(x * 60).toFixed(1)}`,
    miss = Object.entries(FW.miss)
      .filter(q => q[1] * 60 > 0.3 && q[0] !== 'rent')
      .sort((a, b) => b[1] - a[1])[0],
    fix = {
      food: 'Build a Farm or raise its level',
      shop: 'Build a Shop or a Cafe',
      fun: 'Build a Gallery, a Clinic, a School or an Arena',
      fee: 'Build a Validator',
    }[miss?.[0]],
    wg = EL ? EL.w.reduce((a, q) => a + q[1], 0) * city.eff * EC.wage : 0,
    up = G.b.reduce((a, b) => a + (TYPE[b.id].g !== 'deco' && up1(b) ? EC.keep * lvl(b) : 0), 0),
    till = FW.rent + FW.food + FW.shop + FW.fun + FW.fee * 0.5,
    net = till - wg - up;
  return [
    el('h3', {}, 'Your city, SOLC a minute'),
    el(
      'div',
      { class: 'cd' },
      el('b', {}, `${Math.round(FW.local * 100)}% of what people spend stays in town`),
      el('div', { class: 'barr' }, el('i', { style: `width:${FW.local * 100}%` })),
      el(
        'em',
        {},
        miss
          ? `${m(miss[1])} a minute leaves town for ${{ food: 'food', shop: 'shopping', fun: 'going out', fee: 'network fees' }[miss[0]]}. ${fix}.`
          : 'Your city can offer everything people need.',
      ),
    ),
    el(
      'div',
      { class: 'cols n' },
      ...[
        ['People have saved', G.hh.toFixed(0)],
        ['Support from the reserve', m(FW.basic)],
        ['Wages you pay', m(wg)],
        ['Rent', m(FW.rent)],
        ['Food', m(FW.food)],
        ['Shops', m(FW.shop)],
        ['Going out', m(FW.fun)],
        ['Network fees', m(FW.fee)],
        ['Repairs', m(up)],
        ['Left for you', m(net)],
      ].map(([a, b]) => el('div', { class: 'cd' }, el('b', {}, b), el('em', {}, a))),
    ),
  ];
}
function worldMoney() {
  const o = others(),
    hold = holdings() + o.reduce((a, p) => a + p.hold, 0),
    pl = pools(),
    R1 = Math.max(0, SUPPLY - hold - pl),
    L = [
      ['Reserve', R1],
      ['In the hands of players', hold],
      ['Locked in player coins', pl],
      ['All SOLC', R1 + hold + pl],
    ];
  return [
    el('h3', {}, 'The whole world'),
    el('div', { class: 'barr' }, el('i', { style: `width:${(R1 / SUPPLY) * 100}%` })),
    pairs(L.map(([a, b]) => [a, Math.round(b).toLocaleString('en')])),
    pairs([
      ['Support right now', fl >= 0.999 ? 'full' : `${Math.round(fl * 100)}%`],
      ['Your share, by what you hold', `${Math.round(aid(holdings()) * 100)}%`],
      ['At stake', Math.round(allStaked()).toLocaleString('en')],
      ['Yield on stake', `${(dayYield() * 100).toFixed(2)}% a day`],
    ]),
  ];
}
