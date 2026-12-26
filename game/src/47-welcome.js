/* ================= Coming in, coming back, and what happened meanwhile ================= */
/* a friend's link opens the game in the friend's city: https://…/?visit=12 */
const visitK = (() => {
  const k = +new URLSearchParams(location.search).get('visit');
  return Number.isInteger(k) && k > 0 && k < 1e5 ? k : 0;
})();
let visitT = visitK ? 30 : 0;
function visitTick(dt) {
  if (visitT <= 0 || !play) return;
  visitT -= dt;
  if (!N.ready) return;
  const o = visitK !== G.k && ownerOf(visitK);
  if (o || N.all.size) visitT = 0;
  if (!o) return;
  go(visitK);
  setTimeout(() => say(`This is ${o.n}'s city`, 'Look around and say hello. Then press Go home and build your own.', 6), 1300);
}
async function invite(e) {
  const b = e.currentTarget,
    url = `${location.origin}/?visit=${G.k}`,
    was = b.textContent;
  try {
    if (touch && navigator.share) await navigator.share({ title: 'Harbor Blocks', text: `Visit my city on block ${G.k}.`, url });
    else {
      await navigator.clipboard.writeText(url);
      b.textContent = 'Link copied';
      setTimeout(() => (b.textContent = was), 2000);
    }
  } catch (x) {
    if (x?.name !== 'AbortError') b.textContent = url;
  }
}

/* what other players did, told in the same corner as the chat */
const NEWS = [],
  BIG = new Set(['tower', 'val', 'rpc', 'stake', 'explorer', 'relay', 'arch', 'port', 'launch', 'school', 'clinic', 'docs', 'art', 'amm']);
let newsT = 0;
const tell1 = x => {
  NEWS.unshift({ t: Date.now(), x });
  if (NEWS.length > 30) NEWS.pop();
  NEWS.q = [...(NEWS.q || []), x].slice(-4);
};
function newsFrom(was, now) {
  if (!was.size) return;
  for (const [id, p] of now) {
    if (id === N.uid || N.hid.has(id) || G.mut.includes(id)) continue;
    const o = was.get(id);
    if (!o) {
      tell1(`${p.n} started a city on block ${p.k}.`);
      continue;
    }
    const had = new Set(o.b.map(q => q[0])),
      q = p.b.find(q => BIG.has(q[0]) && !had.has(q[0]));
    if (q) tell1(`${p.n} built ${/^[aeiou]/i.test(TYPE[q[0]].n) ? 'an' : 'a'} ${TYPE[q[0]].n}.`);
    for (const n of [50, 100, 200, 400]) if (o.pop < n && p.pop >= n) tell1(`${p.n}'s city has ${n} people now.`);
    if (p.rc && p.rc[0] === weekNow() && (o.rc?.[0] !== p.rc[0] || p.rc[1] < o.rc[1])) {
      const at = raceBoard().findIndex(r => r[0] === id) + 1;
      if (at && at < 4) tell1(`${p.n} drove ${sec(p.rc[1])} seconds. Place ${at} in the slot race.`);
    }
    if (p.tk && !o.tk) tell1(`${p.n} launched the coin ${p.tk.n}.`);
    if (p.crew && !o.crew) tell1(`${p.n} started the community ${p.crew.n}.`);
  }
}
function newsTick(dt) {
  if ((newsT -= dt) > 0 || !NEWS.q?.length) return;
  newsT = 5;
  logLine('News', NEWS.q.shift());
}
const ago = t => {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
};
const newsList = () =>
  NEWS.length
    ? [
        el('h3', {}, 'News'),
        el('ul', { class: 'notes' }, ...NEWS.slice(0, 5).map(q => el('li', {}, q.x + ' ', el('span', { class: 'fine' }, ago(q.t))))),
      ]
    : [];

/* The key of a city lives in one browser. A recovery code brings the city back in any other one.
   The code is made here, and the server only learns its fingerprint. */
const AZ = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
  canKeep = () => !!window.__server && !!N.uid;
function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(25));
  return [...r].map((v, i) => (i && i % 5 === 0 ? '-' : '') + AZ[v & 31]).join('');
}
const tidy = s => {
  const x = String(s)
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  return x.length === 25 ? x.match(/.{5}/g).join('-') : '';
};
function keepSheet() {
  const L = [
    para(
      'Your city belongs to a key in this browser. If you clear the browser or change your device, only a recovery code brings it back.',
    ),
  ];
  if (!canKeep()) L.push(para('The game server cannot be reached right now. Try again in a moment.'));
  else
    L.push(
      btn(
        G.kc ? 'Make a new code' : 'Make my recovery code',
        async () => {
          const c = newCode(),
            r = await window.__ask('keep', { h: sha(c) });
          if (r.err) return sheet('Keep your city safe', [para(r.err)]);
          G.kc = Date.now();
          save();
          await cloudSave();
          const b = btn('Copy the code', async () => {
            try {
              await navigator.clipboard.writeText(c);
              b.textContent = 'Copied';
            } catch {
              b.textContent = 'Copy it by hand';
            }
          });
          sheet('Your recovery code', [
            el('code', { class: 'root code' }, c),
            para('Write it down or keep it in your password manager. It is shown only once, and an older code stops working.'),
            el('p', { class: 'fine' }, 'Whoever has this code can play as you. It opens this game only. It is not a wallet key.'),
            el('div', { class: 'two' }, b, btn('I saved it', shutAll, false, 'go')),
          ]);
        },
        false,
        'go',
      ),
    );
  sheet('Keep your city safe', L);
}
const keepCard = () =>
  !window.__server
    ? []
    : [
        el('b', {}, G.kc ? 'Your city is safe' : 'Keep your city safe'),
        el(
          'em',
          {},
          G.kc
            ? `Recovery code made on ${new Date(G.kc).toLocaleDateString('en')}.`
            : 'It lives only in this browser. Make a recovery code.',
        ),
        btn(G.kc ? 'Change the code' : 'Make a code', keepSheet, false, G.kc ? '' : 'go'),
      ];
async function bringBack() {
  const n = $('backN'),
    c = tidy($('backI').value);
  if (!c) return put(n, 'A code has 25 letters and numbers.');
  put(n, 'Looking for your city.');
  await window.claude.use('user');
  const r = await window.__ask('back', { code: c });
  if (r.err) return put(n, r.err);
  wiped = true;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem('yesterday-mp-v1');
  } catch {}
  put(n, `Found it: block ${r.k}. Loading.`);
  location.href = location.pathname;
}
$('backB').onclick = () => {
  $('back').hidden = !$('back').hidden;
  if (!$('back').hidden) $('backI').focus();
};
$('backY').onclick = bringBack;
$('backI').onkeydown = e => e.key === 'Enter' && bringBack();
$('nick').onkeydown = e => {
  if (e.key !== 'Enter' || e.isComposing || $('play').disabled) return;
  e.preventDefault();
  $('play').click();
};
/* the first screen asks for a name once, and offers the way back */
function startForm() {
  const first = !G.b.length && !G.step;
  $('nick').hidden = !first;
  $('nick').placeholder = 'Your name (optional)';
  $('walletStart').hidden = !window.__server;
  if (first && !touch && document.activeElement === document.body) $('nick').focus({ preventScroll: true });
  $('backB').hidden = !window.__server || !first;
}
function takeNick() {
  const n = noLinks(str($('nick').value, 16)).trim();
  if (n && !$('nick').hidden) G.name = n;
}
