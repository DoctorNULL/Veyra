import http from "node:http";
import { pathToFileURL } from "node:url";
import { config } from "../../src/config/loadConfig.js";

/**
 * A fixture HTTP server exercising every built-in assertion type (Phase 6),
 * so both automated tests and manual browser verification can run against
 * real HTTP without any external API dependency (per CLAUDE.md). Reused
 * exactly like `TestServer` — start it, point requests at its routes.
 *
 * Routes:
 *   GET  /ok               200 JSON {"status":"ok","id":1,"name":"widget"}
 *   GET  /not-found        404 JSON {"error":"not found"}
 *   GET  /server-error     500 JSON {"error":"boom"}
 *   GET  /headers          200, header X-Custom-Header: hello-veyra
 *   GET  /schema-mismatch  200 JSON {"id":"not-a-number","name":42}
 *   GET  /text             200 text/plain "hello veyra"
 *   GET  /delay/:ms        waits min(ms,5000)ms, then 200 JSON {"waited":ms}
 *   GET  /jitter           waits a random 5-40ms, then 200 JSON {"status":"ok"} — Phase 7 stress verification target with a non-flat latency distribution
 *   POST /echo             200 JSON {method, headers, body}
 */
export const mockAssertionServerHandler: http.RequestListener = (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const { pathname } = url;

  function json(status: number, body: unknown, headers: Record<string, string> = {}): void {
    const payload = JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(payload);
  }

  if (req.method === "GET" && pathname === "/ok") {
    return json(200, { status: "ok", id: 1, name: "widget" });
  }

  if (req.method === "GET" && pathname === "/not-found") {
    return json(404, { error: "not found" });
  }

  if (req.method === "GET" && pathname === "/server-error") {
    return json(500, { error: "boom" });
  }

  if (req.method === "GET" && pathname === "/headers") {
    return json(200, { status: "ok" }, { "X-Custom-Header": "hello-veyra" });
  }

  if (req.method === "GET" && pathname === "/schema-mismatch") {
    return json(200, { id: "not-a-number", name: 42 });
  }

  if (req.method === "GET" && pathname === "/text") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("hello veyra");
    return;
  }

  const delayMatch = pathname.match(/^\/delay\/(\d+)$/);
  if (req.method === "GET" && delayMatch) {
    const requested = Number(delayMatch[1]);
    const waited = Math.min(requested, 5000);
    setTimeout(() => json(200, { waited }), waited);
    return;
  }

  if (req.method === "GET" && pathname === "/jitter") {
    const waited = 5 + Math.random() * 35;
    setTimeout(() => json(200, { status: "ok" }), waited);
    return;
  }

  if (req.method === "POST" && pathname === "/echo") {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      json(200, {
        method: req.method,
        headers: req.headers,
        body: Buffer.concat(chunks).toString("utf-8")
      });
    });
    return;
  }

  json(404, { error: "no such mock route" });
};

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMainModule) {
  const server = http.createServer(mockAssertionServerHandler);
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `✗ Port ${config.mockServer.port} is already in use. Set VEYRA_MOCK_PORT (environment variable, .env, or config/local.json) to a different port and try again.`
      );
      process.exit(1);
    }
    throw err;
  });
  server.listen(config.mockServer.port, "127.0.0.1", () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : "?";
    console.log(`Mock assertion server listening at http://127.0.0.1:${port}`);
  });
}
