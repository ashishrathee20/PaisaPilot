import { badRequest } from "../lib/errors.js";

// Validates req.body / req.query / req.params against a zod schema.
// Parsed (trimmed, coerced, unknown-keys-stripped) values are put on req.valid,
// so controllers never touch raw user input.
export const validate = (schemas) => (req, res, next) => {
    req.valid = req.valid ?? {};
    for (const part of ["params", "query", "body"]) {
        const schema = schemas[part];
        if (!schema) continue;
        const result = schema.safeParse(req[part] ?? {});
        if (!result.success) {
            const errors = result.error.issues.map((i) => ({
                field: i.path.join(".") || part,
                message: i.message,
            }));
            return next(badRequest(errors[0]?.message ?? "Invalid request", errors));
        }
        req.valid[part] = result.data;
    }
    next();
};
