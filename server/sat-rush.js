// Public mining data only. The operator uses the project wallet outside the
// game. Sat Rush, not the browser, issues RUSH. No signer or payment endpoint.
// Layouts and PDA seeds: https://docs.rs/satrush-client/1.0.2/satrush_client/
import { assets, display, MAINNET } from './rush-assets.js';
import { rewardRpc } from './reward-vault.js';

import { SAT_PROGRAM, USDC } from './project-wallet.js';
const final = { commitment: 'finalized', encoding: 'base64' };

function check(condition) {
  if (!condition) throw new Error('Unverified Sat Rush snapshot');
}

function account(row, type, length, bump) {
  check(row?.owner === SAT_PROGRAM && row.executable === false && row.data?.[1] === 'base64');
  const bytes = Buffer.from(row.data[0], 'base64');
  check(bytes.length === length && bytes.readBigUInt64LE(0) === BigInt(256 + type) && bytes[8] === bump);
  return bytes;
}

async function snapshot(rpc, feeWallet) {
  const { PublicKey } = await import('@solana/web3.js');
  const program = new PublicKey(SAT_PROGRAM),
    wallet = feeWallet ? new PublicKey(feeWallet).toBuffer() : null;
  const derive = (name, ...seeds) => {
    const [key, bump] = PublicKey.findProgramAddressSync([Buffer.from(name), ...seeds], program);
    return { key: key.toBase58(), bump };
  };
  const idBytes = (id) => {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(id);
    return out;
  };
  const board = derive('board');
  const config = derive('satrush_config');
  const miner = wallet && derive('miner', wallet);
  const automation = wallet && derive('public_automation', wallet);
  check((await rpc('getGenesisHash')) === MAINNET);
  // Look up the round index, then read all fields together at one finalized
  // slot. Allow one rollover between reads. Never combine unrelated rounds.
  let previous = await rpc('getAccountInfo', [board.key, final]);
  for (let attempt = 0; attempt < 2; attempt++) {
    const id = account(previous.value, 2, 152, board.bump).readUInt32LE(32);
    check(id > 0 && Number.isSafeInteger(previous.context.slot));
    const round = derive('round', idBytes(id)),
      last = derive('round', idBytes(id - 1));
    const entry = wallet && derive('public_deployment', wallet, idBytes(id));
    const keys = [board, config, round, last, miner, entry, automation].filter(Boolean).map((a) => a.key);
    const { value, context } = await rpc('getMultipleAccounts', [keys, { ...final, minContextSlot: previous.context.slot }]);
    check(value.length === keys.length && Number.isSafeInteger(context.slot) && context.slot >= previous.context.slot);
    const b = account(value[0], 2, 152, board.bump);
    if (b.readUInt32LE(32) !== id) {
      previous = { value: value[0], context };
      continue;
    }
    const cfg = account(value[1], 1, 360, config.bump);
    for (const [offset, mint] of [
      [176, USDC],
      [208, assets.sats.mint],
      [240, assets.rush.mint],
    ])
      check(cfg.subarray(offset, offset + 32).equals(new PublicKey(mint).toBuffer()));
    const current = account(value[2], 3, 464, round.bump);
    check(current.readUInt32LE(12) === id && current[16] <= 3);
    const start = Number(b.readBigUInt64LE(16)),
      end = Number(b.readBigUInt64LE(24));
    check(Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start);
    const open = current[16] === 0 && !(cfg[330] & 1) && context.slot >= start && context.slot < end;

    let settled = null;
    if (value[3] !== null) {
      const prior = account(value[3], 3, 464, last.bump);
      check(prior.readUInt32LE(12) === id - 1 && prior[16] <= 3);
      if (prior[16] === 3)
        settled = { id: id - 1, minted: display(prior.readBigUInt64LE(104), assets.rush.places), address: last.key };
    }
    let project = null;
    if (wallet && value[4] !== null) {
      const m = account(value[4], 5, 200, miner.bump);
      check(m.subarray(16, 48).equals(wallet));
      const lastRound = m.readUInt32LE(140);
      check(lastRound <= id);
      project = { lastRound, pendingRush: m.readBigUInt64LE(96) > 0n, entered: false };
    }
    if (wallet && value[5] !== null) {
      const deployment = account(value[5], 4, 136, entry.bump);
      check(
        project &&
          deployment.subarray(16, 48).equals(wallet) &&
          deployment.readUInt32LE(104) === id &&
          deployment.readBigUInt64LE(80) > 0n,
      );
      project.entered = true;
    }
    let auto = null;
    if (wallet && value[6] !== null) {
      const accountData = account(value[6], 6, 128, automation.bump);
      check(accountData.subarray(16, 48).equals(wallet));
      const perRound = accountData.readBigUInt64LE(48);
      const remaining = accountData.readBigUInt64LE(56);
      check(perRound > 0n);
      auto = { funded: remaining >= perRound };
    }
    return {
      automation: auto,
      slot: context.slot,
      id,
      open,
      address: round.key,
      miners: current.readUInt32LE(24),
      settled,
      project,
      progress: Math.max(0, Math.min(100, Math.floor(((context.slot - start) * 100) / (end - start)))),
    };
  }
  throw new Error('Round changed twice');
}

// One bounded, shared read per refresh for the whole server. No user-supplied
// addresses, endpoints or request amounts. A failure never becomes a zero win.
export function satRushFeed(env, feeWallet, rpc = rewardRpc(env), now = Date.now) {
  let reading,
    cached,
    expires = 0;
  const details = { feeWallet, program: SAT_PROGRAM, mint: assets.rush.mint };
  return async function read() {
    if (reading) return reading;
    if (cached && now() < expires) return cached;
    reading = snapshot(rpc, feeWallet)
      .then((data) => ({ ...details, ...data, ok: true, checkedAt: now() }))
      .catch(() => ({ ...details, ok: false, checkedAt: now() }))
      .then((data) => {
        expires = now() + (data.ok ? 20000 : 10000);
        cached = data;
        reading = null;
        return cached;
      });
    return reading;
  };
}
