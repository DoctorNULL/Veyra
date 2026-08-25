import fs from "node:fs";
import { createApp } from "./app.js";
import { config, paths } from "../config/loadConfig.js";
import { appLogger } from "../logging/logger.js";
import { openDatabase } from "../repositories/database.js";
fs.mkdirSync(paths.projects, { recursive: true });
fs.mkdirSync(paths.reports, { recursive: true });
// Opening the database applies any pending migrations. Execution history
// starts writing here in Phase 6.
const db = openDatabase(paths.database);
appLogger.info(`Database ready at ${paths.database}`);
const app = createApp({
    projectsDir: paths.projects,
    db,
    reportsDir: paths.reports,
    verifyTlsDefault: config.security.verifyTlsDefault
});
const server = app.listen(config.backend.port, config.backend.host, () => {
    const url = `http://${config.backend.host}:${config.backend.port}`;
    appLogger.info(`Veyra backend listening at ${url}`);
    console.log(`Veyra backend listening at ${url}`);
});
server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
        console.error(`✗ Port ${config.backend.port} is already in use. Set VEYRA_BACKEND_PORT (environment variable, .env, or config/local.json) to a different port and try again.`);
        process.exit(1);
    }
    throw err;
});
function shutdown(signal) {
    appLogger.info(`Received ${signal}, shutting down`);
    server.close(() => {
        // Closing checkpoints the WAL, so no -wal/-shm files linger.
        db.close();
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
//# sourceMappingURL=server.js.map