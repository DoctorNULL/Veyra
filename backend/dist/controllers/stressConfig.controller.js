import { createStressConfigSchema, updateStressConfigSchema } from "../schemas/stressTest.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class StressConfigController {
    service;
    constructor(service) {
        this.service = service;
    }
    list = async (req, res, next) => {
        try {
            const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
            res.json(await this.service.list(req.params.slug, requestId));
        }
        catch (error) {
            next(error);
        }
    };
    create = async (req, res, next) => {
        try {
            const input = parseBody(createStressConfigSchema, req.body);
            res.status(201).json(await this.service.create(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    update = async (req, res, next) => {
        try {
            const input = parseBody(updateStressConfigSchema, req.body);
            res.json(await this.service.update(req.params.slug, req.params.stressConfigId, input));
        }
        catch (error) {
            next(error);
        }
    };
    remove = async (req, res, next) => {
        try {
            await this.service.delete(req.params.slug, req.params.stressConfigId);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=stressConfig.controller.js.map