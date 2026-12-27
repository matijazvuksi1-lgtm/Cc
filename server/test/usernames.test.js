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
    sign: (text) => crypto.sign(null, Buffer.from(text), privateKey).toString('hex'),
  };
}
test('wallet names require proof, resist edits and stay reserved after unlink and restart', { timeout: 20000 }, async (t) => {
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
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    ws = await login(primary);
  }
  const primary = identity();
  async function login(user, ip = '192.0.2.1', blocked = false) {
    const sock = new WebSocket('ws://127.0.0.1:' + port + '/ws', { origin: url, headers: { 'x-real-ip': ip } });
    const hello = JSON.parse((await once(sock, 'message'))[0]);
    sock.send(JSON.stringify({ t: 'auth', key: user.key, sig: user.sign('classiccity-login:' + hello.nonce) }));
    if (blocked) {
      assert.equal((await once(sock, 'close'))[0], 4009);
      return;
    }
    assert.equal(JSON.parse((await once(sock, 'message'))[0]).t, 'world');
    return sock;
  }
  let seq = 0;
  function ask(q, fields = {}, sock = ws) {
    const n = ++seq;
    return new Promise((resolve) => {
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
  await ask('unlink');
  assert.equal((await ask('link', signed, other)).username, 'Second');
  assert.ok((await ask('link-text', { addr })).err);
  other.close();
  await once(other, 'close');
  assert.equal((await ask('link-text', { addr })).username, username);
  assert.ok((await ask('link', { addr, username, sig: a.sign(text) })).err);
  await stop();
  await start();
  assert.ok((await ask('link-text', { addr: b.addr, username: 'gRAD_čAR' })).err);
  assert.ok((await ask('link-text', { addr, username: 'Other' })).err);
  const known = await ask('link-text', { addr });
  assert.equal(known.username, username);
  assert.equal((await ask('link', { addr, username, sig: a.sign(known.text) })).username, username);
  await login(second, '::ffff:192.0.2.1', true);
  const otherNetwork = await login(second, '192.0.2.2');
  await login(primary, '192.0.2.2', true);
  otherNetwork.close();
  await once(otherNetwork, 'close');
});
