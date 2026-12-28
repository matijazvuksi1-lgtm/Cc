# Rush Harbor

**Build a city on your own block of a shared 3D world. Free, open source, in your browser.** In step with [Solana Classic](https://solanaclassic.io).

[![Tests](https://github.com/matijazvuksi1-lgtm/Cc/actions/workflows/ci.yml/badge.svg)](https://github.com/matijazvuksi1-lgtm/Cc/actions/workflows/ci.yml) ![Three.js](https://img.shields.io/badge/3D-Three.js-06120e) ![Node.js 22](https://img.shields.io/badge/Node.js-22-06120e) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-4AE220)](LICENSE)

### [Play now](https://cc-production-176e5d19.up.railway.app/)

![A city by day](docs/images/day.jpg)

- **Multiplayer in the browser.** Every player has one island on a chain of islands. Visit, trade, give, found crews.
- **The slot race.** One lap on Genesis in the same kart as everybody else. The server times it, and every week starts a new board.
- **Real Proof of History.** Each browser runs a SHA-256 hash chain and the server checks it.
- **A working network in every city.** Leaders, votes, two thirds to confirm, finality after 32 slots.
- **A closed economy.** 10,000,000 SOLC of play money, and none is ever made up.
- **A public notary.** One small transaction can prove that thousands of files existed at a given time.

This is an unofficial fan project. City SOLC is play money. The online workshop badge costs **0.01 RUSH** on Solana. The RUSH and cbBTC reward pools start paused.

See the [shop and building rewards guide](server/REWARDS.md) for the public token addresses, funding, eligibility and manual claims. Each check-in covers up to one hour. The game displays cbBTC in sats.

## Play

Choose a mode on the start screen.

- **Connect wallet** opens your online city. Choose a permanent public username the first time and sign the free login message. Return with the same wallet on any device. You can play with others and open **Your city → Wallet & shop**.
- **Your city → Sat Rush** shows recent Solana rounds, the project’s mining status and your own verified income buildings. The project pays for mining. Players never need to enter a round.
- **Play offline** saves a separate city in this browser. You can reopen it without internet after the game files have finished downloading in a supported browser. Clearing site data removes the offline city.
- **World** opens a sea with 1,000 harbors. Drag the map and pinch or scroll to zoom. **Show all** shows the whole sea. Search for a public username or a number like **#42**. Select a player's island and choose **Visit**. Choose **My harbor → Go home** to return.
- **Your city → Save & exit** takes you back to the start screen. For an online city, wait until the game confirms the save and returns to the start before opening it somewhere else.

One wallet can play online at a time per browser profile or public IP. People sharing Wi-Fi may need to take turns. Offline play stays separate.

The server reserves your harbor at your first signed login, even if you leave before building. Your harbor number is your existing city block number. The same wallet returns to it on other devices. Each additional sea holds another 1,000 harbors up to the server's player limit. Offline players can preview the map without taking a place online. The reservation is part of the server save and has no separate fee or token.

Walk with **WASD** or the arrow keys. **E** uses what is in front of you. On a phone, use the stick and the green button. A green arrow always points at your next goal.

| | |
| --- | --- |
| ![The same city at night](docs/images/night.jpg) | ![Inside a house](docs/images/inside.jpg) |

![The slot race on Genesis](docs/images/race.jpg)

## Host your own

You need [Node.js 22](https://nodejs.org) or newer.

```
npm install
npm start
```

Open http://localhost:8080. Use HTTPS for a public deployment. Online saves need a persistent data volume and one server instance.

With Docker instead: `docker compose up -d`

The game loads nothing from other websites, so it also works on a network without internet.

## Put it online

[docs/DEPLOY.md](docs/DEPLOY.md) covers Railway, Render, your own server and GitHub Pages.

## Good to know

- **Do not give the game's SOLC real value.** The server refuses impossible moves, but the economy runs in each player's browser. A cheater can stay under the limits and earn faster than an honest player.
- For an old unlinked city, sign in from its original browser. On another device, enter its old game code under **Have an old city code?** before connecting an unused wallet. A linked city always needs its wallet.
- When Solana Classic does not answer, the game counts slots by itself and catches up later.
- Seals and the notary were tested on a local chain with Agave 3.0.14, not yet on Solana Classic itself. By default the server writes nothing to any chain.

## The code

| Folder | What is in it |
| --- | --- |
| `game/src` | The game, in 50 files that are joined in order |
| `game/client` | Connection to the server and to wallets |
| `game/build.mjs` | Makes the playable version |
| `server` | Web server, rules, saving, Solana Classic |
| `tools` | Economy simulation and code check |

| Command | What it does |
| --- | --- |
| `npm test` | Tests the server |
| `npm run test:browser` | Plays with two real browsers (first run `npx playwright install chromium`) |
| `npm run lint` | Checks the code for mistakes |
| `npm run simulate` | Runs the economy with hundreds of cities |
| `npm run build:single` | Puts the whole game in one HTML file, for one player |

More: [how it uses Solana Classic](docs/CHAIN.md), [the economy](docs/ECONOMY.md), [security](SECURITY.md).

## Help build it

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Nothing enters the official game before the owner approves it.

## Licence

- **The code is open source** under the [MIT licence](LICENSE). You may run it, change it, share it and sell it, as long as you keep the licence text.
- **The name is not included.** "Classic City" and its logo stay with the owner. A changed version needs its own name. See [TRADEMARKS.md](TRADEMARKS.md).
- **Pictures, fonts and libraries** by other people keep their own licences, listed in [CREDITS.md](CREDITS.md).
