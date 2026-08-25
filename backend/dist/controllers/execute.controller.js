import { executeRequestSchema } from "../schemas/request.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class ExecuteController {
    service;
    constructor(service) {
        this.service = service;
    }
    execute = async (req, res, next) => {
        try {
            const draft = parseBody(executeRequestSchema, req.body);
            // Always 200: a network failure or non-2xx status is a *result*, not
            // an error in Veyra itself (spec Section 55) — the client reads `.ok`.
            res.json(await this.service.execute(req.params.slug, draft));
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=execute.controller.js.map