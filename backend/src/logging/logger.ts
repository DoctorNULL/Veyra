import fs from "node:fs";
import path from "node:path";
import pino, { type Logger } from "pino";
import { config, paths } from "../config/loadConfig.js";

fs.mkdirSync(paths.logs, { recursive: true });

function createLogger(name: "app" | "test" | "stress" | "security"): Logger {
  const fileDestination = pino.destination({
    dest: path.join(paths.logs, `${name}.log`),
    mkdir: true
  });

  // The app logger also mirrors to stdout so `npm run dev` shows activity live.
  const streams =
    name === "app"
      ? [{ stream: process.stdout }, { stream: fileDestination }]
      : [{ stream: fileDestination }];

  return pino(
    { name: `veyra.${name}`, level: config.backend.logLevel },
    pino.multistream(streams)
  );
}

export const appLogger = createLogger("app");
export const testLogger = createLogger("test");
export const stressLogger = createLogger("stress");
export const securityLogger = createLogger("security");
