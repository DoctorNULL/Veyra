import https from "node:https";
import type { AddressInfo } from "node:net";

/**
 * A throwaway HTTPS server using a self-signed certificate for `localhost`,
 * so TLS-verification tests (Phase 12) exercise real certificate rejection/
 * acceptance instead of mocking axios's TLS handling — mirrors `TestServer`'s
 * plain-HTTP equivalent (spec Section 52's "real servers, not mocks" precedent).
 *
 * The key/cert below are a long-lived (20-year), non-secret, throwaway pair
 * generated once with `openssl req -x509 -newkey rsa:2048 -days 7300 -nodes
 * -subj "/CN=localhost"` — safe to commit since nothing real is ever
 * protected by it.
 */
const SELF_SIGNED_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDXzM6JRRvIFjmn
Oly6wZDLWt/Wi38v2WWcb3mZHNlgG9aKpuEwpoR25SGbm/HG7bPTUOkDhuVD53vl
QF8b1aBanBOMUKmaQoumI1l8yUHQvFyT0sXphQS8KKh4a2SbptOj1pWalAuOxdz5
0jws7xuqNu/njCPgZJr98KFgDcp4cVZYzrvZTB+toki0lGKDHTcDyUIEUztA7uwF
67uvku12zMwsxy8ivuZ+0kS3DXXIIP2iZfVwtknpAlxFVAG6Sq6h9eKGa0cRKQ2z
m8Um4q6XWcgrATto2lmWJFBD8ZiEc70mrigHwli/QsiGqOICmukh3sdfBfBWVo/w
GTA5rXEdAgMBAAECggEAaMRUrQ3xG+W2XbqW1FAvBJr8usMEn21SyGzSQwRfgCpj
sPKttxnQi4xYEZzW93XlbL0GMyElYx8Z5kWnJvNCo1rMnr12aZ7O/3x/8HYgzr7z
zwxv6xwaHWM7zyKMOIj4jL0b6mzfY5Qp4NsxPbtj2fJL7ET8Ee+l040kO2bWmju/
OmZzSyU7VBC8/rxfSTzMCUBS/3lTndHkaXoId/ni+9TF3vMXcWnU5ARPiIG6HGDZ
WdqvXlRWq97GNy587Z1m4dTda70YGbFCCvizuv9KJCr2YI2NBda20ExWlvdZu66M
7TMOU70yrXCKvdrX5fljFMxgsDBHQjJTVbQFnzEavQKBgQD6dl2VC9UCDry9MTCz
Fy1JFNKd+2V5XjVa1dRM3M6RSM79R3TRMKwWLKXl7O1HfsLsBcGQSoc/XsKNAbFP
FZu541EtrrPgZzwBql2MU0jzjVguwSq0qL5G87EShZdTSCz064xQpYIExLSNJCfo
3bmhXzXHRuUTz0afikomnZnW2wKBgQDckj/+LnjLI3yDB2fJ3S0X0AP8sg2mqjCC
bbI/Jo4rpfvMkI6rLupMtJ1bI1yoYD4aqoFSHLdIyEW7Fcy+0vo/IuH1bFJ3EDIq
FgvbOL8s94oxKkZq6ofFf1HufOYWpAcNhneXbXzCH58u93JnZFpKulY+QuCJuvRQ
FKVO7KKtZwKBgQC1/yjFU1G3KwpO192xZVgM0Mqy7aiw5poSpWqdZ53ayHNQbIog
MCP8APmT9/P7jcsKQqyCswVQMQVh/Sbgdq0wCFRGw7oFiD58X1WW0DYkdELtxoPH
vw509ENpWBW7+KhiWH8fYwT1fhJMtUci2Ws4Lb0gTw3KtUV2TMDRCphtHQKBgQCG
QdMH0Zue8kuwqcpH+gOfkfNLVcmvX7pFOaYcgEhbUx3wRzFACz98TxfUyLJ2npZO
vugWZfo+KAEhvkQxBtRhp8boDvYnGMmgCmlPF7xuD4KjKHtSSs03rqbdRlL7Bv5w
AiA7IN6mfn7zJJUTT+cRw1gJb8WisBRTxi1U2/6tEwKBgBSm/TuHuMNNKpIB9n6p
tJ+bcdc/brKXvB4pc0wFPgxHVMo2nQSjI6T+BXt2UVdcex7rN+nbeAdoGEXpDWD3
WIpsxTgTuXzNcwH4p5svnsA8BoXpB0SWfBbYd0aq2gMwxjrH5eEUpZHmDqDYWjIk
JLivpvscIf1mar+08LBTbaSS
-----END PRIVATE KEY-----
`;

const SELF_SIGNED_CERT = `-----BEGIN CERTIFICATE-----
MIIDCTCCAfGgAwIBAgIUJn2IWuCMmWeyB6Z4P/dsq+3B7Z0wDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJbG9jYWxob3N0MB4XDTI2MDgyNTE2MzY0OVoXDTQ2MDgy
MDE2MzY0OVowFDESMBAGA1UEAwwJbG9jYWxob3N0MIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEA18zOiUUbyBY5pzpcusGQy1rf1ot/L9llnG95mRzZYBvW
iqbhMKaEduUhm5vxxu2z01DpA4blQ+d75UBfG9WgWpwTjFCpmkKLpiNZfMlB0Lxc
k9LF6YUEvCioeGtkm6bTo9aVmpQLjsXc+dI8LO8bqjbv54wj4GSa/fChYA3KeHFW
WM672UwfraJItJRigx03A8lCBFM7QO7sBeu7r5LtdszMLMcvIr7mftJEtw11yCD9
omX1cLZJ6QJcRVQBukquofXihmtHESkNs5vFJuKul1nIKwE7aNpZliRQQ/GYhHO9
Jq4oB8JYv0LIhqjiAprpId7HXwXwVlaP8BkwOa1xHQIDAQABo1MwUTAdBgNVHQ4E
FgQUmfa2ci0p+VHvsMHh3oWsEh5RZqowHwYDVR0jBBgwFoAUmfa2ci0p+VHvsMHh
3oWsEh5RZqowDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAwStV
CFWqodaUGQYEaTmPUDqQLb0AT47pSH2bvDQiIF9AX1A96qWnGQQwpqZfFzLj7ecb
+w8Lrj0cslxB8QU1qPOham27JzI8nsE7UJo2sIjxAqqQtZaiavVksa90yXASFF+e
gavEPzQQDO9vtv6FwoIjUVPfFeEF2NRDqJJNCjKUNOC0Z9bGQRkgogV8v3T7CQp0
4IlUmNb4i+Z0vy1WIbsGt36Q0RLv2pxBbI0Pzsf3iXG/77KSaWmS33P9eXUNol+j
qjR8CRxc1MTvYn6A+NyicRmP2SrhGL42JDSBHc/vvn0pjoMEK4UNRlAewCN07C7P
FMnjiXCbMennYjtbMw==
-----END CERTIFICATE-----
`;

export class SelfSignedTestServer {
  private constructor(
    private readonly server: https.Server,
    readonly url: string
  ) {}

  static async start(handler: https.RequestListener): Promise<SelfSignedTestServer> {
    const server = https.createServer({ key: SELF_SIGNED_KEY, cert: SELF_SIGNED_CERT }, handler);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return new SelfSignedTestServer(server, `https://127.0.0.1:${port}`);
  }

  async close(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}
