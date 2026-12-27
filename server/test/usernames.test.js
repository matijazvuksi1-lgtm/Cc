import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import WebSocket from 'ws';
import bs58 from 'bs58';

function identity() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  return {
    addr: bs58.encode(raw),
    key: raw.toString('hex'),
    sign: text => crypto.sign(null, Buffer.from(text), privateKey).toString('hex'),
  };
}
test('one authenticated city per wallet, browser and network, saved across devices and restarts', { timeout: 20000 }, async t => {
  if (!fs.existsSync('dist/index.html')) execFileSync(process.execPath, ['game/build.mjs']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wallet-names-'));
  const port = 19000 + crypto.randomInt(10000),
    url = 'http://127.0.0.1:' + port;
  let proc, ws;
  const stop = async () => {
    ws?.terminate();
    if (proc && proc.exitCode === null) {
      proc.kill();
      await once(proc, 'exit');
    }
  };
  t.after(async () => {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function start() {
    proc = spawn(process.execPath, ['server/server.js'], {
      env: {
        ...process.env,
        PORT: port,
        HOST: '127.0.0.1',
        DATA_DIR: dir,
        RAILWAY_VOLUME_MOUNT_PATH: '',
        FOLLOW_CHAIN: '0',
        ALLOWED_ORIGINS: url,
        IP_HEADER: 'x-real-ip',
      },
    });
    for (let i = 0; i < 80; i++) {
      if (
        await fetch(url + '/health').then(
          r => r.ok,
          () => false,
        )
      )
        break;
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    ws = await login(primary);
  }
  const primary = identity();
  async function login(user, ip = '192.0.2.1', resume = null) {
    const sock = new WebSocket('ws://127.0.0.1:' + port + '/ws', { origin: url, headers: { 'x-real-ip': ip } });
    const hello = JSON.parse((await once(sock, 'message'))[0]);
    sock.send(JSON.stringify({ t: 'auth', key: user.key, sig: user.sign('classiccity-login:' + hello.nonce), resume }));
    if (resume) {
      assert.equal((await once(sock, 'close'))[0], 4003);
      return;
    }
    assert.deepEqual(JSON.parse((await once(sock, 'message'))[0]), { t: 'ready' });
    sock.on('message', data => {
      const m = JSON.parse(data);
      if (m.t === 'world') sock.world = m;
    });
    return sock;
  }
  let seq = 0;
  function ask(q, fields = {}, sock = ws) {
    const n = ++seq;
    return new Promise(resolve => {
      function receive(data) {
        const m = JSON.parse(data);
        if (m.t === 'answer' && m.n === n) {
          sock.off('message', receive);
          resolve(m.a);
        }
      }
      sock.on('message', receive);
      sock.send(JSON.stringify({ t: 'ask', q, n, ...fields }));
    });
  }
  async function close(sock) {
    sock.close();
    await once(sock, 'close');
  }
  async function save(sock, id, data) {
    const reply = once(sock, 'message');
    sock.send(JSON.stringify({ t: 'set', n: ++seq, path: 'data/users/' + id + '/save', data: { s: JSON.stringify(data), sync: true } }));
    const ack = JSON.parse((await reply)[0]);
    assert.equal(ack.t, 'ack');
    return ack.err;
  }
  const old = { v: 7, k: 3, res: { wood: 12 }, b: [{ id: 'house', i: 3, j: 1 }] };
  const code = 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA';
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  fs.writeFileSync(
    path.join(dir, 'world.json'),
    JSON.stringify({
      saves: { [primary.key]: { s: JSON.stringify(old), t: 1 } },
      codes: { [codeHash]: primary.key },
    }),
  );
  await start();
  const a = identity(),
    b = identity(),
    addr = a.addr,
    username = 'Grad_Čar';
  assert.ok((await ask('link-text', { addr })).needsName);
  for (const name of ['', '  ', 'x', 'Bad name', '<script>', 'x'.repeat(17)])
    assert.ok((await ask('link-text', { addr, username: name })).err);
  const second = identity(),
    other = await login(second);
  const challenge = await ask('link-text', { addr: b.addr, username: 'Second' }, other);
  const signed = { addr: b.addr, username: 'Second', sig: b.sign(challenge.text) };
  const { text } = await ask('link-text', { addr, username });
  assert.ok(text.includes(username));
  assert.ok((await ask('link', { addr, username, sig: b.sign(text) })).err);
  assert.ok((await ask('link', { addr, username: 'Other', sig: a.sign(text) })).err);
  assert.equal((await ask('link', { addr, username, sig: a.sign(text) })).username, username);
  assert.match((await ask('link', signed, other)).err, /Another wallet/);
  assert.match((await ask('link-text', { addr: b.addr }, other)).err, /Another wallet/);
  assert.ok((await ask('link-text', { addr: b.addr })).err);
  assert.ok((await ask('unlink')).err);
  assert.deepEqual(JSON.parse(ws.world.save.s), old, 'the original device may keep its old unlinked city');
  const id = ws.world.id;
  assert.equal(ws.world.wallet.harbor, old.k);
  assert.deepEqual(ws.world.harbors, [old.k], 'an invalid signature does not reserve a harbor');
  assert.deepEqual(ws.world.pendingNames, [[old.k, username]], 'map labels are public names even before the first build');
  assert.equal(await save(ws, id, { ...old, k: 99 }), 'wrong harbor');
  const resume = { id, token: ws.world.token };
  const newer = { ...old, res: { wood: 85 }, b: [...old.b, { id: 'school', i: 2, j: 2 }] };
  assert.equal(await save(ws, id, newer), '');
  const disk = fs.readFileSync(path.join(dir, 'world.json'), 'utf8');
  assert.ok(!disk.includes(resume.token));
  assert.deepEqual(JSON.parse(JSON.parse(disk).saves[id].s), newer);
  const sameDevice = await login(primary, '192.0.2.2');
  assert.match((await ask('link-text', { addr: b.addr }, sameDevice)).err, /Another wallet/);
  await close(sameDevice);
  const third = await login(identity(), '192.0.2.3');
  assert.match((await ask('link-text', { addr }, third)).err, /Another wallet/);
  assert.ok((await ask('back', { code }, third)).err);
  assert.ok((await ask('token-shop', {}, third)).err);
  assert.equal(third.world, undefined);
  await close(third);
  await close(ws);
  await login(second, '192.0.2.2', resume); // token alone is insufficient
  assert.equal((await ask('link', signed, other)).username, 'Second');
  assert.notEqual(other.world.id, id);
  const secondHarbor = other.world.wallet.harbor;
  assert.equal(secondHarbor, 1);
  assert.deepEqual(new Set(other.world.harbors), new Set([old.k, 1]));
  assert.deepEqual(new Map(other.world.pendingNames), new Map([[old.k, username], [1, 'Second']]));
  assert.equal(await save(other, other.world.id, old), 'wrong harbor');
  assert.equal(other.world.save, null);
  assert.equal(await save(other, id, old), 'not yours');
  ws = await login(primary, '::ffff:192.0.2.1');
  assert.match((await ask('link-text', { addr })).err, /Another wallet/);
  await close(other);
  assert.equal((await ask('link-text', { addr })).username, username);
  assert.ok((await ask('link', { addr, username, sig: a.sign(text) })).err);
  await stop();
  await start();
  assert.ok((await ask('link-text', { addr: identity().addr, username: 'gRAD_čAR' })).err);
  assert.ok((await ask('link-text', { addr, username: 'Other' })).err);
  const known = await ask('link-text', { addr: b.addr });
  assert.equal(known.username, 'Second');
  assert.equal((await ask('link', { addr: b.addr, username: 'Second', sig: b.sign(known.text) })).username, 'Second');
  assert.equal(ws.world.id, other.world.id, 'the same browser can switch wallets after logout');
  assert.equal(ws.world.wallet.harbor, secondHarbor, 'even an unpublished harbor survives a restart');
  assert.equal(new Map(ws.world.pendingNames).get(old.k), username);
  assert.equal(ws.world.save, null);
  const fresh = await login(identity(), '192.0.2.3');
  const again = await ask('link-text', { addr }, fresh);
  assert.equal(again.username, username);
  assert.equal((await ask('link', { addr, username, sig: a.sign(again.text) }, fresh)).username, username);
  assert.equal(fresh.world.id, id);
  assert.equal(fresh.world.wallet.harbor, old.k, 'a new device restores the same harbor');
  assert.deepEqual(JSON.parse(fresh.world.save.s), newer);
  await close(fresh);
  await login(primary, '192.0.2.2', resume); // newer sign-in revoked this token
});
