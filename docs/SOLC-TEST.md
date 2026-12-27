# Rush Harbor · Currency guide

Open **Your city → Wallet & shop** to see the RUSH mint and the workshop badge. **Your city → Building rewards** shows RUSH and cbBTC in sats. Payouts start paused. See the [funding and claim guide](../server/REWARDS.md) before enabling rewards.

The city has its own fixed supply of play SOLC. The online shop uses real RUSH on Solana. You can play offline without a wallet, purchases or payouts.

The older test workshop is now a server test fixture. It has no player-facing menu. To exercise the simulation without any real funds, run the following command from the repository root.

```sh
node --test server/test/solc-demo.test.js
```

The test reference in `PROJECT_TOKEN_MINT` only affects the old fixture. Changing it cannot launch a coin, collect creator fees, change the live shop or change payout currencies.
