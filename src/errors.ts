export type ValidationDetail = {
    field: string;
    constraints: string[];
};

export class HttpError extends Error {
    readonly status: number;
    readonly details?: unknown;

    constructor(status: number, message: string, details?: unknown) {
        super(message);
        this.name = new.target.name;
        this.status = status;
        this.details = details;
    }

    get statusCode(): number {
        return this.status;
    }
}

export class NotFoundError extends HttpError {
    constructor(message = 'Not Found') {
        super(404, message);
    }
}

export class BadRequestError extends HttpError {
    constructor(message: string, details?: unknown) {
        super(400, message, details);
    }
}

export class ForbiddenError extends HttpError {
    constructor(message = 'Forbidden') {
        super(403, message);
    }
}

export class ValidationError extends BadRequestError {
    constructor(details: ValidationDetail[]) {
        super('Validation failed', details);
    }
}

export class ValidationFailedError extends ValidationError {}
