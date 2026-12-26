import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { receipts } from '../solc-receipts.mjs';
test('native SOLC receipts fail closed and persist across retries', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'receipt-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const payer = '4nFQGrfbRyTTo6gMvXF14A3qVuy9vMSAvxTrg3BwZr6c';
  const treasury = 'DnysGa3U88dFuyTKMS9JzoP1sWRpJATw5GvcBYunrGPd';
  const sig = '1'.repeat(64);
  let chain = 'wrong', tx;
  const rpc = async (method, params) => {
    if (method === 'getGenesisHash') return chain;
    assert.equal(method, 'getTransaction');
    assert.equal(params[1].commitment, 'finalized');
    return tx;
  };
  const r = receipts(dir, rpc);
  const issue = () => r.issue({ payer, treasury, units: 7, sku: 'fixture' });
  await assert.rejects(issue());
  chain = treasury;
  const o = await issue();
  const verify = () => r.verify(o.id, payer, sig);
  await assert.rejects(verify());
  const template = { slot: 1, meta: { err: null, preBalances: [20, 0], postBalances: [12, 7] },
    transaction: { signatures: [sig], message: {
      accountKeys: [{ pubkey: payer, signer: true }, { pubkey: treasury, writable: true }],
      instructions: [{ programId: '11111111111111111111111111111111',
        parsed: { type: 'transfer', info: { source: payer, destination: treasury, lamports: 7 } } },
      { programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', parsed: o.reference }] } } };
  for (const change of [
    x => x.meta.err = 'failed', x => x.meta.postBalances[1]++,
    x => x.transaction.message.instructions[0].parsed.info.lamports++,
    x => x.transaction.message.instructions[0].parsed.info.destination = payer,
    x => x.transaction.message.instructions[0].parsed.info.source = treasury,
    x => x.transaction.message.instructions[1].parsed = 'other',
  ]) {
    tx = structuredClone(template);
    change(tx);
    await assert.rejects(verify());
  }
  tx = template;
  await assert.rejects(r.verify(o.id, treasury, sig));
  await assert.rejects(r.verify((await issue()).id, payer, sig));
  const results = await Promise.all([verify(), verify()]);
  assert.equal(results.filter(x => x.fresh).length, 1);
  assert.equal((await receipts(dir, rpc).verify(o.id, payer, sig)).fresh, false);
});
