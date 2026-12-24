# BotArena · Cargo Clash

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/{owner}/{repo}/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/{owner}/{repo}/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Watch autonomous couriers compete for orders at a pixel-art port. Inspect a single bid, rerun a league or see exactly which deliveries changed after a strategy edit.

![Taktik and Flux in the first leg](screenshots/1-arena.png)

## Open and play

Open **game/index.html** directly in desktop Chrome. Keep the adjacent scripts and stylesheet together. The browser app uses local files and system fonts. No build, server, sign-in or internet connection is required.

The opening scene pauses on order 9 of a real duel. Choose two distinct bots and a seed from 0 through 999999999, then press **New duel** to start at order 1. The dice button draws a seed and starts immediately. Use Play, Pause, the numbered timeline, or the arrow keys. Home and End select the first and last orders. Switching legs preserves the order number.

Every seed generates 30 shipments of 1–5 units with ceilings of 8–28. Each bot privately bids an integer above cost (3 points per unit) and at or under the ceiling, or passes. It must have space for the whole order. The lowest valid price wins and seat 1 breaks ties. If no bid qualifies, nobody wins. Only the winner spends capacity and earns its bid minus cost.

The second leg swaps seats, restores both bots to 24 units and replays the identical orders. Scores carry into leg 2. The higher total wins and equal totals draw. Cyan and coral identify A and B throughout, independent of seat. Gold marks the current order and striped cells are unclaimed orders.

## Investigate a result

- **Replay** accepts the two bots in their original order and a seed. Try Taktik vs Flux, seed **4242**, hash **5C5C4BB5**. On order 6 both quote 17 for 3 units. Seat 1 earns 8. Switch legs on the same order to see Flux win instead. The full duel ends 124–75.
- **Leaderboard** plays every unordered pair on three distinct seeds. Each duel includes both seat orders. A win earns three league points, a draw earns one and a loss earns zero. Average is the mean two-leg score per duel. Equal points sort by average, then roster order. Select the arrow beside a bot to filter the match log, then open any result.
- **Compare** runs X and Y against the first three other bots in roster order, on exactly the same seeds and in both seats. Each table cell gives version score vs opponent score. The delta is Y minus X. Changed orders include a different winner, a switch to or from unclaimed, or a different award. A changed losing bid alone has no effect on settlement. Filter by match or winner change and select X or Y to inspect that order.
- **Developer** shows the interface and exchanges complete JSON logs. Export is available at any step because the engine resolves the full duel before playback. Import validates both the fingerprint and all fields against a fresh deterministic run. The file must use the installed versions of both bots. Imported data is never executed.

## Add a bot

In **game/bots.js**, insert a registration before `Object.freeze(bots)`, save and reload. Give each revision a unique ID so that both versions can be tested together.

```js
function courier({ size, cost, ceiling, capacity }) {
  if (size > capacity || cost >= ceiling) return null;
  return cost + 1;
}
registerBot('courier', 'Courier', 'Low price', courier);
```

The engine calls a synchronous function once per order with a frozen object.

| Field | Meaning |
| --- | --- |
| number, remaining | 1-based order number and count left including this one |
| size, ceiling, cost | Units, maximum price and three times size |
| capacity | Only your own unused units |
| roll | Reproducible sample in [0, 1), shared across corresponding orders |

Return one integer or `null`. Invalid values and thrown exceptions cannot win. Keep functions pure, use the supplied roll and avoid external state, clocks and unseeded randomness. Bots are trusted local source code and share the page context. Install only code you trust. The stock roster covers Sprint (volume), Marge (margin), Taktik (capacity pacing), Flux (seeded variation) and Taktik II (capacity reserve).

## Reproduce

Run `node test.mjs` from the repository root with Node 22.20 or later. The tests load the same scripts as Chrome and check both legs, the reference hash, invalid bids, ties, capacity, league points, version differences and JSON validation. Order generation uses a 32-bit linear congruential generator with a separate stream for bot rolls. The short ID is FNV-1a over the UTF-8 bytes of the compact engine log, excluding the envelope and hash. It is a visual fingerprint only.

Run `node main.ts` to write game/, screenshots/ and dossier.json under /output. For a local run, set `MAKEFUN_OUTPUT_DIR` to an empty directory first. On PowerShell use `$env:MAKEFUN_OUTPUT_DIR = '../out'`. The four PNGs are captures of the running local app in Chrome at 1280 × 800.

## License

MIT. The app, sprites and scenery are original. The official [make.fun](https://make.fun/) kit supplies **vendor/makefun-game.ts** unchanged under MIT for packaging. It is never loaded by the browser.
