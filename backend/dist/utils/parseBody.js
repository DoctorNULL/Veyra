import { ValidationError } from "./errors.js";
/**
 * Validate a request body, converting a zod failure into a 400.
 *
 * The schema parameter is typed as `ZodType<T, ZodTypeDef, any>` rather than
 * the more obvious `ZodSchema<T>` deliberately: `ZodSchema<T>` defaults its
 * Input type parameter to T, which forces TypeScript to unify Input and
 * Output when inferring T from a call site — for a schema with `.default()`
 * fields, Input and Output legitimately differ, and that unification makes
 * T infer as the (still-optional) pre-default input shape instead of the
 * parsed output shape. Leaving Input as `any` here lets T bind to Output only.
 */
export function parseBody(schema, body) {
    const result = schema.safeParse(body);
    if (!result.success) {
        const issue = result.error.issues[0];
        const field = issue?.path.join(".");
        throw new ValidationError(field ? `${field}: ${issue?.message}` : (issue?.message ?? "Invalid request body"));
    }
    return result.data;
}
//# sourceMappingURL=parseBody.js.map