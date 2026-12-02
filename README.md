[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/promanusia37/bloomhaven-garden-game/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/promanusia37/bloomhaven-garden-game/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

# Bloomhaven — Four Seasons Garden

A 2D gardening game, built for the [make.fun bounty "Make the best gardening game"](https://make.fun/bounty/best-gardening-game-20261201-2200).

Tend a garden of 6 beds × 4 plots through a full year: Spring, Summer, Autumn, Winter — ten days each. Plant six crops (Tomato, Carrot, Pumpkin, Sunflower, Strawberry, Corn), each with its own growth time, price and favourite seasons. Water with a can that runs dry (refill at the stone well), pull weeds before they steal a plot, and harvest glowing ripe crops to sell. Crops planted in season grow twice as fast; out-of-season crops crawl, and a crop left dry for two days wilts. End the day, watch the garden change colour with the season, and finish the year with a score.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` then http://localhost:8080). No network, no build step — static files only, all art drawn on canvas and all sounds synthesised with WebAudio.

| Key / Click | Action |
| --- | --- |
| 1–6 or click a seed row | Pick a seed (Tomato, Carrot, Pumpkin, Sunflower, Strawberry, Corn) |
| Click a plot | Plant the picked seed |
| W or 0, then click a plot | Water it with the can (12 water, refill at the well) |
| H, then click a ripe crop | Harvest mode (clicking any glowing ripe crop harvests it) |
| Click a weed | Pull it out |
| Click a harvest row / SELL ALL | Sell crops for coins |
| Click BUY on a seed row | Buy one more seed |
| Space or End Day button | End the day — watered crops grow, weeds sprout |
| R | Refill the can at the well · M: mute · P: pause |

The season calendar on the right shows all four seasons, the current day, days left, and which crops are in season right now. After Winter Day 10 the year ends with your score — coins earned, harvests, seeds planted — and you can keep gardening in endless mode.

## Layout

- `game/` — the playable game (`index.html` + `src/` modules: `crops`, `seasons`, `state`, `render`, `input`, `audio`, `main`)
- `screenshots/` — 4 real renders of the game staged with `?demo=mid|water|harvest|winter`
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`

## Screenshots

The four shots are real renders of the game's own code in headless Chromium (1280×720 JPEG), each staged with a `?demo=` state: a Spring garden mid-season, Summer watering, an Autumn harvest, and a Winter garden with a wilted crop and a weed to pull. Every shot shows beds with crops at several growth stages, the watering can in hand, the seed and harvest inventories, and the season calendar.

## License

MIT — see `LICENSE`.
