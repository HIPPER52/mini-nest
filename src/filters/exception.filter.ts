import { HttpError, NotFoundError, ValidationError } from "../errors";
import { ExceptionFilter, ExecutionContext } from "../interfaces";
import { HttpResponse } from "../types";


export class ExceptionsFilter implements ExceptionFilter {
    catch(err: unknown, _ctx: ExecutionContext): HttpResponse {
        if (err instanceof ValidationError) {
            return {
                statusCode: 400,
                body: {
                    statusCode: 400,
                    message: err.message,
                    errors: err.details,
                },
            };
        }

        if (err instanceof NotFoundError || err instanceof HttpError) {
            return {
                statusCode: err.status,
                body: {
                    statusCode: err.status,
                    message: err.message,
                    ...(err.details === undefined ? {} : { errors: err.details }),
                },
            };
        }

        console.error('Unhandled error while dispatching request:', err);
        return {
            statusCode: 500,
            body: { statusCode: 500, message: 'Internal Server Error' },
        };
    }
}
