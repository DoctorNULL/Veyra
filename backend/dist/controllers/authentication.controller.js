import { setAuthenticationConfigSchema } from "../schemas/authentication.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class AuthenticationController {
    service;
    constructor(service) {
        this.service = service;
    }
    get = async (req, res, next) => {
        try {
            res.json(await this.service.getConfig(req.params.slug));
        }
        catch (error) {
            next(error);
        }
    };
    set = async (req, res, next) => {
        try {
            const input = parseBody(setAuthenticationConfigSchema, req.body);
            res.json(await this.service.setConfig(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    clear = async (req, res, next) => {
        try {
            await this.service.clearConfig(req.params.slug);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=authentication.controller.js.map