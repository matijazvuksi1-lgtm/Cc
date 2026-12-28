// One public project identity. Never accept keypair files, arrays or secret
// exports, and never fall back to a test recipient when the operator rotates.
import { assets, SPL } from './rush-assets.js';

export const PROJECT_WALLET = 'FRVVRtUgpfwW8DL1mDetmixHBcEL5hPUskjvM4eUmLVt';
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SAT_PROGRAM = 'satRushGBRY2vgapeTAkoxz26vL2cYqyPi6CnBj7Tco';
export async function projectWallet(env) {
  const key = env.HARBOR_PUBLIC_WALLET ?? PROJECT_WALLET;
  if (typeof key !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(key)) return null;
  if ([assets.rush.mint, assets.sats.mint, USDC, SAT_PROGRAM, SPL, '11111111111111111111111111111111'].includes(key)) return null;
  try {
    const { PublicKey } = await import('@solana/web3.js');
    const address = new PublicKey(key);
    return address.toBase58() === key && PublicKey.isOnCurve(address) ? key : null;
  } catch {
    return null;
  }
}
