/* ================= The real chain: only the online server version can reach it ================= */
const SOL9 = n => (n / 1e9).toLocaleString('en', { maximumFractionDigits: 9 }),
  short = a => a.slice(0, 6) + '…' + a.slice(-6),
  txLink = s =>
    el('a', { class: 'lnk', href: SITE + '/explorer/tx/' + s, target: '_blank', rel: 'noopener noreferrer' }, 'See it in the real explorer');
const cName = () => (CH.own ? 'the practice chain' : 'Solana Classic'),
  RL = { bal: null, note: '', job: null, busy: '', chk: {} },
  mySeal = () => (window.__server && N.uid ? N.all.get(N.uid)?.sl : null),
  myWallet = () => (window.__server ? window.__linkedWallet?.addr : null);
addEventListener('wallet-state', () => {
  if (!play) return;
  G.name = window.__linkedWallet?.username || ('Guest ' + (N.uid || '').slice(0,8));
  save();
  N.pr?.();
  drawReal();
});
async function realDo(what, f) {
  if (RL.busy) return;
  RL.busy = what;
  RL.note = '';
  drawReal();
  let r;
  try {
    r = await f();
  } catch {
    r = { err: 'Something went wrong. Nothing was sent.' };
  }
  RL.busy = '';
  if (r?.err) RL.note = r.err;
  drawReal();
  return r;
}
const drawReal = () => {
    if (!$('soc').hidden && tab === 'real') drawSoc();
  },
  readBal = () =>
    realDo('balance', async () => {
      const r = await window.__ask('balance');
      if (!r.err) RL.bal = r.lamports;
      return r;
    });
function sealNow() {
  return realDo('seal', async () => {
    if (G.step < 4 || !G.len) return { err: 'Build your PoH Clock first.' };
    lastDoc = '';
    await publish();
    const r = await window.__ask('seal');
    if (!r.err) RL.job = r;
    return r;
  });
}
function sendSeal() {
  const j = RL.job;
  RL.job = null;
  return realDo('send', async () => {
    const s = await window.__wallet.sign(j.from, j.tx);
    if (s.err) return s;
    RL.note = 'Sent. Waiting for finality on the real chain.';
    const r = await window.__ask('sealed', { tx: s.tx });
    RL.note = '';
    if (!r.err) {
      xp(50);
      entry(`sealed on chain in slot ${r.slot}`);
      sfx.build();
      for (let i = 0; i < 3; i++) burst(V(P.p.x, 3, P.p.z), 40, [GR, YE, CY, '#fff'], 12);
    }
    return r;
  });
}
function realTab(B) {
  const live1 = liveNow(),
    L = [
      el(
        'div',
        { class: 'cd' },
        el('b', {}, live1 ? (CH.own ? 'Connected to a practice chain' : 'Connected to Solana Classic') : 'Not connected to Solana Classic'),
        el(
          'em',
          {},
          live1
            ? `Finalized slot ${n1(CH.real)}. ${CH.own ? 'This is a chain of your own, for trying things out. It is not Solana Classic.' : 'These are blocks of the real chain, read a moment ago.'}`
            : window.__server
              ? 'Live chain data unavailable. The token shop uses Solana separately.'
              : 'This page is not allowed to reach the chain or your wallet. The online server version can.',
        ),
        ...(live1 ? [el('code', { class: 'root' }, CH.h)] : []),
      ),
    ];
  if (!window.__server) {
    L.push(
      el(
        'p',
        {},
        'In the online version you can link your wallet, see your real SOLC, and seal your city on Solana Classic with your own signature.',
      ),
    );
    B.replaceChildren(...L);
    return;
  }
  const wa = myWallet(),
    sl = mySeal(),
    names = window.__wallet.names(),
    b = (x, f, c = '') => btn(x, f, !!RL.busy, c);
  L.push(el('h3', {}, 'Your wallet'));
  if (!wa)
    L.push(
      el(
        'p',
        {},
        names.length
          ? 'Choose a permanent username the first time you link a wallet. Sign a free message to confirm.'
          : 'No Solana wallet found in this browser. Install one that can sign transactions, then reload the page.',
      ),
      el(
        'div',
        { class: 'two' },
        ...names.map(n => b(RL.busy === 'link' ? 'Look at your wallet' : `Link ${n}`, () => realDo('link', () => window.__wallet.link(n)), 'go')),
      ),
      el('p', { class: 'fine' }, 'Nobody here needs your seed phrase or private key.'),
    );
  else
    L.push(
      kv([
        ['Username', window.__linkedWallet.username],
        ['Address', short(wa)],
        ['Real SOLC', RL.bal === null ? 'not read yet' : SOL9(RL.bal)],
      ]),
      el('p', { class: 'fine' }, 'Read only. The game cannot move your real SOLC, and it has no value inside the game.'),
      el(
        'div',
        { class: 'two' },
        b(RL.busy === 'balance' ? 'Reading' : 'Read my balance', readBal),
        b('Unlink', () =>
          realDo('unlink', async () => {
            RL.bal = null;
            RL.job = null;
            return window.__ask('unlink');
          }),
        ),
      ),
    );
  L.push(tokenPanel(wa), rewardPreview(), claimPanel(wa));
  if (wa) {
    L.push(
      el('h3', {}, 'Seal your city'),
      el(
        'p',
        {},
        `Put the fingerprint of your city and its whole history on ${cName()}, signed by you. After that nobody can change what you built before, not even this server.`,
      ),
    );
    if (sl)
      L.push(
        el(
          'div',
          { class: 'cd' },
          el('b', {}, `Sealed in slot ${n1(sl.slot)}`),
          el('em', {}, `Entry ${n1(sl.len)} of your history. You have added ${n1(Math.max(0, G.len - sl.len))} since.`),
          el('code', { class: 'root' }, sl.sig),
          CH.own ? '' : txLink(sl.sig),
        ),
      );
    const j = RL.job;
    if (j)
      L.push(
        el(
          'div',
          { class: 'cd' },
          el('b', {}, 'Check this before you sign'),
          kv([
            ['From', short(j.from)],
            ['To the fingerprint', short(j.to)],
            ['Amount', '0 SOLC'],
            ['Network fee', `${SOL9(j.fee)} SOLC`],
          ]),
          el(
            'em',
            {},
            'Your wallet should show the same. If it shows any other amount, say no. A wallet that only knows Solana mainnet may warn that it cannot simulate this.',
          ),
          el(
            'div',
            { class: 'two' },
            b('Sign in my wallet', sendSeal, 'go'),
            b('Cancel', () => {
              RL.job = null;
              drawReal();
            }),
          ),
        ),
      );
    else
      L.push(
        b(
          RL.busy === 'seal' ? 'Preparing' : RL.busy === 'send' ? 'Waiting for the wallet and the chain' : sl ? 'Seal again' : 'Seal my city',
          sealNow,
          'go',
        ),
      );
  }
  if (RL.note) L.unshift(el('p', { role: 'status' }, RL.note));
  if (CH.hist.length)
    L.push(
      el('h3', {}, 'Latest real blocks'),
      el(
        'ul',
        { class: 'notes' },
        ...CH.hist
          .slice(-6)
          .reverse()
          .map(q => el('li', {}, `Slot ${n1(q.s)}`, el('code', { class: 'root' }, q.h))),
      ),
    );
  B.replaceChildren(...L);
}
const sealBit = p =>
  window.__server && p.sl
    ? [
        btn(
          RL.chk[p.id] || 'Check the real seal',
          async () => {
            RL.chk[p.id] = 'Reading the chain';
            drawSoc();
            const r = await window.__ask('check', { id: p.id });
            RL.chk[p.id] = r.err ? 'No answer' : r.ok ? `Real, slot ${n1(r.slot)}` : 'Not on the chain';
            drawSoc();
          },
          !!RL.chk[p.id] && RL.chk[p.id] !== 'No answer',
        ),
      ]
    : [];
/* what an infrastructure building shows when you click it */
function infra(b) {
  const o = [],
    L = [];
  if (INFRA[b.id] && up1(b)) L.push(['Status', b.off > 0 ? 'Offline' : b === NW.lead && b.id === 'val' ? 'Leader right now' : 'Online']);
  if (b.id === 'val' && up1(b)) {
    L.push(['Stake', `${lvl(b)} of ${NW.stake}`], ['Blocks made', n1(b.made || 0)], ['Fees earned', `${(b.fee || 0).toFixed(1)} SOLC`]);
    let s = NW.s;
    for (let k = 1; k < 400; k++)
      if (leaderAt(s + k) === b) {
        L.push(['Leads next in', `${k} slots`]);
        break;
      }
    if (NW.self) L.push(['Last replay', NW.self.ok ? `${n1(NW.self.n)} hashes, correct` : 'does not match']);
  }
  if (b.id === 'rpc')
    L.push(
      ['Takes in', `${14 * b.lv} transactions a second`],
      ['City sends', `${(NW.base * (1 + 0.7 * night)).toFixed(1)} a second`],
      ['Dropped so far', n1(NW.lost)],
    );
  if (b.id === 'relay')
    L.push(
      ['Cities signed', NW.seen.n],
      ...(NW.seen.last ? [['Last check', NW.seen.last]] : [['Last check', others().length ? 'soon' : 'no other cities yet']]),
    );
  if (b.id === 'arch') L.push(['Entries kept', `${n1(G.ledger.length)} of ${n1(G.len)}`], ['Room for', n1(LIM())]);
  if (b.id === 'clock') L.push(['Hashes', n1(G.poh.n)], ['Speed', '1,000 a second']);
  if (L.length) o.push(kv(L));
  if (b.id === 'wallet' || b.id === 'explorer') o.push(btn(b.id === 'wallet' ? 'Your real wallet' : 'The real chain', () => social('real')));
  if (b.id === 'explorer' || b.id === 'clock') o.push(btn('Watch the blocks', () => social('chain'), false, 'go'));
  if (b.id === 'amm') o.push(btn('Open the market', () => menu('trade'), false, 'go'));
  if (b.id === 'launch' && done(b)) {
    if (G.tk) {
      const [s] = poolOf({ id: me1(), ...G.tk });
      o.push(el('p', {}, `Your coin ${G.tk.n} has ${n1(s)} SOLC in its pool. Residents trade it and pay you fees.`));
    } else {
      const i = el('input', { id: 'tkn', maxLength: 8, placeholder: 'Name of your coin' });
      o.push(
        el('p', {}, 'Launch one coin. It gets one billion units, all of them in the pool, and 100 SOLC of liquidity that stays locked for good.'),
        el(
          'div',
          { class: 'form' },
          i,
          btn('Launch for 100 SOLC', () => mintCoin(i.value), G.res.solc < 100, 'go'),
        ),
      );
    }
  }
  if (b.id === 'port' && done(b)) {
    const to = el(
      'select',
      { id: 'brt' },
      el('option', { value: 'genesis' }, 'Genesis'),
      ...others()
        .slice(0, 80)
        .map(p => el('option', { value: p.id }, `${p.n}, block ${p.k}`)),
    );
    o.push(
      el('p', {}, 'Goods are locked here. After finality 3 of 5 signatures release them on the other block.'),
      el('div', { class: 'form' }, to),
      el(
        'div',
        { class: 'two' },
        ...[
          ['wood', 100],
          ['stone', 100],
          ['crystal', 20],
          ['solc', 100],
        ].map(([k, n]) =>
          btn(
            `${n} ${RES[k].n}`,
            () => {
              lock(to.value, to.selectedOptions[0].textContent.split(',')[0], k, n);
              inspect(b);
            },
            G.res[k] < n || G.br.length > 5,
          ),
        ),
      ),
      ...G.br.map(q => el('p', { class: 'fine' }, `${q.n} ${RES[q.k].n} for ${q.name}. ${brState(q)}.`)),
    );
  }
  if (REAL[b.id]) o.push(out1(b.id));
  return o;
}
function coinCards() {
  return coinsAll()
    .map(c => {
      const [s, k] = poolOf(c),
        m = myCoin(c.id);
      return `<div class="cd"><b>${c.n}: ${((s / k) * 1e6).toFixed(3)} SOLC a million</b><em>By ${esc(c.by)}. Pool: ${n1(s)} SOLC, locked. You hold ${n1(m)}${m ? `, worth ${sellCoin(c, m).toFixed(1)} SOLC` : ''}.</em><div class="two"><button data-c="${esc(c.id)}" data-n="10" ${G.res.solc < 10 ? 'disabled' : ''}>Buy for 10</button><button data-c="${esc(c.id)}" data-n="50" ${G.res.solc < 50 ? 'disabled' : ''}>Buy for 50</button><button data-c="${esc(c.id)}" data-n="-0.5" ${m ? '' : 'disabled'}>Sell half</button><button data-c="${esc(c.id)}" data-n="-1" ${m ? '' : 'disabled'}>Sell all</button></div></div>`;
    })
    .join('');
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
