// The model (radar-6): one sealed snapshot in, one ranked board out.
//
// Radar-6 keeps radar-5's fit — every priced token a comp, least squares, a
// term kept only when it improves both held-out tests — and adds what the
// leading entries show: the full 758-protocol accounting on the cover, a
// bootstrap rank range per row (resample the comps, refit, re-rank), and a
// Huber robust retest on the full 118-comp set, kept only if its held-out
// walk-forward miss beats least squares. Three held-out tests, AUC beside
// Brier, farm plans open, board checksum: all stay.
//
// The board ranks every protocol that records no token and is a genuine launch
// candidate: all 40 watchlist slugs, every launch candidate below the watchlist
// floor, and the launch candidates above the floor the house list leaves out
// (the snapshot's ten fields do not say why the list leaves them out; the house
// rule's parent-protocol check is the remaining filter). Live-token protocols
// are kept apart and shown with the market's own values, never mixed in.
//
// Implied value is fitted, not assumed, and every term earns its place by
// lowering the held-out miss in BOTH tests — leave-one-out and walk-forward
// (earlier listings price later ones) — or it is left out and the table says so:
//
//   value, if it launches: log10(mcap) is fitted by least squares on the
//     snapshot's priced comps (a market cap that is usable, not a CEX and not
//     a versioned pool), from a size curve in log TVL plus, when the tests
//     keep them, a category offset, a family offset, growth, age and chain
//     count. The range P25-P75 comes from the fitted residuals.
//   token odds: a logistic regression on the launch-candidate-eligible
//     protocols (442 of them, 244 recording a token), from age, family,
//     growth, size and chain count, again kept only when both tests improve.
//     Odds are clamped to 5%..95%: the model never claims more certainty
//     than the peers' record supports.
//   implied = 10^log10(mcap) x token odds, rounded to whole dollars.
//
// No protocol name is ever special-cased: the same function scores every row,
// and every number the dashboard shows — the fitted coefficients, the miss
// table, the Brier scores, the bootstrap errors — is computed here at run
// time from the sealed snapshot, never hardcoded.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-6';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The odds clamp: the model never claims more certainty than the peers' record supports. */
export const ODDS_MIN = 0.05;
export const ODDS_MAX = 0.95;

/** Bootstrap refits for the standard errors. */
export const BOOTSTRAP_REFITS = 200;

/** The farm scenario's defaults: the page's controls start here and recompute from them. */
export interface Scenario {
  /** The deposit as a share of the protocol's TVL, so rows are comparable. */
  plan_pct: number;
  /** The share of a launch's value paid to depositors. */
  drop_share: number;
  /** The farm's horizon in weeks. */
  horizon_weeks: number;
  /** The farmer's time, in dollars an hour. */
  time_value_usd: number;
  /** The risk-free rate the drop's return must beat. */
  tbill_rate: number;
}

export const SCENARIO: Scenario = {
  plan_pct: 0.0002,
  drop_share: 0.1,
  horizon_weeks: 12,
  time_value_usd: 25,
  tbill_rate: 0.04,
};

/** One row of a held-out evidence table: a term, its two misses, and what the tests decided. */
export interface EvidenceRow {
  term: string;
  loo: number;
  walk_forward: number;
  /** Alternative split: fit on the earliest 60% of dated rows, test on the latest 40%. */
  split: number;
  verdict: 'baseline' | 'kept' | 'tested, not kept';
}

/** The fitted value model, with its evidence. */
export interface ValueModel {
  /** The terms the tests kept, in the order they were tested. */
  kept_terms: string[];
  /** The evidence table: the baseline, then each candidate in test order. */
  table: EvidenceRow[];
  /** The final model's held-out misses. */
  loo_miss: number;
  walk_forward_miss: number;
  split_miss: number;
  /** The baseline's held-out misses, for the KPI strip. */
  baseline_loo: number;
  baseline_walk_forward: number;
  baseline_split: number;
  /** How many priced comps the model was fitted on, and how many priced tokens the snapshot holds (the same set: every priced token is a comp). */
  comps: number;
  priced_total: number;
  /** The size curve: log10(mcap) = intercept + slope x log10(TVL). Full precision: the page recomputes from these. */
  intercept: number;
  size_slope: number;
  /** The residual regression's intercept and chain-count coefficient (0 when the term was not kept). */
  extra_intercept: number;
  chains_coef: number;
  /** Category offsets in log10 (only for categories the tests kept, else empty). */
  cat_offsets: Record<string, number>;
  /** The family coefficient in log10 (0 when the term was not kept). */
  fam_coef: number;
  /** The growth coefficient (0 when not kept) and the age coefficient (0 when not kept). */
  growth_coef: number;
  age_coef: number;
  /** The years-listed coefficient, on sqrt(years): retested beside log age, kept only if both tests improve. */
  years_coef: number;
  /** The fitted residuals' quantiles in log10, for the P25-P75 and P10-P90 ranges. */
  residual_q10: number;
  residual_q25: number;
  residual_q50: number;
  residual_q75: number;
  residual_q90: number;
  /** Range honesty: the share of held-out residuals inside the stated ranges. */
  loo_in_2575: number;
  loo_in_1090: number;
  wf_in_2575: number;
  wf_in_1090: number;
  /** The share of held-out predictions within three times the real value. */
  loo_within_3x: number;
  wf_within_3x: number;
  /** Bootstrap standard errors (200 refits) of the size slope and the chain coefficient. */
  size_slope_se: number;
  chains_coef_se: number;
  /** Huber robust retest on the full comp set: kept only if its walk-forward miss beats least squares. */
  huber_kept: boolean;
  huber_loo: number;
  huber_walk_forward: number;
  huber_split: number;
}

/** The fitted odds model, with its evidence. */
export interface OddsModel {
  kept_terms: string[];
  table: EvidenceRow[];
  /** The final model's held-out Brier scores. */
  loo_brier: number;
  walk_forward_brier: number;
  split_brier: number;
  baseline_loo: number;
  baseline_walk_forward: number;
  baseline_split: number;
  /** Ranking quality: AUC of the held-out odds, 0.5 is a coin flip. */
  loo_auc: number;
  walk_forward_auc: number;
  split_auc: number;
  /** How many eligible protocols the model was fitted on, and how many record a token. */
  peers: number;
  peers_with_token: number;
  /** The base rate: the share of the peers that record a token. */
  base_rate: number;
  /** The share the final model calls right in-sample (odds >= 0.5 vs records a token). */
  called_right: number;
  /** Logistic coefficients on the standardized scale. Full precision: the page recomputes from these. */
  intercept: number;
  age_coef: number;
  fam_coef: number;
  size_coef: number;
  growth_coef: number;
  chains_coef: number;
  /** The standardization each feature was fitted with. */
  standardize: Record<string, { mean: number; sd: number }>;
  /** Bootstrap standard errors (200 refits) of the kept coefficients. */
  age_se: number;
  fam_se: number;
  growth_se: number;
}

/** One group of the ledger: every snapshot protocol sits in exactly one. */
export interface LedgerGroup {
  key: string;
  label: string;
  count: number;
}

/** A priced comp for the scatter plot: the market's own points. */
export interface ScatterPoint {
  tvl: number;
  mcap: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  set: 'watchlist' | 'early' | 'off-list';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    value_if_launches_usd: number;
    token_odds: number;
    range_p25_usd: number;
    range_p75_usd: number;
    family: boolean;
  };
  farm_steps: string[];
}

/** A priced comp near a board row in size, shown as that row's pricing evidence. */
export interface NearestComp {
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

/** The dashboard's view of one row, farm plan included so the page shows exactly what board.json carries. */
export interface RadarRow {
  rank: number;
  /** Bootstrap rank range: P10-P90 of this row's rank over comp-resample refits. */
  rank_lo: number;
  rank_hi: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  watchlist: boolean;
  set: 'watchlist' | 'early' | 'off-list';
  age_days: number | null;
  family: boolean;
  implied_value_usd: number;
  value_if_launches_usd: number;
  token_odds: number;
  range_p25_usd: number;
  range_p75_usd: number;
  gas_tx_usd: number;
  gas_week_usd: number;
  /** The fitted launch multiple this row prices at: value if it launches, over TVL. */
  value_multiple: number;
  nearest_comps: NearestComp[];
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** Everything the dashboard needs: the board, the live set, the fitted models and the ledger. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  scenario: Scenario;
  value: ValueModel;
  odds: OddsModel;
  ledger: LedgerGroup[];
  scatter: ScatterPoint[];
  watchlist_size: number;
  board_size: number;
  snapshot_total: number;
  bootstrap_refits: number;
  early_size: number;
  offlist_size: number;
  live_size: number;
  median_age_days: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const LOG10 = Math.log10;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a list of numbers; 0 when the list is empty. */
function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A quantile of a list of numbers, by nearest rank. */
function quantileOf(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))]!;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** A whole word in a name that marks a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Exchanges whose named products are not launches of their own. */
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a protocol is one the board may rank: it records no token, and it is
 * not a wrapped, staked or bridged product of a token that already trades, not
 * an exchange's product, and not a versioned pool. The same rule the house
 * used to draw the watchlist, applied to the early radar too.
 */
export function isLaunchCandidate(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** Whether a protocol is one the odds model trains on: no wrapped, staked, bridged, exchange or versioned product, token or not. */
export function isOddsEligible(p: SnapshotProtocol): boolean {
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

/** Whether a protocol's market cap is one the value model may learn from. */
export function isPricedComp(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** A protocol's name stem: the first meaningful word of its name, lowercased, version markers stripped. */
const STEM_STOP = new Set(['finance', 'protocol', 'network', 'labs', 'dao', 'defi', 'exchange', 'capital', 'app', 'xyz', 'io']);
export function nameStem(name: string): string {
  const cleaned = name.replace(VERSIONED, '').trim().toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  const words = cleaned.split(/\s+/).filter((w) => w !== '' && !STEM_STOP.has(w));
  return words.length > 0 ? words[0]! : cleaned.trim();
}

/** The log-dampened seven-day growth score: a week that multiplies TVL forty-fold counts as strong momentum, not forty times the value. */
export function growthScore(p: SnapshotProtocol): number {
  const g = finite(p.change_7d, 0);
  return Math.sign(g) * Math.log1p(Math.abs(g));
}

// ---------------------------------------------------------------- linear algebra (stdlib only)

/** Solve a small dense linear system by Gauss-Jordan with partial pivoting. Deterministic: the same input solves the same way. */
export function solveLinear(a: number[][], b: number[]): number[] {
  const n = a.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[pivot]![c]!)) pivot = r;
    if (Math.abs(m[pivot]![c]!) < 1e-12) continue;
    if (pivot !== c) {
      const tmp = m[c]!;
      m[c] = m[pivot]!;
      m[pivot] = tmp;
    }
    const d = m[c]![c]!;
    m[c] = m[c]!.map((v) => v / d);
    for (let r = 0; r < n; r++) {
      if (r !== c && m[r]![c] !== 0) {
        const f = m[r]![c]!;
        m[r] = m[r]!.map((v, j) => v - f * m[c]![j]!);
      }
    }
  }
  return m.map((row) => row[n]!);
}

/** Least squares by the normal equations, with a small ridge on every slope (never the intercept). */
export function leastSquares(x: number[][], y: number[], ridge = 1e-8, weights?: number[]): number[] {
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty: number[] = new Array<number>(k).fill(0);
  for (let r = 0; r < x.length; r++) {
    const w = weights === undefined ? 1 : weights[r]!;
    for (let i = 0; i < k; i++) {
      xty[i] += w * x[r]![i]! * y[r]!;
      for (let j = 0; j < k; j++) xtx[i]![j] += w * x[r]![i]! * x[r]![j]!;
    }
  }
  for (let i = 1; i < k; i++) xtx[i]![i] += ridge;
  return solveLinear(xtx, xty);
}

/** A seeded PRNG (mulberry32): the bootstrap draws the same samples on every run. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

// ---------------------------------------------------------------- the value model

/** The value model's candidate terms, in the order the tests try them. */
const VALUE_CANDIDATES = ['size', 'cat', 'fam', 'growth', 'age', 'years', 'chains'] as const;
type ValueTerm = (typeof VALUE_CANDIDATES)[number];

/** What a fitted value model carries, so a caller can price any protocol with it. */
interface ValueFit {
  predict: (p: SnapshotProtocol) => number;
  intercept: number;
  sizeSlope: number;
  extraIntercept: number;
  chainsCoef: number;
  catOffsets: Map<string, number>;
  famCoef: number;
  growthCoef: number;
  ageCoef: number;
  yearsCoef: number;
}

interface ValueContext {
  medianAge: number;
  liveStems: Set<string>;
  stemCounts: Map<string, number>;
}

function valueFamily(p: SnapshotProtocol, ctx: ValueContext): number {
  const s = nameStem(p.name);
  return ctx.liveStems.has(s) && (ctx.stemCounts.get(s) ?? 0) > 1 ? 1 : 0;
}

function valueAge(p: SnapshotProtocol, asOf: string, ctx: ValueContext): number {
  const a = ageDays(asOf, p.listed_at);
  return Math.log1p(a ?? ctx.medianAge);
}

function valueFeature(p: SnapshotProtocol, term: ValueTerm, asOf: string, ctx: ValueContext): number {
  if (term === 'growth') return growthScore(p);
  if (term === 'age') return valueAge(p, asOf, ctx);
  if (term === 'years') return Math.sqrt((ageDays(asOf, p.listed_at) ?? ctx.medianAge) / 365);
  return Math.log1p(p.chains.length); // chains
}

/**
 * Fit the value model on a training set of priced comps. The size curve is an
 * OLS fit of log10(mcap) on log10(TVL); category and family offsets are ridge
 * means of the residuals (a category needs five comps to earn an offset);
 * growth, age and chain count are an OLS fit on what is left. With no terms
 * the fit is the flat median multiple — the baseline the table opens with.
 */
/**
 * Huber IRLS weights for a regression: refit five times, downweighting rows
 * whose residual passes 1.345 robust sigmas, so a few wild caps cannot drag
 * the curve. Deterministic; returns the final weighted least-squares beta.
 */
function huberBeta(x: number[][], y: number[], ridge: number): number[] {
  let beta = leastSquares(x, y, ridge);
  for (let iter = 0; iter < 5; iter++) {
    const res = x.map((row, r) => y[r]! - row.reduce((a, v, i) => a + v * beta[i]!, 0));
    const mad = medianOf(res.map((r) => Math.abs(r - medianOf(res)))) || 1e-9;
    const scale = 1.4826 * mad;
    const weights = res.map((r) => {
      const u = Math.abs(r) / (1.345 * scale);
      return u <= 1 ? 1 : 1 / u;
    });
    beta = leastSquares(x, y, ridge, weights);
  }
  return beta;
}

function fitValue(train: SnapshotProtocol[], terms: ValueTerm[], asOf: string, ctx: ValueContext, robust = false): ValueFit {
  let base: (p: SnapshotProtocol) => number;
  let intercept = 0;
  let sizeSlope = 0;
  if (!terms.includes('size')) {
    const ratios = train.map((p) => (p.mcap_usd as number) / p.tvl_usd).sort((a, b) => a - b);
    const mult = medianOf(ratios);
    base = (p) => LOG10(p.tvl_usd * mult);
  } else {
    const x = train.map((p) => [1, LOG10(p.tvl_usd)]);
    const y = train.map((p) => LOG10(p.mcap_usd as number));
    const beta = robust ? huberBeta(x, y, 1e-8) : leastSquares(x, y);
    intercept = beta[0]!;
    sizeSlope = beta[1]!;
    base = (p) => intercept + sizeSlope * LOG10(p.tvl_usd);
  }
  const residuals = train.map((p) => LOG10(p.mcap_usd as number) - base(p));

  const catOffsets = new Map<string, number>();
  if (terms.includes('cat')) {
    const agg = new Map<string, { sum: number; n: number }>();
    train.forEach((p, i) => {
      const key = p.category ?? 'Other';
      const a = agg.get(key) ?? { sum: 0, n: 0 };
      a.sum += residuals[i]!;
      a.n += 1;
      agg.set(key, a);
    });
    for (const [key, a] of agg) if (a.n >= 5) catOffsets.set(key, a.sum / (a.n + 5));
  }
  let famCoef = 0;
  if (terms.includes('fam')) {
    let num = 0;
    let den = 5;
    train.forEach((p, i) => {
      const f = valueFamily(p, ctx);
      num += f * (residuals[i]! - (catOffsets.get(p.category ?? 'Other') ?? 0));
      den += f * f;
    });
    famCoef = den === 0 ? 0 : num / den;
  }
  const extra = terms.filter((t) => t === 'growth' || t === 'age' || t === 'years' || t === 'chains');
  let extraIntercept = 0;
  let growthCoef = 0;
  let ageCoef = 0;
  let yearsCoef = 0;
  let chainsCoef = 0;
  if (extra.length > 0) {
    const x = train.map((p) => [1, ...extra.map((t) => valueFeature(p, t, asOf, ctx))]);
    const y = train.map(
      (p, i) => residuals[i]! - (catOffsets.get(p.category ?? 'Other') ?? 0) - famCoef * valueFamily(p, ctx),
    );
    const beta = robust ? huberBeta(x, y, 1) : leastSquares(x, y, 1);
    extraIntercept = beta[0]!;
    extra.forEach((t, j) => {
      if (t === 'growth') growthCoef = beta[j + 1]!;
      if (t === 'age') ageCoef = beta[j + 1]!;
      if (t === 'years') yearsCoef = beta[j + 1]!;
      if (t === 'chains') chainsCoef = beta[j + 1]!;
    });
  }
  const predict = (p: SnapshotProtocol): number => {
    let v = base(p) + (catOffsets.get(p.category ?? 'Other') ?? 0) + famCoef * valueFamily(p, ctx);
    if (extra.length > 0) {
      v += extraIntercept + growthCoef * growthScore(p) + ageCoef * valueAge(p, asOf, ctx)
        + yearsCoef * Math.sqrt((ageDays(asOf, p.listed_at) ?? ctx.medianAge) / 365)
        + chainsCoef * Math.log1p(p.chains.length);
    }
    return v;
  };
  return { predict, intercept, sizeSlope, extraIntercept, chainsCoef, catOffsets, famCoef, growthCoef, ageCoef, yearsCoef };
}

/**
 * A term earns its place by improving BOTH deciding tests — leave-one-out
 * and walk-forward. The 60/40 split is computed and printed beside them as
 * evidence, but it does not vote: radar-3's rule, restored with its fit.
 */
function improvesBothTests(candidate: [number, number, number], current: [number, number, number]): boolean {
  return candidate[0] < current[0] && candidate[1] < current[1];
}

/** The median miss of log10 predictions against log10 actuals, as a times factor. */
function medianMiss(predicted: number[], actual: number[]): number {
  const errs = predicted.map((pr, i) => Math.abs(pr - actual[i]!)).sort((a, b) => a - b);
  return Math.pow(10, errs[Math.floor(errs.length / 2)]!);
}

/**
 * Forward selection for the value model: the baseline, then each candidate in
 * order, kept only when it lowers the median held-out miss in BOTH tests —
 * leave-one-out over the priced comps, and walk-forward, where each dated
 * comp is priced by a fit on the comps listed strictly earlier.
 */
function selectValueModel(comps: SnapshotProtocol[], asOf: string, ctx: ValueContext): { fit: ValueFit; table: EvidenceRow[]; kept: ValueTerm[]; finalLoo: number; finalWf: number; finalSplit: number; robust: boolean; huber: [number, number, number] } {
  const actual = comps.map((p) => LOG10(p.mcap_usd as number));
  const dated = comps
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string) < (b.listed_at as string) ? -1 : (a.listed_at as string) > (b.listed_at as string) ? 1 : a.slug < b.slug ? -1 : 1);
  const looMiss = (terms: ValueTerm[], robust = false): number => {
    const preds: number[] = [];
    for (let i = 0; i < comps.length; i++) {
      const train = comps.slice(0, i).concat(comps.slice(i + 1));
      preds.push(fitValue(train, terms, asOf, ctx, robust).predict(comps[i]!));
    }
    return medianMiss(preds, actual);
  };
  const wfMiss = (terms: ValueTerm[], robust = false): number => {
    const preds: number[] = [];
    const acts: number[] = [];
    for (let i = 0; i < dated.length; i++) {
      const train = dated.slice(0, i).filter((q) => (q.listed_at as string) < (dated[i]!.listed_at as string));
      if (train.length < 20) continue;
      preds.push(fitValue(train, terms, asOf, ctx, robust).predict(dated[i]!));
      acts.push(LOG10(dated[i]!.mcap_usd as number));
    }
    return medianMiss(preds, acts);
  };
  // The alternative split: one clean cut in time — fit on the earliest 60% of
  // dated comps, price the latest 40% — so a term cannot pass by flattering
  // only the expanding window's early, thin training sets.
  const splitMiss = (terms: ValueTerm[], robust = false): number => {
    const cut = Math.floor(dated.length * 0.6);
    const fit = fitValue(dated.slice(0, cut), terms, asOf, ctx, robust);
    const test = dated.slice(cut);
    return medianMiss(test.map((p) => fit.predict(p)), test.map((p) => LOG10(p.mcap_usd as number)));
  };
  const table: EvidenceRow[] = [];
  const baseLoo = looMiss([]);
  const baseWf = wfMiss([]);
  const baseSplit = splitMiss([]);
  table.push({ term: 'flat median multiple', loo: baseLoo, walk_forward: baseWf, split: baseSplit, verdict: 'baseline' });
  const kept: ValueTerm[] = [];
  let current: [number, number, number] = [baseLoo, baseWf, baseSplit];
  for (const term of VALUE_CANDIDATES) {
    const candidate = [...kept, term];
    const loo = looMiss(candidate);
    const wf = wfMiss(candidate);
    const split = splitMiss(candidate);
    const keep = improvesBothTests([loo, wf, split], current);
    table.push({ term: `+ ${termLabel(term)}`, loo, walk_forward: wf, split, verdict: keep ? 'kept' : 'tested, not kept' });
    if (keep) {
      kept.push(term);
      current = [loo, wf, split];
    }
  }
  // Huber retest on the FULL comp set (radar-4 paired it with a strict 92
  // set and scored worse): same kept terms, robust weights, kept only if the
  // held-out walk-forward miss improves. Reported either way.
  const huber: [number, number, number] = [looMiss(kept, true), wfMiss(kept, true), splitMiss(kept, true)];
  const robust = huber[1] < current[1];
  table.push({ term: '+ Huber robust weights, full set', loo: huber[0], walk_forward: huber[1], split: huber[2], verdict: robust ? 'kept' : 'tested, not kept' });
  const finals: [number, number, number] = robust ? huber : current;
  return { fit: fitValue(comps, kept, asOf, ctx, robust), table, kept, finalLoo: finals[0], finalWf: finals[1], finalSplit: finals[2], robust, huber };
}

function termLabel(term: string): string {
  if (term === 'size') return 'size curve, in TVL';
  if (term === 'cat') return 'category effect, ridge';
  if (term === 'fam') return 'family effect, ridge';
  if (term === 'growth') return '7-day TVL growth';
  if (term === 'age') return 'age, log days listed';
  if (term === 'years') return 'years listed, sqrt';
  return 'chain count, in';
}

// ---------------------------------------------------------------- the odds model

/** The odds model's candidate terms, in the order the tests try them. */
const ODDS_CANDIDATES = ['age', 'fam', 'size', 'growth', 'chains'] as const;
type OddsTerm = (typeof ODDS_CANDIDATES)[number];

/** What a fitted odds model carries, so a caller can price any protocol's odds with it. */
interface OddsFit {
  predict: (p: SnapshotProtocol) => number;
  intercept: number;
  coefs: Record<string, number>;
  standardize: Record<string, { mean: number; sd: number }>;
}

interface OddsContext extends ValueContext {
  asOf: string;
}

function oddsFeature(p: SnapshotProtocol, term: OddsTerm, ctx: OddsContext): number {
  if (term === 'age') return valueAge(p, ctx.asOf, ctx);
  if (term === 'fam') return valueFamily(p, ctx);
  if (term === 'size') return LOG10(p.tvl_usd);
  if (term === 'growth') return growthScore(p);
  return Math.log1p(p.chains.length);
}

/**
 * Logistic regression by iteratively reweighted least squares, with a ridge
 * on every slope. Features are standardized on the training set, so the
 * coefficients are comparable; the fit is deterministic.
 */
function fitOdds(train: SnapshotProtocol[], terms: OddsTerm[], ctx: OddsContext): OddsFit {
  const y = train.map((p) => (isPreToken(p) ? 0 : 1));
  const raw = train.map((p) => terms.map((t) => oddsFeature(p, t, ctx)));
  const standardize: Record<string, { mean: number; sd: number }> = {};
  terms.forEach((t, j) => {
    const col = raw.map((row) => row[j]!);
    const mean = col.reduce((a, b) => a + b, 0) / col.length;
    const sd = Math.sqrt(col.reduce((a, b) => a + (b - mean) * (b - mean), 0) / col.length) || 1;
    standardize[t] = { mean, sd };
  });
  const x = raw.map((row) => [1, ...row.map((v, j) => (v - standardize[terms[j]!]!.mean) / standardize[terms[j]!]!.sd)]);
  const k = terms.length + 1;
  let beta: number[] = new Array<number>(k).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    const grad: number[] = new Array<number>(k).fill(0);
    const hess: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    for (let r = 0; r < x.length; r++) {
      const z = beta.reduce((a, b, i) => a + b * x[r]![i]!, 0);
      const pr = sigmoid(z);
      for (let i = 0; i < k; i++) {
        grad[i] += (pr - y[r]!) * x[r]![i]!;
        for (let j = 0; j < k; j++) hess[i]![j] += pr * (1 - pr) * x[r]![i]! * x[r]![j]!;
      }
    }
    for (let i = 1; i < k; i++) {
      hess[i]![i] += 1;
      grad[i] += beta[i]!;
    }
    const step = solveLinear(hess, grad);
    let biggest = 0;
    beta = beta.map((b, i) => {
      biggest = Math.max(biggest, Math.abs(step[i]!));
      return b - step[i]!;
    });
    if (biggest < 1e-6) break;
  }
  const coefs: Record<string, number> = {};
  terms.forEach((t, j) => {
    coefs[t] = beta[j + 1]!;
  });
  const predict = (p: SnapshotProtocol): number => {
    let z = beta[0]!;
    terms.forEach((t, j) => {
      const st = standardize[t]!;
      z += beta[j + 1]! * ((oddsFeature(p, t, ctx) - st.mean) / st.sd);
    });
    return Math.min(ODDS_MAX, Math.max(ODDS_MIN, sigmoid(z)));
  };
  return { predict, intercept: beta[0]!, coefs, standardize };
}

function brierScore(predicted: number[], actual: number[]): number {
  return predicted.reduce((a, pr, i) => a + (pr - actual[i]!) * (pr - actual[i]!), 0) / predicted.length;
}

/** AUC by rank: the chance a random token-holder outranks a random pre-token protocol. Ties count half. */
export function aucScore(predicted: number[], actual: number[]): number {
  const order = predicted.map((pr, i) => ({ pr, y: actual[i]! })).sort((a, b) => a.pr - b.pr);
  let rankSum = 0;
  let positives = 0;
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j < order.length && order[j]!.pr === order[i]!.pr) j++;
    const meanRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (order[k]!.y === 1) { rankSum += meanRank; positives++; }
    i = j;
  }
  const negatives = order.length - positives;
  if (positives === 0 || negatives === 0) return 0.5;
  return (rankSum - (positives * (positives + 1)) / 2) / (positives * negatives);
}

/**
 * Forward selection for the odds model: the base rate, then each candidate in
 * order, kept only when it lowers the Brier score in BOTH tests —
 * leave-one-out over the eligible protocols, and walk-forward in five time
 * folds, where each fold is priced by a fit on the folds listed earlier.
 */
function selectOddsModel(peers: SnapshotProtocol[], ctx: OddsContext): { fit: OddsFit; table: EvidenceRow[]; kept: OddsTerm[]; finalLoo: number; finalWf: number; finalSplit: number; looAuc: number; wfAuc: number; splitAuc: number } {
  const actual = peers.map((p) => (isPreToken(p) ? 0 : 1));
  const dated = peers
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string) < (b.listed_at as string) ? -1 : (a.listed_at as string) > (b.listed_at as string) ? 1 : a.slug < b.slug ? -1 : 1);
  const looPreds = (terms: OddsTerm[]): number[] => {
    const preds: number[] = [];
    for (let i = 0; i < peers.length; i++) {
      const train = peers.slice(0, i).concat(peers.slice(i + 1));
      preds.push(fitOdds(train, terms, ctx).predict(peers[i]!));
    }
    return preds;
  };
  const wfPreds = (terms: OddsTerm[]): { preds: number[]; acts: number[] } => {
    const folds = 5;
    const n = dated.length;
    const preds: number[] = [];
    const acts: number[] = [];
    for (let f = 1; f < folds; f++) {
      const train = dated.slice(0, Math.floor((f * n) / folds));
      const test = dated.slice(Math.floor((f * n) / folds), Math.floor(((f + 1) * n) / folds));
      const fit = fitOdds(train, terms, ctx);
      for (const p of test) {
        preds.push(fit.predict(p));
        acts.push(isPreToken(p) ? 0 : 1);
      }
    }
    return { preds, acts };
  };
  // The alternative split, same cut as the value model: earliest 60% train,
  // latest 40% test, one clean break in time.
  const splitPreds = (terms: OddsTerm[]): { preds: number[]; acts: number[] } => {
    const cut = Math.floor(dated.length * 0.6);
    const fit = fitOdds(dated.slice(0, cut), terms, ctx);
    const test = dated.slice(cut);
    return { preds: test.map((p) => fit.predict(p)), acts: test.map((p) => (isPreToken(p) ? 0 : 1)) };
  };
  const score = (terms: OddsTerm[]): [number, number, number] => {
    const wf = wfPreds(terms);
    const split = splitPreds(terms);
    return [brierScore(looPreds(terms), actual), brierScore(wf.preds, wf.acts), brierScore(split.preds, split.acts)];
  };
  const table: EvidenceRow[] = [];
  const base = score([]);
  table.push({ term: 'base rate of peers', loo: base[0], walk_forward: base[1], split: base[2], verdict: 'baseline' });
  const kept: OddsTerm[] = [];
  let current: [number, number, number] = base;
  for (const term of ODDS_CANDIDATES) {
    const candidate = [...kept, term];
    const [loo, wf, split] = score(candidate);
    const keep = improvesBothTests([loo, wf, split], current);
    table.push({ term: `+ ${termLabel(term)}`, loo, walk_forward: wf, split, verdict: keep ? 'kept' : 'tested, not kept' });
    if (keep) {
      kept.push(term);
      current = [loo, wf, split];
    }
  }
  const wfFinal = wfPreds(kept);
  const splitFinal = splitPreds(kept);
  return {
    fit: fitOdds(peers, kept, ctx), table, kept,
    finalLoo: current[0], finalWf: current[1], finalSplit: current[2],
    looAuc: aucScore(looPreds(kept), actual),
    wfAuc: aucScore(wfFinal.preds, wfFinal.acts),
    splitAuc: aucScore(splitFinal.preds, splitFinal.acts),
  };
}

// ---------------------------------------------------------------- the board

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  valueFit: ValueFit,
  oddsFit: OddsFit,
  residualQ25: number,
  residualQ75: number,
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, { p: SnapshotProtocol; set: 'watchlist' | 'early' | 'off-list' }>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, { p, set: 'watchlist' });
  }
  // The early radar: every launch candidate below the watchlist floor, and
  // every launch candidate above it the list leaves out — no cap, no
  // hand-picking, the whole set the snapshot holds.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isLaunchCandidate(p)) {
      chosen.set(p.slug, { p, set: p.tvl_usd < snapshot.floor_usd ? 'early' : 'off-list' });
    }
  }
  const scored = [...chosen.values()].map(({ p, set }) => {
    const logValue = valueFit.predict(p);
    const ifLaunches = Math.pow(10, logValue);
    const odds = oddsFit.predict(p);
    const implied = Math.max(1, Math.round(ifLaunches * odds));
    const age = ageDays(snapshot.as_of, p.listed_at);
    return {
      p,
      set,
      implied,
      ifLaunches,
      odds,
      p25: Math.max(1, Math.round(ifLaunches * Math.pow(10, residualQ25) * odds)),
      p75: Math.max(1, Math.round(ifLaunches * Math.pow(10, residualQ75) * odds)),
      age,
    };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    watchlist: s.set === 'watchlist',
    set: s.set,
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      value_if_launches_usd: s.ifLaunches,
      token_odds: s.odds,
      range_p25_usd: s.p25,
      range_p75_usd: s.p75,
      family: false, // filled by buildRadar, which holds the stem context
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What one transaction costs on a chain, in dollars: the verdict's arithmetic uses the same numbers the farm plan states in words. */
export function gasUsd(chain: string): { tx: number; week: number } {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return { tx: 12, week: 8 };
  if (c === 'solana' || c === 'sui' || c === 'aptos' || c === 'hyperliquid l1' || c === 'near') return { tx: 0.1, week: 0.5 };
  if (c === 'bitcoin') return { tx: 3, week: 3 };
  if (c === 'binance' || c === 'bsc') return { tx: 0.3, week: 1 };
  if (c === 'tron') return { tx: 1, week: 2 };
  if (['base', 'arbitrum', 'optimism', 'polygon', 'zksync era', 'linea', 'scroll', 'blast', 'mode', 'mantle', 'avalanche', 'fantom', 'celo', 'gnosis', 'moonbeam', 'aurora', 'metis', 'bob', 'berachain', 'monad', 'megaeth', 'ink', 'abstract', 'soneium', 'unichain', 'world chain'].includes(c)) {
    return { tx: 1, week: 2 };
  }
  return { tx: 2, week: 3 };
}

/** The gas numbers in the words a farmer budgets by. */
function gasFor(chain: string): { tx: string; week: string } {
  const g = gasUsd(chain);
  const fmt = (n: number): string => (n < 1 ? `under $${Math.ceil(n * 10) / 10} of fees` : `about $${n} of gas`);
  return { tx: fmt(g.tx), week: g.week < 1 ? `under $${g.week} of fees a week` : `about $${g.week} of gas a week` };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 25_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and leave it supplied.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('dex') || c.includes('liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield aggregator') || c.includes('leveraged farm') || c.includes('yield')) return `Deposit $${capital} into ${name}'s main vault on ${chain} and keep the receipt token.`;
  if (c.includes('basis')) return `Deposit $${capital} into ${name}'s basis vault on ${chain} and hold the position through one funding cycle.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and place one position in an active market.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('launchpad')) return `Stake $${capital} in ${name}'s launch pool on ${chain} and join one sale.`;
  if (c.includes('farm')) return `Deposit $${capital} into ${name}'s main farm on ${chain} and keep the position staked.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, different qualifying action, so the farm is not a single deposit. */
function secondActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow a small amount against the supply on ${name}, then repay it within the week.`;
  if (c.includes('dex') || c.includes('liquidity manager')) return `Make one swap through ${name}'s pool on ${chain} so the wallet shows trading activity as well as liquidity.`;
  if (c.includes('bridge')) return `Bridge a second, smaller amount back through ${name} so the wallet shows two-way use.`;
  if (c.includes('staking') || c.includes('restak')) return `Claim or restake the staking rewards on ${name} once, so the wallet shows more than the first deposit.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Close the hedged position on ${name} and open a second small one, so the wallet shows repeat trading.`;
  if (c.includes('prediction')) return `Place a second position in a different market on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk') || c.includes('yield') || c.includes('basis') || c.includes('rwa')) {
    return `Deposit a second, smaller amount into a different ${name} vault on ${chain}.`;
  }
  return `Use a second feature of ${name} — a swap, a borrow or a vote — so the wallet shows more than one kind of activity.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const second = secondActionFor(p, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.`,
      cost: 'nothing to set up',
      time: '5 minutes',
    },
    {
      text: `Fund that wallet on ${chain} with the $${capital} of capital plus gas, from an exchange withdrawal or a bridge you already trust.`,
      cost: `${gas.tx} for the first transaction`,
      time: '10 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas.tx}`,
      time: '15 minutes to set up',
    },
    {
      text: second,
      cost: gas.tx,
      time: '10 minutes',
    },
    {
      text: `Make one qualifying action each week — a deposit, a borrow, a swap or a vote — so the wallet stays active between snapshots.`,
      cost: gas.week,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page from the link its app publishes, and claim only there; never pay anyone to claim for you. Then write the wallet, the dates and every transaction in a farm log.`,
      cost: 'no fee to check, and never pay to claim',
      time: '15 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** The ledger: every snapshot protocol in exactly one group, so the counts sum to the snapshot's size. */
export function buildLedger(snapshot: Snapshot, boardSlugs: Set<string>): LedgerGroup[] {
  const counts: Record<string, number> = {
    'ranked-watchlist': 0,
    'ranked-early': 0,
    'ranked-off-list': 0,
    'priced-comp': 0,
    'token-no-cap': 0,
    'out-bridge': 0,
    'out-staking': 0,
    'out-exchange': 0,
    'out-versioned': 0,
  };
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) {
      if (snapshot.watchlist.includes(p.slug)) counts['ranked-watchlist']! += 1;
      else if (p.tvl_usd < snapshot.floor_usd) counts['ranked-early']! += 1;
      else counts['ranked-off-list']! += 1;
    } else if (!isPreToken(p)) {
      counts[isPricedComp(p) ? 'priced-comp' : 'token-no-cap']! += 1;
    } else if (p.category === 'Bridge' || p.category === 'Canonical Bridge') {
      counts['out-bridge']! += 1;
    } else if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') {
      counts['out-staking']! += 1;
    } else if (p.category === 'CEX' || EXCHANGES.some((e) => p.name.startsWith(e))) {
      counts['out-exchange']! += 1;
    } else {
      counts['out-versioned']! += 1;
    }
  }
  return [
    { key: 'ranked-watchlist', label: 'Ranked · watchlist', count: counts['ranked-watchlist']! },
    { key: 'ranked-early', label: 'Ranked · early', count: counts['ranked-early']! },
    { key: 'ranked-off-list', label: 'Ranked · off-list', count: counts['ranked-off-list']! },
    { key: 'priced-comp', label: 'Token trades · priced comp', count: counts['priced-comp']! },
    { key: 'token-no-cap', label: 'Token recorded · no cap', count: counts['token-no-cap']! },
    { key: 'out-bridge', label: 'Out · bridge', count: counts['out-bridge']! },
    { key: 'out-staking', label: 'Out · liquid staking', count: counts['out-staking']! },
    { key: 'out-exchange', label: 'Out · exchange', count: counts['out-exchange']! },
    { key: 'out-versioned', label: 'Out · versioned/wrapped', count: counts['out-versioned']! },
  ];
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const ages = snapshot.protocols
    .filter(isPreToken)
    .map((p) => ageDays(snapshot.as_of, p.listed_at))
    .filter((a): a is number => a !== null)
    .sort((a, b) => a - b);
  const medianAge = ages.length > 0 ? Math.round(medianOf(ages)) : 365;
  const stemCounts = new Map<string, number>();
  const liveStems = new Set<string>();
  for (const p of snapshot.protocols) {
    const s = nameStem(p.name);
    stemCounts.set(s, (stemCounts.get(s) ?? 0) + 1);
    if (!isPreToken(p)) liveStems.add(s);
  }
  const ctx: OddsContext = { medianAge, liveStems, stemCounts, asOf: snapshot.as_of };

  const pricedTotal = snapshot.protocols.filter(isPricedComp).length;
  // Every priced token is a comp: radar-3's set, restored. No launch-like
  // filter, no one-per-stem cut — the market's whole priced record votes.
  const comps = snapshot.protocols.filter(isPricedComp);
  const { fit: valueFit, table: valueTable, kept: valueKept, finalLoo: valueLoo, finalWf: valueWf, finalSplit: valueSplit, robust: valueRobust, huber } = selectValueModel(comps, snapshot.as_of, ctx);
  const peers = snapshot.protocols.filter(isOddsEligible);
  const { fit: oddsFit, table: oddsTable, kept: oddsKept, finalLoo: oddsLoo, finalWf: oddsWf, finalSplit: oddsSplit, looAuc, wfAuc, splitAuc } = selectOddsModel(peers, ctx);

  // The fitted residuals and their quantiles, for the P25-P75 and P10-P90 ranges.
  const residuals = comps.map((p) => LOG10(p.mcap_usd as number) - valueFit.predict(p));
  const q10 = quantileOf(residuals, 0.1);
  const q25 = quantileOf(residuals, 0.25);
  const q50 = quantileOf(residuals, 0.5);
  const q75 = quantileOf(residuals, 0.75);
  const q90 = quantileOf(residuals, 0.9);

  // Range honesty: the share of held-out residuals inside the stated ranges.
  const looResiduals: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.slice(0, i).concat(comps.slice(i + 1));
    looResiduals.push(LOG10(comps[i]!.mcap_usd as number) - fitValue(train, valueKept, snapshot.as_of, ctx, valueRobust).predict(comps[i]!));
  }
  const dated = comps
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string) < (b.listed_at as string) ? -1 : (a.listed_at as string) > (b.listed_at as string) ? 1 : a.slug < b.slug ? -1 : 1);
  const wfResiduals: number[] = [];
  for (let i = 0; i < dated.length; i++) {
    const train = dated.slice(0, i).filter((q) => (q.listed_at as string) < (dated[i]!.listed_at as string));
    if (train.length < 20) continue;
    wfResiduals.push(LOG10(dated[i]!.mcap_usd as number) - fitValue(train, valueKept, snapshot.as_of, ctx, valueRobust).predict(dated[i]!));
  }
  const inRange = (rs: number[], lo: number, hi: number): number =>
    rs.length === 0 ? 0 : rs.filter((r) => r >= lo && r <= hi).length / rs.length;

  // Bootstrap standard errors: 200 refits on resampled comps and peers, from a seeded PRNG.
  const rng = seededRandom(20261114);
  const bootSize: number[] = [];
  const bootChains: number[] = [];
  for (let b = 0; b < BOOTSTRAP_REFITS; b++) {
    const sample = Array.from({ length: comps.length }, () => comps[Math.floor(rng() * comps.length)]!);
    const refit = fitValue(sample, valueKept, snapshot.as_of, ctx, valueRobust);
    bootSize.push(refit.sizeSlope);
    bootChains.push(refit.chainsCoef);
  }
  const bootAge: number[] = [];
  const bootFam: number[] = [];
  const bootGrowth: number[] = [];
  for (let b = 0; b < BOOTSTRAP_REFITS; b++) {
    const sample = Array.from({ length: peers.length }, () => peers[Math.floor(rng() * peers.length)]!);
    const refit = fitOdds(sample, oddsKept, ctx);
    bootAge.push(refit.coefs['age'] ?? 0);
    bootFam.push(refit.coefs['fam'] ?? 0);
    bootGrowth.push(refit.coefs['growth'] ?? 0);
  }
  const sdOf = (xs: number[]): number => {
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    return Math.sqrt(xs.reduce((a, b) => a + (b - mean) * (b - mean), 0) / xs.length);
  };

  const board = buildBoard(snapshot, valueFit, oddsFit, q25, q75);
  const index = bySlug(snapshot.protocols);
  for (const row of board) {
    const p = index.get(row.slug)!;
    row.model.family = valueFamily(p, ctx) === 1;
  }
  // Bootstrap rank ranges: resample the priced comps, refit the value model,
  // re-price and re-rank the whole board (odds held fixed), 200 times from a
  // seeded PRNG. Each row carries the P10-P90 of its ranks, so the board
  // shows uncertainty, not point ranks alone.
  const RANK_REFITS = 200;
  const rankRng = seededRandom(20261214);
  const rankSamples = new Map<string, number[]>(board.map((r) => [r.slug, []]));
  for (let b = 0; b < RANK_REFITS; b++) {
    const sample = Array.from({ length: comps.length }, () => comps[Math.floor(rankRng() * comps.length)]!);
    const refit = fitValue(sample, valueKept, snapshot.as_of, ctx, valueRobust);
    const priced = board
      .map((row) => ({ slug: row.slug, implied: Math.pow(10, refit.predict(index.get(row.slug)!)) * row.model.token_odds }))
      .sort((a, c) => c.implied - a.implied || (a.slug < c.slug ? -1 : 1));
    priced.forEach((entry, i) => rankSamples.get(entry.slug)!.push(i + 1));
  }
  const rankRange = new Map<string, { lo: number; hi: number }>();
  for (const [slug, ranks] of rankSamples) {
    rankRange.set(slug, { lo: Math.round(quantileOf(ranks, 0.1)), hi: Math.round(quantileOf(ranks, 0.9)) });
  }
  const live = liveRows(snapshot);
  const ledger = buildLedger(snapshot, new Set(board.map((r) => r.slug)));
  const peersWithToken = peers.filter((p) => !isPreToken(p)).length;
  const calledRight =
    peers.filter((p) => (oddsFit.predict(p) >= 0.5) === !isPreToken(p)).length / (peers.length === 0 ? 1 : peers.length);

  const catOffsets: Record<string, number> = {};
  for (const [k, v] of valueFit.catOffsets) catOffsets[k] = v;

  const value: ValueModel = {
    kept_terms: valueKept.map(termLabel),
    table: valueTable,
    loo_miss: valueLoo,
    walk_forward_miss: valueWf,
    split_miss: valueSplit,
    baseline_loo: valueTable[0]!.loo,
    baseline_walk_forward: valueTable[0]!.walk_forward,
    baseline_split: valueTable[0]!.split,
    comps: comps.length,
    priced_total: pricedTotal,
    intercept: valueFit.intercept,
    size_slope: valueFit.sizeSlope,
    extra_intercept: valueFit.extraIntercept,
    chains_coef: valueFit.chainsCoef,
    cat_offsets: catOffsets,
    fam_coef: valueFit.famCoef,
    growth_coef: valueFit.growthCoef,
    age_coef: valueFit.ageCoef,
    years_coef: valueFit.yearsCoef,
    residual_q10: q10,
    residual_q25: q25,
    residual_q50: q50,
    residual_q75: q75,
    residual_q90: q90,
    loo_in_2575: inRange(looResiduals, q25, q75),
    loo_in_1090: inRange(looResiduals, q10, q90),
    wf_in_2575: inRange(wfResiduals, q25, q75),
    wf_in_1090: inRange(wfResiduals, q10, q90),
    loo_within_3x: inRange(looResiduals, -Math.log10(3), Math.log10(3)),
    wf_within_3x: inRange(wfResiduals, -Math.log10(3), Math.log10(3)),
    size_slope_se: sdOf(bootSize),
    chains_coef_se: sdOf(bootChains),
    huber_kept: valueRobust,
    huber_loo: huber[0],
    huber_walk_forward: huber[1],
    huber_split: huber[2],
  };
  const odds: OddsModel = {
    kept_terms: oddsKept.map(termLabel),
    table: oddsTable,
    loo_brier: oddsLoo,
    walk_forward_brier: oddsWf,
    split_brier: oddsSplit,
    baseline_loo: oddsTable[0]!.loo,
    baseline_walk_forward: oddsTable[0]!.walk_forward,
    baseline_split: oddsTable[0]!.split,
    loo_auc: looAuc,
    walk_forward_auc: wfAuc,
    split_auc: splitAuc,
    peers: peers.length,
    peers_with_token: peersWithToken,
    base_rate: peers.length === 0 ? 0 : peersWithToken / peers.length,
    called_right: calledRight,
    intercept: oddsFit.intercept,
    age_coef: oddsFit.coefs['age'] ?? 0,
    fam_coef: oddsFit.coefs['fam'] ?? 0,
    size_coef: oddsFit.coefs['size'] ?? 0,
    growth_coef: oddsFit.coefs['growth'] ?? 0,
    chains_coef: oddsFit.coefs['chains'] ?? 0,
    standardize: oddsFit.standardize,
    age_se: sdOf(bootAge),
    fam_se: sdOf(bootFam),
    growth_se: sdOf(bootGrowth),
  };

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    scenario: SCENARIO,
    value,
    odds,
    ledger,
    scatter: comps.map((p) => ({ tvl: p.tvl_usd, mcap: p.mcap_usd as number })),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    snapshot_total: snapshot.protocols.length,
    bootstrap_refits: RANK_REFITS,
    early_size: board.filter((r) => r.set === 'early').length,
    offlist_size: board.filter((r) => r.set === 'off-list').length,
    live_size: live.length,
    median_age_days: medianAge,
    rows: board.map((row) => {
      const p = index.get(row.slug)!;
      const gas = gasUsd(chainOf(p));
      // Pricing evidence per row: the three priced comps nearest in size,
      // with a penalty for a different category, so a reader can see the
      // traded multiples this row's fitted multiple sits among.
      const nearest = comps
        .map((c) => ({
          c,
          d: Math.abs(LOG10(c.tvl_usd) - LOG10(p.tvl_usd)) + ((c.category ?? 'Other') === (p.category ?? 'Other') ? 0 : 0.35),
        }))
        .sort((a, b) => a.d - b.d || (a.c.slug < b.c.slug ? -1 : 1))
        .slice(0, 3)
        .map(({ c }) => ({
          name: c.name,
          category: c.category,
          tvl_usd: c.tvl_usd,
          mcap_usd: c.mcap_usd as number,
          multiple: round4((c.mcap_usd as number) / c.tvl_usd),
        }));
      return {
        rank: row.rank,
        rank_lo: rankRange.get(row.slug)!.lo,
        rank_hi: rankRange.get(row.slug)!.hi,
        slug: row.slug,
        name: row.name,
        category: row.category,
        chains: row.chains,
        tvl_usd: row.tvl_usd,
        change_7d: row.change_7d,
        mcap_usd: row.mcap_usd,
        listed_at: row.listed_at,
        watchlist: row.watchlist,
        set: row.set,
        age_days: row.age_days,
        family: row.model.family,
        implied_value_usd: row.implied_value_usd,
        value_if_launches_usd: row.model.value_if_launches_usd,
        token_odds: row.model.token_odds,
        range_p25_usd: row.model.range_p25_usd,
        range_p75_usd: row.model.range_p75_usd,
        gas_tx_usd: gas.tx,
        gas_week_usd: gas.week,
        value_multiple: round4(row.model.value_if_launches_usd / row.tvl_usd),
        nearest_comps: nearest,
        farm_steps: row.farm_steps,
      };
    }),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board has ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const outside = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  if (outside < 60) return `only ${outside} rows sit outside the watchlist, fewer than 60`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has no name`;
    if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug)) return `bad slug ${r.slug}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
