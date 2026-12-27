// Inputs are server timestamps, verified building counts and integer token base units.
// Viewing, changing a building count and requesting a payout never extend the window.
export const HOUR = 3600000;
export function rewardClock(previous, now, buildings, rate, checkIn = false) {
  if (![now, buildings, rate].every((n) => Number.isSafeInteger(n) && n >= 0)) throw new Error('Bad clock input');
  const prior = previous ?? { at: now, ends: now, count: 0, rate: 0, earned: '0', carry: 0 };
  const at = Math.max(now, prior.at);
  const elapsed = Math.max(0, Math.min(prior.ends, at) - prior.at);
  const numerator = BigInt(elapsed) * BigInt(prior.count) * BigInt(prior.rate) + BigInt(prior.carry);
  const earned = BigInt(prior.earned) + numerator / BigInt(HOUR);
  const ends = checkIn && buildings > 0 ? at + HOUR : prior.ends;
  return { at, ends, count: buildings, rate, earned: String(earned), carry: Number(numerator % BigInt(HOUR)) };
}
