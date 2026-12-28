import test from 'node:test';
import assert from 'node:assert/strict';
import { PublicKey } from '@solana/web3.js';
import { assets, MAINNET, SPL } from '../rush-assets.js';
import { PROJECT_WALLET, SAT_PROGRAM, USDC, projectWallet } from '../project-wallet.js';
import { satRushFeed } from '../sat-rush.js';

const pub = (key) => new PublicKey(key).toBuffer();
const uint = (n) => {
  const out = Buffer.alloc(4);
  out.writeUInt32LE(n);
  return out;
};

function feed() {
  const wallet = pub(PROJECT_WALLET);
  const records = new Map();
  function record(seed, type, len, ...parts) {
    const [key, bump] = PublicKey.findProgramAddressSync([Buffer.from(seed), ...parts], new PublicKey(SAT_PROGRAM));
    const data = Buffer.alloc(len);
    data.writeBigUInt64LE(256n + BigInt(type));
    data[8] = bump;
    records.set(key.toBase58(), data);
    return data;
  }
  const board = record('board', 2, 152);
  board.writeBigUInt64LE(1000n, 16);
  board.writeBigUInt64LE(1200n, 24);
  board.writeUInt32LE(42, 32);
  const config = record('satrush_config', 1, 360);
  [USDC, assets.sats.mint, assets.rush.mint].forEach((m, i) => pub(m).copy(config, 176 + i * 32));
  const round = (id) => {
    const data = record('round', 3, 464, uint(id));
    data.writeUInt32LE(id, 12);
    data.writeUInt32LE(12, 24);
    return data;
  };
  const last = round(41),
    current = round(42);
  last[16] = 3;
  last.writeBigUInt64LE(1000000000n, 104);
  const miner = record('miner', 5, 200, wallet);
  wallet.copy(miner, 16);
  miner.writeBigUInt64LE(50n, 96);
  miner.writeUInt32LE(42, 140);
  const entry = record('public_deployment', 4, 136, wallet, uint(42));
  wallet.copy(entry, 16);
  entry.writeBigUInt64LE(500n, 80);
  entry.writeUInt32LE(42, 104);
  const auto = record('public_automation', 6, 128, wallet);
  wallet.copy(auto, 16);
  auto.writeBigUInt64LE(100n, 48);
  auto.writeBigUInt64LE(100n, 56);
  const f = {
    board,
    current,
    last,
    config,
    miner,
    entry,
    auto,
    round,
    records,
    owner: SAT_PROGRAM,
    genesis: MAINNET,
    now: 0,
    reads: 0,
  };
  const get = (key) => {
    const data = records.get(key);
    return data ? { owner: f.owner, executable: false, data: [data.toString('base64'), 'base64'] } : null;
  };
  const rpc = async (method, [key, opts] = []) => {
    if (method === 'getGenesisHash') return f.genesis;
    assert.equal(opts.commitment, 'finalized');
    const context = { slot: 1100 };
    if (method === 'getAccountInfo') return { context, value: get(key) };
    assert.equal(method, 'getMultipleAccounts');
    assert.equal(opts.minContextSlot, 1100);
    f.reads++;
    f.advance?.();
    return { context, value: key.map(get) };
  };
  f.read = satRushFeed({}, PROJECT_WALLET, rpc, () => f.now);
  return f;
}

test('one project wallet by default, invalid configuration never falls back to another recipient', async () => {
  assert.equal(await projectWallet({}), 'FRVVRtUgpfwW8DL1mDetmixHBcEL5hPUskjvM4eUmLVt');
  assert.equal(await projectWallet({ TREASURY_ADDRESS: USDC }), PROJECT_WALLET);
  for (const bad of [
    '',
    USDC,
    SAT_PROGRAM,
    assets.rush.mint,
    assets.sats.mint,
    SPL,
    '1'.repeat(32),
    '[1,2,3]',
    'x'.repeat(64),
    [],
  ])
    assert.equal(await projectWallet({ HARBOR_PUBLIC_WALLET: bad }), null);
});

test('one finalized board read for simultaneous players, no user credits from global minting', async () => {
  const f = feed();
  const [a, b] = await Promise.all([f.read(), f.read()]);
  assert.equal(a, b);
  assert.equal(a.ok, true);
  assert.equal(a.feeWallet, PROJECT_WALLET);
  assert.equal(a.id, 42);
  assert.equal(a.open, true);
  assert.equal(a.miners, 12);
  assert.equal(a.progress, 50);
  assert.equal(a.settled.minted, '1');
  assert.deepEqual(a.project, { lastRound: 42, pendingRush: true, entered: true });
  assert.deepEqual(a.automation, { funded: true });
  f.auto.writeBigUInt64LE(99n, 56);
  assert.equal(await f.read(), a);
  assert.equal(f.reads, 1);
  f.now = 20001;
  assert.equal((await f.read()).automation.funded, false);
  assert.equal(f.reads, 2);
});

test('no project profile, deposit or settled round is reported until visible on chain', async () => {
  const f = feed();
  for (const [k, v] of f.records) if ([f.auto, f.entry, f.miner].includes(v)) f.records.delete(k);
  f.last[16] = 1;
  const a = await f.read();
  assert.ok(a.ok);
  assert.equal(a.project, null);
  assert.equal(a.automation, null);
  assert.equal(a.settled, null);
});

test('refetch after a round rollover without carrying project entry forward', async () => {
  const f = feed();
  f.advance = () => {
    f.board.writeUInt32LE(43, 32);
    f.current[16] = 3;
    f.round(43);
  };
  const a = await f.read();
  assert.equal(a.id, 43);
  assert.equal(f.reads, 2);
  assert.equal(a.settled.id, 42);
  assert.equal(a.project.entered, false);
});

test('fail closed on a malformed account, unrelated authority, mint or cluster, and recover after retry', async () => {
  for (const change of [
    (f) => (f.genesis = 'devnet'),
    (f) => (f.owner = SPL),
    (f) => (f.config[240] ^= 1),
    (f) => (f.current[12] ^= 1),
    (f) => (f.last[8] ^= 1),
    (f) => (f.board[0] ^= 1),
    (f) => (f.entry[16] ^= 1),
    (f) => (f.miner[16] ^= 1),
    (f) => (f.auto[16] ^= 1),
  ]) {
    const f = feed();
    change(f);
    const a = await f.read();
    assert.equal(a.ok, false);
    assert.equal(a.settled, undefined);
    assert.equal(a.project, undefined);
  }
  const f = feed();
  f.owner = SPL;
  assert.equal((await f.read()).ok, false);
  f.owner = SAT_PROGRAM;
  f.now = 10001;
  assert.equal((await f.read()).ok, true);
});
