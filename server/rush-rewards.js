// The server only reads finalized Solana data. Neither the shop nor the
// reward pool gives this process any spending authority.
import fs from 'node:fs';
import path from 'node:path';
import bs58 from 'bs58';
import { assets, display, MAINNET, SPL, units } from './rush-assets.js';
import { rewardLedger } from './reward-ledger.js';
import { rewardRpc, vaultReader } from './reward-vault.js';
import { rewardPlots } from './rules.js';

function records(input) {
  try {
    const obj = JSON.parse(input || '{}');
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
  } catch {
    /* Invalid public configuration disables matching. */
  }
  return {};
}
const address = (key) => {
  try {
    return typeof key === 'string' && key.length <= 44 && bs58.decode(key).length === 32;
  } catch {
    return false;
  }
};

// If the same wallet receives shop payments, the canonical accounts can
// contain sales proceeds. Only explicitly named, separate reserves count.
async function canonicalAccounts(owner) {
  const { PublicKey } = await import('@solana/web3.js');
  const program = new PublicKey(SPL),
    ata = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
  return Object.keys(assets).map((k) =>
    PublicKey.findProgramAddressSync(
      [new PublicKey(owner).toBuffer(), program.toBuffer(), new PublicKey(assets[k].mint).toBuffer()],
      ata,
    )[0].toBase58(),
  );
}
async function balances(owner, rpc, dedicated) {
  const keys = Object.keys(assets);
  const canonical = await canonicalAccounts(owner);
  const reserves = dedicated ? keys.map((k) => dedicated[k]).filter(address) : canonical;
  if (dedicated && reserves.some((a) => canonical.includes(a))) throw new Error('Shop balance is not a reward pool');
  if (!reserves.length) return {};
  if ((await rpc('getGenesisHash')) !== MAINNET) throw new Error('Wrong network');
  const { value } = await rpc('getMultipleAccounts', [reserves, { commitment: 'finalized', encoding: 'jsonParsed' }]);
  const result = {};
  keys.forEach((key, index) => {
    const acc = value[dedicated ? reserves.indexOf(dedicated[key]) : index],
      asset = assets[key],
      info = acc?.data.parsed.info;
    result[key] =
      acc?.owner === SPL &&
      acc.data.parsed.type === 'account' &&
      info.state === 'initialized' &&
      !info.delegate &&
      (!info.closeAuthority || info.closeAuthority === owner) &&
      info.owner === owner &&
      info.mint === asset.mint &&
      info.tokenAmount.decimals === asset.decimals &&
      /^\d+$/.test(info.tokenAmount.amount)
        ? BigInt(info.tokenAmount.amount)
        : 0n;
  });
  return result;
}

export function rushRewards(data, env, shopOwner, rpc = rewardRpc(env), now = Date.now) {
  const treasury = env.RUSH_POOL_OWNER;
  const dedicated = treasury === shopOwner ? { rush: env.RUSH_POOL_ACCOUNT, sats: env.SATS_POOL_ACCOUNT } : null;
  const persistent = !(env.RAILWAY_ENVIRONMENT || env.RENDER) || fs.statSync(data).dev !== fs.statSync('/').dev;
  const ownerOK =
    persistent &&
    address(treasury) &&
    ![assets.rush.mint, assets.sats.mint, SPL, '11111111111111111111111111111111'].includes(treasury);
  const plots = records(env.RUSH_VERIFIED_BUILDINGS),
    accounts = records(env.RUSH_REWARD_VAULTS);
  const ledgers = {};
  for (const [k, asset] of Object.entries(assets)) {
    const rate = Number(units(env[asset.prefix + '_PER_BUILDING_HOUR'], asset.places));
    const daily = Number(units(env[asset.prefix + '_DAILY_LIMIT'], asset.places));
    if (ownerOK && (!dedicated || address(dedicated[k])) && [rate, daily].every((n) => Number.isSafeInteger(n) && n > 0)) {
      const ledger = rewardLedger(path.join(data, 'rewards', treasury), { mint: asset.mint, treasury, rate, daily }, now);
      ledgers[k] = { ledger, rate, daily };
    }
  }
  let refresh = 0,
    cached;
  function funding(force) {
    if (!Object.keys(ledgers).length) return {};
    if (!cached || now() >= refresh || force) {
      refresh = now() + 15000;
      cached = balances(treasury, rpc, dedicated).catch(() => null);
    }
    return cached;
  }

  return async function rewards(w, payer, city, m) {
    if (!address(payer)) return { err: 'Sign in with a player wallet.' };
    if (payer === treasury) {
      if (m.action !== 'status') return { err: 'The project wallet cannot earn rewards.' };
      const funds = await funding(false);
      return {
        operator: true,
        persistent,
        pools: Object.entries(assets).map(([k, a]) => ({
          label: a.label,
          account: !dedicated || address(dedicated[k]),
          rate: ledgers[k] ? display(ledgers[k].rate, a.places) : null,
          daily: ledgers[k] ? display(ledgers[k].daily, a.places) : null,
          balance: funds?.[k] == null ? null : display(funds[k], a.places),
        })),
      };
    }
    if (w.rewardBusy || (now() < w.rewardNext && !(m.action === 'request' && w.reward)))
      return { err: 'Wait a moment and try again.' };
    w.rewardBusy = true;
    try {
      const { action, asset } = m;
      if (!['status', 'check', 'challenge', 'request', 'prepare'].includes(action)) return { err: 'Unknown reward action.' };
      if (action === 'request' && (!w.reward || typeof m.sig !== 'string' || m.sig.length !== 128))
        return { err: 'Start a new request and sign it in your wallet.' };
      if (action !== 'status') w.rewardNext = now() + 1000;
      const funds = await funding(action === 'request' || action === 'check');
      const { candidates, verified } = rewardPlots(city(), plots[payer]);
      const count = verified.length;
      const view = (k) => {
        const { places, label, mint } = assets[k];
        const fmt = (amount) => display(amount, places);
        const base = { label, mint, earned: '0', state: 'Paused' };
        if (!ledgers[k]) return base;
        const { ledger, rate } = ledgers[k],
          balance = funds?.[k] ?? 0n;
        let s = ledger.status(payer, count, false, balance);
        const state = !funds ? 'Cannot read pool' : !balance ? 'Pool empty' : s.maximum === '0' ? 'Limit reached' : 'Open';
        if (action === 'check' && count && state === 'Open') s = ledger.status(payer, count, true, balance);
        return {
          ...base,
          state,
          earned: fmt(s.earned),
          rate: fmt(rate),
          hourly: fmt(BigInt(rate) * BigInt(count)),
          reserve: funds ? fmt(balance) : null,
          activeRate: fmt(BigInt(s.rate) * BigInt(s.count)),
          ms: s.remainingMs,
          active: s.count,
          pending: s.pending,
          amount: s.pending ? fmt(s.amount) : undefined,
          approved: !!(s.source || accounts[s.pending]),
          available: s.maximum !== '0' && s.earned !== '0',
        };
      };
      const overview = () => ({
        candidates: candidates.length,
        count,
        buildings: candidates.map(([type, i, j]) => ({ type, i, j, verified: verified.some((p) => p[1] === i && p[2] === j) })),
        rush: view('rush'),
        sats: view('sats'),
      });
      if (action === 'status' || action === 'check') return overview();
      if (!Object.hasOwn(ledgers, asset)) return { err: 'Rewards are paused for this currency.' };
      const { ledger } = ledgers[asset],
        { mint, decimals, places } = assets[asset];
      const balance = funds?.[asset] ?? 0n;
      if (action === 'challenge') {
        const text = ledger.challenge(w, payer, count, balance);
        return { text, amount: display(w.reward.amount, places) };
      }
      if (action === 'request') {
        ledger.request(w, payer, count, m.sig, balance);
        return overview();
      }
      const s = ledger.status(payer, count, false, balance);
      const account = s.source || accounts[s.pending];
      if (!s.pending || !address(account)) return { err: 'Your payout is awaiting review.' };
      if (dedicated && (Object.values(dedicated).includes(account) || (await canonicalAccounts(treasury)).includes(account)))
        return { err: 'A separate claim account is required.' };
      const row = { account, mint, units: s.amount };
      const read = vaultReader({ REWARD_VAULTS: JSON.stringify({ [payer]: row }) }, { reference: mint, treasury, decimals }, rpc);
      const checked = await read(w, payer);
      if (checked.depleted && s.source) {
        ledger.allocation(payer, s.pending, account, true);
        return { ...overview(), note: 'This allocation is empty. Check your wallet history for confirmation.' };
      }
      if (!checked.tx) return { err: checked.err || 'No funded approval found. Your request is saved.' };
      ledger.allocation(payer, s.pending, checked.source);
      refresh = 0;
      return { ...overview(), claim: { ...checked, asset, amount: display(s.amount, places) } };
    } catch {
      return { err: 'Reward request unavailable. Refresh to check the pool, limits and request status.' };
    } finally {
      w.rewardBusy = false;
    }
  };
}
