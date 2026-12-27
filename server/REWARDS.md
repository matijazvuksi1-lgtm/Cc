# Building rewards

The game shows a local one-hour projection. Check in while buildings have income. The estimate uses the same gross per-second rates as the building cards, held constant for at most 3,600 seconds. Early check-in settles elapsed time first. Offline time beyond one hour is discarded. Estimated amounts are play money and cannot be redeemed.

## Payouts

The server reads pre-approved Solana allocations. There is no automatic conversion from a browser save to a payout. The separate reward-clock and reward-ledger modules are tested prototypes for trusted server data. They are not wired to the live payout path and their request limit is not an on-chain daily cap.

A treasury operator must independently verify earned amounts. For each allocation use a fresh, separate SPL token account owned by TREASURY_ADDRESS, funded only with the approved amount of PROJECT_TOKEN_MINT. Never use your main token account. In your own wallet approve the recipient as delegate for exactly the funded balance. A delegate can transfer or burn the full allowance immediately, even outside the game. Never authorize estimated or future earnings. Do not top up or reuse the account. Revoke any leftover approval in the wallet.

REWARD_VAULTS is an optional Railway variable containing public records keyed by linked wallet address. Leave it unset to disable claim preparation. Replace every placeholder before deployment.

```json
{"PLAYER_PUBLIC_KEY":{"account":"DEDICATED_TOKEN_ACCOUNT","mint":"PROJECT_TOKEN_MINT_ADDRESS","units":"AMOUNT_IN_SMALLEST_UNITS"}}
```

The game verifies owner, delegate, network, mint, balance and allowance and prepares a checked transfer to the player's associated token account. The player reviews and submits through their wallet and pays SOL fees including account creation if necessary. Confirm finality in the wallet. A submission notice does not establish settlement.

A new mint requires new funded accounts and approvals. Changing the shop mint does not revoke old on-chain allowances. No private keys belong in these variables or the repository.
