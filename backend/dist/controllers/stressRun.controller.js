import { runStressTestSchema } from "../schemas/stressTest.schema.js";
import { parseBody } from "../utils/parseBody.js";
import { ValidationError } from "../utils/errors.js";
export class StressRunController {
    service;
    constructor(service) {
        this.service = service;
    }
    start = async (req, res, next) => {
        try {
            const input = parseBody(runStressTestSchema, req.body);
            res.status(202).json(await this.service.startRun(req.params.slug, input.stressConfigId));
        }
        catch (error) {
            next(error);
        }
    };
    stop = async (req, res, next) => {
        try {
            const stopped = this.service.stopRun(req.params.slug, req.params.runId);
            res.json({ stopped });
        }
        catch (error) {
            next(error);
        }
    };
    list = async (req, res, next) => {
        try {
            res.json(await this.service.listRuns(req.params.slug));
        }
        catch (error) {
            next(error);
        }
    };
    get = async (req, res, next) => {
        try {
            res.json(await this.service.getRun(req.params.slug, req.params.runId));
        }
        catch (error) {
            next(error);
        }
    };
    trend = async (req, res, next) => {
        try {
            const stressConfigId = typeof req.query.stressConfigId === "string" ? req.query.stressConfigId : undefined;
            if (!stressConfigId) {
                throw new ValidationError('Missing "stressConfigId" query parameter');
            }
            const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : undefined;
            res.json(await this.service.getTrend(req.params.slug, stressConfigId, limit));
        }
        catch (error) {
            next(error);
        }
    };
    resultsJson = async (req, res, next) => {
        try {
            res.json(await this.service.getResults(req.params.slug, req.params.runId));
        }
        catch (error) {
            next(error);
        }
    };
    resultsCsv = async (req, res, next) => {
        try {
            const results = await this.service.getResults(req.params.slug, req.params.runId);
            const header = "sequence,ok,statusCode,timingMs,errorType,errorMessage";
            const rows = results.map((r) => [r.sequence, r.ok, r.statusCode ?? "", r.timingMs ?? "", r.errorType ?? "", csvEscape(r.errorMessage)].join(","));
            res.setHeader("Content-Type", "text/csv");
            res.setHeader("Content-Disposition", `attachment; filename="stress-run-${req.params.runId}.csv"`);
            res.send([header, ...rows].join("\n"));
        }
        catch (error) {
            next(error);
        }
    };
    /**
     * Server-Sent Events stream of live metrics snapshots while a run is in
     * progress. A client connecting after the run already finished (the
     * in-memory subscriber registry only tracks runs still in flight) gets one
     * synthetic "finished" event built from the persisted summary and the
     * stream closes immediately, rather than hanging open forever with no
     * subscription to ever fire.
     */
    events = async (req, res, next) => {
        try {
            const summary = await this.service.getRun(req.params.slug, req.params.runId);
            res.setHeader("Content-Type", "text/event-stream");
            res.setHeader("Cache-Control", "no-cache");
            res.setHeader("Connection", "keep-alive");
            res.flushHeaders();
            const send = (event) => {
                res.write(`data: ${JSON.stringify(event)}\n\n`);
            };
            if (summary.status !== "running") {
                send({ type: "finished", summary });
                res.end();
                return;
            }
            const unsubscribe = this.service.subscribe(req.params.runId, (event) => {
                send(event);
                if (event.type === "finished" || event.type === "error") {
                    res.end();
                }
            });
            if (!unsubscribe) {
                const latest = await this.service.getRun(req.params.slug, req.params.runId);
                send({ type: "finished", summary: latest });
                res.end();
                return;
            }
            req.on("close", unsubscribe);
        }
        catch (error) {
            next(error);
        }
    };
}
function csvEscape(value) {
    if (!value) {
        return "";
    }
    const escaped = value.replace(/"/g, '""');
    return /[",\n]/.test(value) ? `"${escaped}"` : escaped;
}
//# sourceMappingURL=stressRun.controller.js.map