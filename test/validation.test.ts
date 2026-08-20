import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationFailedError } from '../src/errors';
import { CreateUserDto } from '../src/dto/create-user.dto';
import { ValidationPipe } from '../src/pipes/validation.pipe';
import { boot, validUser } from './fixtures';

describe('Validation over HTTP', () => {
    it('rejects an invalid body with 400 and names every failing field', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.post('/users', { email: 'not-an-email' });
        const body = await response.json();

        assert.equal(response.status, 400);
        assert.equal(body.statusCode, 400);
        assert.match(JSON.stringify(body), /email/);

        const fields = body.errors.map((error: { field: string }) => error.field);
        assert.deepEqual(fields.sort(), ['email', 'password', 'username']);

        const emailError = body.errors.find((error: { field: string }) => error.field === 'email');
        assert.ok(emailError.constraints.includes('isEmail'));
    });

    it('accepts a valid body and reaches the handler with a DTO instance', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.post('/users', validUser);
        const body = await response.json();

        assert.equal(response.status, 201);
        assert.equal(body.isDtoInstance, true);
        assert.equal(body.email, validUser.email);
    });

    it('reports the constraint that failed, not a generic message', async (t) => {
        const api = await boot();
        t.after(api.close);

        const body = await (await api.post('/users', { ...validUser, password: 'short' })).json();
        const passwordError = body.errors.find((error: { field: string }) => error.field === 'password');

        assert.ok(passwordError.constraints.includes('isLength'));
    });
});

describe('ValidationPipe', () => {
    const pipe = new ValidationPipe();

    it('turns a plain object into an instance of the DTO', async () => {
        const result = await pipe.transform(validUser, { metatype: CreateUserDto });

        assert.ok(result instanceof CreateUserDto);
        assert.equal(result.email, validUser.email);
    });

    it('throws a typed error carrying the field list', async () => {
        await assert.rejects(
            () => pipe.transform({ email: 'nope' }, { metatype: CreateUserDto }),
            (error: ValidationFailedError) => {
                assert.ok(error instanceof ValidationFailedError);
                assert.equal(error.status, 400);
                assert.deepEqual(
                    (error.details as { field: string }[]).map((detail) => detail.field).sort(),
                    ['email', 'password', 'username'],
                );
                return true;
            },
        );
    });

    it('passes a value through untouched when there is no DTO class to validate', async () => {
        assert.equal(await pipe.transform('raw', { metatype: String }), 'raw');
        assert.equal(await pipe.transform(42, { metatype: Number }), 42);
        assert.deepEqual(await pipe.transform({ any: 'thing' }, { metatype: Object }), { any: 'thing' });
        assert.equal(await pipe.transform('untyped', { metatype: undefined }), 'untyped');
    });
});
