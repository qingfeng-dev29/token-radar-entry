[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/qingfeng-dev29/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/qingfeng-dev29/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — a pre-token launch radar (model radar-2)

An entry to make.fun's [“Build the best token launch radar” bounty](https://make.fun/bounty/token-radar-01).

Ranks every protocol in the sealed DefiLlama snapshot that records no token — and is not a
wrapped, staked or bridged product of one that trades — by the value a token launch would
imply, and gives each one a concrete farm plan.

## The model

Implied value is learned from the snapshot's own figures, never from a list of names:

- **Peer multiple.** For each category, the median market-cap/TVL of the protocols whose token
  already trades, shrunk toward the all-market median (0.205) by member count and capped at 3.
- **Base.** `TVL × peer multiple`.
- **Growth.** `1 + 0.55 × tanh(change_7d / 18)` — a saturating curve, so one wild week cannot
  dominate the board.
- **Maturity.** `0.72 + 0.38 × (1 − exp(−age_days / 540))` — the longer a protocol has run
  with no token, the more of its record a launch would capitalise.
- **Reach.** `1 + 0.04 × min(chains − 1, 5)` — each extra chain is distribution a launch
  inherits.

Every row of `board.json` carries its four multipliers and its peer multiple, so any value
can be re-derived from the snapshot alone. Protocols whose token already trades are never
ranked; the dashboard shows them apart, as the live set the multiples are learned from.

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
