import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { rewardPlots, checkPlayer, checkBlocks, checkSave, freeHarbor, harborRegistry, link } from '../rules.js';
import { race, TRACK, week } from '../race.js';
import { memoOf, merkleRoot, merklePath, climb } from '../proof.js';
const GEN = '0'.repeat(64);
// a real little history: every entry really follows from the one before
function hist(n, w = i => 'step ' + i) {
  const L = [{ h: GEN }];
  for (let i = 1; i <= n; i++) {
    const e = { d: 200, w: w(i) };
    e.h = link(L.at(-1).h, e);
    L.push(e);
  }
  return L;
}
function p(len = 3, o = {}, w) {
  const L = hist(len, w),
    hs = L.slice(1)
      .slice(-40)
      .map(e => e.h),
    l = L.slice(1).slice(-6);
  return {
    n: 'Ann',
    k: 1,
    b: [['house', 1, 2, 1]],
    len,
    hs,
    head: hs.at(-1),
    hold: 10,
    give: {},
    gift: {},
    mk: {},
    pn: len * 201,
    tail: { f: L[L.length - 1 - l.length].h, l },
    ...o,
  };
}
const all = { a: { ...p(), born: 1, at: Date.now() - 60000 } };
test('a normal step is accepted', () => assert.equal(checkPlayer('a', p(5, { hold: 60 }), all), ''));
test('history cannot be rewritten', () => {
  const d = p(5);
  d.hs[1] = 'f'.repeat(64);
  assert.equal(checkPlayer('a', d, all), 'history was rewritten');
  assert.equal(
    checkPlayer(
      'a',
      p(5, {}, i => 'other ' + i),
      all,
    ),
    'history was rewritten',
  );
});
test('history cannot shrink', () => assert.equal(checkPlayer('a', p(2), all), 'history got shorter'));
test('invented hashes are refused', () => {
  const d = p(5);
  d.head = d.hs[4] = d.tail.l[4].h = 'a'.repeat(64);
  assert.equal(checkPlayer('a', d, all), 'the hashes are wrong');
  const q = p(5);
  q.tail.l[4] = { ...q.tail.l[4], d: 100 };
  assert.equal(checkPlayer('a', q, all), 'the hashes are wrong');
});
test('nobody hashes faster than time', () =>
  assert.equal(checkPlayer('a', p(5, { pn: 5e6 }), all), 'that many hashes do not fit in that time'));
test('a block has one owner', () => assert.equal(checkPlayer('b', p(), all), 'block taken'));
test('one fixed harbor per wallet, including unpublished cities and later seas', () => {
  const world = {
    players: { a: { k: 7 }, legacy: { k: 4 } },
    saves: { a: { s: '{"k":1}' }, b: { s: '{"k":5}' }, c: { s: '{"k":7}' } },
    wallets: { a: 'A', b: 'B', c: 'C', d: 'D' },
    harbors: { d: 1 },
  };
  world.harbors = harborRegistry(world);
  assert.deepEqual(world.harbors, { a: 7, b: 5, c: 2, d: 1 });
  assert.equal(freeHarbor(world, 'legacy'), 4);
  assert.equal(freeHarbor(world, 'b'), 5);
  assert.equal(freeHarbor(world, 'new'), 3);
  assert.equal(checkPlayer('a', p(4, { k: 6 }), all), 'wrong harbor');
  assert.equal(checkPlayer('new', p(1, { k: 5 }), all, Date.now(), 3), 'wrong harbor');
  assert.equal(checkSave({ s: JSON.stringify({ v: 7, k: 2, res: {}, b: [] }) }, 3), 'wrong harbor');
  assert.equal(checkSave({ s: JSON.stringify({ v: 7, k: 3, at: 2, res: {}, b: [] }) }, 3), '');
  const many = { players: {}, saves: {}, wallets: {} };
  for (let i = 0; i < 1000; i++) many.wallets['city' + i] = 'wallet' + i;
  many.harbors = harborRegistry(many);
  assert.equal(new Set(Object.values(many.harbors)).size, 1000);
  assert.equal(freeHarbor(many, 'next'), 1001);
  assert.deepEqual(harborRegistry(many), many.harbors);
});
test('no sudden riches', () => {
  assert.equal(checkPlayer('a', p(4, { hold: 90000 }), all), 'balance grew too fast');
  assert.notEqual(checkPlayer('b', p(3, { k: 2, hold: 90000 }), all), '');
});
test('gifts cannot be taken back', () => {
  const w = { a: { ...all.a, gift: { x: { wood: 10 } } } };
  assert.equal(checkPlayer('a', p(3, { gift: {} }), w), 'gifts cannot be taken back');
});
test('nonsense is refused', () => {
  for (const d of [
    null,
    [],
    'x',
    p(3, { n: 5 }),
    p(3, { k: -1 }),
    p(3, { hs: ['zz'] }),
    p(3, { give: { wood: -5 } }),
    p(3, { give: { wood: NaN } }),
    p(3, { mk: { wood: [1e9, 0, 0] } }),
    p(3, { b: [['house', 1, 2, 99]] }),
    p(3, { tail: null }),
  ])
    assert.notEqual(checkPlayer('c', d, {}), '');
});
test('a coin is launched once and stays', () => {
  const c = { n: 'SNAIL', t: 1, s: 100 },
    w = { a: { ...all.a, tk: c } };
  assert.equal(checkPlayer('a', p(4, { tk: c, tt: { a: [10, -5e6] } }), w), '');
  assert.equal(checkPlayer('a', p(4, { tk: { ...c, n: 'OTHER' } }), w), 'a coin cannot be changed');
  assert.equal(checkPlayer('b', p(3, { k: 2, tk: c }), w), 'this coin name is taken');
  assert.equal(checkPlayer('b', p(3, { k: 2, tk: { ...c, n: 'NEW', s: 1e9 } }), w), 'bad coin');
  assert.equal(checkPlayer('b', p(3, { k: 2, tt: { a: [NaN, 0] } }), w), 'bad trades');
});
test('only real blocks can be quoted', () => {
  const d = p(3, {}, i => (i === 3 ? 'block 50 ' + 'A'.repeat(44) : 'step ' + i));
  assert.equal(
    checkBlocks(d, (s, h) => s === 50 && h === 'A'.repeat(44)),
    '',
  );
  assert.equal(
    checkBlocks(d, () => false),
    'that is not a Solana Classic block',
  );
  assert.equal(
    checkBlocks(d, () => null),
    '',
  );
});
test('one changed city changes the fingerprint', () => {
  assert.notEqual(merkleRoot(['1:3:a', '2:4:b']), merkleRoot(['1:3:a', '2:4:c']));
  assert.match(memoOf(['1:3:a']), /^classiccity:v1:1:[0-9a-f]{64}$/);
});

test('a receipt leads from one line to the root, for every size of list', () => {
  for (let n = 1; n < 20; n++) {
    const l = Array.from({ length: n }, (_, i) => 'line ' + i),
      r = merkleRoot(l);
    l.forEach((x, i) => {
      assert.equal(climb(x, merklePath(l, i)), r);
      assert.notEqual(climb(x + '!', merklePath(l, i)), r);
    });
  }
});
test('names, votes, stake and pools have limits', () => {
  const w = { a: { ...all.a, dn: 'ale', fv: { wood: 5 } } },
    b = o => checkPlayer('b', p(3, { k: 2, ...o }), w);
  assert.equal(
    b({ dn: 'bea', sk: 5, vo: { fee: 2 }, lp: { wood: [4, 4] }, ed: { t: 1, n: 'Sky', p: 20, im: '0'.repeat(64) }, co: { a: 1 } }),
    '',
  );
  assert.equal(b({ dn: 'ale' }), 'this name is taken');
  assert.equal(b({ dn: 'A b' }), 'bad name');
  assert.equal(b({ sk: 500 }), 'bad stake');
  assert.equal(b({ vo: { fee: 9 } }), 'bad vote');
  assert.equal(b({ lp: { wood: [9000, 1] } }), 'bad pool');
  assert.equal(b({ ed: { t: 1, n: 'x', p: 1e9, im: '0'.repeat(64) } }), 'bad art');
  assert.equal(checkPlayer('a', p(4, { fv: { wood: 1 } }), w), 'fees cannot be taken back');
});

/* A stand-in for the public RPC of Solana Classic, with the answers its documentation describes. */
let genesis = 'DnysGa3U88dFuyTKMS9JzoP1sWRpJATw5GvcBYunrGPd',
  slot = 1000,
  sent = null,
  memoProgram = false,
  busy = 0;
const fake = http.createServer((q, r) => {
  let b = '';
  q.on('data', c => (b += c)).on('end', () => {
    if (busy-- > 0) {
      r.writeHead(429, { 'retry-after': '1' });
      return r.end();
    }
    const { method, params } = JSON.parse(b),
      R = {
        getGenesisHash: () => genesis,
        getLatestBlockhash: () => ({
          context: { slot: ++slot },
          value: { blockhash: 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N', lastValidBlockHeight: 1 },
        }),
        getFeeForMessage: () => ({ value: 5000 }),
        getAccountInfo: () => ({ value: memoProgram ? { executable: true } : null }),
        sendTransaction: () => {
          sent = Buffer.from(params[0], 'base64');
          return 'ok';
        },
        getSignatureStatuses: () => ({ value: [{ err: null, confirmationStatus: 'finalized' }] }),
      }[method];
    r.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: R() }));
  });
});
await new Promise(y => fake.listen(0, '127.0.0.1', y));
process.env.RPC_URL = `http://127.0.0.1:${fake.address().port}`;
const chain = await import('../chain.js');
test.after(() => fake.close());
test('it follows the chain and waits when asked to', async () => {
  busy = 1;
  const got = [];
  const f = chain.follow(b => got.push(b), 50);
  await new Promise(r => setTimeout(r, 4500));
  f.stop();
  assert.ok(got.length > 1 && got[1].s > got[0].s);
  assert.equal(f.knows(got[0].s, got[0].h), true);
  assert.equal(f.knows(got[0].s, 'x'), false);
  assert.equal(f.knows(1, 'x'), null);
});
test('a wallet links with a message and signs exactly one empty transfer', async t => {
  let web3;
  try {
    web3 = await import('@solana/web3.js');
  } catch {
    return t.skip('@solana/web3.js is not installed');
  }
  const w = await import('../wallet.js'),
    { sign, createPrivateKey } = await import('node:crypto'),
    key = web3.Keypair.generate(),
    addr = key.publicKey.toBase58();
  const pk = createPrivateKey({
      key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(key.secretKey.slice(0, 32))]),
      format: 'der',
      type: 'pkcs8',
    }),
    text = Buffer.from(w.linkText('city', 'code'));
  assert.equal(w.signedBy(addr, text, sign(null, text, pk)), true);
  assert.equal(w.signedBy(addr, Buffer.from(w.linkText('city', 'other')), sign(null, text, pk)), false);
  assert.equal(w.signedBy('x', text, Buffer.alloc(64)), false);
  const j = await w.prepare(addr, p(4)),
    tx = web3.Transaction.from(Buffer.from(j.tx, 'base64')),
    i = tx.instructions;
  assert.equal(i.length, 1);
  assert.equal(i[0].data.readBigUInt64LE(4), 0n);
  assert.equal(i[0].keys[1].pubkey.toBase58(), w.sealAddr(p(4)));
  assert.notEqual(w.sealAddr(p(4)), w.sealAddr(p(5)));
  const good = Buffer.concat([Buffer.from([1]), sign(null, j.message, pk), j.message]);
  assert.ok(w.checkSigned(good.toString('base64'), j, addr).sig);
  const bad = Buffer.from(j.message);
  bad[bad.length - 1] = 9;
  assert.match(w.checkSigned(Buffer.concat([Buffer.from([1]), sign(null, bad, pk), bad]).toString('base64'), j, addr).err, /changed/);
  assert.match(w.checkSigned(good.toString('base64'), j, web3.Keypair.generate().publicKey.toBase58()).err, /not valid/);
});
test('it refuses another chain', async () => {
  genesis = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
  await assert.rejects(chain.rightChain(), /Wrong chain/);
  genesis = chain.GENESIS;
});
for (const m of [false, true])
  test('a proof carries the fingerprint, ' + (m ? 'as a memo' : 'without a memo program'), async t => {
    let web3;
    try {
      web3 = await import('@solana/web3.js');
    } catch {
      return t.skip('@solana/web3.js is not installed');
    }
    const fs = await import('node:fs'),
      os = await import('node:os'),
      path = await import('node:path'),
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-')),
      key = web3.Keypair.generate(),
      memo = memoOf(['1:3:a']);
    fs.writeFileSync(path.join(dir, 'k.json'), JSON.stringify([...key.secretKey]));
    chain.env.KEYPAIR_FILE = path.join(dir, 'k.json');
    memoProgram = m;
    let early = '';
    const r = await chain.publishProof(memo, s => {
      early = s;
    });
    assert.equal(r.state, 'finalized');
    assert.equal(early, r.sig);
    const tx = web3.Transaction.from(sent);
    assert.ok(tx.verifySignatures());
    const i = tx.instructions[0];
    if (m) assert.equal(i.data.toString(), memo);
    else {
      assert.equal(i.keys[1].pubkey.toBuffer().toString('hex'), memo.split(':').at(-1));
      assert.equal(i.data.readBigUInt64LE(4), 0n);
    }
    fs.rmSync(dir, { recursive: true });
  });

/* drives a lap at a given speed, and hands back what the server says at the finish */
function lap(speed, o = {}) {
  let t = 1_000_000,
    r = race(null, { s: 'go' }, { x: 0, z: 0 }, t).race;
  const at = i => ({ x: TRACK[i][0], z: TRACK[i][1] });
  t += o.wait ?? 3000;
  const t0 = t;
  let q = race(r, { s: 'off' }, at(0), t);
  for (let i = 1; i <= TRACK.length && !q.err; i++) {
    if (i === o.skip) continue;
    const j = i % TRACK.length;
    t += (Math.hypot(TRACK[j][0] - TRACK[i - 1][0], TRACK[j][1] - TRACK[i - 1][1]) / speed) * 1000;
    q = race(q.race, j ? { s: 'gate', i } : { s: 'end', ms: (t - t0) * (o.lie || 1) }, o.still ? at(0) : at(j), t);
  }
  return { ...q, took: t - t0 };
}
test('an honest lap counts', () => {
  const q = lap(22);
  assert.ok(Math.abs(q.ms - q.took) < 2, JSON.stringify(q));
});
test('a lap cannot be invented', () => {
  assert.match(lap(80).err, /faster than a kart/);
  assert.match(lap(22, { still: true }).err, /faster than a kart/);
  assert.match(lap(22, { skip: 4 }).err, /missed a gate/);
  assert.match(lap(22, { wait: 100 }).err, /too early/);
  assert.match(lap(22, { lie: 0.5 }).err, /too slow to time/);
  const q = lap(22, { lie: 0.93 });
  assert.ok(q.ms >= q.took - 251, 'at most a quarter of a second better than the clock of the server');
  assert.match(race({ s: 'on', t: 0, last: 0, n: 3 }, { s: 'end', ms: 20000 }, { x: -10, z: -34 }, 20000).err, /missed a gate/);
  assert.match(race(null, { s: 'end', ms: 20000 }, { x: -10, z: -34 }).err, /Start again/);
  assert.equal(week(604_800_000 * 3 + 5), 3);
});
test('the game and the server know the same course', () => {
  const m = /const TRACK = (\[\[.*\]\]);/.exec(fs.readFileSync(new URL('../../game/src/03-world.js', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(m[1]), TRACK);
});

test('private saves have a size bound and a readable city', () => {
  const snapshot = { v: 7, k: 3, res: {}, b: [{ id: 'house', i: 1, j: 2 }] };
  assert.equal(checkSave({ s: JSON.stringify(snapshot) }), '');
  for (const s of [
    '{',
    'null',
    '{}',
    JSON.stringify({ ...snapshot, b: [null] }),
    JSON.stringify({ ...snapshot, v: 10 }),
    JSON.stringify({ ...snapshot, padding: 'ü'.repeat(111000) }),
  ])
    assert.ok(checkSave({ s }));
});

test('reward plots require matching reviewed buildings and one completed income building per square', () => {
  const allowed = [['house',1,2], ['cafe',1,2], ['shop',2,1], ['launch',3,2], ['road',4,4], ['farm',5,5]];
  const city = { b: [...allowed.map(row => [...row, 2]), ['farm',22,-22,4], ['house',-23,1,1]], rate: 1e9 };
  city.b[5][3] = 0;
  assert.equal(rewardPlots(city).verified.length, 0);
  assert.deepEqual(rewardPlots(city, allowed).verified, [allowed[0],allowed[2]]);
  assert.equal(rewardPlots(city, allowed).candidates.length, 3);
  assert.equal(rewardPlots({...city, tk:{n:'TEST'}}, allowed).verified.length, 3);
  assert.equal(rewardPlots(null, allowed).verified.length, 0);
});
