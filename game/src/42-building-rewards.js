// Display only. Browser income is never sent as evidence for a treasury withdrawal.
function rewardPreview() {
  const box = el('div', { class: 'cd' }, el('b', {}, 'Building rewards · Preview'));
  const clock = G.rewardPreview;
  const now = Date.now();
  const elapsed = clock ? Math.min(3600, Math.max(0, (now - clock.start) / 1000)) : 0;
  const earned = clock ? clock.saved + elapsed * clock.perSecond : 0;
  const buildings = G.b.filter((b) => Number.isFinite(b.rate) && b.rate > 0);
  const perSecond = buildings.reduce((a, b) => a + b.rate, 0);
  box.append(
    para('Estimate based on the gross income of your buildings at check-in. No tokens can be withdrawn from this preview.'),
    kv([
      ['Earning buildings', String(buildings.length)],
      ['Current income', (perSecond * 60).toFixed(2) + ' city SOLC/min'],
      ['Saved estimate', earned.toFixed(3) + ' city SOLC'],
      ['Time left', !clock ? 'Check in to start' : elapsed >= 3600 ? 'Paused' : Math.ceil((3600 - elapsed) / 60) + ' min'],
    ]),
    para('After one hour the total freezes. Check in again to keep earning.'),
    btn(
      clock ? 'Check in again' : 'Check in for 1 hour',
      () => {
        G.rewardPreview = {
          saved: clock ? clock.saved + Math.min(3600, Math.max(0, (Date.now() - clock.start) / 1000)) * clock.perSecond : 0,
          start: Date.now(),
          perSecond,
        };
        save();
        drawReal();
      },
      !perSecond,
      'go',
    ),
    btn('Refresh estimate', () => drawReal()),
  );
  if (!perSecond) box.append(para('Build income-producing buildings and wait for residents to spend.'));
  return box;
}
let vaultState = {},
  vaultBusy = false;
function claimPanel(wa) {
  const box = el('div', { class: 'cd' }, el('b', {}, 'Approved rewards · Solana'));
  if (vaultState.payer !== wa) vaultState = { payer: wa };
  if (!wa) {
    box.append(para('Link a wallet below to check for an approved payout.'));
    return box;
  }
  const v = vaultState;
  async function run(sign) {
    if (vaultBusy || myWallet() !== wa || v !== vaultState) return;
    vaultBusy = true;
    drawReal();
    try {
      const r = sign ? await window.__wallet.claimReward(wa, v.tx) : await window.__ask('reward-vault');
      if (myWallet() === wa) vaultState = { ...r, payer: wa };
    } catch {
      vaultState = { payer: wa, err: 'Check your wallet history before retrying.' };
    } finally {
      vaultBusy = false;
      drawReal();
    }
  }
  if (v.paused || v.empty) box.append(para('No approved payout available for this wallet.'));
  if (v.err || v.note) box.append(para(v.err || v.note));
  if (v.tx)
    box.append(
      para('Claim ' + v.amount + ' tokens from the separate rewards account.'),
      para('Token mint'),
      el('code', { class: 'root' }, v.mint),
      para('From vault'),
      el('code', { class: 'root' }, v.source),
      para('To your token account'),
      el('code', { class: 'root' }, v.recipient),
      para(
        'You pay the SOL network fee.' +
          (v.create ? ' Your wallet will also fund a new token account.' : '') +
          ' Reject any transaction that sends your tokens or approves another account.',
      ),
      btn('Review and sign claim', () => run(true), vaultBusy, 'go'),
    );
  box.append(btn(vaultBusy ? 'Waiting…' : 'Check approved rewards', () => run(false), vaultBusy));
  return box;
}
