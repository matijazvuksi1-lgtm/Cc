// Disposable fixtures only. No signing, RPC, persistence or game inventory access.
import bs58 from 'bs58';

function address(value) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value) || bs58.decode(value).length !== 32)
    throw new Error('Invalid public SOLC demo address');
  return value;
}
export function demoConfig(env) {
  return {
    treasury: address(env.TREASURY_ADDRESS ?? '4nFQGrfbRyTTo6gMvXF14A3qVuy9vMSAvxTrg3BwZr6c'),
    reference: address(env.PROJECT_TOKEN_MINT ?? 'C5pNdLTiWANL4BXxHa43Pwf9msD6CoAcVtKfDA2pSoLC'),
  };
}
// One simulation per authenticated socket. Every amount is a whole test unit.
export function simulateSOLC(socket, action) {
  const d = socket.demo ??= { wallet: 10, pool: 0, reward: 0, paid: 0, bought: false, earned: false, fees: 0 };
  const error = err => ({ ...d, err });
  switch (action) {
    case 'view': return { ...d };
    case 'fees':
      if (d.fees) return error('Test fees already credited.');
      d.fees = 5;
      d.pool += d.fees;
      break;
    case 'buy':
      if (d.bought) return error('Test workshop already purchased.');
      d.wallet -= 2;
      d.pool += 2;
      d.bought = true;
      break;
    case 'earn':
      if (!d.bought || d.earned || d.pool < 1) return error('No test reward available.');
      d.pool--;
      d.reward++;
      d.earned = true;
      break;
    case 'withdraw':
      if (!d.reward) return error('No pending test reward.');
      d.paid += d.reward;
      d.wallet += d.reward;
      d.reward = 0;
      break;
    default: return error('Unknown simulation action.');
  }
  return { ...d };
}
