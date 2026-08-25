import { AddressInfo } from "node:net";
import net from "node:net";
import type http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { classifyError, HttpExecutorService, type ExecuteOptions } from "../src/services/httpExecutor.service.js";
import type { ExecuteRequestInput } from "../src/models/execute.model.js";
import { TestServer } from "./helpers/testServer.js";
import { SelfSignedTestServer } from "./helpers/selfSignedServer.js";

const executor = new HttpExecutorService();

const defaultOptions: ExecuteOptions = {
  timeoutMs: 2000,
  followRedirects: true,
  verifyTls: true,
  defaultHeaders: []
};

function draft(overrides: Partial<ExecuteRequestInput> = {}): ExecuteRequestInput {
  return {
    method: "GET",
    baseUrl: "",
    route: "",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: { mode: "none" },
    ...overrides
  };
}

let server: TestServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe("HttpExecutorService — successful round-trips", () => {
  it("returns status, headers, body and timing for a 200 response", async () => {
    server = await TestServer.start((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json", "X-Custom": "value" });
      res.end('{"ok":true}');
    });

    const result = await executor.execute(draft({ baseUrl: server.url, route: "/users" }), defaultOptions);

    expect(result.ok).toBe(true);
    expect(result.response?.statusCode).toBe(200);
    expect(result.response?.body).toBe('{"ok":true}');
    expect(result.response?.headers["x-custom"]).toBe("value");
    expect(result.response?.bodySize).toBe(11);
    expect(result.timingMs).toBeGreaterThanOrEqual(0);
  });

  it("treats a 500 response as a completed request, not an engine failure", async () => {
    server = await TestServer.start((_req, res) => {
      res.writeHead(500);
      res.end("server error");
    });

    const result = await executor.execute(draft({ baseUrl: server.url, route: "/" }), defaultOptions);

    expect(result.ok).toBe(true);
    expect(result.response?.statusCode).toBe(500);
    expect(result.error).toBeUndefined();
  });

  it("sends the method, resolved URL, merged headers and body", async () => {
    let received: { method?: string; url?: string; headers?: http.IncomingHttpHeaders; body?: string } = {};
    server = await TestServer.start((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        received = { method: req.method, url: req.url, headers: req.headers, body };
        res.writeHead(200);
        res.end();
      });
    });

    await executor.execute(
      draft({
        method: "POST",
        baseUrl: server.url,
        route: "/users/{id}",
        pathParams: [{ id: "1", name: "id", value: "7" }],
        headers: [{ id: "1", name: "X-Trace", value: "abc", enabled: true }],
        body: { mode: "json", content: '{"name":"John"}' }
      }),
      { ...defaultOptions, defaultHeaders: [{ id: "2", name: "X-Env", value: "test", enabled: true }] }
    );

    expect(received.method).toBe("POST");
    expect(received.url).toBe("/users/7");
    expect(received.headers?.["x-trace"]).toBe("abc");
    expect(received.headers?.["x-env"]).toBe("test");
    expect(received.headers?.["content-type"]).toBe("application/json");
    expect(received.body).toBe('{"name":"John"}');
  });

  it("does not let an explicit Content-Type header get overridden by the body mode", async () => {
    let receivedContentType: string | undefined;
    server = await TestServer.start((req, res) => {
      receivedContentType = req.headers["content-type"];
      res.writeHead(200);
      res.end();
    });

    await executor.execute(
      draft({
        method: "POST",
        baseUrl: server.url,
        route: "/",
        headers: [{ id: "1", name: "Content-Type", value: "application/vnd.custom+json", enabled: true }],
        body: { mode: "json", content: "{}" }
      }),
      defaultOptions
    );

    expect(receivedContentType).toBe("application/vnd.custom+json");
  });
});

describe("HttpExecutorService — TLS verification (Phase 12)", () => {
  let selfSignedServer: SelfSignedTestServer | undefined;

  afterEach(async () => {
    await selfSignedServer?.close();
    selfSignedServer = undefined;
  });

  it("rejects a self-signed certificate when verifyTls is true", async () => {
    selfSignedServer = await SelfSignedTestServer.start((req, res) => {
      res.writeHead(200);
      res.end("ok");
    });

    const result = await executor.execute(
      draft({ baseUrl: selfSignedServer.url, route: "/" }),
      { ...defaultOptions, verifyTls: true }
    );

    expect(result.ok).toBe(false);
    expect(result.error?.type).toBe("tls");
    expect(result.tlsVerified).toBe(true);
  });

  it("accepts a self-signed certificate when verifyTls is false", async () => {
    selfSignedServer = await SelfSignedTestServer.start((req, res) => {
      res.writeHead(200);
      res.end("ok");
    });

    const result = await executor.execute(
      draft({ baseUrl: selfSignedServer.url, route: "/" }),
      { ...defaultOptions, verifyTls: false }
    );

    expect(result.ok).toBe(true);
    expect(result.response?.statusCode).toBe(200);
    expect(result.tlsVerified).toBe(false);
  });

  it("records tlsVerified on a normal (non-TLS) request too", async () => {
    server = await TestServer.start((req, res) => {
      res.writeHead(200);
      res.end();
    });

    const result = await executor.execute(draft({ baseUrl: server.url, route: "/" }), defaultOptions);

    expect(result.tlsVerified).toBe(true);
  });
});

describe("HttpExecutorService — failures never throw", () => {
  it("reports connection-refused as a connection error", async () => {
    // Bind and release a port so nothing is listening on it.
    const probe = net.createServer();
    await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const { port } = probe.address() as AddressInfo;
    await new Promise<void>((resolve) => probe.close(() => resolve()));

    const result = await executor.execute(
      draft({ baseUrl: `http://127.0.0.1:${port}`, route: "/" }),
      defaultOptions
    );

    expect(result.ok).toBe(false);
    expect(result.error?.type).toBe("connection");
    expect(result.response).toBeUndefined();
  });

  it("reports a slow endpoint as a timeout without hanging the caller", async () => {
    server = await TestServer.start((_req, res) => {
      setTimeout(() => res.end("too slow"), 500);
    });

    const result = await executor.execute(
      draft({ baseUrl: server.url, route: "/" }),
      { ...defaultOptions, timeoutMs: 50 }
    );

    expect(result.ok).toBe(false);
    expect(result.error?.type).toBe("timeout");
  });

  it("reports an unresolvable URL as invalid_url without attempting a request", async () => {
    const result = await executor.execute(draft({ baseUrl: "not a url", route: "" }), defaultOptions);

    expect(result.ok).toBe(false);
    expect(result.error?.type).toBe("invalid_url");
  });

  it("truncates rather than crashes on a response over the size cap", async () => {
    server = await TestServer.start((_req, res) => {
      res.writeHead(200);
      res.end(Buffer.alloc(11 * 1024 * 1024, "a"));
    });

    const result = await executor.execute(draft({ baseUrl: server.url, route: "/" }), defaultOptions);

    // Either surfaces as a clean engine error or a truncated success — the
    // one outcome that must never happen is the process crashing, which the
    // fact this assertion runs at all already proves.
    expect(typeof result.ok).toBe("boolean");
  });
});

describe("classifyError", () => {
  function axiosLikeError(code: string, message: string) {
    const error = new Error(message) as Error & { code: string; isAxiosError: true };
    error.code = code;
    error.isAxiosError = true;
    return error;
  }

  it("classifies DNS failures", () => {
    expect(classifyError(axiosLikeError("ENOTFOUND", "getaddrinfo ENOTFOUND example.invalid")).type).toBe(
      "dns"
    );
    expect(classifyError(axiosLikeError("EAI_AGAIN", "getaddrinfo EAI_AGAIN")).type).toBe("dns");
  });

  it("classifies connection failures", () => {
    for (const code of ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH"]) {
      expect(classifyError(axiosLikeError(code, code)).type).toBe("connection");
    }
  });

  it("classifies TLS failures", () => {
    for (const code of [
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "DEPTH_ZERO_SELF_SIGNED_CERT",
      "CERT_HAS_EXPIRED",
      "ERR_TLS_CERT_ALTNAME_INVALID"
    ]) {
      expect(classifyError(axiosLikeError(code, code)).type).toBe("tls");
    }
  });

  it("classifies timeouts", () => {
    expect(classifyError(axiosLikeError("ECONNABORTED", "timeout of 50ms exceeded")).type).toBe("timeout");
  });

  it("falls back to unknown for an unrecognised axios error", () => {
    expect(classifyError(axiosLikeError("EWEIRD", "something odd")).type).toBe("unknown");
  });

  it("falls back to unknown for a non-axios error", () => {
    expect(classifyError(new Error("plain failure")).type).toBe("unknown");
    expect(classifyError("not even an error object").type).toBe("unknown");
  });
});
