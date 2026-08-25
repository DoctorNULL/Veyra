import { createCookieSchema, updateCookieSchema } from "../schemas/cookie.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class CookieController {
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
    create = async (req, res, next) => {
        try {
            const input = parseBody(createCookieSchema, req.body);
            res.status(201).json(await this.service.create(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    update = async (req, res, next) => {
        try {
            const input = parseBody(updateCookieSchema, req.body);
            res.json(await this.service.update(req.params.slug, req.params.cookieId, input));
        }
        catch (error) {
            next(error);
        }
    };
    /** `DELETE /?domain=x` clears only that domain's cookies; `DELETE /` (no query) clears the whole jar. */
    clear = async (req, res, next) => {
        try {
            const domain = typeof req.query.domain === "string" ? req.query.domain : undefined;
            await this.service.clear(req.params.slug, domain);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
    remove = async (req, res, next) => {
        try {
            await this.service.remove(req.params.slug, req.params.cookieId);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=cookie.controller.js.map