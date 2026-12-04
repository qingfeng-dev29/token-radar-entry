[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/qingfeng-dev29/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/qingfeng-dev29/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — a pre-token launch radar (model radar-3)

An entry to make.fun's [“Build the best token launch radar” bounty](https://make.fun/bounty/token-radar-01).

Ranks every protocol in the sealed DefiLlama snapshot that records no token — and is not a
wrapped, staked or bridged product of one that trades — by the value a token launch would
imply, and gives each one a concrete farm plan and a launch-odds estimate.

## The model

Implied value is learned from the snapshot's own figures, never from a list of names, and
every constant in it is fitted on the snapshot's live-token protocols and tested held-out
twice before it prices a single row:

- **Peer multiple.** For each category, the median market-cap/TVL of the protocols whose token
  already trades, shrunk toward the all-market median by member count and capped at 3.
- **Growth.** `1 + g × tanh(change_7d / 18)` — a saturating curve, so one wild week cannot
  dominate the board.
- **The fit.** The pair (shrink k, growth g) is chosen by held-out test: the live protocols
  are split in half twice (two fixed seeds), each half is priced from the other half's
  multiples, and the pair with the lowest mean median |log10 error| wins. On this snapshot
  the fit picks k = 2, g = 0.55; the full grid ships in `data.js` and is printed on the
  dashboard's Method page. A maturity term on age and a reach term on chain count were put
  through the same two splits, made the held-out error worse, and are not in the model.
- **Launch odds.** Each row also carries the estimated chance the protocol launches a token
  at all: its age bucket's token share blended with its category's token share, read off the
  snapshot's own record. Odds never move the ranking.

Every row of `board.json` carries its peer multiple, growth multiplier and launch odds, so
any value can be re-derived from the snapshot alone. Protocols whose token already trades
are never ranked; the dashboard shows them apart, as the live set the model is fitted on.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and
`out/dossier.json`. The dashboard is static and renders offline: a sortable, filterable
board, a detail page per protocol with its derivation and farm plan, and a method page that
publishes the peer table.

Farm plans are generated from each protocol's own record: a playbook by category, gas by
first chain, capital by TVL tier, and a holding window by age — each step with its cost and
its time.
