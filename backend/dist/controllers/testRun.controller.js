import { runTestCasesSchema } from "../schemas/testCase.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class TestRunController {
    service;
    constructor(service) {
        this.service = service;
    }
    run = async (req, res, next) => {
        try {
            const input = parseBody(runTestCasesSchema, req.body);
            res.status(201).json(await this.service.runBatch(req.params.slug, input.testCaseIds));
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
}
//# sourceMappingURL=testRun.controller.js.map