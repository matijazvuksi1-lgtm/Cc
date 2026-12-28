import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { demoConfig } from '../solc-demo.js';
import { PROJECT_WALLET } from '../project-wallet.js';
import { tokenShop } from '../token-shop.js';

import { assets, SPL } from '../rush-assets.js';

for (const rush of [true, false])
  test((rush ? 'RUSH' : 'SCS') + ' order, exact finalized receipt, replay, restart and mint rotation', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const config = demoConfig(rush ? { PROJECT_TOKEN_MINT: assets.rush.mint } : {}),
      { reference: mint, treasury } = config;
    const payer = '11111111111111111111111111111111',
      signature = '1'.repeat(64);
    const programId = rush ? SPL : 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
    const price = rush ? '0.01' : '2',
      decimals = rush ? 9 : 6,
      baseUnits = rush ? '10000000' : '2000000';
    let chain = 'wrong',
      tx;
    const rpc = async (method, params) => {
      if (method === 'getGenesisHash') return chain;
      if (method === 'getSlot') return 42;
      if (method === 'getAccountInfo')
        return { value: { owner: programId, data: { parsed: { type: 'mint', info: { decimals, isInitialized: true } } } } };
      if (method === 'getTokenAccountsByOwner')
        return {
          value: [
            {
              account: {
                owner: programId,
                data: { parsed: { info: { mint, owner: payer, state: 'initialized', tokenAmount: { amount: baseUnits } } } },
              },
            },
          ],
        };
      assert.equal(method, 'getTransaction');
      assert.equal(params[1].commitment, 'finalized');
      return tx;
    };
    const shop = tokenShop(dir, config, { WORKSHOP_PRICE: '2' }, rpc);
    const buy = { action: 'order', mint, price };
    const initial = await shop({}, payer, { action: 'info' });
    assert.equal(initial.price, price);
    if (rush) {
      const paused = tokenShop(dir, { reference: mint, treasury: null }, {}, rpc);
      assert.equal((await paused({}, payer, { action: 'info' })).enabled, false);
      assert.equal(initial.symbol, 'RUSH');
      for (const invalid of ['0', '0.0000000001', '0.01e0', '-0.01', '00.1', '1.']) {
        const bad = tokenShop(dir, config, { RUSH_BADGE_PRICE: invalid }, rpc);
        assert.equal((await bad({}, payer, { action: 'info' })).enabled, false);
      }
    }
    assert.ok((await shop({}, payer, buy)).err);
    chain = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
    assert.ok((await shop({}, payer, { ...buy, price: '1' })).err);
    assert.ok((await tokenShop(dir, config, { WORKSHOP_PRICE: '0', RUSH_BADGE_PRICE: '0' }, rpc)({}, payer, buy)).err);
    const { order, balance } = await shop({}, payer, buy);
    assert.ok(order);
    assert.equal(balance, price);
    const verify = { action: 'verify', order, signature };
    const claim = () => shop({}, payer, verify);
    assert.ok((await claim()).err);
    const bal = (accountIndex, owner, amount) => ({ accountIndex, owner, mint, programId, uiTokenAmount: { amount } });
    const fixture = {
      slot: 43,
      meta: {
        err: null,
        preTokenBalances: [bal(1, payer, baseUnits)],
        postTokenBalances: [bal(1, payer, '0'), bal(2, treasury, baseUnits)],
      },
      transaction: {
        signatures: [signature],
        message: {
          accountKeys: [{ pubkey: payer, signer: true }, { pubkey: 'src' }, { pubkey: 'dst' }],
          instructions: [
            {
              programId,
              parsed: {
                type: 'transferChecked',
                info: {
                  mint,
                  source: 'src',
                  destination: 'dst',
                  authority: payer,
                  tokenAmount: { amount: baseUnits, decimals },
                },
              },
            },
          ],
        },
      },
    };
    for (const change of [
      (x) => (x.slot = 42),
      (x) => (x.meta.err = 'failed'),
      (x) => (x.meta.postTokenBalances[1].owner = payer),
      (x) => (x.meta.postTokenBalances[1].mint = treasury),
      (x) => (x.meta.postTokenBalances[1].uiTokenAmount.amount = '1'),
      (x) => (x.transaction.message.accountKeys[0].signer = false),
      (x) => (x.transaction.message.instructions[0].parsed.info.tokenAmount.amount = '1'),
    ]) {
      tx = JSON.parse(JSON.stringify(fixture));
      change(tx);
      assert.ok((await claim()).err);
    }
    tx = fixture;
    const next = tokenShop(dir, { treasury: PROJECT_WALLET, reference: rush ? chain : assets.rush.mint }, {}, rpc);
    assert.deepEqual((await next({}, payer, { action: 'info' })).orders, [order]);
    assert.equal((await next({}, payer, verify)).paid, signature);
    assert.equal((await shop({}, payer, buy)).paid, signature);
    assert.equal((await shop({}, treasury, { action: 'info' })).paid, undefined);
  });
