// The token radar's model (radar-3): one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every protocol that records no token and is not a wrapped, staked or bridged
// product of one that trades: the snapshot's watchlist (the floor, never a ceiling) plus every
// pre-token protocol below the floor that passes the same product tests. Protocols whose token
// already trades are never ranked: they are priced by the market, and the dashboard shows them
// apart, as the live set the model is fitted on.
//
// Every constant in the value model is fitted on the snapshot's own live-token protocols and
// tested held-out twice before it is allowed to price a single row:
//
//   1. Peer multiple. Among the protocols whose token already trades, take each one's market
//      cap over TVL. A category's multiple is the median of its live members, shrunk toward
//      the all-market median by the member count:
//          m(cat) = (n x median(cat) + k x median(all)) / (n + k), capped at 3.
//      A category with no live member gets the all-market median. No name is special-cased.
//   2. Growth.          growthMult = 1 + g x tanh(change_7d / 18)
//      A saturating curve, so no single wild week (this snapshot's largest is +4,448%) can
//      dominate the board. A protocol with no reported change is scored at 1.00.
//   3. The fit. The pair (k, g) is chosen by held-out test, not by hand: the live protocols
//      are split in half twice (two fixed seeds), each half is priced from the other half's
//      multiples, and the pair with the lowest mean median |log10 error| across both splits
//      wins. The full grid and both splits' errors are published in the dashboard's method
//      view and in data.js, so the choice can be re-run and checked. Two further candidate
//      terms — a maturity factor on age and a reach factor on chain count — were put through
//      the same two splits and made the held-out error worse, so they are not in the model:
//      age and chains appear only in the farm plans and the launch odds, where they belong.
//   4. Implied value.   implied_value_usd = max(1, round(tvl x m(category) x growthMult))
//   5. Launch odds. Each row also carries the model's estimate that the protocol launches a
//      token at all, read off the snapshot's own record: the share of protocols that already
//      have a token within the row's age bucket, blended evenly with the share within its
//      category. Odds never move the ranking; they tell the farmer where the wait is likeliest
//      to end in a launch.
//
// Every row of board.json carries its peer multiple, its growth multiplier and its launch
// odds, so any reader can re-derive its value from the snapshot alone.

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

/** The model's fixed structure: the grids the fit chooses from and the curve's shape. */
export interface ModelConstants {
  growth_scale: number;
  multiple_cap: number;
  shrink_grid: number[];
  growth_grid: number[];
  fit_seeds: [number, number];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

export const MODEL: ModelConstants = {
  growth_scale: 18,
  multiple_cap: 3,
  shrink_grid: [2, 4, 8],
  growth_grid: [0, 0.3, 0.55, 0.8],
  fit_seeds: [11, 29],
};

/** One candidate pair's held-out record: both splits' median log10 errors and their mean. */
export interface FitRow {
  shrink_k: number;
  growth_weight: number;
  split_errors: [number, number];
  mean_error: number;
  chosen: boolean;
}

/** The fit's outcome: the winning pair, the whole grid's record, and the live set's size. */
export interface FitResult {
  shrink_k: number;
  growth_weight: number;
  live_count: number;
  rows: FitRow[];
}

/** One age bucket's launch record: how many protocols in it already have a token. */
export interface OddsBucket {
  label: string;
  min_days: number;
  live: number;
  total: number;
  share: number;
}

/** How many live-token protocols the dashboard's Live view carries, by market cap. */
export const LIVE_ROWS = 40;

/** One live peer behind a category multiple: a protocol whose token already trades. */
export interface PeerStat {
  category: string;
  live_count: number;
  median_multiple: number;
  applied_multiple: number;
  peers: { slug: string; name: string; mcap_usd: number; tvl_usd: number; multiple: number }[];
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
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_count: number;
    growth_pct: number | null;
    growth_multiplier: number;
    launch_odds: number;
    fitted_shrink_k: number;
    fitted_growth_weight: number;
  };
  farm_steps: string[];
}

/** The dashboard's view of one board row: the board row's figures plus its farm plan. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  peer_multiple: number;
  peer_count: number;
  growth_multiplier: number;
  launch_odds: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** Everything the dashboard needs: the board, the live set, the peer table and the fit. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: FitResult;
  odds_buckets: OddsBucket[];
  global_multiple: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  peers: PeerStat[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Name words that mark a wrapped or staked product of a token that already trades. */
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names a product may begin with: its token is the exchange's, not its own launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * The watchlist's own product categories: protocols DefiLlama's rule treats as a wrapped,
 * staked or bridged product of a token that already trades, not a launch of their own. The
 * snapshot's field guide names the trap: WBTC and USDT0 sit in the Bridge category with no
 * token recorded, and neither is waiting on a launch, so a board that ranks them as finds
 * has misread the record. The same tests that built the watchlist, minus its TVL floor.
 */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/**
 * Whether a protocol is one the board may rank: it records no token, and it is not a wrapped,
 * staked or bridged product of a token that already trades. These are the watchlist's own
 * product tests, applied to the whole snapshot without the watchlist's TVL floor.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name) || PRODUCT_WORD.test(p.name) || EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** The live-token protocols a fit or a multiple can learn from: a real market cap and TVL. */
function liveSet(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

/** A category's shrunk multiple from one training set, and the set's all-market median. */
function multiplesFrom(train: SnapshotProtocol[], shrinkK: number, cap: number): { byCategory: Map<string, number>; global: number } {
  const global = median(train.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCategory = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? '(uncategorised)';
    const list = byCategory.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(key, list);
  }
  const applied = new Map<string, number>();
  for (const [category, ratios] of byCategory) {
    applied.set(category, Math.min(cap, (ratios.length * median(ratios) + shrinkK * global) / (ratios.length + shrinkK)));
  }
  return { byCategory: applied, global };
}

/** A deterministic shuffle: a small LCG, so the fit's splits are the same on every run. */
function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0 || 1;
  const next = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** One candidate pair's median |log10 error| on one held-out split of the live set. */
function heldOutError(live: SnapshotProtocol[], seed: number, shrinkK: number, growthWeight: number, model: ModelConstants): number {
  const order = shuffled(live, seed);
  const half = Math.floor(order.length / 2);
  const errors: number[] = [];
  for (const testIdx of [order.slice(0, half), order.slice(half)]) {
    const testSet = new Set(testIdx);
    const train = live.filter((p) => !testSet.has(p));
    const { byCategory, global } = multiplesFrom(train, shrinkK, model.multiple_cap);
    for (const p of testIdx) {
      const multiple = byCategory.get(p.category ?? '(uncategorised)') ?? global;
      const growth = p.change_7d === null ? 1 : 1 + growthWeight * Math.tanh(p.change_7d / model.growth_scale);
      const predicted = p.tvl_usd * multiple * growth;
      errors.push(Math.abs(Math.log10(predicted / p.mcap_usd!)));
    }
  }
  return median(errors);
}

/**
 * The fit: every candidate (shrink, growth) pair is priced held-out on two fixed splits of
 * the live set, and the pair with the lowest mean median error wins. The whole grid's record
 * ships with the entry, so the choice is checkable rather than asserted.
 */
export function fitModel(snapshot: Snapshot, model: ModelConstants = MODEL): FitResult {
  const live = liveSet(snapshot);
  const rows: FitRow[] = [];
  for (const shrinkK of model.shrink_grid) {
    for (const growthWeight of model.growth_grid) {
      const e1 = heldOutError(live, model.fit_seeds[0], shrinkK, growthWeight, model);
      const e2 = heldOutError(live, model.fit_seeds[1], shrinkK, growthWeight, model);
      rows.push({ shrink_k: shrinkK, growth_weight: growthWeight, split_errors: [round4(e1), round4(e2)], mean_error: round4((e1 + e2) / 2), chosen: false });
    }
  }
  rows.sort((a, b) => a.mean_error - b.mean_error || a.shrink_k - b.shrink_k || a.growth_weight - b.growth_weight);
  if (rows.length > 0) rows[0]!.chosen = true;
  const best = rows[0] ?? { shrink_k: 4, growth_weight: 0.55 };
  return { shrink_k: best.shrink_k, growth_weight: best.growth_weight, live_count: live.length, rows };
}

/**
 * The peer table: for every category with live members, the median market-cap-over-TVL of the
 * protocols whose token already trades, shrunk toward the all-market median with the fitted
 * shrink; and the global median itself, the fallback for categories with no live member.
 */
export function peerTable(snapshot: Snapshot, shrinkK: number, cap: number): { peers: PeerStat[]; globalMultiple: number } {
  const live = liveSet(snapshot);
  const globalMultiple = live.length > 0 ? median(live.map((p) => p.mcap_usd! / p.tvl_usd)) : 0.2;
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const p of live) {
    const key = p.category ?? '(uncategorised)';
    const list = byCategory.get(key) ?? [];
    list.push(p);
    byCategory.set(key, list);
  }
  const peers: PeerStat[] = [];
  for (const [category, members] of byCategory) {
    const med = median(members.map((p) => p.mcap_usd! / p.tvl_usd));
    const applied = Math.min(cap, (members.length * med + shrinkK * globalMultiple) / (members.length + shrinkK));
    peers.push({
      category,
      live_count: members.length,
      median_multiple: round4(med),
      applied_multiple: round4(applied),
      peers: [...members]
        .sort((a, b) => b.mcap_usd! - a.mcap_usd!)
        .slice(0, 5)
        .map((p) => ({ slug: p.slug, name: p.name, mcap_usd: p.mcap_usd!, tvl_usd: p.tvl_usd, multiple: round4(p.mcap_usd! / p.tvl_usd) })),
    });
  }
  peers.sort((a, b) => b.live_count - a.live_count || (a.category < b.category ? -1 : 1));
  return { peers, globalMultiple };
}

/** The multiple one protocol is priced with, and how many live peers stand behind it. */
function multipleFor(p: SnapshotProtocol, peers: PeerStat[], globalMultiple: number): { multiple: number; count: number } {
  const stat = peers.find((s) => s.category === (p.category ?? '(uncategorised)'));
  if (stat === undefined) return { multiple: globalMultiple, count: 0 };
  return { multiple: stat.applied_multiple, count: stat.live_count };
}

/** The age buckets the launch odds read: under a year, one to two, two to four, four and over. */
const ODDS_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: 'under 1 year', min: 0, max: 365 },
  { label: '1-2 years', min: 365, max: 730 },
  { label: '2-4 years', min: 730, max: 1460 },
  { label: '4+ years', min: 1460, max: Number.POSITIVE_INFINITY },
];

/** Each bucket's launch record over the whole snapshot, with a smoothed share. */
export function oddsBuckets(snapshot: Snapshot): OddsBucket[] {
  const all = snapshot.protocols;
  const globalShare = all.length > 0 ? all.filter((p) => !isPreToken(p)).length / all.length : 0;
  return ODDS_BUCKETS.map((b) => {
    const members = all.filter((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      return age !== null && age >= b.min && age < b.max;
    });
    const live = members.filter((p) => !isPreToken(p)).length;
    const share = members.length > 0 ? (live + 8 * globalShare) / (members.length + 8) : globalShare;
    return { label: b.label, min_days: b.min, live, total: members.length, share: round4(share) };
  });
}

/**
 * One protocol's launch odds: its age bucket's token share blended evenly with its category's
 * token share, each smoothed toward the all-snapshot share. A statement about the record, not
 * a promise: it never moves the ranking.
 */
export function launchOdds(p: SnapshotProtocol, snapshot: Snapshot, buckets: OddsBucket[]): number {
  const all = snapshot.protocols;
  const globalShare = all.length > 0 ? all.filter((q) => !isPreToken(q)).length / all.length : 0;
  const age = ageDays(snapshot.as_of, p.listed_at);
  let bucketShare = globalShare;
  if (age !== null) {
    const idx = ODDS_BUCKETS.findIndex((b) => age >= b.min && age < b.max);
    if (idx >= 0) bucketShare = buckets[idx]!.share;
  }
  const catMembers = all.filter((q) => (q.category ?? '(uncategorised)') === (p.category ?? '(uncategorised)'));
  const catLive = catMembers.filter((q) => !isPreToken(q)).length;
  const catShare = catMembers.length > 0 ? (catLive + 8 * globalShare) / (catMembers.length + 8) : globalShare;
  const odds = 0.5 * bucketShare + 0.5 * catShare;
  return round4(Math.min(0.97, Math.max(0.02, odds)));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fit: FitResult, model: ModelConstants = MODEL): BoardRow[] {
  const { peers, globalMultiple } = peerTable(snapshot, fit.shrink_k, model.multiple_cap);
  const buckets = oddsBuckets(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter(isRankable);
  const scored = chosen.map((p) => {
    const { multiple, count } = multipleFor(p, peers, globalMultiple);
    const growthMult = p.change_7d === null ? 1 : 1 + fit.growth_weight * Math.tanh(p.change_7d / model.growth_scale);
    const implied = Math.max(1, Math.round(p.tvl_usd * multiple * growthMult));
    return { p, implied, multiple, count, growthMult, age: ageDays(snapshot.as_of, p.listed_at), odds: launchOdds(p, snapshot, buckets) };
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
    token_status: 'pre-token' as const,
    watchlist: watchlist.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      peer_multiple: round4(s.multiple),
      peer_count: s.count,
      growth_pct: s.p.change_7d,
      growth_multiplier: round4(s.growthMult),
      launch_odds: s.odds,
      fitted_shrink_k: fit.shrink_k,
      fitted_growth_weight: fit.growth_weight,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A deterministic small hash of a slug, so plan phrasing varies by protocol, never by run. */
function slugHash(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Pick one of `variants` by the protocol's hash: the same protocol always reads the same plan. */
function pick<T>(slug: string, salt: number, variants: readonly T[]): T {
  return variants[(slugHash(slug) + salt) % variants.length]!;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/**
 * What one transaction typically costs in gas on a chain, in words a farmer can budget with.
 * These are planning figures for common low-fee and mainnet chains, stated as approximations.
 */
const CHAIN_GAS: Record<string, string> = {
  Ethereum: 'about $8 in gas',
  Arbitrum: 'about $0.30 in gas',
  'Arbitrum Nova': 'about $0.10 in gas',
  Base: 'about $0.15 in gas',
  Optimism: 'about $0.25 in gas',
  Solana: 'about $0.05 in gas',
  BSC: 'about $0.30 in gas',
  Polygon: 'about $0.05 in gas',
  Avalanche: 'about $0.40 in gas',
  'zkSync Era': 'about $0.20 in gas',
  Linea: 'about $0.20 in gas',
  Scroll: 'about $0.25 in gas',
  Mantle: 'about $0.10 in gas',
  Blast: 'about $0.10 in gas',
  Berachain: 'about $0.10 in gas',
  Monad: 'about $0.05 in gas',
  Sonic: 'about $0.05 in gas',
  Gnosis: 'about $0.02 in gas',
  Fantom: 'about $0.05 in gas',
  Tron: 'about $1 in gas',
  Bitcoin: 'about $1.50 in gas',
  Sui: 'about $0.05 in gas',
  Aptos: 'about $0.05 in gas',
  Near: 'about $0.05 in gas',
  Cosmos: 'about $0.10 in gas',
  'Hyperliquid L1': 'about $0.05 in gas',
};

function gasFor(chain: string): string {
  return CHAIN_GAS[chain] ?? 'about $0.50 in gas';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 250_000_000) return 150;
  if (p.tvl_usd >= 50_000_000) return 100;
  if (p.tvl_usd >= 10_000_000) return 50;
  return 25;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 75;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The category's playbook: the two working actions a farmer actually performs. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string, gas: string): { first: FarmStep; second: FarmStep } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return {
      first: { text: `Supply $${capital} of USDC as collateral in ${name}'s main market on ${chain}.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Borrow about 40% of the supplied value in the same market and supply it back once, then leave the loop untouched.`, cost: `${gas} for each of the two extra transactions`, time: '10 minutes' },
    };
  }
  if (c.includes('bridge')) {
    return {
      first: { text: `Bridge $${capital} of USDC from Ethereum to ${chain} through ${name}.`, cost: `$${capital} of capital and ${gas} plus the bridge's own fee`, time: '20 minutes including the wait for finality' },
      second: { text: `Use the bridged funds in one app on ${chain} the same day, then bridge a small amount back a week later so both directions count.`, cost: `${gas} on each side`, time: '15 minutes per direction' },
    };
  }
  if (c.includes('staking') || c.includes('restak')) {
    return {
      first: { text: `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token in the same wallet.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Claim rewards once a month and restake them into the same position instead of selling, so the balance compounds.`, cost: `${gas} per claim`, time: '5 minutes a month' },
    };
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option')) {
    return {
      first: { text: `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, long and short the same asset in equal size.`, cost: `$${capital} of margin and ${gas} per order`, time: '20 minutes to set up' },
      second: { text: `Close and reopen the hedge once a week so the account shows steady volume without directional risk.`, cost: `${gas} per trade and the spread on each leg`, time: '10 minutes a week' },
    };
  }
  if (c.includes('prediction')) {
    return {
      first: { text: `Fund the account with $${capital} and take one position in ${name}'s most liquid market.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Add one small position in a second market each week and let every position settle rather than selling early.`, cost: `$10 to $25 per position and ${gas}`, time: '10 minutes a week' },
    };
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) {
    return {
      first: { text: `Deposit $${capital} of USDC into a ${name} vault on ${chain} and keep the vault shares in the same wallet.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Split a second $${Math.round(capital / 2)} deposit into a different ${name} vault after two weeks, so the wallet holds more than one curator's market.`, cost: `$${Math.round(capital / 2)} of capital and ${gas}`, time: '10 minutes' },
    };
  }
  if (c.includes('stable')) {
    return {
      first: { text: `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the farming wallet.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Supply half of the minted balance to the stable asset's main lending market so it earns while it counts.`, cost: `${gas} for the supply transaction`, time: '10 minutes' },
    };
  }
  if (c.includes('rwa')) {
    return {
      first: { text: `Mint $${capital} of ${name}'s yield asset on ${chain} after finishing its onboarding checks, and hold the asset.`, cost: `$${capital} of capital and ${gas}`, time: '30 minutes including onboarding' },
      second: { text: `Hold through at least two full yield distributions and keep the distribution records with the farm log.`, cost: 'no further gas unless you move the asset', time: '5 minutes a month to check' },
    };
  }
  if (c.includes('insurance')) {
    return {
      first: { text: `Buy $${capital} of cover from ${name} on ${chain} for a position you hold elsewhere, and keep the policy in the same wallet.`, cost: `the $${capital} cover premium and ${gas}`, time: '15 minutes to set up' },
      second: { text: `Stake a small amount in ${name}'s underwriting pool if it offers one, so the wallet appears on both sides of the market.`, cost: `$25 of capital and ${gas}`, time: '10 minutes' },
    };
  }
  if (c.includes('dex') || c.includes('swap') || c.includes('aggregator')) {
    return {
      first: { text: `Provide $${capital} of liquidity to ${name}'s main USDC pair on ${chain}, in range, and keep the position open.`, cost: `$${capital} of capital and ${gas}`, time: '20 minutes to set up' },
      second: { text: `Make three swaps of $25 to $50 in the same pair each week so the wallet shows both liquidity and trading activity.`, cost: `${gas} per swap plus the pool fee`, time: '10 minutes a week' },
    };
  }
  if (c.includes('launchpad') || c.includes('ido')) {
    return {
      first: { text: `Complete ${name}'s registration or staking requirement on ${chain} with $${capital} so the wallet is eligible for the next sale.`, cost: `$${capital} of capital and ${gas}`, time: '20 minutes to set up' },
      second: { text: `Take part in one live sale with a small ticket rather than waiting for a perfect one, and keep the allocation record.`, cost: 'the ticket price you choose and ${gas}', time: '15 minutes per sale' },
    };
  }
  // Yield, farming and every other category: a deposit that stays, plus a weekly touch.
  return {
    first: { text: `Deposit $${capital} of USDC into ${name}'s main vault or pool on ${chain} and keep the shares in the same wallet.`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
    second: { text: `Harvest or compound the position's rewards once a week instead of letting them sit unclaimed.`, cost: `${gas} per harvest`, time: '5 minutes a week' },
  };
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names: the playbook follows the category, the gas follows the chain, the capital follows the
 * TVL, and the holding window follows the age.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(4, Math.round(hold / 7));
  const { first, second } = actionsFor(p, capital, chain, gas);
  const setup = pick(p.slug, 1, [
    { text: `Open a fresh wallet for ${p.name} alone and fund it on ${chain} with the position's capital plus a small gas reserve.`, cost: `about $10 of gas reserve on ${chain}`, time: '10 minutes' },
    { text: `Use one dedicated wallet for ${p.name}, keep its seed phrase offline, and fund it on ${chain} before you start.`, cost: `about $10 of gas reserve on ${chain}`, time: '10 minutes' },
  ]);
  const rhythm = pick(p.slug, 2, [
    { text: `Repeat one qualifying action every week for ${weeks} weeks: a deposit, a swap, a claim or a vote, always from the same wallet.`, cost: `${gas} a week`, time: '10 minutes a week' },
    { text: `Touch the position once a week for ${weeks} weeks with one real transaction, so the wallet reads as an active user, not a one-off.`, cost: `${gas} a week`, time: '10 minutes a week' },
  ]);
  return [
    setup,
    first,
    second,
    rhythm,
    {
      text: `Hold the position for at least ${hold} days, and check ${p.name}'s own points or rewards page once a month, claiming only from links the protocol itself publishes.`,
      cost: 'no fee to check, and never pay anyone to claim for you',
      time: `${hold} days of holding, 10 minutes a month to check`,
    },
    {
      text: `Log the wallet, the dates and every transaction hash in a farm log; when a token or points conversion is announced, unwind in the reverse order you entered and keep the log.`,
      cost: `${gas} per withdrawal transaction`,
      time: '5 minutes a week to log, 20 minutes to unwind',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live view. */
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
      multiple: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's form for data.js: every figure the page shows, farm plan included. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    implied_value_usd: row.implied_value_usd,
    peer_multiple: row.model.peer_multiple,
    peer_count: row.model.peer_count,
    growth_multiplier: row.model.growth_multiplier,
    launch_odds: row.model.launch_odds,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot: fit first, then price the board with it. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const fit = fitModel(snapshot, model);
  const board = buildBoard(snapshot, fit, model);
  const live = liveRows(snapshot);
  const { peers, globalMultiple } = peerTable(snapshot, fit.shrink_k, model.multiple_cap);
  const early = board.filter((r) => !r.watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    odds_buckets: oddsBuckets(snapshot),
    global_multiple: round4(globalMultiple),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
    peers,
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
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
