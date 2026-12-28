import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import bs58 from 'bs58';
import { Transaction, PublicKey } from '@solana/web3.js';
import { rushRewards } from '../rush-rewards.js';
import { assets, MAINNET, SPL } from '../rush-assets.js';
import { HOUR } from '../reward-clock.js';

const key = () => bs58.encode(crypto.randomBytes(32));
const token = (type, info) => ({ owner: SPL, data: { parsed: { type, info } } });
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rush-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pair = crypto.generateKeyPairSync('ed25519'),
    payer = bs58.encode(pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
  const owner = key(),
    shop = key(),
    source = key(),
    plots = [
      ['farm', 1, 1],
      ['house', 2, 2],
    ];
  const env = {
    RUSH_POOL_OWNER: owner,
    RUSH_PER_BUILDING_HOUR: '0.01',
    RUSH_DAILY_LIMIT: '0.015',
    SATS_PER_BUILDING_HOUR: '4',
    SATS_DAILY_LIMIT: '9',
    RUSH_VERIFIED_BUILDINGS: JSON.stringify({ [payer]: plots }),
  };
  const p = {
    env,
    payer,
    owner,
    source,
    chain: MAINNET,
    at: HOUR,
    city: { b: plots.map((row) => [...row, 1]) },
    funds: Object.values(assets).map((a) =>
      token('account', {
        state: 'initialized',
        owner,
        mint: a.mint,
        tokenAmount: { amount: '1000000000', decimals: a.decimals },
      }),
    ),
    sign: (text) => crypto.sign(null, Buffer.from(text), pair.privateKey).toString('hex'),
    grant: {
      owner,
      mint: assets.sats.mint,
      state: 'initialized',
      delegate: payer,
      tokenAmount: { amount: '8', decimals: 8 },
      delegatedAmount: { amount: '8', decimals: 8 },
    },
  };
  const rpc = async (method, [pub] = []) => {
    if (method === 'getGenesisHash') return p.chain;
    if (method === 'getMultipleAccounts') {
      assert.equal(pub.length, 2);
      assert.notEqual(pub[0], pub[1]);
      p.queried = pub;
      return { value: p.funds };
    }
    if (method === 'getAccountInfo') {
      if (pub === source) return { value: token('account', p.grant) };
      for (const a of Object.values(assets))
        if (pub === a.mint) return { value: token('mint', { decimals: a.decimals, isInitialized: true }) };
      return { value: null };
    }
    if (method === 'getLatestBlockhash') return { value: { blockhash: key() } };
    throw new Error('Unexpected RPC call');
  };
  p.start = (shared = false) => {
    const run = rushRewards(dir, env, shared ? owner : shop, rpc, () => p.at),
      w = {};
    p.operator = (action) => run(w, owner, () => p.city, { action });
    p.ask = (action, asset, sig, more = {}) => run(w, payer, () => p.city, { action, asset, sig, ...more });
  };
  p.start();
  return p;
}

test('disabled by default, no old test-token approvals or unverified plots can start earnings', async (t) => {
  const f = fixture(t);
  delete f.env.RUSH_POOL_OWNER;
  f.env.REWARD_VAULTS = '{}';
  f.start();
  const view = await f.ask('check', 'rush', null, { count: 1000, rate: 1e9, earned: 1e9 });
  assert.equal(view.rush.state, 'Paused');
  assert.equal(view.sats.earned, '0');
  f.env.RUSH_POOL_OWNER = f.owner;
  f.env.RUSH_PER_BUILDING_HOUR = '0.0000000001';
  f.env.SATS_DAILY_LIMIT = '0.5';
  f.start();
  assert.equal((await f.ask('status')).sats.state, 'Paused');
  assert.equal((await f.ask('status')).rush.state, 'Paused');
  f.env.RUSH_PER_BUILDING_HOUR = '1';
  delete f.env.RUSH_VERIFIED_BUILDINGS;
  f.start();
  assert.equal((await f.ask('check')).count, 0);
  f.at += HOUR;
  assert.equal((await f.ask('status')).rush.earned, '0');
});

test('wrong network, empty or delegated reserve, and wrong decimals fail closed', async (t) => {
  const f = fixture(t);
  f.chain = 'wrong';
  assert.equal((await f.ask('check')).sats.state, 'Cannot read pool');
  f.chain = MAINNET;
  f.funds[0].data.parsed.info.delegate = f.payer;
  f.funds[1].data.parsed.info.tokenAmount.decimals = 6;
  f.at += HOUR;
  const view = await f.ask('check');
  assert.equal(view.rush.state, 'Pool empty');
  assert.equal(view.sats.state, 'Pool empty');
  f.at += HOUR;
  assert.equal((await f.ask('status')).rush.earned, '0');
});

test('both assets freeze at one hour, survive restart, require fresh signatures and respect the daily ceiling', async (t) => {
  const f = fixture(t);
  const started = await f.ask('check');
  assert.equal(started.count, 2);
  assert.equal(started.rush.ms, HOUR);
  f.at += HOUR / 2;
  const half = await f.ask('status');
  assert.equal(half.rush.earned, '0.01');
  assert.equal(half.sats.earned, '4');
  f.at += 4 * HOUR;
  f.start();
  const frozen = await f.ask('status');
  assert.equal(frozen.rush.earned, '0.02');
  assert.equal(frozen.sats.earned, '8');
  assert.equal(frozen.rush.ms, 0);
  const bad = await f.ask('challenge', 'rush');
  f.at += 121000;
  assert.ok((await f.ask('request', 'rush', f.sign(bad.text))).err);
  assert.match((await f.ask('challenge', 'rush')).err, /Wait a moment/);
  f.at += 1000;
  const offer = await f.ask('challenge', 'rush');
  assert.equal(offer.amount, '0.015');
  const sig = f.sign(offer.text);
  const reply = await f.ask('request', 'rush', sig);
  assert.ok(reply.rush.pending);
  assert.equal(reply.rush.earned, '0.005');
  assert.equal(reply.rush.state, 'Limit reached');
  assert.equal(reply.sats.earned, '8');
  assert.ok((await f.ask('request', 'rush', sig)).err);
  f.start();
  assert.equal((await f.ask('status')).rush.pending, reply.rush.pending);
  assert.ok((await f.ask('prepare', 'rush')).err);
});

test('only an exact assigned cbBTC account produces a player-signed transfer, retries do not debit twice', async (t) => {
  const f = fixture(t);
  await f.ask('check');
  f.at += HOUR;
  const offer = await f.ask('challenge', 'sats');
  const reply = await f.ask('request', 'sats', f.sign(offer.text));
  const id = reply.sats.pending;
  f.env.RUSH_REWARD_VAULTS = JSON.stringify({ [id]: f.source });
  f.start();
  f.grant.delegate = key();
  assert.ok((await f.ask('prepare', 'sats')).err);
  f.grant.delegate = f.payer;
  f.funds[1] = null;
  f.start();
  const { claim } = await f.ask('prepare', 'sats');
  assert.equal(claim.amount, '8');
  const tx = Transaction.from(Buffer.from(claim.tx, 'base64'));
  assert.ok(tx.feePayer.equals(new PublicKey(f.payer)));
  assert.equal(tx.signatures.length, 1);
  assert.equal(tx.signatures[0].signature, null);
  const ix = tx.instructions.at(-1);
  assert.equal(ix.data.readBigUInt64LE(1), 8n);
  assert.equal(ix.data[9], 8);
  assert.equal(ix.keys[1].pubkey.toBase58(), assets.sats.mint);
  assert.equal(ix.keys[2].pubkey.toBase58(), claim.recipient);
  f.start();
  assert.equal((await f.ask('prepare', 'sats')).claim.amount, '8');
  f.start();
  delete f.grant.delegate;
  f.grant.tokenAmount.amount = '0';
  const empty = await f.ask('prepare', 'sats');
  assert.equal(empty.sats.pending, null);
  assert.equal(empty.sats.earned, '0');
  assert.equal(empty.claim, undefined);
});

test('one project owner keeps shop deposits out of both pools, and cannot pay itself', async (t) => {
  const f = fixture(t);
  f.start(true);
  assert.equal((await f.ask('check')).rush.state, 'Paused');
  assert.equal((await f.operator('status')).pools[0].account, false);
  assert.ok((await f.operator('check')).err);
  assert.equal(f.queried, undefined);
  f.env.RUSH_POOL_ACCOUNT = key();
  f.env.SATS_POOL_ACCOUNT = key();
  f.start(true);
  const view = await f.ask('check', 'rush', null, { earned: 1e9, count: 100, mined: 7 });
  assert.deepEqual(f.queried, [f.env.RUSH_POOL_ACCOUNT, f.env.SATS_POOL_ACCOUNT]);
  assert.equal(view.count, 2);
  assert.deepEqual(view.buildings[0], { type: 'farm', i: 1, j: 1, verified: true });
  assert.equal(view.rush.hourly, '0.02');
  assert.equal(view.rush.earned, '0');
  assert.equal(view.rush.reserve, '1');
  assert.equal(view.rush.ms, HOUR);
  const operator = await f.operator('status');
  assert.ok(operator.operator);
  assert.equal(operator.pools[0].daily, '0.015');
  assert.equal(operator.pools[0].balance, '1');
  assert.ok((await f.operator('prepare')).err);
  f.at += 4 * HOUR;
  assert.equal((await f.ask('status')).rush.earned, '0.02');
  const offer = await f.ask('challenge', 'rush');
  const saved = await f.ask('request', 'rush', f.sign(offer.text));
  f.env.RUSH_REWARD_VAULTS = JSON.stringify({ [saved.rush.pending]: f.env.RUSH_POOL_ACCOUNT });
  f.start(true);
  assert.match((await f.ask('prepare', 'rush')).err, /separate claim account/);
});

test('the normal shop token account cannot be configured as a dedicated reserve', async (t) => {
  const f = fixture(t);
  f.env.RUSH_POOL_ACCOUNT = PublicKey.findProgramAddressSync(
    [new PublicKey(f.owner).toBuffer(), new PublicKey(SPL).toBuffer(), new PublicKey(assets.rush.mint).toBuffer()],
    new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'),
  )[0].toBase58();
  f.env.SATS_POOL_ACCOUNT = key();
  f.start(true);
  assert.equal((await f.ask('check')).rush.state, 'Cannot read pool');
  assert.equal(f.queried, undefined);
});
