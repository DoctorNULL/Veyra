import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configSchema } from "./schema.js";
// This file lives at <repoRoot>/backend/src/config (dev) or <repoRoot>/backend/dist/config (build).
// Either way it is two directories inside backend/, so three levels up reaches the repo root.
const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(currentDir, "../../..");
function readJson(filePath) {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}
/**
 * Minimal `.env` parser (KEY=VALUE lines, `#` comments, optional quotes) —
 * consistent with this codebase's existing precedent (cookieJar.ts,
 * randomValues.ts) of a small hand-written implementation over a dependency
 * for something this size.
 */
export function parseDotEnv(content) {
    const result = {};
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#"))
            continue;
        const eq = line.indexOf("=");
        if (eq === -1)
            continue;
        const key = line.slice(0, eq).trim();
        let value = line.slice(eq + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (key)
            result[key] = value;
    }
    return result;
}
function loadDotEnvFile(filePath) {
    if (!fs.existsSync(filePath))
        return {};
    return parseDotEnv(fs.readFileSync(filePath, "utf-8"));
}
/** `config/local.json` overrides `config/default.json`, section by section. */
export function mergeConfigs(defaults, local) {
    return {
        backend: { ...defaults.backend, ...local.backend },
        frontend: { ...defaults.frontend, ...local.frontend },
        mockServer: { ...defaults.mockServer, ...local.mockServer },
        security: { ...defaults.security, ...local.security },
        storage: { ...defaults.storage, ...local.storage }
    };
}
const PORT_ENV_KEYS = {
    VEYRA_BACKEND_PORT: ["backend", "port"],
    VEYRA_FRONTEND_PORT: ["frontend", "port"],
    VEYRA_MOCK_PORT: ["mockServer", "port"]
};
/**
 * Environment variables (real `process.env`, or `.env`) are the
 * highest-precedence override for the three configurable ports — read
 * before `config/local.json` or `config/default.json` are ever consulted.
 */
export function applyPortEnvOverrides(merged, env) {
    const result = {
        backend: { ...merged.backend },
        frontend: { ...merged.frontend },
        mockServer: { ...merged.mockServer },
        security: { ...merged.security },
        storage: { ...merged.storage }
    };
    for (const [envKey, [section, field]] of Object.entries(PORT_ENV_KEYS)) {
        const raw = env[envKey];
        if (raw === undefined || raw === "")
            continue;
        const parsed = Number(raw);
        if (!Number.isInteger(parsed) || parsed <= 0) {
            throw new Error(`Invalid ${envKey}="${raw}" — must be a positive integer.`);
        }
        result[section] = { ...result[section], [field]: parsed };
    }
    return result;
}
function loadRawConfig() {
    const defaultPath = path.join(repoRoot, "config", "default.json");
    const localPath = path.join(repoRoot, "config", "local.json");
    const envPath = path.join(repoRoot, ".env");
    const defaults = readJson(defaultPath);
    const local = fs.existsSync(localPath) ? readJson(localPath) : {};
    const merged = mergeConfigs(defaults, local);
    const dotEnv = loadDotEnvFile(envPath);
    const effectiveEnv = { ...dotEnv, ...process.env }; // a real env var always wins over .env
    return applyPortEnvOverrides(merged, effectiveEnv);
}
export const config = configSchema.parse(loadRawConfig());
export const paths = {
    projects: path.join(repoRoot, config.storage.projectsDir),
    reports: path.join(repoRoot, config.storage.reportsDir),
    logs: path.join(repoRoot, config.storage.logsDir),
    database: path.join(repoRoot, config.storage.databaseFile)
};
//# sourceMappingURL=loadConfig.js.map