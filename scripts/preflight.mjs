#!/usr/bin/env node
// Runs before the dev servers start (see root package.json's "dev"/"dev:full"
// scripts): reads the configured ports (env var / .env / config/local.json /
// config/default.json, in that precedence), validates them, probes each for
// an existing listener, and either prints a clear conflict error and exits
// non-zero, or prints the URLs about to be used. Deliberately a plain Node
// script (no tsx, no TypeScript build step) so it adds no startup latency.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

// Mirrors backend/src/config/loadConfig.ts's parseDotEnv exactly.
function parseDotEnv(content) {
  const result = {};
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

const defaults = readJson(path.join(repoRoot, "config", "default.json"));
const localPath = path.join(repoRoot, "config", "local.json");
const local = fs.existsSync(localPath) ? readJson(localPath) : {};
const envPath = path.join(repoRoot, ".env");
const dotEnv = fs.existsSync(envPath) ? parseDotEnv(fs.readFileSync(envPath, "utf-8")) : {};
const env = { ...dotEnv, ...process.env };

function resolvePort(envKey, section) {
  const raw = env[envKey];
  if (raw !== undefined && raw !== "") {
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
      console.error(`✗ Invalid ${envKey}="${raw}" — must be an integer between 1 and 65535.`);
      process.exit(1);
    }
    return parsed;
  }
  return (local[section] && local[section].port) ?? defaults[section].port;
}

const ports = {
  backend: resolvePort("VEYRA_BACKEND_PORT", "backend"),
  frontend: resolvePort("VEYRA_FRONTEND_PORT", "frontend"),
  mockServer: resolvePort("VEYRA_MOCK_PORT", "mockServer")
};
const host = (local.backend && local.backend.host) ?? defaults.backend.host;

const includeMock = process.argv.includes("--with-mock");
const servicesToCheck = includeMock
  ? ["backend", "frontend", "mockServer"]
  : ["backend", "frontend"];

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => tester.close(() => resolve(true)));
    tester.listen(port, host);
  });
}

const results = await Promise.all(
  servicesToCheck.map(async (name) => ({ name, port: ports[name], free: await isPortFree(ports[name]) }))
);
const conflicts = results.filter((r) => !r.free);

if (conflicts.length > 0) {
  console.error("✗ Port conflict detected:\n");
  for (const conflict of conflicts) {
    console.error(`  ${conflict.name} port ${conflict.port} is already in use.`);
  }
  console.error(
    "\nFree the port(s) above, or change them via a VEYRA_*_PORT environment variable, .env, or config/local.json, then try again."
  );
  process.exit(1);
}

console.log("Veyra starting…\n");
console.log(`Frontend:\nhttp://localhost:${ports.frontend}\n`);
console.log(`Backend:\nhttp://localhost:${ports.backend}\n`);
if (includeMock) {
  console.log(`Mock API:\nhttp://localhost:${ports.mockServer}\n`);
}
