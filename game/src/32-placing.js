/* ================= Placing and inspecting ================= */
let place1 = null;
const gm = new T.MeshBasicMaterial({ color: 0x4ae220, transparent: true, opacity: 0.45, depthWrite: false }),
  gb = new T.Mesh(new T.BoxGeometry(6.6, 3.4, 6.6), gm),
  gr = new T.Mesh(
    new T.PlaneGeometry(21, 21).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: tex(256, 256, (c, w) => {
        c.strokeStyle = '#fff';
        c.lineWidth = 5;
        for (let i = 0; i < 4; i++) {
          const p = Math.min(w - 3, Math.max(3, (i * w) / 3));
          c.beginPath();
          c.moveTo(p, 0);
          c.lineTo(p, w);
          c.moveTo(0, p);
          c.lineTo(w, p);
          c.stroke();
        }
      }),
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      depthTest: false,
    }),
  );
gb.visible = gr.visible = false;
scene.add(gb, gr);
const rc = new T.Raycaster(),
  m2 = new T.Vector2(),
  pl = new T.Plane(V(0, 1, 0), 0),
  hitP = V();
function tileAt(cx, cy) {
  m2.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1);
  rc.setFromCamera(m2, cam);
  pl.constant = -Math.max(0, height(P.p.x, P.p.z));
  return rc.ray.intersectPlane(pl, hitP) ? [Math.round(hitP.x / TS), Math.round(hitP.z / TS)] : null;
}
function pickB(cx, cy) {
  m2.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1);
  rc.setFromCamera(m2, cam);
  const h = rc.intersectObjects(cur.map(b => b.g?.[0]).filter(Boolean), true)[0];
  return h
    ? cur.find(b => {
        let o = h.object;
        while (o && o !== b.g[0]) o = o.parent;
        return !!o;
      })
    : null;
}
function startPlace(id) {
  if (IN) closeRoom();
  shutAll();
  clearInput();
  place1 = { id, t: null };
  $('hud').classList.add('placing');
  $('pb').hidden = false;
  $('tools').hidden = true;
  $('talk').hidden = true;
}
function endPlace() {
  clearInput();
  place1 = null;
  $('hud').classList.remove('placing');
  $('pb').hidden = true;
  $('tools').hidden = false;
  gb.visible = gr.visible = false;
}
function spot1() {
  if (place1.t) return place1.t;
  return [Math.round((P.p.x + Math.sin(P.dir) * 6) / TS), Math.round((P.p.z + Math.cos(P.dir) * 6) / TS)];
}
function doPlace() {
  if (!place1 || paused) return;
  const [i, j] = spot1();
  if (build(place1.id, i, j) && !(TYPE[place1.id].g === 'deco' && !lack(TYPE[place1.id].c))) endPlace();
}
function drawPlace() {
  if (!place1) return;
  const [i, j] = spot1(),
    x = i * TS,
    z = j * TS,
    y = Math.max(0, height(x, z)),
    q = TYPE[place1.id],
    er = canAt(place1.id, i, j) || (lack(q.c) ? 'Not enough materials.' : '');
  gb.visible = gr.visible = true;
  gb.position.set(x, y + 1.8, z);
  gr.position.set(x, y + 0.3, z);
  gm.color.set(er ? 0xff3b5c : 0x4ae220);
  let d = 0;
  if (!er) for (const b of around8(i, j)) if (TYPE[b.id].pop) d += homePop(b.id, b.lv, b.i, b.j, place1.id) - homePop(b.id, b.lv, b.i, b.j);
  put(
    $('pbT'),
    er ||
      `${q.pop ? `${homePop(place1.id, 1, i, j)} people here.` : q.d}${d > 0 ? ` Neighbours: +${d} people.` : d < 0 ? ` Neighbours: ${d} people.` : ''}`,
  );
  put($('pbN'), q.n);
  if (touch) $('pbY').disabled = !!er;
}
function inspect(b) {
  if (!b || place1) return;
  $('insU').hidden = $('insR').hidden = false;
  const q = TYPE[b.id],
    mine1 = home();
  shutAll();
  halt();
  $('ins').hidden = false;
  put($('insH'), `${q.n}${b.lv > 1 ? ' · level ' + b.lv : ''}`);
  const L = [];
  if (!done(b)) L.push(['Building', `${Math.ceil(b.t / SLOT)} slots left`]);
  if (q.pop) L.push(['People', b.pop ?? homePop(b.id, b.lv, b.i, b.j)]);
  if (b.rate) L.push(['Earns', `${(b.rate * 60).toFixed(1)} SOLC a minute`]);
  if (q.w) L.push(['Workers', q.w * b.lv]);
  if (q.pw) L.push(['Uses power', q.pw * b.lv]);
  if (q.gen) L.push(['Makes power', q.gen * b.lv]);
  if (q.food) L.push(['Feeds', q.food * b.lv + ' people']);
  if (q.mood) L.push(['Mood', '+' + q.mood]);
  for (const k in q.out || {}) L.push(['Makes', `${(q.out[k] * b.lv * (mine1 ? city.eff * city.pw * boost1() : 1)).toFixed(1)} ${k} a minute`]);
  for (const k in q.use || {}) L.push(['Needs', `${q.use[k]} ${k} for each piece`]);
  if (b.id === 'stake') L.push(['Locked', `${G.staked.toFixed(1)} SOLC`]);
  if (b.lv > 1 && b.lv >= q.max) L.push(['Level', 'highest']);
  const c = upCost(b),
    can = mine1 && b.lv < q.max && done(b);
  $('insB').replaceChildren(
    el('p', {}, q.d),
    el('div', { class: 'st' }, ...L.map(([a, v]) => el('div', {}, el('span', {}, a), el('b', {}, String(v))))),
    ...(b.id === 'stake' && mine1 && done(b)
      ? [
          el(
            'p',
            { class: 'fine' },
            `Today's yield is ${(dayYield() * 100).toFixed(2)}% a day. All cities together have ${Math.round(allStaked()).toLocaleString('en')} SOLC at stake.`,
          ),
          el(
            'div',
            { class: 'two' },
            btn('Lock 50', () => stake(50), G.res.solc < 50),
            btn('Unlock 50', () => stake(-50), G.staked < 1),
          ),
        ]
      : []),
    ...(goIn(b) && !IN && Math.max(Math.abs(b.x - P.p.x), Math.abs(b.z - P.p.z)) < 16
      ? [
          el(
            'div',
            { class: 'btns' },
            btn('Go inside', () => enterB(b), false, 'go'),
          ),
        ]
      : []),
    ...infra(b),
    ...(can ? [el('h3', {}, `Level ${b.lv + 1}`), el('div', { class: 'cd', innerHTML: `<u>${costs(c)}</u>` })] : []),
  );
  $('insU').hidden = !can;
  $('insU').disabled = !!lack(c);
  $('insU').onclick = () => upgrade(b);
  $('insR').hidden = !mine1;
  $('insR').textContent = 'Remove';
  let sure = 0;
  $('insR').onclick = () => {
    if (sure++) raze(b);
    else $('insR').textContent = 'Really remove it?';
  };
}
function stake(n) {
  if (n > 0) {
    if (G.res.solc < n) return;
    G.res.solc -= n;
    G.staked += n;
  } else {
    const x = Math.min(-n, G.staked);
    G.staked -= x;
    G.res.solc += x;
  }
  entry(`${n > 0 ? 'stake' : 'unstake'} ${Math.abs(n)}`);
  inspect(G.b.find(b => b.id === 'stake'));
  save();
}
