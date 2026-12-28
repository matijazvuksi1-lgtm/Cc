// Two real browsers in one world. Needs: npx playwright install chromium
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import crypto from 'node:crypto';
import bs58 from 'bs58';
import { PROJECT_WALLET } from '../project-wallet.js';

const PORT = 8300 + Math.floor(Math.random() * 500),
  URL0 = `http://127.0.0.1:${PORT}`,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'classic-'));
const start = () =>
  spawn(process.execPath, ['server/server.js'], {
    // The browser contexts share loopback. Simulate different networks for this multiplayer test only.
    // The real IP/browser limits are exercised separately in usernames.test.js.
    env: {
      ...process.env, PORT, IP_HEADER: 'sec-websocket-key', DATA_DIR: data, FOLLOW_CHAIN: '0', RAILWAY_VOLUME_MOUNT_PATH: '',
      HARBOR_PUBLIC_WALLET: PROJECT_WALLET, SOLANA_RPC_URL: 'http://localhost', RUSH_POOL_ACCOUNT: '', SATS_POOL_ACCOUNT: '',
    },
    stdio: 'inherit',
  });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (what, f, ms = 60_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) if (await f()) return console.log('ok   ', what);
  throw new Error('Did not happen: ' + what);
};
let server = start();
const up = () =>
  fetch(URL0 + '/health').then(
    r => r.ok,
    () => false,
  );
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
});
const bad = [];
const wallets = new Map();
async function player(name, path = '/', mobile = false) {
  const page = await browser.newPage(
    mobile ? { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true } : { viewport: { width: 640, height: 400 } },
  );
  page.on('pageerror', e => {
    bad.push(name + ': ' + e.message);
    console.error(e);
  });
  page.on('console', m => m.type() === 'error' && bad.push(name + ': ' + m.text()));
  page.on(
    'request',
    r => !r.url().startsWith(URL0) && !/^(data|blob):/.test(r.url()) && bad.push(name + ' asked another site: ' + r.url()),
  );
  const first = !wallets.has(name);
  if (first) wallets.set(name, crypto.generateKeyPairSync('ed25519'));
  const pair = wallets.get(name);
  const addr = bs58.encode(pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
  await page.exposeFunction('testProof', m => Array.from(crypto.sign(null, Buffer.from(m), pair.privateKey)));
  await page.addInitScript(address => {
    window.addEventListener('wallet-standard:app-ready', event =>
      event.detail.register({
        name: 'Test wallet',
        features: {
          'standard:connect': { connect: async () => ({ accounts: [{ address }] }) },
          'solana:signMessage': {
            signMessage: async ({ message }) => [{ signature: new window.Uint8Array(await window.testProof(Array.from(message))) }],
          },
          'solana:signTransaction': {
            signTransaction: () => {
              throw new Error('Unexpected transaction');
            },
          },
        },
      }),
    );
  }, addr);
  if (!first)
    await page.addInitScript(() => {
      // Even a newer, larger offline city must not win over the signed-in wallet's save.
      window.localStorage.setItem(
        'harbor-offline-v1',
        JSON.stringify({
          v: 7,
          name: 'Offline',
          res: {},
          b: Array(4).fill({ id: 'house', i: 1, j: 1 }),
          t: Date.now() + 100000,
        }),
      );
    });
  await page.goto(URL0 + path);
  await page.waitForSelector('#play:not([disabled])', { timeout: 90000 });
  assert.equal(await page.evaluate(() => window.__tx), null, 'the pictures were loaded');
  await page.evaluate(() => {
    __y.ren.render = () => {};
  });
  const press = selector => (mobile ? page.tap(selector) : page.click(selector));
  await press('#walletStart');
  if (first) {
    await page.fill('input[name=username]', name);
    await press('button[type=submit]');
  }
  await until(name + ' signed in', () => page.evaluate(() => __y.N.ready && !document.querySelector('#hud').hidden), 20000).catch(
    async e => {
      throw new Error(e.message + ' ' + (await page.textContent('#loginStatus')));
    },
  );
  assert.equal(await page.evaluate(() => __y.G.name), name);
  if (name === 'Ada' && first) {
    await page.click('#ecoB');
    await page.getByRole('button', { name: 'Wallet & shop' }).click();
    await page.getByText('SATqS9DYpLQsM2z51P4QCoqJRHa5wboV4qjJerJRUSH').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Review workshop badge · 0.01 RUSH' }).waitFor();
    await page.getByText('0 RUSH', { exact: true }).waitFor();
    await page.getByText('0 sats', { exact: true }).waitFor();
    await page.getByText('Rewards are paused.', { exact: false }).waitFor();
    assert.ok(await page.getByRole('button', { name: 'Check in for 1 hour' }).isDisabled());
    assert.equal(await page.getByRole('button', { name: 'Review and sign claim' }).count(), 0);
    console.log('ok    RUSH shop and unfunded building rewards');
    await page.evaluate(feeWallet => {
      const original = window.fetch;
      window.fetch = (url, ...args) => url === '/sat-rush'
        ? Promise.resolve({ ok: true, json: async () => ({
            ok: true, id: 42, slot: 1100, progress: 50, open: true, miners: 12, project: null, feeWallet,
            automation: null, settled: { id: 41, minted: '1', address: feeWallet },
          }) })
        : original(url, ...args);
    }, PROJECT_WALLET);
    await page.getByRole('button', { name: 'View Sat Rush mining' }).click();
    const card = page.locator('#satProject');
    await card.getByText('Round #42 · Open').waitFor();
    assert.match(await card.textContent(), /minted across all of Sat Rush in round #41/);
    assert.match(await card.textContent(), /No miner profile yet/);
    assert.equal(await card.locator('code').textContent(), PROJECT_WALLET);
    assert.equal(await card.locator('button').count(), 0);
    assert.ok(await card.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    assert.ok(await page.getByRole('button', { name: 'Check in for 1 hour' }).isDisabled());
    await page.locator('#buildingRewards').getByText('0 RUSH', { exact: true }).waitFor();
    console.log('ok    mobile Sat Rush totals stay separate from the personal balance');
    await page.click('#socX');
  }
  return page;
}
const build = p =>
  p.evaluate(() => {
    const y = __y;
    Object.assign(y.G.res, { wood: 60, stone: 40, solc: 20 });
    for (let i = 1; i < 4 && !y.G.b.length; i++) y.build('house', i, 1);
    for (const b of y.G.b) y.finish(b);
    return y.publish();
  });
/* steers the kart from gate to gate, as a player would */
const drive = p =>
  p.evaluate(async () => {
    const y = __y;
    y.go(0, 0, true);
    await new Promise(r => setTimeout(r, 1500));
    y.P.p.set(-8, 0, -34);
    await y.raceStart();
    if (!y.RC.on) return 'the race did not start';
    for (let i = 0; i < 1500 && y.RC.on; i++) {
      const [x, z] = y.TRACK[y.RC.n % y.TRACK.length],
        a = x - y.P.p.x,
        b = z - y.P.p.z,
        d = Math.hypot(a, b) || 1;
      y.mv.x = ((a - b) / d) * 0.7071;
      y.mv.y = (-(a + b) / d) * 0.7071;
      await new Promise(r => setTimeout(r, 40));
    }
    y.mv.x = y.mv.y = 0;
    await new Promise(r => setTimeout(r, 800));
    return y.G.rc ? y.G.rc[1] : document.querySelector('#msg').textContent;
  });
// Use browser touch events so the canvas, pointer capture and DOM controls interact as on a phone.
async function testPhone() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'hr-HR' });
  page.on('pageerror', e => bad.push('phone: ' + e.message));
  page.on('console', m => m.type() === 'error' && bad.push('phone: ' + m.text()));
  await page.goto(URL0);
  await page.waitForSelector('#play:enabled', { timeout: 90000 });
  await page.waitForSelector('#harborHero h1');
  assert.equal(await page.title(), 'Rush Harbor');
  assert.equal(await page.textContent('#harborHero h1'), 'Rush Harbor');
  const app = await page.evaluate(() => fetch('/harbor.webmanifest').then(r => r.json()));
  assert.deepEqual([app.name, app.short_name], ['Rush Harbor', 'Rush Harbor']);
  // Skip expensive software rasterization while exercising the update loop, just as on desktop.
  await page.evaluate(() => {
    __y.ren.render = () => {};
  });
  const fitted = (width, height) =>
    page.waitForFunction(([w, h]) => {
      const canvas = document.querySelector('#c');
      const layer = document.querySelector('#start').hidden ? document.querySelector('#hud') : document.querySelector('#start');
      const scale = __y.ren.getPixelRatio();
      return [canvas, layer].every(el => el.clientWidth === w && el.clientHeight === h) &&
        Math.abs(canvas.width - w * scale) < 1 && Math.abs(canvas.height - h * scale) < 1 &&
        Math.abs(__y.cam.aspect - w / h) < 0.001;
    }, [width, height]);
  const rotate = async (width, height) => {
    await page.setViewportSize({ width, height });
    await fitted(width, height);
  };
  await page.fill('#nick', 'Harbor');
  await rotate(844, 390);
  assert.equal(await page.inputValue('#nick'), 'Harbor');
  assert.ok((await page.locator('#harborHero').boundingBox()).x > 0);
  await rotate(390, 844);
  assert.equal((await page.locator('#harborHero').boundingBox()).x, 0);
  await page.tap('#play');
  await page.waitForSelector('#stick');
  assert.equal(await page.evaluate(() => __y.G.name), 'Harbor');
  const session = await page.context().newCDPSession(page);
  const manifest = await session.send('Page.getAppManifest');
  assert.equal(JSON.parse(manifest.data).display, 'standalone');
  assert.deepEqual(
    manifest.errors.filter(err => err.critical),
    [],
  );
  const touch = (type, points = []) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
    });
  assert.equal((await page.textContent('#worldB')).trim(), 'World');
  await page.tap('#worldB');
  assert.equal(await page.textContent('#atlasTitle'), 'World');
  assert.equal(await page.textContent('#atlasAll'), 'Show all');
  assert.equal((await page.textContent('#atlasHome')).trim(), 'My harbor');
  assert.match(await page.textContent('#atlasCount'), /1,000 · Preview/);
  assert.match(await page.textContent('#atlasInfo'), /wallet/);
  await page.tap('#atlasAll');
  assert.equal(await page.getAttribute('#atlasAll', 'aria-pressed'), 'true');
  await touch('touchStart', [[156, 390], [234, 390]]);
  await touch('touchMove', [[76, 390], [314, 390]]);
  await touch('touchEnd');
  await page.waitForSelector('#atlasAll[aria-pressed=false]');
  assert.equal(await page.evaluate(() => __y.zoomU), 1, 'map gestures never zoom the 3D city');
  await page.fill('#atlasQuery', '#1000');
  await page.tap('#atlasSearch');
  assert.match(await page.textContent('#atlasName'), /^#1000 /);
  assert.ok(await page.locator('#atlasGo').isHidden(), 'empty harbors cannot be claimed with a tap');
  await rotate(568, 270);
  await page.waitForFunction(() => document.getElementById('atlasChart').width === 568 * 2);
  assert.match(await page.textContent('#atlasName'), /^#1000 /);
  await page.tap('#atlasHome');
  assert.match(await page.textContent('#atlasName'), /^#1 · Harbor/);
  await rotate(390, 844);
  await page.tap('#atlasGo');
  assert.ok(await page.locator('#atlas').isHidden());
  const stick = await page.locator('#stick').boundingBox();
  const x = stick.x + stick.width / 2,
    y = stick.y + stick.height / 2;
  await touch('touchStart', [[x, y]]);
  await touch('touchMove', [[x + 39, y]]);
  await page.waitForFunction(() => __y.mv.x > 0.5);
  await touch('touchCancel');
  await page.waitForFunction(() => !__y.mv.x && !__y.mv.y);
  await touch('touchStart', [
    [155, 390],
    [235, 390],
  ]);
  await touch('touchMove', [
    [100, 390],
    [290, 390],
  ]);
  await touch('touchEnd');
  assert.equal(await page.evaluate(() => __y.zoomU), 0.6);
  assert.ok(await page.locator('#ins').isHidden());
  await page.tap('#ecoB');
  await rotate(812, 320);
  assert.ok(await page.locator('#led .sheetHead button').isVisible());
  assert.equal(await page.evaluate(() => __y.zoomU), 0.6);
  await rotate(390, 844);
  await page.tap('[data-mode="battery"]');
  assert.deepEqual(await page.evaluate(() => __y.q), [1, 4, false, false, false]);
  await page.tap('[data-mode="high"]');
  assert.deepEqual(await page.evaluate(() => __y.q), [2, 1, true, true, true]);
  await page.tap('[data-mode="auto"]');
  assert.equal(await page.evaluate(() => window.localStorage.getItem('harbor-graphics')), 'auto');
  await page.tap('#displayPrefs > button');
  assert.equal(await page.evaluate(() => __y.zoomU), 1);
  await page.evaluate(() => {
    Object.assign(__y.G.res, { wood: 30, stone: 20 });
  });
  const select = async () => {
    await page.tap('#bB');
    await page.tap('#cards [data-id="house"]');
    await page.waitForSelector('#pb');
  };
  await select();
  await touch('touchStart', [[120, 345]]);
  await touch('touchMove', [[231, 400]]);
  await touch('touchEnd');
  assert.ok(await page.evaluate(() => __y.place1.t && !__y.G.b.length));
  const tile = await page.evaluate(() => __y.place1.t);
  await rotate(844, 390);
  assert.deepEqual(await page.evaluate(() => __y.place1.t), tile);
  await rotate(390, 844);
  await page.tap('#pbX');
  await page.waitForSelector('#pb', { state: 'hidden' });
  assert.equal(await page.evaluate(() => __y.G.b.length), 0);
  await select();
  await page.touchscreen.tap(205, 431);
  await page.tap('#pbY:enabled');
  assert.deepEqual(await page.evaluate(() => __y.G.b.map(b => b.id)), ['house']);
  for (const [width, height] of [
    [844, 390],
    [320, 568],
    [568, 320],
    [568, 270],
    [812, 285],
    [390, 844],
  ]) {
    await rotate(width, height);
    const ok = await page.evaluate(() => {
      const wide = window.innerWidth > window.innerHeight;
      // Model a camera cutout, a home indicator, all unlocked tools and an action near the player.
      const root = document.documentElement;
      const extra = ['act', 'cB', 'tB', 'rB'].map(id => document.getElementById(id)).filter(b => b.hidden);
      if (wide) {
        root.style.setProperty('--left', '44px');
        root.style.setProperty('--right', '44px');
        root.style.setProperty('--bottom', '21px');
      }
      for (const b of extra) b.hidden = false;
      const rects = ['stick', 'dash', 'act', 'tools', 'res', 'ecoB', 'mm', 'worldB', 'goal'].map(id => document.getElementById(id).getBoundingClientRect());
      const tools = document.getElementById('tools');
      const fits = tools.scrollWidth <= tools.clientWidth + 1;
      for (const b of extra) b.hidden = true;
      for (const key of ['--left', '--right', '--bottom']) root.style.removeProperty(key);
      if (!fits) return false;
      return rects.every(
        (r, i) =>
          r.width >= 44 &&
          r.height >= 44 &&
          r.left >= (wide ? 44 : 0) &&
          r.right <= window.innerWidth - (wide ? 44 : 0) &&
          r.top >= 0 &&
          r.bottom <= window.innerHeight - (wide ? 21 : 0) &&
          rects.slice(i + 1).every(b => b.left >= r.right || b.right <= r.left || b.top >= r.bottom || b.bottom <= r.top),
      );
    });
    assert.ok(ok, 'Visible, separate controls at ' + width + '×' + height);
  }
  // A webview toolbar may resize the visual viewport without firing a window resize.
  await page.evaluate(() => {
    const view = window.visualViewport;
    Object.defineProperty(view, 'height', { configurable: true, value: 710 });
    view.dispatchEvent(new window.Event('resize'));
  });
  await fitted(390, 710);
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.dispatchEvent(new window.Event('orientationchange'));
  });
  await fitted(390, 844);
  assert.deepEqual(await page.evaluate(() => [__y.G.name, __y.G.b.length]), ['Harbor', 1]);
  await page.tap('#mm');
  await page.tap('#mapX');
  await page.tap('#lB');
  await page.tap('#lkX');
  await page.tap('#togB');
  await page.tap('#socX');
  await page.close();
  console.log('ok    phone movement, pinch, graphics, construction, menus and rotation');
}
try {
  await until('the server answers', up);
  await testPhone();
  // nonsense from strangers must not take the server down
  const raw = text =>
    new Promise(y => {
      const s = net.connect(PORT, '127.0.0.1', () => s.write(text));
      s.on('close', y);
      s.on('error', y);
      setTimeout(() => s.destroy(), 700);
    });
  await raw(
    'GET /ws HTTP/1.1\r\nHost: x\r\nOrigin: null\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n',
  );
  await raw('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n');
  await until('it survives nonsense', up);
  const page = await fetch(URL0, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(page.headers.get('content-encoding'), 'gzip');
  assert.equal((await fetch(URL0, { headers: { 'if-none-match': page.headers.get('etag') } })).status, 304);
  for (const p of ['/../package.json', '/%2e%2e/server/server.js', '/.env']) assert.equal((await fetch(URL0 + p)).status, 404);
  const look = await (await browser.newContext()).newPage();
  await look.goto(URL0);
  assert.equal(await look.textContent('#start h1'), 'Rush Harbor');
  await look.waitForSelector('#play:not([disabled])', { timeout: 90000 });
  await look.evaluate(() => {
    __y.ren.render = () => {};
  });
  await look.click('#walletStart');
  assert.match(await look.textContent('#loginStatus'), /No Solana wallet/);
  await look.fill('#nick', 'Solo');
  await look.click('#play');
  await build(look);
  assert.equal(await look.evaluate(() => __y.G.b.length), 1);
  assert.equal(await look.evaluate(() => __y.N.uid), null);
  const health = await (await fetch(URL0 + '/health')).json();
  assert.equal(health.players, 0, 'offline takes no block');
  assert.equal(health.online, 0);
  await look.evaluate(() => window.navigator.serviceWorker.ready.then(() => true));
  await look.waitForFunction(() => !!window.navigator.serviceWorker.controller);
  await look.context().setOffline(true);
  await look.click('#ecoB');
  await look.locator('#safe button.go').click();
  await look.waitForSelector('#start:not([hidden]) #play:not([disabled])', { timeout: 90000 });
  await look.evaluate(() => {
    __y.ren.render = () => {};
  });
  assert.equal(await look.textContent('#offlineTitle'), 'Continue offline');
  await look.click('#play');
  assert.deepEqual(await look.evaluate(() => [__y.G.name, __y.G.b.length, __y.N.uid]), ['Solo', 1, null]);
  console.log('ok    offline mode saves a city and reopens without a network');
  await look.close();
  const a = await player('Ada', '/', true),
    b = await player('Bruno');
  await until('both are in the same world', () => a.evaluate(() => __y.N.lobby.length === 2));
  assert.notEqual(await a.evaluate(() => __y.G.k), await b.evaluate(() => __y.G.k));
  await build(a);
  await build(b);
  await until('Ada sees the city of Bruno', () => a.evaluate(() => [...__y.N.all.values()].some(p => p.n === 'Bruno' && p.b.length)));
  const adaHarbor = await a.evaluate(() => __y.G.k);
  await b.click('#worldB');
  assert.match(await b.textContent('#atlasCount'), /^2 \/ 1,000 claimed/);
  const overview = await b.evaluate(async () => {
    const canvas = document.getElementById('atlasChart');
    const ctx = canvas.getContext('2d');
    const draw = ctx.fillText, labels = {};
    ctx.fillText = function (text, x, y, ...rest) {
      labels[text] = { x, y };
      draw.call(this, text, x, y, ...rest);
    };
    try {
      document.getElementById('atlasAll').click();
      await new Promise(resolve => window.requestAnimationFrame(resolve));
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let red = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] > 230 && pixels[i + 1] < 90 && pixels[i + 2] < 110) red++;
      return { labels, red };
    } finally {
      ctx.fillText = draw;
    }
  });
  assert.ok(overview.red > 0 && overview.labels.Ada && overview.labels.Bruno);
  await b.locator('#atlasChart').click({ position: overview.labels.Ada });
  assert.equal(await b.textContent('#atlasName'), '#' + adaHarbor + ' · Ada');
  await b.click('#atlasHome');
  console.log('ok    zoomed-out red harbors have clickable usernames');
  await b.fill('#atlasQuery', 'aDa');
  await b.press('#atlasQuery', 'Enter');
  assert.equal(await b.textContent('#atlasName'), '#' + adaHarbor + ' · Ada');
  assert.equal(await b.textContent('#atlasGo'), 'Visit');
  await b.click('#atlasGo');
  await until('they meet on one block', () => a.evaluate(() => __y.N.peers.some(p => p.presence.n === 'Bruno')));
  await b.click('#worldB');
  await b.click('#atlasHome');
  assert.equal(await b.textContent('#atlasGo'), 'Go home');
  await b.click('#atlasGo');
  await until('Bruno returns to his own harbor', () => b.evaluate(() => __y.HERE.k === __y.G.k && __y.G.b.length === 1));
  await until('Ada reads in the news what Bruno built', async () => {
    await b.evaluate(() => {
      const y = __y;
      if (y.G.b.some(q => q.id === 'school')) return;
      Object.assign(y.G.res, { wood: 300, stone: 300, solc: 60, crystal: 60, chips: 60 });
      y.go(y.G.k, 0, true);
      y.G.step = 40;
      for (let i = -3; i < 4 && !y.G.b.some(q => q.id === 'school'); i++)
        for (let j = 2; j < 4; j++) if (!y.G.b.some(q => q.id === 'school')) y.build('school', i, j);
      for (const q of y.G.b) y.finish(q);
      return y.publish();
    });
    return a.evaluate(() => __y.NEWS.some(q => /Bruno built a School/.test(q.x)));
  });
  const ms = await drive(b);
  assert.ok(ms > 13_000 && ms < 60_000, 'lap: ' + ms);
  console.log('ok    Bruno drove a lap in', ms / 1000, 'seconds');
  await until('Ada sees his time', () => a.evaluate(() => __y.raceBoard()[0]?.[1] === 'Bruno'));
  const c = await player('Carla', '/?visit=' + (await a.evaluate(() => __y.G.k)));
  await until('a link opens the city of a friend', async () => (await c.evaluate(() => __y.HERE.k)) === (await a.evaluate(() => __y.G.k)));
  await a.evaluate(() => {
    __y.G.res.wood = 78;
    __y.G.rewardPreview = { start: 12345, saved: 17, perSecond: 0.1 };
  });
  const id = await a.evaluate(() => __y.N.uid),
    houses = await a.evaluate(() => __y.G.b.length);
  assert.ok(houses > 0);
  await a.evaluate(() => {
    __y.shutAll();
    document.querySelector('#ecoB').click();
  });
  await a.locator('#safe button.go').click();
  await a.waitForSelector('#start:not([hidden]) #play:not([disabled])', { timeout: 90000 });
  assert.equal(await a.textContent('#offlineTitle'), 'Play offline');
  await a.close();
  const d = await player('Ada');
  assert.equal(await d.evaluate(() => __y.G.k), adaHarbor);
  await d.click('#worldB');
  assert.equal(await d.textContent('#atlasName'), '#' + adaHarbor + ' · Ada');
  await d.keyboard.press('Escape');
  await d.waitForSelector('#atlas', { state: 'hidden' });
  assert.deepEqual(await d.evaluate(() => [__y.N.uid, __y.G.b.length, __y.G.name]), [id, houses, 'Ada']);
  assert.deepEqual(await d.evaluate(() => [__y.G.res.wood, __y.G.rewardPreview.saved]), [78, 17]);
  await d.click('#ecoB');
  await d.getByRole('button', { name: 'Building rewards' }).click();
  await d.getByText('0 RUSH', { exact: true }).waitFor();
  await d.getByText('0 sats', { exact: true }).waitFor();
  assert.ok(!(await d.textContent('#buildingRewards')).includes('17 city'));
  await d.locator('#satProject').getByText('Data unavailable').waitFor();
  assert.equal(await d.locator('#satProject code').textContent(), PROJECT_WALLET);
  await d.locator('.satPlots summary').click();
  await d.locator('.satPlots').getByText('Needs review').first().waitFor();
  console.log('ok    saved buildings still display when the mining feed is unavailable');
  await d.click('#socX');
  console.log('ok    old browser estimates give no real rewards');
  assert.equal(await d.evaluate(() => JSON.parse(window.localStorage.getItem('harbor-offline-v1')).name), 'Offline');
  console.log('ok    signed wallet restored its buildings and name in a new browser');
  await d.close();
  await c.close();
  const h = 'ab'.repeat(32),
    post = await fetch(URL0 + '/stamp', { method: 'POST', body: JSON.stringify({ sha256: h }) });
  assert.equal((await post.json()).pending, true);
  await sleep(4500); // saved every four seconds
  server.kill('SIGTERM');
  await sleep(800);
  server = start();
  await until('the server comes back', up);
  assert.equal((await (await fetch(`${URL0}/receipt/${h}`)).json()).pending, true);
  assert.equal((await (await fetch(URL0 + '/health')).json()).players, 3);
  await until('the player is back by himself', () =>
    b.evaluate(() => __y.N.room.connected() && !document.querySelector('#connection').open && __y.N.lobby.length === 1),
  );
  assert.deepEqual(
    bad.filter(x => !/WebSocket|ERR_CONNECTION/.test(x)),
    [],
  );
  console.log('Everything works.');
} finally {
  await browser.close();
  server.kill('SIGTERM');
  fs.rmSync(data, { recursive: true, force: true });
}
