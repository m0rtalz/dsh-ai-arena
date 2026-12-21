/**
 * Catalog wrapper.
 *
 * The single source of truth for every track option. Nothing in this plugin
 * carries its own provider / model / effort list — whatever the user has wired
 * into DSH shows up here, and whatever is broken shows up in `failures`.
 *
 * @module src/catalog.js
 */

const TTL_MS = 30_000;

/** @type {Map<string, { at: number, snapshot: CatalogSnapshot }>} */
const cache = new Map();

/**
 * @typedef {{
 *   at: number,
 *   default: { provider: string, model: string, reasoningEffort?: string } | null,
 *   groups: Array<{
 *     id: string, name: string,
 *     models: Array<{
 *       id: string, name: string, description?: string,
 *       reasoning?: { efforts: Array<{ id: string, name: string, description?: string }>,
 *                     defaultEffort?: string },
 *       badge?: unknown,
 *     }>,
 *   }>,
 *   failures: Array<{ id: string, name: string, message: string }>,
 *   routableProviders: string[],
 * }} CatalogSnapshot
 */

function detach(model) {
  return {
    id: model.id,
    name: model.name ?? model.id,
    description: model.description,
    reasoning: model.reasoning
      ? {
          efforts: (model.reasoning.efforts ?? []).map((e) => ({
            id: e.id,
            name: e.name ?? e.id,
            description: e.description,
          })),
          defaultEffort: model.reasoning.defaultEffort,
        }
      : undefined,
    badge: model.badge,
  };
}

function detachCatalog(raw) {
  return {
    at: Date.now(),
    default: raw.default
      ? {
          provider: raw.default.provider,
          model: raw.default.model,
          reasoningEffort: raw.default.reasoningEffort,
        }
      : null,
    groups: (raw.groups ?? []).map((g) => ({
      id: g.id,
      name: g.name ?? g.id,
      models: (g.models ?? []).map(detach),
    })),
    failures: (raw.failures ?? []).map((f) => ({
      id: f.id,
      name: f.name ?? f.id,
      message: f.message ?? String(f),
    })),
    routableProviders: [...(raw.routableProviders ?? [])],
  };
}

export function invalidate(provider) {
  if (!provider) cache.clear();
  else cache.delete(provider);
}

/**
 * Read a detached catalog snapshot, cached briefly.
 *
 * The same `at` returns the same object reference so the browser half can
 * cheaply decide whether anything changed.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ force?: boolean }} [opts]
 * @returns {Promise<CatalogSnapshot>}
 */
export async function snapshot(ctx, opts = {}) {
  const key = 'root';
  const hit = cache.get(key);
  if (!opts.force && hit && Date.now() - hit.at < TTL_MS) return hit.snapshot;

  const raw = await ctx.modelController.catalog();
  const snap = detachCatalog(raw);
  cache.set(key, { at: snap.at, snapshot: snap });
  return snap;
}

/**
 * The default selection on first open: DeepSeek's first model, else the
 * deployment default. Never invents a model that the catalog does not list.
 */
export function defaultTrackSelection(snap) {
  const deepseek = snap.groups.find((g) => g.id === 'deepseek');
  const group = deepseek ?? snap.groups[0];
  if (!group || group.models.length === 0) return null;

  const model = group.models[0];
  const effort = model.reasoning?.defaultEffort ?? null;
  return { provider: group.id, model: model.id, effort };
}

/** Find one model entry, or undefined when the catalog no longer lists it. */
export function modelOf(snap, provider, modelId) {
  const group = snap.groups.find((g) => g.id === provider);
  if (!group) return undefined;
  return group.models.find((m) => m.id === modelId);
}

/**
 * Display-name snapshot for a track. Stored on the run so historical reports
 * keep their wording after a model is renamed or removed.
 */
export function displayNames(snap, track) {
  const group = snap.groups.find((g) => g.id === track.provider);
  const model = group?.models.find((m) => m.id === track.model);
  const effort = model?.reasoning?.efforts.find((e) => e.id === track.effort);
  return {
    providerName: group?.name ?? track.provider,
    modelName: model?.name ?? track.model,
    effortName: effort?.name ?? (track.effort ?? null),
  };
}

/**
 * Validate a batch of track configurations.
 *
 * Distinguishes three failures a picker must render differently:
 * the provider could not be listed at all, the model is gone, or the chosen
 * reasoning effort is not offered by that model.
 *
 * @returns {Promise<Array<
 *   | { trackId: string, ok: true }
 *   | { trackId: string, ok: false, code: string, message: string,
 *       suggestion?: { effort?: string } }
 * >>}
 */
export async function validateTracks(ctx, tracks, snap) {
  const catalog = snap ?? (await snapshot(ctx));
  const out = [];

  for (const track of tracks) {
    const failed = catalog.failures.find((f) => f.id === track.provider);
    if (failed) {
      out.push({
        trackId: track.id,
        ok: false,
        code: 'PROVIDER_FAILED',
        message: failed.message,
      });
      continue;
    }

    const model = modelOf(catalog, track.provider, track.model);
    if (!model) {
      out.push({
        trackId: track.id,
        ok: false,
        code: 'MODEL_GONE',
        message: `模型 ${track.model} 不在 ${track.provider} 的目录里`,
      });
      continue;
    }

    const efforts = model.reasoning?.efforts ?? [];
    const chosen = track.effort ?? undefined;
    if (chosen && !efforts.some((e) => e.id === chosen)) {
      out.push({
        trackId: track.id,
        ok: false,
        code: 'EFFORT_UNSUPPORTED',
        message: `${model.name} 不支持思考强度 ${chosen}`,
        suggestion: { effort: model.reasoning?.defaultEffort ?? efforts[0]?.id },
      });
      continue;
    }

    // Authoritative check: the adapter decides, not our reading of the catalog.
    if (chosen) {
      try {
        await ctx.llm.resolveCallConfig({
          provider: track.provider,
          model: track.model,
          reasoningEffort: chosen,
        });
      } catch (err) {
        out.push({
          trackId: track.id,
          ok: false,
          code: 'EFFORT_UNSUPPORTED',
          message: err?.message ?? String(err),
          suggestion: { effort: model.reasoning?.defaultEffort ?? efforts[0]?.id },
        });
        continue;
      }
    }

    // Resolve the model through the adapter. This is the only check that
    // catches a provider whose catalog entry exists but whose transport cannot
    // actually serve a request — for example a route with no credential
    // configured. Without it the run starts and every track dies at TRANSPORT.
    try {
      await ctx.llm.resolveModelInfo(track.provider, track.model);
    } catch (err) {
      out.push({
        trackId: track.id,
        ok: false,
        code: 'ROUTE_UNAVAILABLE',
        message: `通道不可用：${err?.message ?? err}`,
      });
      continue;
    }

    out.push({ trackId: track.id, ok: true });
  }

  return out;
}
