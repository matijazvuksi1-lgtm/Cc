// A wallet purchase is separate from the local city simulation.
let shopView = {},
  shopWait = false,
  shopSig = '';
async function shopRequest(action, order) {
  if (shopWait) return;
  const payer = myWallet();
  shopWait = true;
  drawReal();
  try {
    const data = await window.__ask('token-shop', {
      action,
      order,
      signature: shopSig,
      mint: shopView.mint,
      price: shopView.price,
    });
    if (payer !== myWallet()) return;
    if (data.err) shopView = { ...shopView, ...data, order: undefined, payer, err: data.err };
    else {
      shopView = { ...data, payer, orders: data.orders || (data.order ? [data.order] : shopView.orders) };
      if (data.paid) shopSig = '';
    }
  } catch {
    shopView = { ...shopView, err: 'Connection lost. Keep your receipt and retry.' };
  } finally {
    shopWait = false;
    drawReal();
  }
}
function tokenPanel(wa) {
  if (shopView.payer !== wa) {
    shopView = { payer: wa };
    shopSig = '';
    if (wa) Promise.resolve().then(() => myWallet() === wa && shopRequest('info'));
  }
  const d = shopView;
  const box = el(
    'div',
    { class: 'cd' },
    el('b', {}, 'RUSH shop · Solana mainnet'),
    el('em', {}, 'Pay with real RUSH. City SOLC is play money.'),
  );
  const button = (label, action) => btn(label, () => shopRequest(action), shopWait, 'go');
  if (d.err) box.append(para(d.err));
  if (shopWait) box.append(para('Checking…'));
  if (!d.mint) {
    if (!shopWait) box.append(button('View game currency', 'info'));
    return box;
  }
  box.append(para('Game currency · ' + d.symbol), el('code', { class: 'root' }, d.mint));
  if (!wa) {
    box.append(para('Link a wallet below to check your tokens.'));
    return box;
  }
  if (d.paid) {
    box.append(
      el('b', {}, '★ Workshop badge · Owned'),
      para('Permanent cosmetic badge for this wallet.'),
      el('code', { class: 'root' }, d.paid),
    );
    return box;
  }
  if (d.balance !== undefined) box.append(para('Available · ' + d.balance + ' ' + d.symbol));
  if (!d.order) box.append(button('Check RUSH balance', 'balance'));
  if (!d.enabled) box.append(para('New purchases are paused.'));
  else if (!d.order) box.append(button('Review workshop badge · ' + d.price + ' RUSH', 'order'));
  else
    box.append(
      el('b', {}, 'Workshop badge · ' + d.price + ' ' + d.symbol),
      para('One permanent cosmetic badge here per wallet. No building or earning benefits.'),
      para(
        'Use your linked wallet on Solana. Send exactly ' +
          d.price +
          ' ' +
          d.symbol +
          ' once to the address below. Use a standard token transfer. SOL fees and account creation costs may apply.',
      ),
      el('code', { class: 'root' }, d.treasury),
      para('Check the mint and recipient before sending. Transfers are irreversible. Already sent? Only verify below.'),
    );
  const orders = d.orders || [];
  if (orders.length) {
    const input = el('input', {
      placeholder: 'Transaction signature',
      value: shopSig,
      maxLength: 88,
      oninput: (e) => {
        shopSig = e.target.value.trim();
      },
    });
    box.append(
      para('Paste your public transaction signature after payment. Never enter private keys.'),
      input,
      btn(
        'Verify payment',
        async () => {
          for (const id of orders) {
            await shopRequest('verify', id);
            if (shopView.paid || myWallet() !== wa) break;
            if (orders.length > 1) await new Promise((resolve) => setTimeout(resolve, 1300));
          }
        },
        shopWait,
      ),
    );
  }
  return box;
}
