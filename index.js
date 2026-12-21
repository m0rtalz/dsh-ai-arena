/**
 * dsh-ai-arena — Host half.
 *
 * Wires the Arena capability into the running Harness: the model catalog the
 * track picker reads, the preflight that refuses unrunnable tracks, the run
 * workspace layout, the per-track executor that opens one ordinary Session per
 * track, and the HTTP routes the browser half consumes.
 *
 * Every facility is reached through `ctx` and only the ones this plugin cannot
 * live without are declared in `inject`, so a composition that omits the rest
 * degrades a feature rather than failing the plugin.
 *
 * No `Config` export on purpose: a row's `config` only needs a schema when the
 * plugin wants validation and a settings form, and declaring one requires a
 * schemastery import that this bundle does not ship. The two knobs are read
 * defensively from whatever mapping the patch provides.
 *
 * @module index.js
 */

import { registerArenaRoutes } from './src/routes.js';
import { arenaService } from './src/service.js';

export const name = 'ai-arena';

export const inject = ['modelController', 'llm', 'agents'];

export function apply(ctx, config) {
  const cfg = config && typeof config === 'object' ? config : {};
  const rawTimeout = Number(cfg.perTrackTimeoutMs);

  const options = {
    pricingEnabled: cfg.pricingEnabled !== false,
    // Unset, non-numeric, or non-positive means "no deadline at all" — the
    // track runs until the agent goes idle.
    perTrackTimeoutMs: Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : null,
  };

  const service = arenaService(ctx, options);

  ctx.effect(() => registerArenaRoutes(ctx, service), 'arena routes');

  // Optional: live deltas for the charts. Absent services degrade to polling.
  ctx.inject(['webServer'], () => {
    service.markRouteCapable(true);
  });

  return service;
}
