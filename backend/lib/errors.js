// An error that is safe to show to the client, with an HTTP status code.
export class AppError extends Error {
    constructor(status, message, details) {
        super(message);
        this.name = "AppError";
        this.status = status;
        this.details = details;
    }
}

export const badRequest = (message, details) => new AppError(400, message, details);
export const unauthorized = (message = "Not authorized") => new AppError(401, message);
export const notFound = (message = "Not found") => new AppError(404, message);
export const conflict = (message) => new AppError(409, message);
