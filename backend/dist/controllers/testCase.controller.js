import { createTestCaseSchema, generateTestCasesSchema, updateTestCaseSchema } from "../schemas/testCase.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class TestCaseController {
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
            const input = parseBody(createTestCaseSchema, req.body);
            res.status(201).json(await this.service.create(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    generate = async (req, res, next) => {
        try {
            const input = parseBody(generateTestCasesSchema, req.body);
            res.status(201).json(await this.service.generateForRequest(req.params.slug, input.requestId, input.strategies));
        }
        catch (error) {
            next(error);
        }
    };
    update = async (req, res, next) => {
        try {
            const input = parseBody(updateTestCaseSchema, req.body);
            res.json(await this.service.update(req.params.slug, req.params.testCaseId, input));
        }
        catch (error) {
            next(error);
        }
    };
    clear = async (req, res, next) => {
        try {
            const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
            const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
            const result = await this.service.clear(req.params.slug, { requestId, categoryId });
            res.json(result);
        }
        catch (error) {
            next(error);
        }
    };
    remove = async (req, res, next) => {
        try {
            await this.service.delete(req.params.slug, req.params.testCaseId);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=testCase.controller.js.map