// Display finalized public protocol data. Players never sign a mining entry.
// Results from the global board do not enter the personal rewards ledger.
let satSnapshot = null,
  satReading = false,
  satUpdateAfter = 0,
  satTimer;
function satVisible() {
  return !$('soc').hidden && tab === 'sat' && !!myWallet();
}
async function refreshSatRush() {
  if (satReading || !satVisible()) return;
  satReading = true;
  try {
    const response = await fetch('/sat-rush', { cache: 'no-store', signal: window.AbortSignal?.timeout?.(30000) });
    if (!response.ok) throw new Error('Unavailable');
    satSnapshot = await response.json();
  } catch {
    satSnapshot = { ok: false };
  } finally {
    satReading = false;
    satUpdateAfter = Date.now() + 30000;
    if (satVisible()) {
      // Only replace the public card, never reset a claim under review.
      $('satProject')?.replaceWith(satProject());
      scheduleSatRush();
    }
  }
}
function scheduleSatRush() {
  clearTimeout(satTimer);
  if (!satReading && satVisible()) {
    satTimer = setTimeout(refreshSatRush, Math.max(0, satUpdateAfter - Date.now()));
  }
}
function satProject() {
  const box = el('section', { class: 'cd', id: 'satProject', 'aria-label': 'Project mining' });
  const a = satSnapshot;
  const explorer = (key, label) =>
    el(
      'a',
      {
        class: 'lnk',
        href: 'https://explorer.solana.com/address/' + encodeURIComponent(key),
        target: '_blank',
        rel: 'noopener noreferrer',
      },
      label + ' ↗',
    );
  const top = el(
    'div',
    { class: 'satHead' },
    el('b', {}, 'Sat Rush'),
    el('span', { class: a?.ok ? 'satLive' : '' }, !a ? 'Checking Solana…' : a.ok ? 'Solana · Finalized' : 'Data unavailable'),
  );
  box.append(top, el('p', {}, 'Rush Harbor plans to use 100% of its creator fees for Sat Rush rounds. You never pay to mine.'));
  if (a?.ok) {
    box.append(
      el(
        'div',
        { class: 'satRound' },
        el('span', {}, 'Round #' + a.id + (a.open ? ' · Open' : ' · Closed')),
        el('span', {}, n1(a.miners) + ' miners'),
      ),
      el('progress', { max: 100, value: a.progress, 'aria-label': 'Round progress at the last update' }),
    );
    if (a.settled)
      box.append(
        el(
          'div',
          { class: 'satTotal' },
          el('strong', {}, a.settled.minted + ' RUSH'),
          el('span', {}, 'minted across all of Sat Rush in round #' + a.settled.id),
          explorer(a.settled.address, 'View round'),
        ),
      );
    else box.append(el('em', {}, 'Waiting for the previous round to settle.'));
  } else if (a) box.append(el('em', {}, 'Could not verify the round. We’ll retry automatically. Your city is safe.'));
  if (a) {
    const status = !a.ok
      ? 'Round status unavailable'
      : !a.feeWallet
        ? 'Awaiting project wallet'
        : !a.project
          ? 'No miner profile yet'
          : a.project.entered
            ? 'Entered round #' + a.id
            : a.project.lastRound
              ? 'Last mined round #' + a.project.lastRound
              : 'Waiting for a round';
    box.append(el('div', { class: 'satStatus' }, el('span', {}, 'Rush Harbor'), el('strong', {}, status)));
    if (a.ok && a.feeWallet)
      box.append(
        el(
          'div',
          { class: 'satStatus' },
          el('span', {}, 'Project auto-mining'),
          el('strong', {}, !a.automation ? 'Not set up' : a.automation.funded ? 'Deposit available' : 'Needs funding'),
        ),
      );
    if (a.project?.pendingRush) box.append(el('em', {}, 'The project has unclaimed RUSH shares on Sat Rush.'));
    if (a.feeWallet)
      box.append(el('div', { class: 'satWallet' }, explorer(a.feeWallet, 'Creator fee wallet'), el('code', {}, a.feeWallet)));
    if (a.ok) box.append(el('small', {}, 'Slot ' + n1(a.slot) + ' · Refreshes every 30 seconds'));
  }
  box.append(
    el(
      'em',
      {},
      'Your buildings earn from the funded pool. A round total is for all miners. It never credits your balance directly.',
    ),
  );
  return box;
}

function satTab(B) {
  const wa = myWallet();
  if (!wa) return B.replaceChildren(para('Connect your wallet to open building rewards.'));
  B.replaceChildren(el('div', { class: 'satLayout' }, satProject(), buildingRewards(wa)));
  scheduleSatRush();
}
