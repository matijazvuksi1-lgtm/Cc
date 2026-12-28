// Run inside the server container. Only public building and payout details
// are printed. This utility cannot approve an allocation or sign anything.
import fs from 'node:fs';
import path from 'node:path';
import { assets, display } from './rush-assets.js';
import { projectWallet } from './project-wallet.js';
import { rewardPlots } from './rules.js';
const env = process.env;
const dir = env.RAILWAY_VOLUME_MOUNT_PATH || env.DATA_DIR || path.join(import.meta.dirname, '..', 'data');
const read = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
const world = read(path.join(dir, 'world.json'));
const selected = process.argv[2];
const owner = await projectWallet(env);
const layouts = {};
for (const [id, address] of Object.entries(world.wallets || {})) {
  if (selected && address !== selected) continue;
  const { candidates } = rewardPlots(world.players[id]);
  if (candidates.length) layouts[address] = candidates;
}
console.log('Reported income buildings. Verify these independently before allowing any plots.');
console.log(JSON.stringify(layouts));
if (!owner || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) {
  console.log('No reward pool configured.');
} else {
  for (const { mint, places, label } of Object.values(assets)) {
    const ledger = read(path.join(dir, 'rewards', owner, mint + '.json'));
    console.log('Pending', label, 'requests for', mint);
    for (const r of Object.values(ledger.claims || {})) {
      if (r.status !== 'pending' || (selected && r.address !== selected)) continue;
      console.log(
        JSON.stringify({
          day: r.day,
          id: r.id,
          player: r.address,
          units: r.amount,
          display: display(r.amount, places) + ' ' + label,
          source: r.source || 'Check existing approvals before allocating',
        }),
      );
    }
  }
}
