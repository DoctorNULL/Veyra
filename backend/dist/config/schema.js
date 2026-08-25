import { z } from "zod";
export const configSchema = z.object({
    backend: z.object({
        port: z.number().int().positive(),
        host: z.string().min(1),
        logLevel: z.enum(["debug", "info", "warn", "error"])
    }),
    frontend: z.object({
        port: z.number().int().positive()
    }),
    mockServer: z.object({
        port: z.number().int().positive()
    }),
    /** The "Global" level of the TLS-verification precedence (Phase 12) — the
     *  factory default a brand-new project's `settings.verifyTls` is seeded
     *  with. Not a live per-request fallback: once a project exists, its own
     *  `settings.verifyTls` is authoritative at that tier (see
     *  services/tlsResolution.ts). */
    security: z.object({
        verifyTlsDefault: z.boolean()
    }),
    storage: z.object({
        projectsDir: z.string().min(1),
        reportsDir: z.string().min(1),
        logsDir: z.string().min(1),
        databaseFile: z.string().min(1)
    })
});
//# sourceMappingURL=schema.js.map