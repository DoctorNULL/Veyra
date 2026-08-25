import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A throwaway HTTP server for engine tests, so the executor's real network
 * behaviour (status codes, headers, timing, timeouts) is exercised without
 * depending on the internet or a third-party API (spec Section 52).
 */
export class TestServer {
  private constructor(
    private readonly server: http.Server,
    readonly url: string
  ) {}

  static async start(handler: http.RequestListener): Promise<TestServer> {
    const server = http.createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return new TestServer(server, `http://127.0.0.1:${port}`);
  }

  async close(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}
