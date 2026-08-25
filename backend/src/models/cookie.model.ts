import type { z } from "zod";
import type { createCookieSchema, cookieSchema, updateCookieSchema } from "../schemas/cookie.schema.js";

export type Cookie = z.infer<typeof cookieSchema>;
export type CreateCookieInput = z.infer<typeof createCookieSchema>;
export type UpdateCookieInput = z.infer<typeof updateCookieSchema>;
