// Fixed Solana mainnet currencies. One cbBTC base unit is displayed as one sat.
export const assets = Object.freeze({
  rush: { mint: 'SATqS9DYpLQsM2z51P4QCoqJRHa5wboV4qjJerJRUSH', decimals: 9, places: 9, label: 'RUSH', prefix: 'RUSH' },
  sats: { mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', decimals: 8, places: 0, label: 'sats', prefix: 'SATS' },
});
export const SPL = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const MAINNET = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';

export function units(input, places) {
  if (typeof input !== 'string' || !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,9})?$/.test(input)) return 0n;
  const [whole, fraction = ''] = input.split('.');
  if (fraction.length > places) return 0n;
  const value = BigInt(whole + fraction.padEnd(places, '0'));
  return value <= 18446744073709551615n ? value : 0n;
}

export function display(value, places) {
  const s = String(value).padStart(places + 1, '0');
  return places ? (s.slice(0, -places) + '.' + s.slice(-places)).replace(/0+$/, '').replace(/\.$/, '') : s;
}
