/* ================= HUD ================= */
function place(el, p, dy) {
  pj.copy(p);
  pj.y += dy;
  pj.project(cam);
  const x = (pj.x * 0.5 + 0.5) * W,
    y = (-pj.y * 0.5 + 0.5) * H,
    ok = pj.z < 1 && x > 40 && x < W - 40 && y > 110 && y < H - 60;
  el.hidden = !ok;
  if (ok) el.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`;
}
const bump = k => {
  const e = $('r_' + k);
  e.classList.remove('up');
  void e.offsetWidth;
  e.classList.add('up');
};
$('res').innerHTML = Object.entries(RES)
  .map(([k, r]) => `<div id="r_${k}"><i style="background:${r.k}"></i><b>0</b><span>${r.n}</span></div>`)
  .join('');
let G0 = null,
  gT = 0,
  mT = 0,
  hT2 = 0;
function hud(dt) {
  if ((gT -= dt) <= 0 || !G0) {
    gT = 0.15;
    G0 = goal();
  }
  const g = G0;
  put($('goal').firstElementChild, g.s);
  $('goal').querySelector('i').style.width = (G.step / STEPS.length) * 100 + '%';
  for (const i of ['bB', 'cB', 'rB', 'hB', 'tB', 'togB']) $(i).classList.toggle('hot', g.btn === i && !place1);
  for (const k in RES) {
    const e = $('r_' + k),
      v = Math.floor(G.res[k]);
    put(e.children[1], v > 99999 ? Math.floor(v / 1000) + 'k' : String(v));
    const s = v > 0 || k === 'wood' || k === 'solc' || (k === 'stone' && G.step > 0) || ((k === 'crystal' || k === 'chips') && G.step > 17);
    if (e.hidden === s) e.hidden = !s;
  }
  if ((hT2 -= dt) <= 0) {
    hT2 = 0.4;
    if (touch) mobileStatus();
    const c = city,
      h = home();
    $('city').hidden = h && !G.b.length;
    $('city').replaceChildren(
      ...(h
        ? [
            ['People', c.pop, 0],
            ...(c.jobs ? [['Jobs', `${c.jobs}/${c.crew}`, c.eff < 1 || (c.pop > 14 && c.busy < 0.4)]] : []),
            ...(c.use || c.gen ? [['Power', `${c.use}/${c.gen}`, c.pw < 1]] : []),
            ...(c.pop > 6 || c.food ? [['Food', `${c.pop}/${c.food}`, !c.fed]] : []),
            ['Mood', c.mood, c.mood < 45],
            ...(netOn() ? [['Network', netState()[0], netState()[1]]] : []),
          ]
        : [[HERE.k ? `Block ${HERE.k}` : 'Genesis', HERE.k ? (guest ? guest.n : F.b.n) : 'level ' + worldLv(), 0]]
      ).map(([a, b, x]) => el('div', { class: x ? 'bad' : '' }, el('span', {}, a), el('b', {}, String(b)))),
    );
    $('cB').hidden = !has('workshop');
    $('rB').hidden = !Object.keys(RIDE).some(k => G.tools[k]);
    $('tB').hidden = !has('amm');
    $('hB').hidden = h;
    $('talk').hidden = !N.room || !!place1;
    put($('togN'), N.lobby.length > 1 ? `${N.lobby.length} online` : N.db ? 'Shared world' : 'Solo');
    const L = wbLeft(),
      m = Math.ceil((WBP - (Date.now() % WBP)) / 60000);
    put($('ev'), L > 0 && G.wb !== wbNow() ? 'Cluster restart on Genesis now' : `Cluster restart in ${m} min`);
    $('ev').hidden = G.step < 12 || !!place1 || (wait > 0 && W < 821);
    put($('poS'), `Slot ${liveNow() ? '' : '≈'}${wSlot().toLocaleString('en')}`);
    put($('poE'), `Day ${wDay()} · ${isNight() ? 'night' : 'day'}`);
    put($('poH'), w2h(ph).slice(0, 14));
    $('poR').style.background = `conic-gradient(var(--ok) ${phase() * 360}deg,#29463a 0)`;
  }
  const small = g.small;
  mark.visible = !!g.at && !small;
  if (mark.visible) {
    mark.position.set(g.at.x, Math.max(0, height(g.at.x, g.at.z)), g.at.z);
    mark.fill.visible = !!g.pad;
    mark.scale.setScalar((g.near || g.up ? 1.9 : 1) * (1 + Math.sin(t * 5) * 0.04));
  }
  arrow.visible = !!g.at && Math.hypot(g.at.x - P.p.x, g.at.z - P.p.z) > (g.near ? 8 : 3.4);
  if (arrow.visible) {
    const h = Math.atan2(g.at.x - P.p.x, g.at.z - P.p.z),
      o = (G.ride ? 3.6 : 2.3) + Math.sin(t * 8) * 0.18;
    arrow.position.set(P.p.x + Math.sin(h) * o, P.p.y + 0.35, P.p.z + Math.cos(h) * o);
    arrow.rotation.y = h;
    arrow.scale.setScalar(G.ride ? 1.5 : 1.1);
  }
  {
    const a = near1 && !paused ? near1 : null,
      b = $('act');
    if (b.hidden !== !a) b.hidden = !a;
    if (a) put(b.firstChild, a[1]);
  }
  if (BUB && (BUB.t -= dt) > 0 && !IN) {
    const f = folk[BUB.i];
    put($('bub2'), BUB.x);
    place($('bub2'), f.p, 3.1);
  } else {
    $('bub2').hidden = true;
    BUB = null;
  }
  $('names').hidden = !!IN;
  $('hud').classList.toggle('in', !!IN);
  const d = g.at && !IN ? Math.hypot(g.at.x - P.p.x, g.at.z - P.p.z) : 0;
  if (d > 14) {
    place($('tag'), P.p, 4.2);
    put($('tag'), `${Math.round(d)} m`);
  } else $('tag').hidden = true;
  const site = home() && !IN ? G.b.filter(b => b.t > 0 && Math.hypot(b.x - P.p.x, b.z - P.p.z) < 26).slice(0, 3) : [];
  for (let i = 0; i < 3; i++) {
    const s = $('s' + i),
      b = site[i];
    if (!b) {
      s.hidden = true;
      continue;
    }
    place(s, A.set(b.x, b.y, b.z), 7.5);
    put(s, `${Math.ceil(b.t / SLOT)} slots`);
  }
  $('boss').hidden = !wb.id;
  if (wb.id) $('boss').querySelector('i').style.width = Math.min(1, (bits(wbMask()) + (wb.at >= 0 ? wb.k / 2.2 : 0)) / 4) * 100 + '%';
  if (!$('soc').hidden && tab === 'chain' && (NW.uiT = (NW.uiT || 0) - dt) <= 0) {
    NW.uiT = 0.2;
    chainLive();
  }
  if ((mT -= dt) <= 0) {
    mT = touch ? 0.20 : 0.12;
    mini($('mm'), false, g.at);
  }
}
