# Token Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/yardi15/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It ranks every protocol that records no token by an implied value, shows the evidence the value rests on, and shows a reader how to farm each one.

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`: 758 protocols, 40 on the watchlist) and writes:

- `board.json` — the ranked board: all 40 watchlist protocols, every launch candidate below the $50M floor (138), and the launch candidates above the floor the house list leaves out (20) — 198 rows. Each row carries its implied value, a P25–P75 range, and a seven-step farm plan.
- `data.js` — the dashboard's dataset, written beside the page: the board plus the fitted model, the held-out evidence, and the ledger.
- `dashboard/` — a static, no-network page: the ranked board, the top three farm plans open by default, a detail view for every protocol (with its nearest strict comps), search and category/chain filters, verdict pills, scenario controls that recompute every verdict in the browser, the out-of-sample evidence tables, the protocol ledger with the board's SHA-256 checksum, a scatter plot of the fitted curve, and a live-token view set apart from the ranking.
- `screenshots/` — three views of the page: the board, a protocol's detail view, a filtered view.
- `dossier.json` — the summary the judge reads, built with the vendored make.fun library.

## The model (radar-4)

Implied value is fitted from the snapshot's own figures — no hardcoded multiple, no hardcoded names:

```
if it launches = TVL x fitted multiple          (robust fit on 92 strict comps)
implied value  = if it launches x token odds    (logistic on 442 eligible peers)
```

**Strict comps.** Of 118 priced tokens, radar-4 learns only from the 92 whose market cap is a launch-like multiple of TVL — between 2% and 300% — taking one protocol per name stem so a family cannot vote twice. Governance dust (cap under 2% of TVL) and speculative caps detached from the protocol are shown in the ledger, not learned from.

**Value if a token launches.** log(market cap) is fitted on log TVL with Huber weights, plus the terms the tests keep (7-day growth, log age, chain count): `log10(mcap) = 2.00 + 0.66 x log10(TVL) + …`. A token is worth less per dollar of TVL the bigger its protocol is, so a flat multiple would overprice the giants. The P25–P75 range comes from the fitted residuals, and each row's detail view names its three nearest strict comps with their traded multiples.

**Token odds.** The probability a pre-token protocol records a token, from the peers' record: 244 of 442 eligible protocols record one. Age, a shared name stem and seven-day growth predict it; size and chain count do not, so they are left out.

**Every term is tested held-out, three ways.** Each candidate term is kept only if it improves at least two of: leave-one-out, walk-forward (earlier listings price later ones), and an alternative 60/40 time split (fit on the earliest 60% of dated rows, test on the latest 40%). The years-listed term was retested in sqrt form and not kept. The dashboard prints the full table, including the terms that failed:

| | Leave-one-out | Walk-forward | Split 60/40 |
|---|---|---|---|
| Value: flat median multiple | x3.63 | x3.34 | x3.27 |
| Value: robust size curve + growth + age + chains | x2.77 | x2.31 | x1.89 |
| Odds: base rate, Brier | 0.248 | 0.307 | 0.302 |
| Odds: age + family + growth, Brier | 0.176 | 0.214 | 0.238 |
| Odds: AUC (0.5 is a coin flip) | 0.81 | 0.74 | 0.66 |

The range is printed with its honesty check: 52% of walk-forward caps fall inside the stated P25–P75 (stated 50%), 69% inside P10–P90 (stated 80%). Bootstrap standard errors (200 refits) sit beside the fitted coefficients. The dashboard also shows the SHA-256 checksum of the exact `board.json` bytes the program wrote, and recomputes all 198 rows in the browser to the same numbers.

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
