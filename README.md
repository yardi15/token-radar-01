# Token Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It ranks every protocol that records no token by an implied value, and shows a reader how to farm each one.

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`: 758 protocols, 40 on the watchlist) and writes:

- `board.json` — the ranked board: all 40 watchlist protocols plus every launch candidate below the $50M floor (178 rows). Each row carries its implied value and a seven-step farm plan.
- `data.js` — the dashboard's dataset, written beside the page.
- `dashboard/` — a static, no-network page: the ranked board, a detail view for every protocol, search and category/chain filters, and a live-token view set apart from the ranking.
- `screenshots/` — three views of the page: the board, a protocol's detail view, a filtered view.
- `dossier.json` — the summary the judge reads, built with the vendored make.fun library.

## The model (radar-2)

Implied value follows only from the snapshot's own figures, and the model calibrates itself from the snapshot's live market instead of hardcoding a multiple:

```
multiple   = median(mcap_usd / tvl_usd) over the snapshot's live-token protocols
implied    = round(tvl_usd x multiple
                   x max(0.4, 1 + 0.1 x sign(change_7d) x ln(1 + |change_7d|))
                   x (0.55 + 0.45 x sqrt(min(age_days, 1460) / 1460)))
```

- **Market multiple** — the median live token in the snapshot trades at about 0.17x its protocol's TVL; the board is priced the way the market prices its peers.
- **Log-dampened growth** — seven-day growth enters through a logarithm, so a week that multiplies TVL forty-fold counts as strong momentum, not as forty times the value.
- **Square-root maturity** — age is the time since the protocol was first listed, the record of how long it has run with no token. The first year counts most; an unlisted age uses the pre-token median (513 days).
- **Launch candidates only** — wrapped, staked and bridged products are set aside with the live tokens: they are products of tokens that already trade, not launches still to come. A protocol is said to record no token, never to have none.

Farm plans are derived from each protocol's own record — its category, chains, TVL and age — with chain-aware gas costs, TVL-tiered capital and an age-based hold.

## Run it

Node 22.18 or later, standard library only, no install:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

The program is deterministic: two runs write identical bytes.

## Layout

```
main.ts                 the program: snapshot in, board + dashboard + dossier out
lib/model.ts            the calibrated model, the board, the farm plans
vendor/makefun-board.ts make.fun's dossier library (kit-provided, as-is)
dashboard/              index.html, app.css, app.js — the page, no network
screenshots/            the board, a detail view, a filtered view
```
