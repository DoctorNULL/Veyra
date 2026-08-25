import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(__dirname, "..");
const defaultConfig = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "config", "default.json"), "utf-8")
);
const localConfigPath = path.join(repoRoot, "config", "local.json");
const localConfig = fs.existsSync(localConfigPath)
  ? JSON.parse(fs.readFileSync(localConfigPath, "utf-8"))
  : {};

// Minimal .env parser — mirrors backend/src/config/loadConfig.ts's parseDotEnv.
// Duplicated rather than imported: this file runs standalone, outside the
// backend workspace, before either workspace's TypeScript is built.
function parseDotEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key) result[key] = value;
  }
  return result;
}

const envPath = path.join(repoRoot, ".env");
const dotEnv = fs.existsSync(envPath) ? parseDotEnv(fs.readFileSync(envPath, "utf-8")) : {};
const effectiveEnv: Record<string, string | undefined> = { ...dotEnv, ...process.env };

function portFromEnv(key: string): number | undefined {
  const raw = effectiveEnv[key];
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

const backendPort =
  portFromEnv("VEYRA_BACKEND_PORT") ?? localConfig.backend?.port ?? defaultConfig.backend.port;
const frontendPort =
  portFromEnv("VEYRA_FRONTEND_PORT") ?? localConfig.frontend?.port ?? defaultConfig.frontend.port;

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: frontendPort,
    strictPort: true,
    proxy: {
      "/api": `http://127.0.0.1:${backendPort}`
    }
  },
  preview: {
    host: "127.0.0.1",
    port: frontendPort,
    strictPort: true,
    proxy: {
      "/api": `http://127.0.0.1:${backendPort}`
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/setupTests.ts"],
    include: ["src/**/*.test.tsx", "src/**/*.test.ts"]
  }
});
