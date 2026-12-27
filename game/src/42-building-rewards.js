// Display server snapshots only. Local income, saves and device time cannot authorize a claim.
let rewardView = {},
  rewardBusy = false;
async function rewardAction(wa, action, asset) {
  if (rewardBusy || myWallet() !== wa || rewardView.payer !== wa) return;
  const before = rewardView;
  rewardBusy = true;
  drawReal();
  const ask = (op, more = {}) => window.__ask('building-rewards', { action: op, asset, ...more });
  try {
    let reply;
    if (action === 'submit') {
      if (!before.claim || before.claim.payer !== wa) return;
      reply = await window.__wallet.claimReward(wa, before.claim.tx);
    } else if (action === 'sign') {
      if (!before.offer || before.offer.asset !== asset) return;
      const signed = await window.__wallet.requestReward(wa, before.offer.text);
      if (myWallet() !== wa) return;
      reply = signed.err ? signed : await ask('request', { sig: signed.sig });
    } else {
      reply = await ask(action);
    }
    if (myWallet() !== wa || before !== rewardView) return;
    if (reply.rush && reply.sats) rewardView = { ...reply, payer: wa, read: Date.now() };
    else
      rewardView = {
        ...before,
        claim: null,
        err: reply.err,
        note: reply.note,
        offer: reply.text ? { asset, text: reply.text, amount: reply.amount } : null,
      };
  } catch {
    if (before === rewardView)
      rewardView = { ...before, claim: null, offer: null, err: 'Connection lost. Check your wallet before retrying.' };
  } finally {
    rewardBusy = false;
    drawReal();
  }
}

function buildingRewards(wa) {
  const box = el('div', { class: 'cd', id: 'buildingRewards' }, el('b', {}, 'Building rewards'));
  if (rewardView.payer !== wa) {
    rewardView = { payer: wa };
    Promise.resolve().then(() => rewardAction(wa, 'status'));
  }
  const v = rewardView;
  const button = (text, action, asset, disabled = false, style = 'go') =>
    btn(text, () => rewardAction(wa, action, asset), rewardBusy || disabled, style);
  if (v.rush) {
    const pair = el('div', { class: 'harborFunds' });
    const open = [v.rush, v.sats].some((a) => a.state === 'Open');
    const paused = [v.rush, v.sats].every((a) => a.state === 'Paused');
    for (const k of ['rush', 'sats']) {
      const a = v[k];
      const card = el(
        'div',
        { class: 'fund ' + k },
        el('span', {}, k === 'rush' ? 'RUSH' : 'Bitcoin · cbBTC'),
        el('strong', {}, a.earned + ' ' + a.label),
        el('small', {}, a.state),
      );
      if (a.rate) card.append(el('em', {}, a.rate + ' ' + a.label + ' per building per hour'));
      if (a.ms) {
        const remaining = Math.max(0, a.ms - (Date.now() - v.read));
        card.append(
          el('em', {}, remaining ? Math.ceil(remaining / 60000) + ' min left · ' + a.active + ' buildings' : 'Hour complete'),
        );
      }
      if (a.pending) {
        card.append(el('em', {}, a.amount + ' ' + a.label + (a.approved ? ' · Approval on file' : ' · Awaiting review')));
        if (a.approved) card.append(button('Check claim', 'prepare', k));
      } else if (a.available) card.append(button('Request ' + a.label, 'challenge', k));
      pair.append(card);
    }
    box.append(el('em', {}, 'On Solana · Bitcoin rewards use cbBTC and are shown in sats.'), pair);
    if (paused) box.append(para('Rewards are paused. Check-ins start when the pool is funded and rates are set.'));
    else box.append(para('Refresh for the latest balance. Each payout needs a review and your wallet signature.'));
    box.append(
      kv([
        ['Income buildings', String(v.candidates)],
        ['Verified for rewards', String(v.count)],
      ]),
      el('em', {}, 'Check in to earn for up to one hour, even while away. Your total then stays put until you check in again.'),
    );
    if (!paused && !v.count)
      box.append(
        para(
          v.candidates
            ? 'Your buildings need verification before they can earn.'
            : 'Build a house, farm or shop and finish construction.',
        ),
      );
    if (v.offer) {
      const { asset, amount, text } = v.offer;
      box.append(
        para('Request ' + amount + ' ' + v[asset].label + ' for review. This free signature does not transfer funds.'),
        el('code', { class: 'root' }, text),
        button('Sign request', 'sign', asset),
      );
    }
    if (v.claim) {
      const c = v.claim;
      box.append(
        para('Claim ' + c.amount + ' ' + v[c.asset].label + ' on Solana mainnet.'),
        el('em', {}, 'Token mint'),
        el('code', { class: 'root' }, c.mint),
        el('em', {}, 'From reward account'),
        el('code', { class: 'root' }, c.source),
        el('em', {}, 'To your token account'),
        el('code', { class: 'root' }, c.recipient),
        para(
          'You pay the SOL network fee.' +
            (c.create ? ' A new token account also costs SOL.' : '') +
            ' Reject any request to send your tokens or grant access to your wallet.',
        ),
        button('Review and sign claim', 'submit', c.asset),
      );
    }
    box.append(button('Check in for 1 hour', 'check', undefined, !v.count || !open));
  }
  if (v.err || v.note) box.append(el('p', { role: 'status' }, v.err || v.note));
  box.append(button(rewardBusy ? 'Checking rewards…' : 'Refresh rewards', 'status', undefined, false, ''));
  return box;
}
