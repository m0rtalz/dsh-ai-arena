/**
 * Pricing — always an estimate, never a guess dressed up as a fact.
 *
 * DSH exposes no general cost service, so this table is community reference
 * data. A model with no entry reports `null`; the UI renders an em dash, never
 * a zero, because a zero reads as "free" and that would be a lie.
 *
 * @module src/pricing.js
 */

/** Seed table. Prices are USD per 1M tokens, community-sourced. */
const SEED = [
  // provider, model prefix, in, out, cacheRead, cacheWrite
  ['deepseek', 'deepseek-v4', 0.28, 0.42, 0.028, 0.28],
  ['deepseek', 'deepseek-chat', 0.27, 1.1, 0.07, 0.27],
  ['deepseek', 'deepseek-reasoner', 0.55, 2.19, 0.14, 0.55],
];

/**
 * @param {string} provider
 * @param {string} model
 * @returns {{ in: number, out: number, cacheRead: number, cacheWrite: number,
 *             source: string } | null}
 */
export function priceOf(provider, model) {
  for (const [p, prefix, inP, outP, crP, cwP] of SEED) {
    if (p !== provider) continue;
    if (!String(model).startsWith(prefix)) continue;
    return {
      in: inP,
      out: outP,
      cacheRead: crP,
      cacheWrite: cwP,
      source: 'community-reference',
    };
  }
  return null;
}

/**
 * @returns {{ currency: string, amount: number|null, basis: string }}
 */
export function computeCost(enabled, track) {
  if (!enabled) return { currency: 'USD', amount: null, basis: 'disabled' };

  const price = priceOf(track.provider, track.model);
  if (!price) return { currency: 'USD', amount: null, basis: 'unknown' };

  const u = track.usage ?? {};
  const per = (tokens, rate) => ((tokens ?? 0) / 1e6) * rate;
  const amount =
    per(u.input, price.in) +
    per(u.output, price.out) +
    per(u.cacheRead, price.cacheRead) +
    per(u.cacheWrite, price.cacheWrite);

  return {
    currency: 'USD',
    amount: Number(amount.toFixed(6)),
    basis: 'estimated',
    source: price.source,
  };
}
