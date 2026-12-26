// Server-only. No keys, signing or broadcasting. Only issue from a trusted catalog
// after wallet authentication. Do not serve the data directory as static files.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import bs58 from 'bs58';

const genesis = 'DnysGa3U88dFuyTKMS9JzoP1sWRpJATw5GvcBYunrGPd';
const system = '11111111111111111111111111111111';
const memo = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
function requireMatch(ok) {
  if (!ok) throw new Error('Unverified SOLC receipt or order');
}
function valid(key, len = 32) {
  return typeof key === 'string' && key.length <= 88 && bs58.decode(key).length === len;
}
export function receipts(data, rpc) {
  const dir = path.join(data, 'native-solc');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  function file(id, suffix) {
    requireMatch(typeof id === 'string' && /^[a-f0-9]{48}$/.test(id));
    return path.join(dir, id + suffix);
  }
  function saveOnce(dest, obj) {
    const tmp = dest + '.' + randomBytes(16).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600, flag: 'wx', flush: true });
    try {
      fs.linkSync(tmp, dest);
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      return false;
    } finally {
      fs.unlinkSync(tmp);
    }
    return true;
  }
  const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
  async function network() {
    requireMatch(await rpc('getGenesisHash') === genesis);
  }
  return {
    async issue({ payer, treasury, sku, units }) {
      requireMatch(valid(payer) && valid(treasury) && payer !== treasury && typeof sku === 'string' && sku.length);
      requireMatch(Number.isSafeInteger(units) && units > 0); // billionths of native SOLC
      await network();
      const id = randomBytes(24).toString('hex');
      const order = { id, payer, treasury, sku, units, reference: 'harbor-' + id };
      requireMatch(saveOnce(file(id, '.order'), order));
      return order;
    },
    async verify(id, linkedWallet, signature) {
      const o = read(file(id, '.order'));
      requireMatch(linkedWallet === o.payer && valid(signature, 64));
      const dest = file(id, '.paid');
      if (fs.existsSync(dest)) return { fresh: false, receipt: read(dest) };
      await network();
      const tx = await rpc('getTransaction', [signature, { commitment: 'finalized', encoding: 'jsonParsed' }]);
      requireMatch(tx?.meta?.err === null && tx.transaction?.signatures?.[0] === signature);
      const { accountKeys: keys, instructions: ix } = tx.transaction.message;
      requireMatch(keys[0].pubkey === o.payer && keys[0].signer && tx.transaction.signatures.length === 1);
      const i = keys.findIndex(k => k.pubkey === o.treasury && k.writable);
      requireMatch(i > 0 && ix.length === 2 && !tx.meta.innerInstructions?.length);
      const transfer = ix[0].parsed;
      requireMatch(ix[0].programId === system && transfer?.type === 'transfer');
      requireMatch(transfer.info.source === o.payer && transfer.info.destination === o.treasury &&
        transfer.info.lamports === o.units && ix[1].programId === memo && ix[1].parsed === o.reference);
      const before = tx.meta.preBalances[i], after = tx.meta.postBalances[i];
      requireMatch(Number.isSafeInteger(before) && Number.isSafeInteger(after) && after - before === o.units);
      // One unique memo per order, one transfer per transaction. The paid file
      // itself is the durable entitlement. Never increment a separate balance.
      const fresh = saveOnce(dest, { ...o, signature, slot: tx.slot });
      return { fresh, receipt: read(dest) };
    },
  };
}
