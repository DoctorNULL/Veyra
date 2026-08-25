const APP_VERSION = "0.1.0";
const startedAt = Date.now();

export interface HealthStatus {
  status: "ok";
  version: string;
  uptimeSeconds: number;
}

export function getHealthStatus(): HealthStatus {
  return {
    status: "ok",
    version: APP_VERSION,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000)
  };
}
