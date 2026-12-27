// One dedicated SPL account per recipient. Only approve amounts ALREADY earned.
// Never delegate future rewards. An approved delegate can spend the allowance outside the game.
import bs58 from 'bs58';
import { MAINNET, SPL } from './rush-assets.js';
const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const final = { commitment: 'finalized' };
function check(ok) {
  if (!ok) throw new Error('Vault check failed');
}
export function rewardRpc(env) {
  return async (method, params = []) => {
    const url = new URL(env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com');
    check(url.protocol === 'https:');
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(9000),
    });
    check(r.ok);
    const j = await r.json();
    check(j.id === 1 && !j.error);
    return j.result;
  };
}
export function vaultReader(env, config, rpc = rewardRpc(env)) {
  const { reference: mint, treasury } = config;
  return async function vault(w, payer) {
    if (!payer || !env.REWARD_VAULTS) return { paused: true };
    if (w.vaultReading || Date.now() < w.vaultNext) return { err: 'Please wait before refreshing.' };
    w.vaultReading = true;
    w.vaultNext = Date.now() + 3000;
    try {
      const row = JSON.parse(env.REWARD_VAULTS)[payer];
      if (!row || row.mint !== mint) return { paused: true };
      check(payer !== treasury && typeof row.account === 'string' && bs58.decode(row.account).length === 32);
      check((await rpc('getGenesisHash')) === MAINNET);
      const { PublicKey, Transaction, TransactionInstruction, SystemProgram } = await import('@solana/web3.js');
      const user = new PublicKey(payer),
        token = new PublicKey(mint),
        source = new PublicKey(row.account);
      const get = async (addr) => (await rpc('getAccountInfo', [addr, { ...final, encoding: 'jsonParsed' }])).value;
      const meta = await get(mint);
      check(PROGRAMS.includes(meta.owner) && meta.data.parsed.type === 'mint');
      const program = new PublicKey(meta.owner),
        info = meta.data.parsed.info,
        decimals = info.decimals;
      check(
        info.isInitialized &&
          (config.decimals === undefined || (meta.owner === SPL && decimals === config.decimals)) &&
          Number.isInteger(decimals) &&
          decimals >= 0 &&
          decimals <= 12 &&
          (info.extensions || []).every((ext) => ['tokenMetadata', 'metadataPointer'].includes(ext.extension)),
      );
      const ata = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
      const derive = (owner) =>
        PublicKey.findProgramAddressSync([owner.toBuffer(), program.toBuffer(), token.toBuffer()], ata)[0];
      const dest = derive(user);
      check(!source.equals(dest) && !source.equals(derive(new PublicKey(treasury))));
      const account = await get(row.account),
        a = account.data.parsed.info;
      check(
        account.owner === meta.owner &&
          account.data.parsed.type === 'account' &&
          a.mint === mint &&
          a.owner === treasury &&
          a.state === 'initialized',
      );
      if (!a.delegate || a.delegatedAmount?.amount === '0') return { empty: true, depleted: a.tokenAmount?.amount === '0' };
      check(a.delegate === payer && a.delegatedAmount.decimals === decimals);
      const amount = BigInt(a.delegatedAmount.amount);
      check(amount > 0n && amount === BigInt(a.tokenAmount.amount) && String(amount) === row.units);
      const target = await get(dest.toBase58());
      if (target)
        check(
          target.owner === meta.owner &&
            target.data.parsed.type === 'account' &&
            target.data.parsed.info.owner === payer &&
            target.data.parsed.info.mint === mint &&
            target.data.parsed.info.state === 'initialized',
        );
      const { value } = await rpc('getLatestBlockhash', [final]);
      const tx = new Transaction({ feePayer: user, recentBlockhash: value.blockhash });
      const key = (pubkey, isSigner = false, isWritable = false) => ({ pubkey, isSigner, isWritable });
      if (!target)
        tx.add(
          new TransactionInstruction({
            programId: ata,
            data: Buffer.from([1]),
            keys: [
              key(user, true, true),
              key(dest, false, true),
              key(user),
              key(token),
              key(SystemProgram.programId),
              key(program),
            ],
          }),
        );
      const data = Buffer.alloc(10);
      data[0] = 12;
      data.writeBigUInt64LE(amount, 1);
      data[9] = decimals;
      tx.add(
        new TransactionInstruction({
          programId: program,
          keys: [key(source, false, true), key(token), key(dest, false, true), key(user, true)],
          data,
        }),
      );
      const n = String(amount).padStart(decimals + 1, '0');
      return {
        payer,
        mint,
        source: row.account,
        recipient: dest.toBase58(),
        create: !target,
        amount: decimals ? n.slice(0, -decimals) + '.' + n.slice(-decimals) : n,
        tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64'),
      };
    } catch {
      return { err: 'Could not verify an approved payout. No transaction prepared.' };
    } finally {
      w.vaultReading = false;
    }
  };
}
