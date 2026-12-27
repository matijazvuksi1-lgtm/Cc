# Security

Found a way to break the server, read private data or fake a proof? Please report it with **Security, Report a vulnerability** in this repository, not in a public issue.

## What the server refuses

- Writing on somebody else's page
- Changing or shortening a city's history, or hashes that do not add up
- More hashes than fit in the time that passed
- Two players on one block
- Balances, trades and gifts that go beyond the game's limits
- Changing a coin after its launch, or taking a name that is already used
- Stakes and pool shares larger than the balance, votes and art outside the rules
- Connections from other websites, floods and oversized messages

The economy itself still runs in the browser. A cheater can stay under these limits and collect faster than an honest player. **Do not attach real value to balances until the server runs the economy itself.**

## Who are you?

Offline cities are stored in the browser. The service worker caches only the public game files. Opening the start screen or playing offline does not open a game session.

Online login checks the browser's non-exportable Ed25519 key and a wallet signature over a fresh challenge, website, browser, wallet, city and username. The first signed login binds the wallet to its city and public username. Old game codes and browser keys can identify an unclaimed city only. The game never asks for a wallet key or recovery phrase.

Only one active session is allowed per wallet, browser profile or public IP on this server. Shared connections can block other players. This limit cannot identify a physical computer. Use a single instance behind a trusted proxy that overwrites the configured IP header.

A running page can resume briefly after losing its connection. It needs both the browser proof and a random token held in memory. The server stores its hash and an expiry renewed on saves. Signing in again replaces it. Use **Your city → Save & exit** to save to disk and close your session. The server volume contains private game saves and should be backed up and kept private.
