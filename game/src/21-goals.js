/* ================= One goal at a time ================= */
const nearest = k => {
  let b = null,
    d = 1e9;
  const me = east(P.p);
  for (const n of nodes)
    if (KIND[n.kind] === k && alive(n, 0) && (brOpen() || fly() || hover() || east(n) === me)) {
      const q = Math.hypot(n.x - P.p.x, n.z - P.p.z);
      if (q < d) {
        d = q;
        b = n;
      }
    }
  return b;
};
/* the arrow never points through the river: it follows the bank to the bridge */
function route(p) {
  if (!p) return null;
  if (fly() || hover()) return V(p.x, p.y || 0, p.z);
  const w = east(P.p),
    s = w ? 1 : -1;
  let to = p;
  if (east(p) !== w && brOpen()) {
    if (Math.abs(P.p.z) < 2.4 && P.p.x > 31 && P.p.x < 61) return V(w ? 31 : 61, 0, 0);
    to = V(w ? 57 : 35, 0, 0);
  }
  for (let i = 1; i < 12; i++) {
    const k = i / 12;
    if (east(V(P.p.x + (to.x - P.p.x) * k, 0, P.p.z + (to.z - P.p.z) * k)) !== w) {
      const z = P.p.z + Math.max(-22, Math.min(22, to.z - P.p.z));
      return V(riverX(z) + s * 15, 0, z);
    }
  }
  return V(to.x, to.y || 0, to.z);
}
const goHome = () => ({ s: 'Your block needs you. Go home.', btn: 'hB', home: 1 });
function getting(c, why) {
  const l = lack(c);
  if (!l) return null;
  const [k, n] = l,
    w = RES[k].n;
  if (k === 'solc') {
    if (!home()) return { ...goHome(), s: `${why}: ${n} more SOLC. Your buildings at home hold it.` };
    let b = null;
    for (const q of G.b) if (q.st >= 2 && (!b || q.st > b.st)) b = q;
    return b
      ? { s: `${why}: ${n} more SOLC. Collect it from your buildings.`, at: route(b) }
      : { s: `${why}: ${n} more SOLC. Your city is earning it.${has('amm') ? ' You can also sell goods in Trade.' : ''}`, sell: 1 };
  }
  if (k === 'crystal' && !G.tools.pick) return craftGoal('pick');
  const q = nearest(k);
  if (fly() && q && Math.hypot(q.x - P.p.x, q.z - P.p.z) < 9)
    return { s: 'You are in the air. Press Ride to land, then gather.', btn: 'rB', land: 1 };
  return {
    s: `${why}: ${n} more ${w}. ${{ wood: 'Stand next to a tree.', stone: 'Stand next to a rock.', crystal: 'Break crystals in the crater.', chips: 'Take apart the scrap heaps.' }[k]}`,
    at: route(q),
  };
}
function buildGoal(id, why) {
  const w = G.b.find(b => b.id === id && !done(b));
  if (w) return home() ? { s: `The ${TYPE[id].n} is going up. Stay close: it builds three times faster.`, at: route(w), near: 1 } : goHome();
  if (G.step > 13 && TYPE[id].pw && city.gen < city.use + TYPE[id].pw) {
    const g = buildGoal(G.step >= 20 && city.use > 14 && !lack(TYPE.engine.c) ? 'engine' : 'solar');
    return g.pick ? { ...g, s: `The ${TYPE[id].n} needs more power. Build a ${TYPE[g.pick].n} first.` } : g;
  }
  return (
    getting(TYPE[id].c, why || TYPE[id].n) ||
    (!home()
      ? goHome()
      : place1?.id === id
        ? { s: `Choose a tile for the ${TYPE[id].n} and place it.` }
        : { s: `Open Build and pick the ${TYPE[id].n}.`, btn: 'bB', pick: id })
  );
}
function craftGoal(id) {
  return has('workshop')
    ? getting(CRAFT[id].c, CRAFT[id].n) || { s: `Open Craft and make the ${CRAFT[id].n}.`, btn: 'cB', make: id }
    : buildGoal('workshop');
}
function upGoal(b, why) {
  if (!b) return null;
  if (!done(b)) return { s: `The ${TYPE[b.id].n} is growing. Stay close to help.`, at: route(b), near: 1 };
  return (
    getting(upCost(b), why || `${TYPE[b.id].n} level ${b.lv + 1}`) ||
    (!home() ? goHome() : { s: `Click the ${TYPE[b.id].n} and upgrade it to level ${b.lv + 1}.`, at: route(b), up: b })
  );
}
const homes = () => G.b.filter(b => TYPE[b.id].pop);
function advise() {
  if (G.step >= 12 && (city.pw < 1 || city.gen < city.use + 1)) return G.step >= 20 && city.use > 14 && !lack(TYPE.engine.c) ? 'engine' : 'solar';
  if (city.pop > 6 && city.food < city.pop * 1.2) return 'farm';
  if (G.step >= 16 && FW && city.pop > 24 && FW.miss.shop * 60 > 5 && city.crew > city.jobs)
    return count('shop') <= count('cafe') ? 'shop' : 'cafe';
  if (G.step >= 14 && city.pop > 24 && city.busy < 0.55) return ['shop', 'sawmill', 'cutter', 'cafe'].sort((a, b) => count(a) - count(b))[0];
  if (city.mood < 52) return G.step >= 14 && !count('shop') ? 'shop' : G.step >= 14 && !count('cafe') ? 'cafe' : 'park';
  if (count('park') * 3 < homes().length) return 'park';
  return G.step >= 14 && G.res.solc >= 20 ? 'rows' : 'house';
}
const WHYB = {
  solar: 'Power is short',
  farm: 'More people need more food',
  park: 'Homes fill up faster next to a Park',
  shop: 'People spend their money out of town',
  cafe: 'People spend their money out of town',
  sawmill: 'People need jobs',
  cutter: 'People need jobs',
  engine: 'Power is short',
  house: 'More homes',
  rows: 'More homes',
};
function grown(n) {
  if (G.step > 24) {
    const q = netNeed();
    if (q) {
      const g = q[0] === 'up' ? upGoal(q[1], q[2]) : buildGoal(q[0], q[2]);
      if (g) return g.pick ? { ...g, s: `${q[2]}. Build an ${TYPE[g.pick].n}.` } : g;
    }
  }
  const w = G.b.find(b => !done(b));
  const h = homes()
      .filter(b => b.lv < (n > 70 ? 4 : 3) && done(b))
      .sort((a, b) => a.lv - b.lv)[0],
    id = advise();
  if (w && G.b.filter(b => !done(b)).length > 1) return { ...buildGoal(w.id), s: `${n - city.pop} more people. Help your builders.` };
  if ((id === 'farm' || id === 'solar' || id === 'engine') && count(id) > 1) {
    const f = G.b.filter(b => b.id === id && done(b) && b.lv < TYPE[id].max).sort((a, b) => a.lv - b.lv)[0],
      u = f && upGoal(f, `${WHYB[id]}: ${TYPE[id].n} level ${f.lv + 1}`);
    if (u) return u;
  }
  if (TYPE[id].pop && h && homes().length >= 5 && G.step > 14) {
    const g = upGoal(h, `City of ${n}. Next: a bigger ${TYPE[h.id].n}`);
    if (g) return g;
  }
  const g = buildGoal(id, `City of ${n}. Next: ${TYPE[id].n}`);
  return g.pick ? { ...g, s: `${n - city.pop} more people. ${WHYB[id]}: build a ${TYPE[id].n}.` } : g;
}
const STEPS = [
  [
    () => G.res.wood >= 10 || count('house') > 0,
    () => ({ s: touch ? 'Use the stick to walk to a tree. Gather 10 wood.' : 'Walk with WASD or the arrows. Stand next to a tree to chop it.', at: nearest('wood') }),
  ],
  [() => count('house') > 0, () => buildGoal('house')],
  [() => has('house'), () => buildGoal('house')],
  [
    () => G.earned >= 4 && G.met > 0,
    () => {
      const b = G.b.find(b => b.id === 'house');
      return G.earned < 4
        ? { s: 'People live here now. Walk up to the house and collect their SOLC.', at: route(b) }
        : IN
          ? { s: 'Walk up to somebody and talk to them.', talk: 1 }
          : { s: `Go inside and meet them. ${touch ? 'Tap the green button' : 'Press E'} at the house.`, at: route(b), enter: b };
    },
  ],
  [
    () => has('clock'),
    () => {
      const g = buildGoal('clock');
      return g.pick || place1 ? { ...g, s: 'Build the PoH Clock near the square. It gives your city its own time.' } : g;
    },
  ],
  [() => has('farm'), () => buildGoal('farm')],
  [() => has('workshop'), () => buildGoal('workshop')],
  [() => G.tools.kart, () => craftGoal('kart')],
  [
    () => G.b.some(b => TYPE[b.id].pop && done(b) && around8(b.i, b.j).some(q => q.id === 'park' && done(q))),
    () => {
      const g = buildGoal('park');
      return g.pick || place1 ? { ...g, s: 'Build a Park touching your House. Good neighbours bring more people.' } : g;
    },
  ],
  [() => city.pop >= 15, () => grown(15)],
  [
    () => G.vis.includes(0),
    () =>
      HERE.k ? { s: 'Drive west through the big link. It leads to Genesis, the block everybody shares.', at: route(V(-GATE, 0, 0)) } : { s: '' },
  ],
  [
    () => points(G.give) > 0,
    () =>
      HERE.k
        ? { s: 'Go back to Genesis and give something to the monument.', at: route(V(-GATE, 0, 0)) }
        : Object.keys(WT).some(k => G.res[k] >= 10)
          ? { s: "Walk to the green sign and give something. The monument raises everybody's income.", at: route(V(15, 0, 12)) }
          : getting({ wood: 10 }, 'For Genesis') || { s: '' },
  ],
  [() => has('solar') || has('engine'), () => buildGoal('solar')],
  [
    () => has('sawmill') || has('cutter'),
    () => {
      const g = buildGoal('sawmill');
      return g.pick ? { ...g, s: 'Build a Sawmill. It cuts wood while you do other things.' } : g;
    },
  ],
  [() => G.b.some(b => b.lv > 1 && done(b)), () => upGoal(G.b.find(b => b.lv > 1) || homes()[0])],
  [() => city.pop >= 30, () => grown(30)],
  [
    () => has('val'),
    () => {
      const g = buildGoal('val');
      return g.pick ? { ...g, s: 'Build a Validator. It makes the blocks of your own network.' } : g;
    },
  ],
  [
    () => G.bridge,
    () =>
      getting({ wood: 30, stone: 30, solc: 20 }, '1:1 Bridge') ||
      (!home() ? goHome() : { s: 'Stand at the river to build the bridge.', at: route(V(35.5, 0, 0)), pad: 1 }),
  ],
  [() => G.tools.pick, () => craftGoal('pick')],
  [() => has('wallet'), () => buildGoal('wallet')],
  [() => has('amm'), () => buildGoal('amm')],
  [() => city.pop >= 60, () => grown(60)],
  [() => G.tools.truck, () => craftGoal('truck')],
  [() => has('drill') || has('fab'), () => buildGoal('drill')],
  [() => has('rpc'), () => buildGoal('rpc')],
  [
    () => city.mood >= 75,
    () => {
      const id = ['shop', 'cafe', 'school', 'clinic', 'fountain', 'statue', 'docs'].find(k => !count(k) || !has(k)) || 'park';
      const g = city.gen < city.use + (TYPE[id].pw || 0) ? buildGoal('solar') : buildGoal(id);
      return g.pick ? { ...g, s: `Raise the mood to 75, now ${city.mood}. Build a ${TYPE[g.pick].n}.` } : g;
    },
  ],
  [() => has('stake'), () => buildGoal('stake')],
  [() => has('explorer'), () => buildGoal('explorer')],
  [() => has('relay'), () => buildGoal('relay')],
  [() => has('arch'), () => buildGoal('arch')],
  [() => has('port'), () => buildGoal('port')],
  [
    () => NW.vals.length >= 4,
    () => {
      const g = buildGoal('val');
      return g.pick ? { ...g, s: `You have ${NW.vals.length} of 4 Validators. With 4, the network survives when one goes down.` } : g;
    },
  ],
  [() => has('launch'), () => buildGoal('launch')],
  [() => G.tools.ship || G.tools.hover, () => craftGoal('hover')],
  [() => city.pop >= 120, () => grown(120)],
  [() => lvOf('clock') >= 3, () => upGoal(G.b.find(b => b.id === 'clock')) || buildGoal('clock')],
  [
    () => Object.keys(G.vo).length > 0,
    () => ({ s: 'You have a say in how this world works. Open Together and cast your first vote.', btn: 'togB', tab: 'vote' }),
  ],
  [
    () => Object.keys(G.lp).length > 0,
    () =>
      getting({ wood: 20, solc: 30 }, 'For the pool') || {
        s: 'Open Trade and lend 20 wood to the market. You earn a part of every fee.',
        btn: 'tB',
        lend: 1,
      },
  ],
  [
    () => G.nt.length > 0,
    () => {
      if (!has('docs')) return buildGoal('docs');
      const b = G.b.find(b => b.id === 'docs');
      return IN?.b === b
        ? { s: 'Go to the notary desk and stamp a file or a sentence.', tab: 'note' }
        : { s: 'Go inside the Library. Its notary proves that a file existed today.', at: route(b), enter: b, tab: 'note' };
    },
  ],
  [
    () => G.won,
    () => {
      if (NW.run >= 150 && NW.h > 0.85) {
        G.won = true;
        entry('mainnet is live');
        xp(150);
        save();
        setTimeout(() => panel(true), 4200);
        say('Your network is live', '150 slots in a row, all final. Everything here runs by itself now.', 6);
        for (let i = 0; i < 5; i++) burst(V(P.p.x + rand(-5, 5), 2, P.p.z + rand(-5, 5)), 40, [GR, YE, CY, PK, '#fff'], 13);
        return { s: 'Your network is live.' };
      }
      const n = netNeed();
      if (n) {
        const g = n[0] === 'up' ? upGoal(n[1], n[2]) : buildGoal(n[0], n[2]);
        if (g) return g;
      }
      return { s: `Keep the network running: ${Math.min(150, NW.run)} of 150 slots final in a row.` };
    },
  ],
];
const LAST = STEPS.length - 1;
function goal() {
  if (RC.on) {
    const [x, z] = TRACK[RC.n % TRACK.length];
    return { s: RC.cd > 0 ? 'Drive through the gates. Follow the arrow.' : RC.n < TRACK.length ? 'Next gate' : 'Last one: the finish line', at: V(x, 0, z) };
  }
  if (!G.step && !home() && guest) return { s: `Look around in ${guest.n}'s city. Then go home and start your own.`, btn: 'hB' };
  if (wb.id) {
    const m = wbMask(),
      p = PYL.filter((p, i) => !((m >> i) & 1)).sort((a, b) => Math.hypot(a.x - P.p.x, a.z - P.p.z) - Math.hypot(b.x - P.p.x, b.z - P.p.z))[0];
    return { s: `Restart the cluster: ${bits(m)} of 4 nodes are back. Stand next to a dark one.`, at: p ? V(p.x, 0, p.z) : null, near: 1 };
  }
  if (home()) {
    const b = G.b.filter(b => b.off > 0).sort((a, b) => Math.hypot(a.x - P.p.x, a.z - P.p.z) - Math.hypot(b.x - P.p.x, b.z - P.p.z))[0];
    if (b)
      return {
        s: `${nameOf(b)} is offline${NW.on < 2 / 3 - 1e-9 ? ' and nothing gets final' : ''}. Stand next to it to restart it.`,
        at: route(b),
        near: 1,
      };
  }
  if (G.step > LAST) {
    const p = POI.find(p => !G.poi.includes(p.id));
    return p
      ? { s: `The chain is yours. Undiscovered here: ${p.n}.`, at: route(p) }
      : { s: 'You found everything here. Try the next block.', at: route(V(GATE, 0, 0)) };
  }
  return STEPS[G.step][1]();
}
