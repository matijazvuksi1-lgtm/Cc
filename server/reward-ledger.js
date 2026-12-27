// One game server and one persistent volume. No spending keys.
// Only the server can supply an eligible count and base-unit rates.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { rewardClock } from './reward-clock.js';
import { signedBy } from './wallet.js';
import bs58 from 'bs58';

function ensure(ok) {
  if (!ok) throw new Error('Invalid reward request');
}
export function rewardLedger(folder, { mint, treasury, rate, daily }, now = Date.now) {
  for (const key of [mint, treasury]) ensure(bs58.decode(key).length === 32);
  for (const n of [rate, daily]) ensure(Number.isSafeInteger(n) && n > 0);
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = path.join(folder, mint + '.json');
  const read = () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { accounts: {}, daily: {}, claims: {} });
  const save = (db) => {
    const temp = file + '.' + crypto.randomUUID();
    fs.writeFileSync(temp, JSON.stringify(db), { mode: 0o600, flag: 'wx', flush: true });
    fs.renameSync(temp, file);
  };
  // Each window uses the snapshot taken at its explicit check-in. A refresh
  // cannot increase a count, restart a clock or change the rate retroactively.
  function account(db, address, count, checkIn = false) {
    ensure(typeof address === 'string' && bs58.decode(address).length === 32 && address !== treasury);
    const prior = db.accounts[address] ?? {};
    const clock = rewardClock(
      prior.clock,
      now(),
      checkIn ? count : (prior.clock?.count ?? 0),
      checkIn ? rate : (prior.clock?.rate ?? 0),
      checkIn,
    );
    return (db.accounts[address] = { ...prior, clock });
  }
  const today = () => new Date(now()).toISOString().slice(0, 10);
  function maximum(db, funds) {
    const budget = BigInt(daily) - BigInt(db.daily[today()] || 0);
    // Unassigned requests are still liabilities against the main reserve.
    let available = BigInt(funds);
    for (const q of Object.values(db.claims)) {
      if (q.status === 'pending' && !q.source) available -= BigInt(q.amount);
    }
    const n = available < budget ? available : budget;
    return n > 0n ? n : 0n;
  }
  function status(address, count, checkIn = false, funds = daily) {
    const db = read(),
      a = account(db, address, count, checkIn);
    if (checkIn) {
      ensure(count > 0 && maximum(db, funds) > 0n);
      save(db);
    }
    const q = db.claims[a.pending];
    return {
      earned: a.clock.earned,
      remainingMs: Math.max(0, a.clock.ends - a.clock.at),
      count: a.clock.count,
      rate: a.clock.rate,
      pending: a.pending || null,
      amount: q?.amount,
      source: q?.source,
      maximum: String(maximum(db, funds)),
    };
  }
  function challenge(session, address, count, funds = daily) {
    const db = read(),
      a = account(db, address, count),
      limit = maximum(db, funds);
    ensure(!a.pending && BigInt(a.clock.earned) > 0n && limit > 0n);
    const amount = BigInt(a.clock.earned) > limit ? String(limit) : a.clock.earned;
    const id = crypto.randomUUID(),
      expires = now() + 120000;
    const text = [
      'Rush Harbor reward request',
      'Solana mainnet',
      'Mint ' + mint,
      'Treasury ' + treasury,
      'Recipient ' + address,
      'Token base units ' + amount,
      'Claim ' + id,
      'Valid until ' + new Date(expires).toISOString(),
      'Signature requests review only. No funds move.',
    ].join('\n');
    session.reward = { id, text, expires, address, amount, mint, treasury };
    return text;
  }
  function request(session, address, count, sig, funds = daily) {
    const q = session.reward;
    delete session.reward;
    ensure(
      q &&
        q.address === address &&
        q.mint === mint &&
        q.treasury === treasury &&
        now() < q.expires &&
        typeof sig === 'string' &&
        /^[a-f0-9]{128}$/.test(sig) &&
        signedBy(address, Buffer.from(q.text), Buffer.from(sig, 'hex')),
    );
    const db = read(),
      a = account(db, address, count),
      day = today();
    const amount = BigInt(q.amount),
      total = BigInt(db.daily[day] || 0) + amount;
    ensure(
      !a.pending &&
        !db.claims[q.id] &&
        amount <= BigInt(a.clock.earned) &&
        amount <= maximum(db, funds) &&
        total <= BigInt(daily),
    );
    db.daily[day] = String(total);
    a.clock.earned = String(BigInt(a.clock.earned) - amount);
    a.pending = q.id;
    db.claims[q.id] = { ...q, sig, day, status: 'pending' };
    save(db);
    return q.id;
  }
  // Only the server can bind a checked split account. Never release a
  // reservation just because the player closed their wallet or an RPC failed.
  function allocation(address, id, source, depleted = false) {
    const db = read(),
      a = db.accounts[address],
      q = db.claims[id];
    ensure(
      a?.pending === id &&
        q?.address === address &&
        q.mint === mint &&
        q.treasury === treasury &&
        q.status === 'pending' &&
        typeof source === 'string' &&
        bs58.decode(source).length === 32,
    );
    if (!q.source) {
      ensure(!depleted && !Object.values(db.claims).some((other) => other.source === source));
      q.source = source;
      save(db);
    } else {
      ensure(q.source === source);
      if (depleted) {
        q.status = 'depleted';
        delete a.pending;
        save(db);
      }
    }
  }
  return { status, challenge, request, allocation };
}
