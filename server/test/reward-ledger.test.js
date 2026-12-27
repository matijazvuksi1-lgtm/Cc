import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import bs58 from 'bs58';
import { rewardLedger } from '../reward-ledger.js';
import { HOUR } from '../reward-clock.js';
import { demoConfig } from '../solc-demo.js';
test('claims require a fresh linked signature and respect a shared daily ceiling', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = 0;
  const { reference: mint, treasury } = demoConfig({});
  const open = () => rewardLedger(dir, { mint, treasury, rate: 15, daily: 20 }, () => time);
  const a = open(),
    s = {};
  function wallet() {
    const pair = crypto.generateKeyPairSync('ed25519');
    const address = bs58.encode(pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
    return { address, sign: (txt) => crypto.sign(null, Buffer.from(txt), pair.privateKey).toString('hex') };
  }
  const p = wallet(),
    q = wallet();
  for (const w of [p, q]) a.status(w.address, 1, true);
  time = HOUR * 5;
  assert.equal(open().status(p.address, 1).earned, '15');
  const bad = q.sign(a.challenge(s, p.address, 1));
  assert.throws(() => a.request(s, p.address, 1, bad));
  const other = {};
  const limited = q.sign(a.challenge(other, q.address, 1));
  const signature = p.sign(a.challenge(s, p.address, 1));
  const id = a.request(s, p.address, 1, signature);
  assert.throws(() => a.request(s, p.address, 1, signature));
  assert.equal(open().status(p.address, 1).pending, id);
  assert.throws(() => a.request(other, q.address, 1, limited));
  assert.equal(a.status(q.address, 1).earned, '15');
});
