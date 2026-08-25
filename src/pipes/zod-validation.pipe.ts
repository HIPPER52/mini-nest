import type { ZodType } from 'zod';
import { ValidationDetail, ValidationFailedError } from '../errors';
import { ArgumentMetadata, PipeTransform } from '../interfaces';

export class ZodValidationPipe implements PipeTransform {
    constructor(private readonly schema?: ZodType) {}

    async transform(value: unknown, _metadata: ArgumentMetadata): Promise<unknown> {
        if (this.schema === undefined) {
            return value;
        }

        const result = this.schema.safeParse(value);
        if (result.success) {
            return result.data;
        }

        const details: ValidationDetail[] = result.error.issues.map((issue) => ({
            field: issue.path.join('.') || 'value',
            constraints: [issue.message],
        }));

        throw new ValidationFailedError(details);
    }
}
