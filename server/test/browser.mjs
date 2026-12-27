// Two real browsers in one world. Needs: npx playwright install chromium
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const PORT = 8300 + Math.floor(Math.random() * 500),
  URL0 = `http://127.0.0.1:${PORT}`,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'classic-'));
const start = () =>
  spawn(process.execPath, ['server/server.js'], {
    env: { ...process.env, PORT, DATA_DIR: data, FOLLOW_CHAIN: '0', RAILWAY_VOLUME_MOUNT_PATH: '' },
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
async function player(name, path = '/') {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  page.on('pageerror', e => bad.push(name + ': ' + e.message));
  page.on('console', m => m.type() === 'error' && bad.push(name + ': ' + m.text()));
  page.on(
    'request',
    r => !r.url().startsWith(URL0) && !/^(data|blob):/.test(r.url()) && bad.push(name + ' asked another site: ' + r.url()),
  );
  await page.goto(URL0 + path);
  await page.waitForSelector('#play:not([disabled])', { timeout: 90_000 });
  assert.equal(await page.evaluate(() => window.__tx), null, 'the pictures were loaded');
  if (name === 'Ada') {
    await page.locator('#nick').fill(name);
    await page.locator('#walletStart').click();
    await page.evaluate(() => { __y.ren.render = () => {}; });
    await page.getByRole('button', { name: 'View game currency' }).click({timeout:15000});
    await page.getByText('Link a wallet below to check your tokens.').waitFor({timeout:15000});
    await page.getByText(process.env.PROJECT_TOKEN_MINT || 'C5pNdLTiWANL4BXxHa43Pwf9msD6CoAcVtKfDA2pSoLC').waitFor();
    await page.getByText('Building rewards · Preview').waitFor();
    await page.getByText('Approved rewards · Solana').waitFor();
    assert.equal(await page.evaluate(() => __y.G.name), name);
    console.log('ok    wallet shortcut and Solana token shop');
    await page.click('#socX');
    return page;
  }
  await page.evaluate(n => {
    const f = document.querySelector('#nick');
    if (!f.hidden) f.value = n;
    document.querySelector('#play').click();
    __y.ren.render = () => {}; // no graphics card here: the picture was drawn once, that is enough
  }, name);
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
try {
  await until('the server answers', up);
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
  await look.waitForFunction(() => window.__y?.N.ready, null, { timeout: 90_000 });
  await sleep(1500);
  assert.equal((await (await fetch(URL0 + '/health')).json()).players, 0, 'looking takes no block');
  await look.close();
  const a = await player('Ada'),
    b = await player('Bruno');
  await until('both are in the same world', () => a.evaluate(() => __y.N.lobby.length === 2));
  assert.notEqual(await a.evaluate(() => __y.G.k), await b.evaluate(() => __y.G.k));
  await build(a);
  await build(b);
  await until('Ada sees the city of Bruno', () => a.evaluate(() => [...__y.N.all.values()].some(p => p.n === 'Bruno' && p.b.length)));
  await b.evaluate(() => __y.go([...__y.N.all.values()].find(p => p.n === 'Ada').k));
  await until('they meet on one block', () => a.evaluate(() => __y.N.peers.some(p => p.presence.n === 'Bruno')));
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
  // a friend's link, a recovery code, and a browser that has never been here
  const c = await player('Carla', '/?visit=' + (await a.evaluate(() => __y.G.k)));
  await until('a link opens the city of a friend', async () => (await c.evaluate(() => __y.HERE.k)) === (await a.evaluate(() => __y.G.k)));
  await a.evaluate(() => {
    __y.shutAll();
    document.querySelector('#ecoB').click();
    document.querySelector('#safe button').click();
  });
  await a.click('#insB button.go');
  await a.waitForSelector('#insB .code');
  const code = await a.textContent('#insB .code');
  assert.match(code, /^([0-9A-Z]{5}-){4}[0-9A-Z]{5}$/);
  assert.ok(!fs.existsSync(path.join(data, 'world.json')) || !fs.readFileSync(path.join(data, 'world.json'), 'utf8').includes(code));
  const id = await a.evaluate(() => __y.N.uid),
    houses = await a.evaluate(() => __y.G.b.length);
  await a.close();
  const d = await (await browser.newContext()).newPage();
  await d.goto(URL0);
  await d.waitForSelector('#play:not([disabled])', { timeout: 90_000 });
  await d.click('#backB');
  await d.fill('#backI', 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA');
  await d.click('#backY');
  await until('a wrong code opens nothing', async () => /No city/.test(await d.textContent('#backN')));
  await d.fill('#backI', code.toLowerCase().replaceAll('-', ' '));
  await d.click('#backY');
  await until('the code brings the city back in a new browser', () =>
    d.evaluate(([i, n]) => window.__y?.N.uid === i && __y.G.b.length === n && __y.G.name === 'Ada', [id, houses]).catch(() => false),
  );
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
  await until('the player is back by himself', () => b.evaluate(() => __y.N.state !== 'alone' && __y.N.lobby.length === 1));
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
