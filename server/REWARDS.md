# Rush Harbor · Shop and building rewards

## What works today

**The workshop badge costs 0.01 RUSH.** Sign in with a Solana wallet. Open **Your city → Wallet & shop**. Review the price, mint and recipient before paying. Send the exact amount once from your linked wallet, then paste the public transaction signature and select **Verify payment**. If the receipt has not finalized, wait and verify again. Never pay twice. A badge is cosmetic. It cannot increase earnings.

**Building rewards start paused.** No player needs to pay to start building. Keep building and saving normally. After funding, registered players can check in for up to one hour. The server counts verified plots at check-in, even if the player goes offline. The total stops increasing when the hour ends. Checking in early saves the elapsed time and starts a fresh hour. Refreshing or signing back in never starts a new hour.

Rush Harbor is independent of Sat Rush. It distributes existing tokens from a separate reserve. Buildings cannot mint RUSH or mine Bitcoin. City SOLC and old preview totals have no redemption value. Players receive cbBTC on Solana in their wallet. The game shows the equivalent in sats.

| Currency | Solana mainnet mint | Display |
| --- | --- | --- |
| [RUSH](https://www.solflare.com/prices/sat-rush/SATqS9DYpLQsM2z51P4QCoqJRHa5wboV4qjJerJRUSH/) | `SATqS9DYpLQsM2z51P4QCoqJRHa5wboV4qjJerJRUSH` | 0.01 RUSH = 10,000,000 base units |
| [Coinbase Wrapped BTC](https://www.coinbase.com/cbbtc) | `cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij` | 1 sat = 0.00000001 cbBTC |

## Follow the project

Sign in and open **Your city → Sat Rush**. The first card shows the latest finalized Solana data. The amount minted in the previous round covers all of Sat Rush. Check the Rush Harbor row to see whether the project entered. A deposit available for auto-mining only means that there is enough in the public automation account for one round. The project can still lose its entry.

**Building rewards** lists your own verified plots and hourly rate when enabled. Build a home, farm or shop, finish construction, then open **My income buildings**. A plot marked **Needs review** cannot earn yet. The project pays the mining costs. Players never send USDC, choose tiles or sign mining entries.

## Project wallet and creator fees

The project uses `FRVVRtUgpfwW8DL1mDetmixHBcEL5hPUskjvM4eUmLVt` for three jobs.

- Monitor its public [Sat Rush](https://satrush.io/) miner, current entry and automation account.
- Receive new workshop badge payments.
- Own separate RUSH and cbBTC reserves for building rewards.

The plan is to use 100% of creator fees received by the project to fund Sat Rush rounds. Confirm the recipient on Pump.fun separately. Check the actual fees received in the project wallet. Mining uses real USDC, charges fees and can lose money. Only the owner can authorize spending or set up automation through Sat Rush. The game has no signing authority and cannot collect, swap or spend creator fees. See [Sat Rush tokenomics](https://satrush.io/tokenomics/) before committing any funds.

After any winnings have been claimed, the owner must transfer the amount set aside for players into the appropriate reserve. Round totals, shop balances and unclaimed shares never start a paid hour. The game never credits players for an unverified win. No earnings are guaranteed.

The read-only `/sat-rush` endpoint checks the Solana mainnet genesis, [program](https://explorer.solana.com/address/satRushGBRY2vgapeTAkoxz26vL2cYqyPi6CnBj7Tco), account layouts and token mints. It reads a single finalized slot using the [Sat Rush client v1.0.2](https://docs.rs/satrush-client/1.0.2/satrush_client/) layouts. If the check fails, the page displays **Data unavailable** and retries. The project wallet can sign in to see a read-only pool summary. It cannot earn from itself.

## Owner setup on Railway

Leave the reward settings blank until you are ready. **Keep recovery phrases and private keys out of Railway, GitHub, the game and chat.** All reward settings use public data. Use one game server with a persistent volume and backups. Never run two writers against the same ledger.

1. For each currency you plan to fund, use trusted Solana wallet tooling to create a dedicated SPL token account owned by the project wallet for the exact mint above. Use a separate account from the normal associated token account that receives sales. Confirm its address, mint and owner before sending funds. Leave the reserve undelegated. Never send native Bitcoin to a Solana address.
2. Open **Railway → game service → Variables**. Add the public token account address for each reserve below. If needed, set `SOLANA_RPC_URL` to an HTTPS Solana mainnet endpoint. This is separate from the Solana Classic connection.
3. Choose a rate and daily limit for each asset. The game has no default rates. Missing, invalid or zero settings pause that asset. Use plain decimal text without commas. Deploy the variable changes.
4. Review the buildings below. Only approved plots can start a paid window. Check **Your city → Building rewards** for the pool status.

| Variable | What to enter |
| --- | --- |
| `RUSH_POOL_ACCOUNT` | Dedicated RUSH token account address, different from the project wallet address |
| `SATS_POOL_ACCOUNT` | Dedicated cbBTC token account address, different from the RUSH account |
| `RUSH_PER_BUILDING_HOUR` | RUSH earned per eligible building per hour, up to 9 decimal places |
| `RUSH_DAILY_LIMIT` | Maximum RUSH reserved for new requests per UTC day across all players |
| `SATS_PER_BUILDING_HOUR` | Whole sats earned per eligible building per hour |
| `SATS_DAILY_LIMIT` | Maximum whole sats reserved for new requests per UTC day across all players |

To estimate a budget, multiply the verified building count by the hourly rate and the number of active hours. For example, 10 verified buildings at 1 sat per hour for 4 hours would earn 40 sats. This example does not set a rate.

The server checks finalized reserve balances at check-in and when accepting requests. Unallocated requests reduce the available reserve. A request can cover only part of the accrued amount. The rest stays on the account. The daily limit controls **new reservations**. It cannot make an earlier on-chain approval expire or limit the total claimed on a later day. Stored totals are subject to review and available funding.

## Review buildings

Run this read-only command in the game server container. Add a public wallet address at the end to see one player.

```sh
node server/reward-review.js
```

The first JSON object lists reported income plots. The browser supplies the layout, so check the player's history and each plot before approving it. Never approve the whole list automatically. Set `RUSH_VERIFIED_BUILDINGS` to a JSON object containing only reviewed plots. Each entry holds the building type and the two grid coordinates. Replace the placeholder.

```json
{"PLAYER_PUBLIC_ADDRESS":[["house",1,2],["farm",3,4]]}
```

Homes, farms, cafés, shops, arenas, galleries, schools, clinics, documentation buildings, active launchpads and faucets can qualify. One plot counts once regardless of upgrades. A newly built plot needs review and a new check-in. Replacing the list affects future check-ins. Each active window uses its original count and rate until the next check-in or expiry.

## Review and claim a payout

1. The player selects **Refresh rewards**, then **Request RUSH** or **Request sats** and **Sign request**. This free message reserves a reviewed amount against that day's budget. Signing a message does not send tokens.
2. Run the review command again. Check the pending request ID, public recipient, mint and exact base units. Check for any existing approval or payment for the same ID before proceeding. Never issue a second allocation for the same request.
3. Use your own trusted SPL tooling to fund a **fresh separate token account** owned by the pool wallet with exactly that request's amount. Approve only the player's public wallet as delegate for exactly that balance. [Solana delegation](https://solana.com/developers/docs/tokens/basics/approve-delegate) gives the player immediate authority to transfer or burn the allowance outside the game too. Never approve the main pool account, future earnings or an unlimited amount. Never refill a claim account.
4. Add the public allocation to `RUSH_REWARD_VAULTS` in Railway. Keep other pending entries. Replace both placeholders and deploy.

```json
{"REQUEST_ID":"FRESH_DEDICATED_TOKEN_ACCOUNT_ADDRESS"}
```

5. The player opens **Building rewards → Check claim**. The server checks the network, owner, mint, allowance, balance and destination. The player reviews the exact transfer and chooses **Review and sign claim** in their own wallet. A small SOL network fee and possibly a token account creation cost apply. Reject any unexpected transfer or approval.
6. Confirm finality in the wallet or a Solana explorer. Select **Check claim** again after confirmation so the game can close the empty allocation. An empty account alone does not prove that the player was paid. If a delegated account was emptied outside the game before the first check, reconcile the transfer manually. Never send again based on a missing receipt.

## Shop settings and past receipts

Leave `HARBOR_PUBLIC_WALLET` unset to use the project address above. Setting it overrides all three roles together. An empty or invalid value disables new orders and rewards. The legacy `TREASURY_ADDRESS` only applies to the demo. The game ignores the old `RUSH_POOL_OWNER` setting. Before rotating wallets, reconcile outstanding claims and back up the ledger. Each owner has a separate ledger. Changing the address cannot transfer funds or revoke existing approvals.

New orders cost 0.01 RUSH by default. Set `RUSH_BADGE_PRICE=0` to pause them. Existing orders can still be verified against their original recipient, currency and amount.
