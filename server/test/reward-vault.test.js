import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, Transaction } from '@solana/web3.js';
import { vaultReader } from '../reward-vault.js';
import { demoConfig } from '../solc-demo.js';
test('only an exact pre-approved allocation to the linked player can be claimed', async () => {
  const config = demoConfig({}),
    mint = config.reference,
    treasury = config.treasury;
  const addr = () => Keypair.generate().publicKey.toBase58();
  const account = addr(),
    payer = addr(),
    owner = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
  const amount = '1230000';
  const vault = {
    owner: treasury,
    delegate: payer,
    state: 'initialized',
    mint,
    tokenAmount: { amount },
    delegatedAmount: { amount, decimals: 6 },
  };
  const rpc = async (method, [key] = []) => {
    if (method === 'getGenesisHash') return '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
    if (method === 'getLatestBlockhash') return { value: { blockhash: addr() } };
    return {
      value:
        key === mint
          ? { owner, data: { parsed: { type: 'mint', info: { decimals: 6, isInitialized: true } } } }
          : key === account
            ? { owner, data: { parsed: { type: 'account', info: vault } } }
            : null,
    };
  };
  const lookup = vaultReader({ REWARD_VAULTS: JSON.stringify({ [payer]: { account, mint, units: amount } }) }, config, rpc);
  assert.ok((await lookup({}, addr())).paused);
  const result = await lookup({}, payer);
  assert.equal(result.amount, '1.230000');
  const tx = Transaction.from(Buffer.from(result.tx, 'base64'));
  assert.equal(tx.feePayer.toBase58(), payer);
  assert.equal(tx.instructions.length, 2);
  const transfer = tx.instructions[1];
  assert.equal(transfer.programId.toBase58(), owner);
  assert.equal(transfer.data[0], 12);
  assert.equal(transfer.data.readBigUInt64LE(1), 1230000n);
  assert.deepEqual(
    transfer.keys.map((k) => k.pubkey.toBase58()),
    [account, mint, result.recipient, payer],
  );
  vault.delegatedAmount.amount = '9999999';
  assert.ok((await lookup({}, payer)).err);
  vault.delegatedAmount.amount = amount;
  vault.delegate = addr();
  assert.ok((await lookup({}, payer)).err);
  delete vault.delegate;
  assert.ok((await lookup({}, payer)).empty);
});
