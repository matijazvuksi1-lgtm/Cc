/* ================= Menus ================= */
const costs = c =>
  Object.entries(c)
    .map(([k, n]) => `<span class="${G.res[k] < n ? 'no' : ''}"><i style="background:${RES[k].k}"></i>${n} ${RES[k].n}</span>`)
    .join('');
let bcat = 'home';
function menu(kind) {
  if (!play) return;
  if (kind === 'build' && !home()) return say('Not on this block', 'Go home to build. You can gather anywhere.', 3);
  if (place1) endPlace();
  const open = !$('pan').hidden && $('pan').dataset.k === kind;
  shutAll();
  if (open) return;
  halt();
  $('pan').hidden = false;
  $('pan').dataset.k = kind;
  if (touch) $('pan').querySelector('.card').scrollTop = 0;
  put($('panH'), { build: 'Build', craft: 'Workshop', trade: 'Market' }[kind]);
  put(
    $('panP'),
    {
      build: 'Good neighbours bring more people. Factories next to homes send them away.',
      craft: 'Tools and vehicles are yours for good.',
      trade: 'One market for all players: x times y stays the same. Prices drift back within the hour.',
    }[kind],
  );
  $('cats').hidden = kind !== 'build';
  if (kind === 'trade') return tradeUI();
  const g = goal();
  if (kind === 'build' && g.pick) bcat = TYPE[g.pick].g;
  cards(kind);
}
function cards(kind) {
  const g = goal(),
    L = kind === 'build' ? Object.entries(TYPE).filter(([, q]) => q.g === bcat) : Object.entries(CRAFT);
  if (kind === 'build')
    $('cats').replaceChildren(
      ...Object.entries(CAT).map(([k, n]) =>
        btn(
          n,
          () => {
            bcat = k;
            cards('build');
          },
          false,
          (k === bcat ? 'on' : '') + (g.pick && TYPE[g.pick].g === k && k !== bcat ? ' hot' : ''),
        ),
      ),
    );
  $('cards').innerHTML = L.map(([id, q]) => {
    const lock = G.step < q.u,
      own = kind === 'craft' ? G.tools[id] : q.one && count(id),
      poor = lack(q.c),
      n = kind === 'build' ? count(id) : 0,
      i = [];
    if (q.pw) i.push(`-${q.pw} power`);
    if (q.gen) i.push(`+${q.gen} power`);
    if (q.w) i.push(`${q.w} workers`);
    if (q.mood) i.push(`+${q.mood} mood`);
    if (q.t) i.push(`${Math.round(q.t / SLOT)} slots`);
    return lock
      ? `<div class="cd lock"><b>${q.n}</b><em>Unlocks later.</em></div>`
      : `<button data-id="${id}" class="cd ${(g.pick || g.make) === id ? 'want' : ''}" ${own || poor ? 'disabled' : ''}><b>${q.n}${n ? ` <small>x${n}</small>` : ''}</b><em>${own ? (kind === 'craft' ? 'You have it.' : 'Already built.') : q.d}</em>${i.length ? `<em class="inf">${i.join(' · ')}</em>` : ''}<u>${costs(q.c)}</u></button>`;
  }).join('');
  if (touch) decorateCatalog(kind);
}
function tradeUI() {
  if ($('pan').hidden || $('pan').dataset.k !== 'trade') return;
  $('cards').innerHTML =
    Object.keys(MB)
      .map(k => {
        const s = sellFor(k, 10),
          b = buyFor(k, 10),
          r = reserves(k);
        return `<div class="cd"><b>${RES[k].n[0].toUpperCase() + RES[k].n.slice(1)}: ${priceOf(k).toFixed(2)} SOLC</b><em>Pool: ${Math.round(r[0])} SOLC and ${Math.round(r[1])} ${k}. You have ${Math.floor(G.res[k])}.</em><div class="two"><button data-t="${k}" data-n="10" ${G.res[k] < 10 ? 'disabled' : ''}>Sell 10 for ${s.toFixed(1)}</button><button data-t="${k}" data-n="-10" ${G.res.solc < b ? 'disabled' : ''}>Buy 10 for ${b.toFixed(1)}</button><button data-t="${k}" data-n="50" ${G.res[k] < 50 ? 'disabled' : ''}>Sell 50 for ${sellFor(k, 50).toFixed(1)}</button><button data-t="${k}" data-n="-50" ${G.res.solc < buyFor(k, 50) ? 'disabled' : ''}>Buy 50 for ${buyFor(k, 50).toFixed(1)}</button></div></div>`;
      })
      .join('') +
    Object.keys(MB)
      .map(k => {
        const a = G.lp[k],
          n = k === 'wood' || k === 'stone' ? 20 : 5,
          c2 = n * priceOf(k);
        return `<div class="cd lp"><b>Lend ${RES[k].n}</b><em>${a ? `Your share of the pool: ${(lpShare(k) * 100).toFixed(1)}%, from ${Math.round(a[1])} ${k} and ${Math.round(a[0])} SOLC. When the price moves you get back a different mix.` : `Put ${k} and SOLC into the pool. You earn that part of all fees.`}</em><div class="two"><button data-l="${k}" data-n="${n}" ${G.res[k] < n || G.res.solc < c2 ? 'disabled' : ''}>Lend ${n} and ${c2.toFixed(0)} SOLC</button><button data-l="${k}" data-n="0" ${a ? '' : 'disabled'}>Take it back</button></div></div>`;
      })
      .join('') +
    coinCards() +
    `<p class="fine">You have ${Math.floor(G.res.solc)} SOLC. The fee is ${(lawV('fee') * 100).toFixed(1)}%, set by vote. It goes to those who lend. You have earned ${(G.le || 0).toFixed(1)} SOLC that way.</p>`;
}
$('cards').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.t) return trade(b.dataset.t, +b.dataset.n);
  if (b.dataset.l) return +b.dataset.n ? lend(b.dataset.l, +b.dataset.n) : unlend(b.dataset.l);
  if (b.dataset.c) {
    const c = coinsAll().find(c => c.id === b.dataset.c);
    return c && tradeCoin(c, +b.dataset.n);
  }
  $('pan').dataset.k === 'build' ? startPlace(b.dataset.id) : craft(b.dataset.id);
};
$('bB').onclick = () => menu('build');
$('cB').onclick = () => menu('craft');
$('tB').onclick = () => menu('trade');
$('rB').onclick = () => {
  ride();
  document.activeElement?.blur();
};
$('panX').onclick = $('insX').onclick = () => shutAll();
$('pbY').onclick = () => doPlace();
$('pbX').onclick = endPlace;
$('poB').onclick = () => social('proof');
function mini(c, big, to) {
  const x = c.getContext('2d'),
    w = c.width,
    span = big ? HALF * 2 : 100,
    s = w / span,
    ox = big ? -HALF : P.p.x - span / 2,
    oz = big ? -HALF : P.p.z - span / 2,
    X = v => (v - ox) * s,
    Z = v => (v - oz) * s;
  x.fillStyle = '#06120e';
  x.fillRect(0, 0, w, w);
  x.imageSmoothingEnabled = true;
  x.drawImage(base[0], X(-HALF), Z(-HALF), HALF * 2 * s, HALF * 2 * s);
  if (!mapAll) {
    x.fillStyle = '#06120e';
    const sn = new Set(G.seen[HERE.k] || []);
    for (let i = 0; i < CELLS; i++)
      for (let j = 0; j < CELLS; j++)
        if (!sn.has(i * CELLS + j)) x.fillRect(X(i * 10 - HALF) - 0.5, Z(j * 10 - HALF) - 0.5, 10 * s + 1, 10 * s + 1);
  }
  for (const b of cur) {
    x.fillStyle = b.id === 'road' ? '#ffffff66' : TYPE[b.id].good ? '#7dff9a' : TYPE[b.id].pop ? '#fff' : TYPE[b.id].g === 'net' ? GR : YE;
    const q = (b.id === 'road' ? 6 : 5) * s;
    x.fillRect(X(b.x) - q / 2, Z(b.z) - q / 2, q, q);
  }
  if (brOpen()) {
    x.fillStyle = '#fff';
    x.fillRect(X(38), Z(-2), 16 * s, 4 * s);
  }
  for (const p of POI) {
    const f = G.poi.includes(p.id);
    if (!f && !big) continue;
    if (!f && !mapAll) {
      if (!big) continue;
    }
    x.fillStyle = f ? PK : '#fff';
    x.beginPath();
    x.arc(X(p.x), Z(p.z), big ? 6 : 4, 0, 7);
    x.fill();
    if (big) {
      x.font = '800 15px Barlow,sans-serif';
      x.textAlign = 'center';
      x.fillStyle = '#fff';
      x.strokeStyle = '#06120e';
      x.lineWidth = 4;
      const n = f || mapAll ? p.n : '?';
      x.strokeText(n, X(p.x), Z(p.z) - 11);
      x.fillText(n, X(p.x), Z(p.z) - 11);
    }
  }
  x.fillStyle = GR;
  for (const s of [-1, 1])
    if (s > 0 || HERE.k) {
      x.fillRect(X(s * GATE) - 3, Z(0) - 7, 6, 14);
    }
  for (const a of AV.values()) {
    x.fillStyle = '#ffd24a';
    x.beginPath();
    x.arc(X(a.p.x), Z(a.p.z), big ? 6 : 4.5, 0, 7);
    x.fill();
  }
  for (const b of cur)
    if (b.off > 0) {
      x.fillStyle = '#ff3b5c';
      x.beginPath();
      x.arc(X(b.x), Z(b.z), (big ? 6 : 5) + Math.sin(t * 8), 0, 7);
      x.fill();
    }
  if (to) {
    x.strokeStyle = GR;
    x.lineWidth = 3;
    x.beginPath();
    x.arc(Math.max(7, Math.min(w - 7, X(to.x))), Math.max(7, Math.min(w - 7, Z(to.z))), 7, 0, 7);
    x.stroke();
  }
  x.save();
  x.translate(X(P.p.x), Z(P.p.z));
  x.rotate(Math.PI - P.dir);
  x.fillStyle = '#fff';
  x.strokeStyle = '#06120e';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, -9);
  x.lineTo(6.5, 7);
  x.lineTo(0, 3.5);
  x.lineTo(-6.5, 7);
  x.closePath();
  x.fill();
  x.stroke();
  x.restore();
}

const row = (cls, parts) => {
  const l = document.createElement('li');
  l.className = cls;
  for (const [k, v] of parts) {
    const n = k ? document.createElement(k) : document.createTextNode('');
    n.textContent = v;
    l.append(n);
  }
  return l;
};
function halt() {
  paused = true;
  clearInput();
  if (touch) closeMobileChat();
}
function shutAll() {
  if ($('atlas').open) $('atlas').close();
  for (const i of ['pan', 'led', 'mapP', 'soc', 'lk', 'ins']) $(i).hidden = true;
  if (dressing) {
    dressing = false;
    save();
  }
  paused = false;
  document.activeElement?.blur();
}
function bigMap() {
  if (!play) return;
  const o = !$('mapP').hidden;
  shutAll();
  if (o) return;
  halt();
  $('mapP').hidden = false;
  mini($('bm'), true, goal().at);
  const n = Math.max(HERE.k + 3, G.k + 2, ...G.vis.map(v => v + 2), ...others().map(p => p.k + 1)),
    L = [];
  for (let k = 0; k <= Math.min(n, 400); k++) {
    const p = k === G.k ? null : ownerOf(k),
      can = k === 0 || k === G.k || p || G.vis.includes(k),
      on = online(k) + (HERE.k === k ? 1 : 0),
      c = el(
        'button',
        { class: 'blk' + (k === HERE.k ? ' here' : ''), disabled: !can || k === HERE.k, onclick: () => go(k) },
        el('i', { style: 'background:' + BIOME[biomeOf(k)].c }),
        el('b', {}, k ? `Block ${k}` : 'Genesis'),
        el(
          'span',
          {},
          k === 0
            ? `Shared, level ${worldLv()}`
            : k === G.k
              ? 'Your city'
              : p
                ? `${p.n}, ${p.pop} people`
                : can
                  ? `Wild ${BIOME[biomeOf(k)].n.toLowerCase()}`
                  : 'Unknown. Drive there.',
        ),
        el('code', {}, blockHash(k).slice(0, 10)),
        el('em', {}, k === HERE.k ? 'You are here' : on ? `${on} here now` : ' '),
      );
    L.push(c);
  }
  $('chain').replaceChildren(...L);
  $('chain').children[HERE.k]?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const f = POI.filter(p => G.poi.includes(p.id)).length;
  put(
    $('mapT'),
    `${HERE.k ? 'Block ' + HERE.k : 'Genesis'}, ${F.b.n.toLowerCase()}. ${f} of ${POI.length} places found. The chain goes on: drive through a link to reach the next block.`,
  );
}
$('hB').onclick = () => {
  go(G.k);
  document.activeElement?.blur();
};
$('mm').onclick = bigMap;
$('mapX').onclick = shutAll;
function panel(end) {
  shutAll();
  halt();
  $('led').hidden = false;
  put($('ledH'), 'Your city');
  put(
    $('ledP'),
    `Block ${G.k}. Level ${level()}. ` +
      ([
        [city.pop, 'people'],
        [G.b.filter(b => b.id !== 'road').length, 'buildings'],
        [Math.floor(G.total), 'SOLC earned'],
        [G.fix, 'nodes restarted'],
        [G.poi.length, 'places found'],
        [Math.round(G.time / 60), 'minutes played'],
      ]
        .filter(q => q[0])
        .map(q => q.join(' '))
        .join(', ') || 'A new city') +
      '.',
  );
  {
    const d = jobs();
    $('jobs').replaceChildren(
      ...d.j.map(k => {
        const j = JOBS.find(q => q[0] === k),
          v = Math.min(j[1], Math.floor(d.c[k] || 0));
        return row(d.got.includes(k) ? 'on' : '', [
          ['b', j[2](j[1])],
          ['', d.got.includes(k) ? 'Done' : `${v} of ${j[1]}`],
        ]);
      }),
    );
  }
  put(
    $('ver'),
    G.len
      ? `${G.len} ${G.len === 1 ? 'entry' : 'entries'}, ${G.poh.n.toLocaleString('en')} hashes. ${chainOk() ? 'The latest ones were just replayed and are correct.' : 'The chain does not match its hashes.'}`
      : 'Everything you do goes into your own hash chain.',
  );
  $('blocks').replaceChildren(
    ...G.ledger
      .map((b, i) =>
        row('', [
          ['', `#${G.len - G.ledger.length + i + 1}: ${label(b.w)}`],
          ['code', b.h.slice(0, 32) + '…'],
        ]),
      )
      .reverse(),
  );
  $('safe').replaceChildren(...keepCard());
  $('safe').hidden = !window.__server && !window.__solo;
  $('reset').hidden = !!window.__server;
  if (touch) mobileCity();
  $('led').scrollTop = 0;
  $('close').focus({ preventScroll: true });
  if (end) sfx.build();
}
$('ecoB').onclick = () => panel();
$('close').onclick = shutAll;
$('reset').onclick = () => {
  if (window.__server) return;
  try {
    localStorage.removeItem(KEY);
  } catch {}
  {
    const o = G;
    G = fresh();
    Object.assign(G, {
      k: o.k,
      born: o.born,
      name: o.name,
      look: o.look,
      claim: o.claim,
      gift: o.gift,
      give: o.give,
      crew: o.crew,
      in: o.in,
      mut: o.mut,
      tk: o.tk,
      tt: o.tt,
      ledger: o.ledger,
      len: o.len,
      poh: o.poh,
      xp: o.xp,
      cape: o.cape,
      wb: o.wb,
      vis: o.vis,
      seenB: o.seenB,
      poi: o.poi,
      rc: o.rc,
      gh: o.gh,
      kc: o.kc,
    });
  }
  HERE.k = G.k;
  entry('start over');
  P.p.set(0, 0, 9);
  save();
  wiped = true;
  (async () => {
    try {
      if (N.db && N.uid && N.write) {
        await N.db.doc(`data/users/${N.uid}/save`).set({ s: JSON.stringify({ ...G, b: [] }), t: Date.now() });
        await publish();
      }
    } catch {}
    location.reload();
  })();
};
let wiped = false;
$('copy').onclick = async () => {
  const s = `HARBOR BLOCKS: my block has ${city.pop} people and ${G.b.filter(b => TYPE[b.id].g !== 'deco').length} buildings, with ${G.poh.n.toLocaleString('en')} Proof of History hashes behind it.`;
  try {
    await navigator.clipboard.writeText(s);
    put($('copy'), 'Copied');
  } catch {
    put($('copy'), 'Could not copy');
  }
  setTimeout(() => put($('copy'), 'Copy your result'), 1600);
};
$('snd').onclick = () => {
  sound = !sound;
  put($('snd'), sound ? 'Sound on' : 'Sound off');
  $('snd').setAttribute('aria-pressed', sound);
  $('snd').blur();
};
function openArt() {
  halt();
  art = (G.mural || FIRST).slice();
  $('art').hidden = false;
  paint();
}
function paint() {
  [...$('grid').children].forEach((b, i) => {
    b.style.background = PAL[art[i]];
    b.ariaLabel = `Row ${(i >> 3) + 1}, column ${(i % 8) + 1}, ${NAMES[art[i]]}`;
  });
  [...$('pal').children].forEach((b, i) => b.setAttribute('aria-pressed', i === ink));
}
$('grid').innerHTML = '<button></button>'.repeat(64);
$('pal').innerHTML = PAL.map((k, i) => `<button aria-label="${NAMES[i]}" style="background:${k}"></button>`).join('');
let drag = false;
const dab = b => {
  const i = [...$('grid').children].indexOf(b);
  if (i >= 0) {
    art[i] = ink;
    paint();
  }
};
$('grid').onpointerdown = e => {
  drag = true;
  dab(e.target);
};
$('grid').onpointermove = e => {
  if (drag) dab(document.elementFromPoint(e.clientX, e.clientY));
};
$('grid').onclick = e => dab(e.target);
addEventListener('pointerup', () => (drag = false));
$('pal').onclick = e => {
  const i = [...$('pal').children].indexOf(e.target);
  if (i >= 0) {
    ink = i;
    paint();
  }
};
$('wipeA').onclick = () => {
  art.fill(0);
  paint();
};

$('mint').onclick = () => {
  G.mural = art.slice();
  hang();
  entry('paint gallery');
  $('art').hidden = true;
  paused = false;
  document.activeElement?.blur();
  say('It is on the wall', 'Everyone who visits will see it.', 3);
};
