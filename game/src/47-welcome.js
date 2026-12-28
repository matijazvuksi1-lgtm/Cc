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
    if (touch && navigator.share) await navigator.share({ title: 'Rush Harbor', text: `Visit my city on block ${G.k}.`, url });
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

// A wallet city is saved on the server. Solo play stays in a separate local slot.
const keepCard = () => [
  el('b', {}, myWallet() ? 'Online · ' + G.name : 'Offline city'),
  el(
    'em',
    {},
    myWallet()
      ? 'Sign in with this wallet on any device to continue.'
      : 'Saved only in this browser. Clearing site data removes this city.',
  ),
  ...(myWallet() ? [
    btn('Wallet & shop', () => social('real')),
    btn('Sat Rush', () => social('sat')),
    btn('Building rewards', () => {
      social('sat');
      requestAnimationFrame(() => $('buildingRewards')?.scrollIntoView({ block: 'start' }));
    }),
  ] : []),
  btn('Save & exit', saveExit, false, 'go'),
  el('p', { class: 'fine', id: 'saveStatus', role: 'status' }, saveNotice),
];
let saveNotice = '',
  leaving = false,
  interrupted = false;
function saveMessage(message) {
  saveNotice = message;
  if ($('saveStatus')) put($('saveStatus'), message);
}
async function saveExit() {
  if (leaving || wiped) return;
  leaving = true;
  saveMessage('Saving…');
  if (window.__server) publish();
  const ok = window.__server ? await cloudSave(true) : save();
  if (!ok) {
    leaving = false;
    const message = 'Could not save. Keep this page open and try again.';
    saveMessage(message);
    if ($('led').hidden) panel();
    return;
  }
  wiped = true;
  if (window.__server) window.__city.close();
  location.replace(location.pathname);
}
const connection = $('connection');
connection.oncancel = e => e.preventDefault();
connection.onkeydown = e => e.stopPropagation();
$('signInAgain').onclick = () => location.replace(location.pathname);
function lostConnection(ended) {
  if (!play || wiped) return;
  interrupted = true;
  put(
    connection.querySelector('p'),
    ended
      ? 'Your session ended. Sign in again to continue from your last online save.'
      : 'Reconnecting to your city… Keep this page open while the game is paused.',
  );
  $('signInAgain').hidden = !ended;
  if (!connection.open) connection.showModal();
}
addEventListener('city-session-ended', () => lostConnection(true));
addEventListener('city-disconnected', () => lostConnection(false));
addEventListener('city-reconnected', () => {
  interrupted = false;
  connection.close();
  if (play && !wiped) cloudSave();
});

$('nick').onkeydown = e => {
  if (e.key !== 'Enter' || e.isComposing || $('play').disabled) return;
  e.preventDefault();
  $('play').click();
};
function startForm(local) {
  $('nick').hidden = !!local;
  $('onlineMode').hidden = !window.__server;
  $('walletStart').disabled = false;
  $('play').disabled = false;
  put($('offlineTitle'), local ? 'Continue offline' : 'Play offline');
  if (local)
    put(
      $('offlineHint'),
      (local.name || 'My city') + ' · ' + local.b.length + (local.b.length === 1 ? ' building' : ' buildings') + ' in this browser',
    );
  if (!window.__server) put($('intro'), window.__solo ? 'Build a city in this browser.' : 'Build your city.');
  if (!window.__server && !window.__solo) {
    put($('offlineTitle'), local ? 'Continue' : 'Play');
    $('offlineHint').hidden = true;
    $('nick').placeholder = 'Your name (optional)';
  }
}
function takeNick() {
  const n = noLinks(str($('nick').value, 16)).trim();
  if (n && !$('nick').hidden) G.name = n;
}
