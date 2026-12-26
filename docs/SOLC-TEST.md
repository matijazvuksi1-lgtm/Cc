# Harbor Blocks · SOLC sandbox

Harbor Blocks is a modified version of Classic City. The simulation runs on the multiplayer server even if the chain is offline. No wallet is needed to test it.

1. Select **Connect wallet / SOLC test** on the welcome screen or **Together → Real chain** in the game.
2. Select **Start SOLC test**. The test wallet starts with 10 simulated units.
3. Select **Test creator fees +5**. This credits five simulated units to the test pool.
4. Buy the test workshop for two units, simulate a one-unit reward, then test withdrawal. The final test wallet holds nine units and the pool holds six.
5. Refresh to start over. No purchases, rewards, or balances are saved. The test workshop does not appear in the city.

The test never asks for a signature. The separate wallet link signs an identity message. Existing city seals are separate blockchain transactions that can cost fees. Skip them during tests.

## Railway

The defaults are in server/solc-demo.js. To change the reference after launch, open the service variables, set PROJECT_TOKEN_MINT to the new public Solana mint and deploy. TREASURY_ADDRESS is the public receiving address. Both are displayed under **Treasury and project settings**. Never enter private keys in either field.

Changing the reference does not redirect fees. The planned 100% allocation concerns available creator revenue only. No Pump.fun integration, bridge, fee collection, reward debt or actual transfers are enabled. The browser's play balance is never redeemable. Live payments need a verified native network, compatible wallet, authoritative purchase and reward records, funded reserves and separate payout approval.
