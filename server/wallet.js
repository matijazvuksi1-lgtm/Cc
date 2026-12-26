// Real wallets on Solana Classic. The game never holds a key and never moves money.
// A player links a wallet with a signed message, and can seal the city with one transaction of 0 SOLC.
import crypto from 'node:crypto';
import bs58 from 'bs58';
import { rpc, rightChain, status, readRecipient, FINAL } from './chain.js';

export const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const spki = raw =>
  crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]), format: 'der', type: 'spki' });
export function signedBy(addr, bytes, sig) {
  try {
    const k = Buffer.from(bs58.decode(addr));
    return k.length === 32 && sig.length === 64 && crypto.verify(null, bytes, spki(k), sig);
  } catch {
    return false;
  }
}

export const linkText = (id, nonce) =>
  `Harbor Blocks\n\nLink this wallet to my city.\nThis is a message, not a transaction. It costs nothing and moves nothing.\n\nCity: ${id}\nCode: ${nonce}`;

/* The fingerprint of one city: block number, length and head of its history. 32 bytes, so it fits in an address. */
export const sealOf = p => crypto.createHash('sha256').update(`classiccity:city:v1:${p.k}:${p.len}:${p.head}`).digest();
export const sealAddr = p => bs58.encode(sealOf(p));

const cache = new Map();
export async function balance(addr) {
  const c = cache.get(addr);
  if (c && Date.now() - c.t < 10_000) return c.v;
  const v = (await rpc('getBalance', [addr, FINAL])).value;
  if (!Number.isSafeInteger(v)) throw new Error('No balance in the answer');
  if (cache.size > 5000) cache.clear();
  cache.set(addr, { v, t: Date.now() });
  return v;
}

/* Step 1: the server writes the transaction. Empty transfer: from the player, to the fingerprint, 0 SOLC. */
export async function prepare(addr, city) {
  await rightChain();
  const web3 = await import('@solana/web3.js'),
    from = new web3.PublicKey(addr),
    { value } = await rpc('getLatestBlockhash', [FINAL]);
  const tx = new web3.Transaction({ feePayer: from, recentBlockhash: value.blockhash }).add(
    web3.SystemProgram.transfer({ fromPubkey: from, toPubkey: new web3.PublicKey(sealOf(city)), lamports: 0 }),
  );
  const message = tx.serializeMessage(),
    fee = (await rpc('getFeeForMessage', [message.toString('base64'), FINAL]))?.value;
  if (!Number.isSafeInteger(fee) || fee > 1_000_000) throw new Error('The network fee looks wrong');
  return {
    message,
    tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64'),
    fee,
    to: sealAddr(city),
    city: { k: city.k, len: city.len, head: city.head },
    t: Date.now(),
  };
}
/* Step 2: exactly that transaction has to come back, signed by that wallet. Then it goes to the chain. */
export function checkSigned(raw, want, addr) {
  const b = Buffer.from(raw, 'base64');
  if (b.length !== 65 + want.message.length || b[0] !== 1 || !b.subarray(65).equals(want.message))
    return { err: 'the wallet changed the transaction, so it was not sent' };
  const sig = b.subarray(1, 65);
  return signedBy(addr, want.message, sig) ? { sig: bs58.encode(sig) } : { err: 'the signature is not valid' };
}
export async function submit(raw, sig, tries = 30) {
  try {
    await rpc('sendTransaction', [raw, { encoding: 'base64', preflightCommitment: 'finalized', maxRetries: 2 }], { tries: 1 });
  } catch (e) {
    if (e.refused) throw e;
  } // no clear answer: it may have arrived, so ask by signature
  return status(sig, tries);
}
/* Reads a seal back from the chain and compares it with the city. */
export async function readSeal(sig, city) {
  const r = await readRecipient(sig, sealAddr(city));
  return { ok: r.ok, slot: r.slot, signer: r.signer };
}
