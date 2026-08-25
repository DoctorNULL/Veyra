/**
 * Domain errors carry the HTTP status they should surface as, so services can
 * signal failure without knowing anything about Express.
 */
export class AppError extends Error {
    statusCode;
    constructor(message, statusCode) {
        super(message);
        this.name = new.target.name;
        this.statusCode = statusCode;
    }
}
export class ValidationError extends AppError {
    constructor(message) {
        super(message, 400);
    }
}
export class NotFoundError extends AppError {
    constructor(message) {
        super(message, 404);
    }
}
export class ConflictError extends AppError {
    constructor(message) {
        super(message, 409);
    }
}
//# sourceMappingURL=errors.js.map