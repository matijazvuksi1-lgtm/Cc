/* ================= Start ================= */
function begin() {
  if (myWallet()) G.name = window.__linkedWallet.username;
  else takeNick();
  if (harbor) { harbor.dispose(); harbor = null; }
  if (touch) setupMobile();
  play = true;
  $('start').hidden = true;
  $('hud').hidden = false;
  if (!G.born) G.born = Date.now();
  wave(true);
  try {
    ac ??= new AudioContext();
    gain ??= ac.createGain();
    gain.gain.value = 0.8;
    gain.connect(ac.destination);
    ac.resume();
  } catch {}
  document.activeElement?.blur();
  look.copy(P.p);
  camD = 80;
}
let offlineCity = null;
$('play').onclick = () => {
  if (play || leaving) return;
  if (window.__server) {
    window.__server = false;
    window.__solo = true;
    if (offlineCity) restore(offlineCity);
  }
  begin();
  save();
};
function loginStatus(text, busy = false) {
  $('loginStatus').hidden = !text;
  put($('loginStatus'), text);
  $('cancelLogin').hidden = !busy;
  $('walletStart').disabled = $('play').disabled = $('backI').disabled = busy;
  $('walletList').hidden = true;
}
$('cancelLogin').onclick = () => location.reload();
$('walletStart').onclick = () => {
  if (play || !window.__server) return;
  if (!navigator.onLine) return loginStatus('You need internet to open your wallet city. You can play offline below.');
  const raw = $('back').open ? $('backI').value.trim() : '';
  const code = raw.toUpperCase().replace(/[- ]/g, '');
  if (raw && !/^[A-Z0-9]{25}$/.test(code))
    return loginStatus('A game code has 25 letters and numbers. Clear the field to sign in without one.');
  const names = window.__wallet.names();
  const select = name => walletLogin(name, code ? code.match(/.{5}/g).join('-') : '');
  if (!names.length)
    return loginStatus('No Solana wallet found. Open the game in a wallet browser or install a wallet such as Phantom, then try again.');
  if (names.length === 1) return select(names[0]);
  loginStatus('Choose your wallet to sign in.');
  $('walletList').replaceChildren(...names.map(name => btn(name, () => select(name))));
  $('walletList').hidden = false;
};
async function walletLogin(name, code) {
  if ($('walletStart').disabled || play) return;
  loginStatus('Open ' + name + ' and sign the free login message. No payment is needed.', true);
  const answer = await window.__wallet.link(name, code);
  if (answer.err) {
    window.__city.close();
    return loginStatus(answer.err);
  }
  loginStatus('Opening your online city…', true);
  try {
    const homeNumber = window.__linkedWallet.harbor;
    if (!Number.isInteger(homeNumber) || homeNumber < 1 || homeNumber > 100000) throw new Error('Missing harbor');
    const { save: saved, published } = window.__city.snapshot();
    const current = saved ? JSON.parse(saved.s) : null;
    if (saved && !validCity(current)) throw new Error('Invalid city');
    if (published && ((!current && published.b.length) || published.len > (current?.len || 0))) {
      // Early releases could publish before the first private save. Only rescue the matching
      // pre-update history on the original device. The new offline slot never participates.
      const legacy = JSON.parse(localStorage.getItem('classic-city-v1'));
      if (
        !validCity(legacy) ||
        !published.len ||
        legacy.k !== published.k ||
        legacy.ledger?.[published.len - 1 - (legacy.len - legacy.ledger.length)]?.h !== published.head
      ) {
        window.__city.close();
        return loginStatus('This older city has an incomplete save. Sign in on the original browser to recover it.');
      }
      restore(legacy);
    } else if (current) restore(current);
    else if (G.k !== homeNumber) {
      G.k = homeNumber;
      G.vis = [];
      settleIn(homeNumber);
    }
    if (myWallet() !== answer.addr) throw new Error('Account changed');
    G.name = answer.username;
    await netStart();
    if (!N.uid || !N.ready || !N.db) throw new Error('Network unavailable');
    begin();
    publish();
    say(saved || published ? 'Welcome back, ' + G.name : 'Welcome, ' + G.name, 'Harbor #' + homeNumber + ' · Autosave on', 3);
  } catch {
    // Never start or save a blank city on a failed restore. Reload before switching modes.
    window.__city.close();
    loginStatus('Could not open your city. Your server save is unchanged. Reload to try again.', true);
    put($('cancelLogin'), 'Reload');
  }
}
function validCity(s) {
  return s && [5, 6, 7].includes(s.v) && Array.isArray(s.b) && isO(s.res);
}
function older(s) {
  if (s.v !== 5) return s;
  const L = [];
  return {
    ...s,
    v: 6,
    step: 0,
    ledger: L,
    len: 0,
    poh: { h: GEN, n: 0, s: 0, t: 0 },
    signs: {},
    mk: {},
    staked: 0,
    ep: wDay(),
    ride: '',
    won: false,
    b: (s.b || []).map(q => ({ ...q, lv: 1, t: 0 })),
  };
}
function restore(s) {
  s = older(s);
  const homeNumber = window.__server && window.__linkedWallet?.harbor;
  if (homeNumber && s.k !== homeNumber)
    s = { ...s, k: homeNumber, at: s.at === s.k ? homeNumber : s.at };
  if (s.v === 6) s = { ...s, v: 7, step: Math.min(s.step, 16), won: false };
  const b = [];
  G = { ...fresh(), ...s, b: [] };
  G.look = fixLook(s.look);
  for (const q of s.b || [])
    if (Object.hasOwn(TYPE, q.id)) {
      const n = newB(q.id, q.i | 0, q.j | 0, Math.max(1, Math.min(TYPE[q.id].max, q.lv | 0 || 1)), Math.max(0, +q.t || 0));
      n.t0 = Math.max(1, n.t, TYPE[q.id].t * (n.lv > 1 ? n.lv * 1.2 : 1));
      n.st = Math.max(0, +q.st || 0);
      n.co = num(q.co, 0, 3) | 0;
      n.pr = num(q.pr ?? 0, -1, 1) | 0;
      n.bo = num(q.bo, 0, 600);
      b.push(n);
    }
  G.b = b;
  for (const k in RES) G.res[k] = Math.max(0, +G.res[k] || 0);
  if (!Array.isArray(G.ledger)) G.ledger = [];
  ph = h2w(/^[0-9a-f]{64}$/.test(G.poh?.h) ? G.poh.h : GEN);
  G.staked = Math.max(0, +G.staked || 0);
  G.hh = num(G.hh, 0, 1e6);
  for (const k of ['vo', 'lp', 'lf', 'fv', 'co', 'dd']) if (!isO(G[k])) G[k] = {};
  if (!Array.isArray(G.rq)) G.rq = [];
  if (!Array.isArray(G.nt)) G.nt = [];
  G.br = (Array.isArray(G.br) ? G.br : [])
    .filter(q => q && RES[q.k] && q.n > 0 && typeof q.to === 'string')
    .map(q => ({ ...q, s: Math.min(+q.s || 0, wSlot()) }));
  G.fix |= 0;
  if (!G.tt || typeof G.tt !== 'object') G.tt = {};
  wear();
  const k = Number.isInteger(s.at) && s.at >= 0 ? s.at : G.k;
  HERE.k = G.k;
  settleIn(G.k);
  if (k !== G.k) settleIn(k);
  P.p.set(Number.isFinite(+s.x) ? +s.x : 0, 0, Number.isFinite(+s.z) ? +s.z : 9);
  if (!inside(P.p.x, P.p.z) && !fly()) P.p.set(0, 0, k ? 9 : 14);
  safe.copy(P.p);
  look.copy(P.p);
  arrived = 1.5;
  if (N.room) enter();
}
function boot(d) {
  let s = d?.S;
  try {
    s ??= JSON.parse(localStorage.getItem(KEY));
    // Previous guest saves may continue offline. Never copy them into a wallet city.
    if (!s && (!window.__server || !localStorage.getItem('classic-wallet')))
      s = JSON.parse(localStorage.getItem('classic-city-v1') || localStorage.getItem('yesterday-mp-v1'));
  } catch {}
  offlineCity = validCity(s) ? s : null;
  size();
  if (!window.__server && offlineCity) restore(offlineCity);
  else {
    ph = h2w(GEN);
    wear();
    settleIn(1);
  }
  if (touch) {
    document.documentElement.classList.add('mobile');
    const title = $('start').querySelector('h1');
    title.innerHTML = 'Harbor <span>Blocks</span>';
    $('harborHero').append(title);
    $('harborHero').hidden = false;
    $('offlineMode').after($('back'));
    $('back').hidden = !window.__server;
    harbor = makeHarbor();
  }
  startForm(offlineCity);
  if (d?.play && !window.__server) begin();
  requestAnimationFrame(frame);
  if (!window.__server && !window.__solo) netStart().catch(() => {});
  if (window.__server && navigator.serviceWorker) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
// Some webviews report rotation before their final width and height are available.
// Coalesce viewport events into a single resize before drawing the next frame.
let viewportDirty = false;
if (touch) {
  const requestFit = () => { viewportDirty = true; };
  let settleTimer;
  const turned = () => {
    clearInput();
    requestFit();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(requestFit, 450);
  };
  addEventListener('resize', requestFit);
  window.visualViewport?.addEventListener('resize', requestFit);
  window.screen.orientation?.addEventListener('change', turned);
  addEventListener('orientationchange', turned);
  addEventListener('pageshow', requestFit);
  document.addEventListener('visibilitychange', requestFit);
} else addEventListener('resize', size);
addEventListener('pagehide', () => {
  if (play && !wiped) save();
});
addEventListener('pageshow', event => {
  if (event.persisted && play) location.reload();
});
addEventListener('visibilitychange', () => {
  if (document.hidden && play && !wiped) {
    save();
    publish();
    if (!window.__server) cloudSave();
  }
});
let last = 0,
  fdt = 1 / 60,
  owe = 0,
  slow = 0,
  cnt = 0,
  good = 0,
  tryAt = 0,
  frN = 0;
let errN = 0;
function frame(n) {
  requestAnimationFrame(frame);
  try {
    tickFrame(n);
  } catch (e) {
    if (errN++ < 3) console.error(e);
  }
}
function tickFrame(n) {
  // Leave time for typing and clicks on machines using software rendering.
  if (interrupted || leaving || wiped || (touch && document.hidden)) return;
  if (last && !play && n-last < (touch ? 67 : 100)) return;
  if (touch && play && graphicsMode==='battery' && last && n-last < 32) return;
  if (viewportDirty) {
    viewportDirty = false;
    size();
  }
  const raw = last ? (n - last) / 1000 : 1 / 60,
    d0 = Math.min(0.1, Math.max(0.001, raw));
  last = n;
  // screens do not deliver frames evenly: follow the average, and pay back the difference slowly
  if (Math.abs(d0 - fdt) > 0.012) {
    fdt = d0;
    owe = 0;
  } else {
    fdt += (d0 - fdt) * 0.12;
    owe += d0 - fdt;
  }
  const pay = owe * 0.08;
  owe -= pay;
  const dt = Math.min(0.1, Math.max(0.001, fdt + pay));
  if (!play && harbor) {
    harbor.show(calm ? 0 : n * 0.001);
    return;
  }
  skTick(dt);
  night = nightNow();
  if (play && !paused) {
    let left = dt;
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 30);
      step(h);
      left -= h;
    }
  } else {
    t += dt;
    if ($('atlas').open) tail1x(dt);
    else if (play) economy(dt);
  }
  if (play) {
    poh(raw > 2 ? 0 : Math.min(raw, 1));
    netWork();
  }
  music();
  // The full-screen chart covers the entire 3D view. Keep simulation and saves running.
  if ($('atlas').open) return;
  frN++;
  ren.shadowMap.autoUpdate = false;
  ren.shadowMap.needsUpdate = sun.castShadow && (frN === 1 || frN % shEvery === 0);
  draw(dt);
  render();
  if (!document.hidden && (touch ? graphicsMode === 'auto' && !paused && frN > 12 && raw < 2 : raw < 0.4)) {
    slow += Math.min(raw, 0.4);
    if (++cnt === 50 || (touch && cnt >= 10 && slow > 2)) {
      const a = slow / cnt;
      slow = cnt = 0;
      tune(a, n);
    }
  }
}
/* keeps the picture fluid: first a little less resolution, then lighter shadows. It climbs back when there is room */
function tune(a, n) {
  if (touch) {
    // Drop expensive passes before making the world blurry. Recover slowly after stable play.
    if (a > .032) {
      good=0;
      tryAt=n+18000;
      if (bloom) bloom=false;
      else if (aoOn) aoOn=false;
      else if (ql<qualityIndex(.85)) ql++;
      else if (sun.castShadow) sun.castShadow=false;
      else if (ql<QL.length-1) ql++;
      else return;
    } else if (a<.019 && n>tryAt && ++good>=5) {
      good=0;
      if (ql>qualityIndex(1)) ql--;
      else if (!sun.castShadow) sun.castShadow=true;
      else if (ql>qualityIndex(1.5)) ql--;
      else if (!aoOn) aoOn=true;
      else if (!bloom) bloom=true;
      else return;
    } else {
      if (a>=.019) good=0;
      return;
    }
    targets();
    return;
  }
  if (a > 0.0205) {
    good = 0;
    if (ql < QL.length - 1) {
      ql++;
      tryAt = n + 45000;
      targets();
    } else if (aoOn) aoOn = false;
    else if (shEvery < 2) shEvery = 2;
    else if (a > 0.027 && sun.shadow.mapSize.x > 1024) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    } else if (a > 0.034 && bloom) bloom = false;
    else if (a > 0.034 && sun.castShadow) sun.castShadow = false;
  } else if (a < 0.0175 && ++good > 8 && n > tryAt && ql > 0) {
    good = 0;
    ql--;
    tryAt = n + 20000;
    targets();
  }
}
const fonts = Promise.race([document.fonts.load('900 60px "Big Shoulders Display"'), new Promise(r => setTimeout(r, 1500))]).catch(
  () => {},
);
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S: pack(), play }));
Promise.all([fonts, loadTex().catch(e => console.error('textures', e))]).then(() => {
  if (hot?.ready) hot.ready(boot);
  else boot(hot?.data);
});
/* for tests and for the curious: open the console and look at __y. Not on public servers */
if (!window.__server || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))
  window.__y = {
  phase1: phase,
  others1: others,
  wireOf: () => wire,
  netSlot,
  netWork,
  leaderAt,
  mintCoin,
  tradeCoin,
  poolOf,
  lock,
  restart,
  netTick,
  refresh,
  coinsAll,
  get place1() {
    return place1;
  },
  get q() {
    return [QL[ql], shEvery, bloom, sun.castShadow, aoOn];
  },
  ren,
  route,
  V,
  N,
  HERE,
  go,
  home,
  social,
  chat,
  worldRoot,
  memo,
  publish,
  wb,
  PYL,
  AV,
  level,
  treasury,
  ownerOf,
  mine1,
  get G() {
    return G;
  },
  get city() {
    return city;
  },
  P,
  keys,
  mv,
  step,
  draw,
  render,
  dash,
  goal,
  RC,
  TRACK,
  raceStart,
  raceBoard,
  NEWS,
  NW,
  coins,
  chainOk,
  sha,
  build,
  upgrade,
  craft,
  canAt,
  at,
  TYPE,
  CRAFT,
  lack,
  homePop,
  inspect,
  replay,
  lastOf,
  poh,
  finish,
  done,
  get ph() {
    return ph;
  },
  get paused() {
    return paused;
  },
  set paused(v) {
    paused = v;
  },
  setLook(x, y, z) {
    look.set(x, y, z);
  },
  setD(d) {
    camD = d;
  },
  set night(v) {
    night = mix = v;
  },
  get zoomU() {
    return zoomU;
  },
  set zoomU(v) {
    zoomU = v;
  },
  scene,
  cam,
  show,
  settle: settleIn,
  enterB,
  buildRoom,
  closeRoom,
  talkIn,
  useIn,
  act,
  econ: economy,
  OUT,
  SPOT,
  get old() {
    return old;
  },
  findAct,
  get IN() {
    return IN;
  },
  get near1() {
    return near1;
  },
  skHit,
  get SK() {
    return SK;
  },
  vote,
  lend,
  unlend,
  stampNote,
  takeName,
  mintArt,
  collect,
  holdings,
  get X() {
    return X;
  },
  get FW() {
    return FW;
  },
  get EL() {
    return EL;
  },
  ROOMS,
  sheet,
  give1,
  askTick,
  knock,
  fish,
  toss,
  spotUse,
  lawOf,
  forMe,
  stakeDay,
  shutAll,
  set tab(v) {
    tab = v;
  },
  biome: i => BIOME[biomeOf(i)].n,
  RIDE,
  LK,
  wear,
  sun,
  height,
  get nodes() {
    return nodes;
  },
  trade,
  sellFor,
  buyFor,
  priceOf,
  get STEPS() {
    return STEPS;
  },
  startPlace,
  endPlace,
  menu,
  get POI() {
    return POI;
  },
  ride,
  dress,
  get F() {
    return F;
  },
  gift,
  spinHash,
  h2w,
  w2h,
  GEN,
};
