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
  function account(db, address, count, checkIn = false) {
    ensure(typeof address === 'string' && bs58.decode(address).length === 32 && address !== treasury);
    const prior = db.accounts[address] ?? {};
    return (db.accounts[address] = { ...prior, clock: rewardClock(prior.clock, now(), count, rate, checkIn) });
  }
  function status(address, count, checkIn = false) {
    const db = read(),
      prior = db.accounts[address]?.clock,
      a = account(db, address, count, checkIn);
    if (checkIn || (prior && (prior.count !== count || prior.rate !== rate))) save(db);
    return { earned: a.clock.earned, remainingMs: Math.max(0, a.clock.ends - a.clock.at), pending: a.pending || null };
  }
  function challenge(session, address, count) {
    const db = read(),
      a = account(db, address, count);
    ensure(!a.pending && BigInt(a.clock.earned) > 0n);
    const id = crypto.randomUUID(),
      expires = now() + 120000;
    const text = [
      'Harbor Blocks reward request',
      'Solana mainnet',
      'Mint ' + mint,
      'Treasury ' + treasury,
      'Recipient ' + address,
      'Token base units ' + a.clock.earned,
      'Claim ' + id,
      'Valid until ' + new Date(expires).toISOString(),
      'Signature requests review only. No funds move.',
    ].join('\n');
    session.reward = { id, text, expires, address, amount: a.clock.earned, mint, treasury };
    return text;
  }
  function request(session, address, count, sig) {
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
      day = new Date(now()).toISOString().slice(0, 10);
    const amount = BigInt(q.amount),
      total = BigInt(db.daily[day] || 0) + amount;
    ensure(!a.pending && !db.claims[q.id] && amount <= BigInt(a.clock.earned) && total <= BigInt(daily));
    db.daily[day] = String(total);
    a.clock.earned = String(BigInt(a.clock.earned) - amount);
    a.pending = q.id;
    db.claims[q.id] = { ...q, sig, day, status: 'pending' };
    save(db);
    return q.id;
  }
  return { status, challenge, request };
}
