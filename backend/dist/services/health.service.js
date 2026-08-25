const APP_VERSION = "0.1.0";
const startedAt = Date.now();
export function getHealthStatus() {
    return {
        status: "ok",
        version: APP_VERSION,
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000)
    };
}
//# sourceMappingURL=health.service.js.map