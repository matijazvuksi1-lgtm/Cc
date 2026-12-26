import test from 'node:test';
import assert from 'node:assert/strict';
import { demoConfig, simulateSOLC } from '../solc-demo.js';

test('public settings only, mint can change independently', () => {
  const { treasury, reference } = demoConfig({});
  assert.notEqual(treasury, reference);
  assert.deepEqual(demoConfig({ PROJECT_TOKEN_MINT: treasury, KEYPAIR_JSON: 'secret' }), { treasury, reference: treasury });
  assert.throws(() => demoConfig({ TREASURY_ADDRESS: 'invalid' }));
});
test('sandbox conserves test units, rejects repeats and isolates sessions', () => {
  const socket = {};
  const run = a => simulateSOLC(socket, a);
  assert.ok(run('withdraw').err);
  assert.ok(run('earn').err);
  assert.ok(run('credit').err);
  for (const action of ['fees','buy','earn','withdraw']) {
    const d = run(action);
    assert.ok(!d.err);
    assert.equal(d.wallet + d.pool + d.reward, 10 + d.fees);
    assert.ok(run(action).err);
    assert.deepEqual(run('view'), d);
  }
  assert.equal(run('view').wallet, 9);
  assert.equal(run('view').paid, 1);
  assert.equal(simulateSOLC({}, 'view').paid, 0);
});
