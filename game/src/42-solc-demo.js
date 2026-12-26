// The demo has no access to the wallet adapter or the city's play money.
let demoResult = null, demoPending = false;
async function demoRequest(action) {
  if (demoPending) return;
  demoPending = true;
  drawReal();
  try {
    demoResult = await window.__ask('solc-demo', { action });
  } catch {
    demoResult = { err: 'Server unavailable.' };
  } finally {
    demoPending = false;
    drawReal();
  }
}
function demoPanel() {
  const d = demoResult;
  const panel = el('div', { class: 'cd' },
    el('b', {}, 'SOLC sandbox'),
    el('em', {}, 'Test only · No real funds, signatures or city items. Reconnecting resets this session.'));
  if (!d?.config) {
    if (d?.err) panel.append(para(d.err));
    panel.append(btn(demoPending ? 'Opening…' : 'Start SOLC test', () => demoRequest('view'), demoPending, 'go'));
    return panel;
  }
  panel.append(
    kv([['Test wallet', d.wallet + ' SOLC'], ['Available test pool', d.pool + ' SOLC'],
      ['Claimable', d.reward + ' SOLC'], ['Withdrawn in test', d.paid + ' SOLC']]),
    el('div', { class: 'two' },
      ...[
        ['fees', 'Test creator fees +5', d.fees],
        ['buy', d.bought ? 'Workshop purchased' : 'Buy test workshop · 2', d.bought],
        ['earn', 'Simulate reward · 1', !d.bought || d.earned],
        ['withdraw', 'Test withdrawal · 1', !d.reward],
      ].map(([action, label, lock]) => btn(label, () => demoRequest(action), demoPending || !!lock))),
    el('p', { role: 'status' }, d.err || (d.paid ? 'Test withdrawal complete. No funds moved.' : 'All amounts are simulated.')),
    el('details', {}, el('summary', {}, 'Treasury and project settings'),
      para('Treasury address'), el('code', { class: 'root' }, d.config.treasury),
      para('Project token on Solana · reference only'), el('code', { class: 'root' }, d.config.reference),
      para('Planned allocation: 100% of available creator fees after conversion to native SOLC. No fees are collected here.')));
  return panel;
}
