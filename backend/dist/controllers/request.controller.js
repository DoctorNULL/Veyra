import { createRequestSchema, updateRequestSchema } from "../schemas/request.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class RequestController {
    service;
    constructor(service) {
        this.service = service;
    }
    list = async (req, res, next) => {
        try {
            res.json(await this.service.list(req.params.slug));
        }
        catch (error) {
            next(error);
        }
    };
    get = async (req, res, next) => {
        try {
            res.json(await this.service.get(req.params.slug, req.params.requestId));
        }
        catch (error) {
            next(error);
        }
    };
    create = async (req, res, next) => {
        try {
            const input = parseBody(createRequestSchema, req.body);
            res.status(201).json(await this.service.create(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    update = async (req, res, next) => {
        try {
            const input = parseBody(updateRequestSchema, req.body);
            res.json(await this.service.update(req.params.slug, req.params.requestId, input));
        }
        catch (error) {
            next(error);
        }
    };
    remove = async (req, res, next) => {
        try {
            await this.service.delete(req.params.slug, req.params.requestId);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
    duplicate = async (req, res, next) => {
        try {
            res.status(201).json(await this.service.duplicate(req.params.slug, req.params.requestId));
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=request.controller.js.map