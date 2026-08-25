import type { z } from "zod";
import type { authenticationConfigSchema, setAuthenticationConfigSchema } from "../schemas/authentication.schema.js";

export type AuthenticationConfig = z.infer<typeof authenticationConfigSchema>;
export type SetAuthenticationConfigInput = z.infer<typeof setAuthenticationConfigSchema>;
