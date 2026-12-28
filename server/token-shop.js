// The wallet handles payment outside the game. This service only reads Solana.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bs58 from 'bs58';

import { assets, MAINNET, SPL, units, display } from './rush-assets.js';
const programs = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
const final = { commitment: 'finalized' };
function check(ok) {
  if (!ok) throw new Error('Shop verification failed');
}
function once(file, value) {
  const tmp = file + '.' + crypto.randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600, flush: true });
  try {
    fs.linkSync(tmp, file);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  } finally {
    fs.unlinkSync(tmp);
  }
}
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
export function tokenShop(
  data,
  { reference: mint, treasury },
  env,
  rpc = async (method, params = []) => {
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
    check(j.id === 1 && !j.error && 'result' in j);
    return j.result;
  },
) {
  const dir = path.join(data, 'workshop');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const rush = mint === assets.rush.mint;
  const price = rush ? (env.RUSH_BADGE_PRICE ?? '0.01') : (env.WORKSHOP_PRICE ?? '2');
  const enabled =
    units(price, rush ? assets.rush.decimals : 9) > 0n &&
    !!treasury && mint !== treasury &&
    (!(env.RAILWAY_ENVIRONMENT || env.RENDER) || fs.statSync(dir).dev !== fs.statSync('/').dev);
  return async (w, payer, m) => {
    const base = { mint, enabled, symbol: rush ? 'RUSH' : undefined, price: enabled ? price : '', payer };
    if (!payer) return base;
    check(bs58.decode(payer).length === 32);
    const folder = path.join(dir, crypto.createHash('sha256').update(payer).digest('hex'));
    const file = path.join(folder, 'badge');
    const paid = read(file + '.paid');
    if (paid) return { ...base, paid: paid.sig };
    if (m.action === 'info') {
      const orders = fs.existsSync(folder)
        ? fs
            .readdirSync(folder)
            .filter((n) => n.endsWith('.order'))
            .map((n) => n.split('.')[1])
        : [];
      return { ...base, orders };
    }
    if (w.shopBusy || Date.now() < w.shopNext) return { ...base, err: 'Try again in a moment.' };
    w.shopBusy = true;
    w.shopNext = Date.now() + 1200;
    try {
      check((await rpc('getGenesisHash')) === MAINNET);
      if (m.action === 'verify') {
        const sig = m.signature;
        check(typeof sig === 'string' && sig.length <= 88 && bs58.decode(sig).length === 64);
        // Claim the persisted order even after the store changes currency.
        check(typeof m.order === 'string' && /^[a-f0-9]{64}$/.test(m.order));
        const order = read(file + '.' + m.order + '.order');
        check(order && order.payer === payer);
        const tx = await rpc('getTransaction', [sig, { ...final, encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
        const msg = tx?.transaction?.message;
        check(
          tx?.meta?.err === null &&
            tx.slot > order.slot &&
            tx.transaction.signatures[0] === sig &&
            msg.accountKeys[0].pubkey === payer &&
            msg.accountKeys[0].signer,
        );
        const moves = msg.instructions.filter((i) => i.programId === order.program);
        check(
          moves.length === 1 &&
            !tx.meta.innerInstructions?.some((g) =>
              g.instructions.some(
                (i) =>
                  programs.includes(i.programId) &&
                  !['initializeAccount3', 'initializeImmutableOwner', 'getAccountDataSize'].includes(i.parsed?.type),
              ),
            ),
        );
        const ix = moves[0].parsed,
          info = ix.info;
        check(
          info.authority === payer &&
            ((ix.type === 'transferChecked' &&
              info.mint === order.mint &&
              info.tokenAmount.decimals === order.decimals &&
              info.tokenAmount.amount === order.amount) ||
              (ix.type === 'transfer' && info.amount === order.amount)),
        );
        function delta(addr, owner, allowNew) {
          const index = msg.accountKeys.findIndex((k) => k.pubkey === addr);
          const take = (list) => list.find((t) => t.accountIndex === index);
          const before = take(tx.meta.preTokenBalances),
            after = take(tx.meta.postTokenBalances);
          const valid = (b) => b?.mint === order.mint && b.owner === owner && b.programId === order.program;
          check(index >= 0 && valid(after) && (valid(before) || (allowNew && !before)));
          return BigInt(after.uiTokenAmount.amount) - BigInt(before?.uiTokenAmount.amount || '0');
        }
        check(
          delta(info.source, payer, false) === -BigInt(order.amount) &&
            delta(info.destination, order.treasury, true) === BigInt(order.amount),
        );
        once(file + '.paid', { ...order, sig, slot: tx.slot });
        return { ...base, paid: read(file + '.paid').sig };
      }
      check(m.action === 'balance' || m.action === 'order');
      const acc = (await rpc('getAccountInfo', [mint, { ...final, encoding: 'jsonParsed' }])).value;
      const parsed = acc.data.parsed,
        details = parsed.info,
        decimals = details.decimals;
      check(
        programs.includes(acc.owner) &&
          (!rush || (acc.owner === SPL && decimals === assets.rush.decimals)) &&
          parsed.type === 'mint' &&
          details.isInitialized &&
          Number.isInteger(decimals) &&
          decimals >= 0 &&
          decimals <= 12,
      );
      const extensions = details.extensions || [];
      const symbol = extensions.find((e) => e.extension === 'tokenMetadata')?.state?.symbol;
      const accounts = (await rpc('getTokenAccountsByOwner', [payer, { mint }, { ...final, encoding: 'jsonParsed' }])).value;
      const amounts = accounts.map(({ account }) => {
        const i = account.data.parsed.info;
        check(i.owner === payer && i.mint === mint && account.owner === acc.owner);
        return i.state === 'initialized' ? BigInt(i.tokenAmount.amount) : 0n;
      });
      const result = {
        ...base,
        balance: display(
          amounts.reduce((a, b) => a + b, 0n),
          decimals,
        ),
        symbol: rush ? 'RUSH' : /^[a-zA-Z0-9]{1,12}$/.test(symbol || '') ? symbol : 'tokens',
      };
      if (m.action === 'balance') return result;
      check(
        enabled &&
          m.mint === mint &&
          m.price === price &&
          payer !== treasury &&
          extensions.every((e) => ['metadataPointer', 'tokenMetadata'].includes(e.extension)),
      );
      const amount = units(price, decimals);
      check(amount > 0n);
      const order = crypto
        .createHash('sha256')
        .update(JSON.stringify([mint, price, treasury]))
        .digest('hex');
      const name = file + '.' + order + '.order';
      if (!read(name)) {
        if (!amounts.some((a) => a >= amount)) return { ...result, err: 'Insufficient available tokens in one account.' };
        const slot = await rpc('getSlot', [{ commitment: 'processed' }]);
        check(Number.isSafeInteger(slot) && slot > 0);
        fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
        once(name, { payer, mint, treasury, amount: String(amount), slot, decimals, program: acc.owner });
      }
      return read(file + '.paid') ? { ...base, paid: read(file + '.paid').sig } : { ...result, order, treasury };
    } catch {
      return {
        ...base,
        err:
          m.action === 'verify'
            ? 'Payment unconfirmed. Keep the signature and retry. Do not send twice.'
            : 'Cannot verify this token on Solana right now. Do not pay.',
      };
    } finally {
      w.shopBusy = false;
    }
  };
}
