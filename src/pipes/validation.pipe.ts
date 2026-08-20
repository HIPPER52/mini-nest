import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { ValidationDetail, ValidationFailedError } from "../errors";

export class ValidationPipe {
    async transform(value: any, metadata: any) {
        const { metatype } = metadata;
        if (!metatype || !this.toValidate(metatype)) {
            return value;
        }
        
        const instance = plainToInstance(metatype, value);
        const errors = await validate(instance);
        if (errors.length > 0) {
            const details: ValidationDetail[] = errors.map((error) => ({
                field: error.property,
                constraints: Object.keys(error.constraints ?? {}),
            }));
            throw new ValidationFailedError(details);
        }
        return instance;
    }

    private toValidate(metatype: any): boolean {
        const types: any[] = [String, Boolean, Number, Array, Object];
        return !types.includes(metatype);
    }
}
