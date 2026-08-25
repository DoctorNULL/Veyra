import { execFile } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../..");
const preflightScript = path.join(repoRoot, "scripts", "preflight.mjs");

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function runPreflight(env: Record<string, string>, args: string[] = []): Promise<RunResult> {
  try {
    const { stdout, stderr } = await execFileAsync("node", [preflightScript, ...args], {
      env: { ...process.env, ...env }
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const err = error as { code?: number; stdout?: string; stderr?: string };
    return { code: err.code ?? 1, stdout: err.stdout ?? "", stderr: err.stderr ?? "" };
  }
}

function listenOn(port: number): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

function close(server: net.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

describe("preflight.mjs", () => {
  it("prints the intended URLs and exits 0 when all configured ports are free", async () => {
    const result = await runPreflight({
      VEYRA_BACKEND_PORT: "39101",
      VEYRA_FRONTEND_PORT: "39102",
      VEYRA_MOCK_PORT: "39103"
    });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("http://localhost:39101");
    expect(result.stdout).toContain("http://localhost:39102");
  });

  it("exits non-zero and names the busy port when a configured port is already in use", async () => {
    const server = await listenOn(39111);
    try {
      const result = await runPreflight({
        VEYRA_BACKEND_PORT: "39111",
        VEYRA_FRONTEND_PORT: "39112",
        VEYRA_MOCK_PORT: "39113"
      });

      expect(result.code).not.toBe(0);
      expect(result.stderr).toContain("Port conflict detected");
      expect(result.stderr).toContain("backend port 39111");
    } finally {
      await close(server);
    }
  });

  it("rejects a non-numeric port env var with a clear message", async () => {
    const result = await runPreflight({ VEYRA_BACKEND_PORT: "not-a-port" });

    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('Invalid VEYRA_BACKEND_PORT="not-a-port"');
  });

  it("also checks the mock server port when --with-mock is passed", async () => {
    const server = await listenOn(39121);
    try {
      const result = await runPreflight(
        { VEYRA_BACKEND_PORT: "39122", VEYRA_FRONTEND_PORT: "39123", VEYRA_MOCK_PORT: "39121" },
        ["--with-mock"]
      );

      expect(result.code).not.toBe(0);
      expect(result.stderr).toContain("mockServer port 39121");
    } finally {
      await close(server);
    }
  });
});
