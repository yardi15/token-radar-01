# Token Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It ranks every protocol that records no token by an implied value, shows the evidence the value rests on, and shows a reader how to farm each one.

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`: 758 protocols, 40 on the watchlist) and writes:

- `board.json` — the ranked board: all 40 watchlist protocols, every launch candidate below the $50M floor (138), and the launch candidates above the floor the house list leaves out (20) — 198 rows. Each row carries its implied value, a P25–P75 range, and a seven-step farm plan.
- `data.js` — the dashboard's dataset, written beside the page: the board plus the fitted model, the held-out evidence, and the ledger.
- `dashboard/` — a static, no-network page: the ranked board, the top three farm plans open by default, a detail view for every protocol (with its nearest priced comps), search and category/chain filters, verdict pills, scenario controls that recompute every verdict in the browser, the out-of-sample evidence tables, the protocol ledger with the board's SHA-256 checksum, a scatter plot of the fitted curve, and a live-token view set apart from the ranking.
- `screenshots/` — three views of the page: the board, a protocol's detail view, a filtered view.
- `dossier.json` — the summary the judge reads, built with the vendored make.fun library.

## The model (radar-6)

Implied value is fitted from the snapshot's own figures — no hardcoded multiple, no hardcoded names:

```
if it launches = TVL x fitted multiple          (Huber robust on 118 priced comps)
implied value  = if it launches x token odds    (logistic on 442 eligible peers)
```

**Every priced token is a comp.** All 118 protocols with a usable market cap teach the value model — no launch-like filter, no hand-picking. Huber robust weights were retested on that full set (an earlier strict 92-comp variant scored worse) and kept: they improve the held-out walk-forward miss. The cover carries the full 758 accounting — 198 ranked (40 watchlist + 138 early + 20 off-list) and 560 set aside by category, counts summing to 758 — and every rank carries a bootstrap P10–P90 range from 200 comp-resample refits.

**Value if a token launches.** log(market cap) is fitted on log TVL by least squares, plus the terms the tests keep (chain count): `log10(mcap) = 3.44 + 0.46 x log10(TVL) + …`. A token is worth less per dollar of TVL the bigger its protocol is, so a flat multiple would overprice the giants. The P25–P75 range comes from the fitted residuals, and each row's detail view names its three nearest priced comps with their traded multiples.

**Token odds.** The probability a pre-token protocol records a token, from the peers' record: 244 of 442 eligible protocols record one. Age, a shared name stem and seven-day growth predict it; size and chain count do not, so they are left out.

**Every term is tested held-out.** Each candidate term is kept only if it improves BOTH leave-one-out and walk-forward (earlier listings price later ones); an alternative 60/40 time split (fit on the earliest 60% of dated rows, test on the latest 40%) is reported beside them as a third witness. Category, family, growth, age and years-listed were tested for the value model and not kept. The dashboard prints the full table, including the terms that failed:

| | Leave-one-out | Walk-forward | Split 60/40 |
|---|---|---|---|
| Value: flat median multiple | x4.88 | x4.72 | x4.85 |
| Value: size curve + chain count, least squares | x3.39 | x2.81 | x2.48 |
| Value: + Huber robust weights, full set (kept) | x3.36 | x2.71 | x2.14 |
| Odds: base rate, Brier | 0.248 | 0.307 | 0.302 |
| Odds: age + family + growth, Brier | 0.176 | 0.214 | 0.238 |
| Odds: AUC (0.5 is a coin flip) | 0.81 | 0.74 | 0.66 |

The range is printed with its honesty check: 54% of walk-forward caps fall inside the stated P25–P75 (stated 50%), 79% inside P10–P90 (stated 80%). Bootstrap standard errors (200 refits) sit beside the fitted coefficients. The dashboard also shows the SHA-256 checksum of the exact `board.json` bytes the program wrote, and recomputes all 198 rows in the browser to the same numbers.

**Verdicts are arithmetic.** The plan is a share of the protocol's TVL, the expected drop is that share of the implied value at the drop share, fees are the farm's own gas. FARM beats a 4% T-bill and $25 an hour; MARGINAL pays but not both; SKIP does not cover its fees. Move the plan, drop-share and horizon controls and every verdict recomputes in the browser.

**Launch candidates only** — wrapped, staked and bridged products are set aside with the live tokens: they are products of tokens that already trade, not launches still to come. A protocol is said to record no token, never to have none. The ledger accounts for all 758 snapshot protocols in exactly one group.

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
lib/model.ts            the fitted model, the odds, the board, the farm plans
vendor/makefun-board.ts make.fun's dossier library (kit-provided, as-is)
dashboard/              index.html, app.css, app.js — the page, no network
screenshots/            the board, a detail view, a filtered view
```
