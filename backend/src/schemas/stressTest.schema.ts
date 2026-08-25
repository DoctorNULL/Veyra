import { z } from "zod";

/**
 * Spec / Phase 7: load pattern shapes. "Soak" is not a distinct pattern here —
 * it's a `constant` pattern run for a long duration, presented as a UI preset
 * (see PATTERNS.md) rather than a structurally-identical fourth schema variant.
 */
export const stressPatternSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("constant"),
    concurrency: z.number().int().positive().max(500),
    durationSec: z.number().int().positive().max(3600)
  }),
  z.object({
    type: z.literal("ramp"),
    startConcurrency: z.number().int().min(0).max(500),
    endConcurrency: z.number().int().positive().max(500),
    rampSec: z.number().int().positive().max(3600),
    /** How long to hold at endConcurrency after the ramp completes. */
    holdSec: z.number().int().min(0).max(3600).default(0)
  }),
  z.object({
    type: z.literal("spike"),
    baseConcurrency: z.number().int().min(0).max(500),
    spikeConcurrency: z.number().int().positive().max(500),
    spikeAtSec: z.number().int().min(0).max(3600),
    spikeDurationSec: z.number().int().positive().max(3600),
    totalDurationSec: z.number().int().positive().max(3600)
  })
]);

export type StressPattern = z.infer<typeof stressPatternSchema>;
export type StressPatternType = StressPattern["type"];

export const stressAlertRulesSchema = z.object({
  maxErrorRatePercent: z.number().min(0).max(100).nullable().default(null),
  maxP99LatencyMs: z.number().positive().nullable().default(null)
});

export type StressAlertRules = z.infer<typeof stressAlertRulesSchema>;

export const stressConfigSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
  name: z.string().trim().min(1, "Stress config name is required").max(200),
  pattern: stressPatternSchema,
  alertRules: stressAlertRulesSchema.default({}),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type StressConfig = z.infer<typeof stressConfigSchema>;

const stressConfigDraftSchema = stressConfigSchema.omit({ id: true, createdAt: true, updatedAt: true });

// Never wrap in .partial() here — see updateRequestSchema's comment in
// request.schema.ts for why that would silently drop every .default().
export const createStressConfigSchema = stressConfigDraftSchema;

export const updateStressConfigSchema = stressConfigDraftSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "No changes supplied" }
);

export const runStressTestSchema = z.object({
  stressConfigId: z.string().uuid()
});
