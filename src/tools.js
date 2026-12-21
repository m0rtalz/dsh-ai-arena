/**
 * Model-facing tools.
 *
 * Kept deliberately small for v1: the UI is the primary surface, and these
 * exist so a task can be launched from the conversation when that is more
 * convenient than opening a panel.
 *
 * @module src/tools.js
 */

export function registerArenaTools(ctx, service) {
  const disposers = [];

  disposers.push(
    ctx.tools.register({
      name: 'arena_catalog',
      description:
        'List every model currently wired into this DSH instance, grouped by provider, ' +
        'with the reasoning efforts each model accepts. Use this to pick arena tracks.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      async execute() {
        const snap = await service.getCatalog(true);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  default: snap.default,
                  groups: snap.groups.map((g) => ({
                    id: g.id,
                    name: g.name,
                    models: g.models.map((m) => ({
                      id: m.id,
                      name: m.name,
                      efforts: m.reasoning?.efforts.map((e) => e.id) ?? null,
                      defaultEffort: m.reasoning?.defaultEffort ?? null,
                    })),
                  })),
                  failures: snap.failures,
                },
                null,
                2,
              ),
            },
          ],
        };
      },
    }),
  );

  disposers.push(
    ctx.tools.register({
      name: 'arena_list_runs',
      description: 'List arena runs started in this DSH session, newest first.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      async execute() {
        return {
          content: [
            { type: 'text', text: JSON.stringify(service.listRuns(), null, 2) },
          ],
        };
      },
    }),
  );

  return () => {
    for (const d of disposers) {
      try {
        d?.();
      } catch {
        /* ignore */
      }
    }
  };
}
