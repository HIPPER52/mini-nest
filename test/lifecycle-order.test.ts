import 'reflect-metadata';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Container } from '../src/container';
import { Body } from '../src/decorators/params';
import { Controller, Post } from '../src/decorators/controller';
import { Dispatcher } from '../src/dispatcher';
import {
    CanActivate,
    ExecutionContext,
    Interceptor,
    Middleware,
    PipeTransform,
} from '../src/interfaces';
import { Router } from '../src/router';

it('runs the HTTP lifecycle in the exact required order', async (t) => {
    const calls: string[] = [];

    class OrderMiddleware implements Middleware {
        async use(_ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown> {
            calls.push('middleware');
            return next();
        }
    }

    class OrderGuard implements CanActivate {
        canActivate(): boolean {
            calls.push('guard');
            return true;
        }
    }

    class OrderInterceptor implements Interceptor {
        async intercept(_ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown> {
            calls.push('interceptor:before');
            const result = await next();
            calls.push('interceptor:after');
            return result;
        }
    }

    class OrderPipe implements PipeTransform {
        transform(value: unknown): unknown {
            calls.push('pipe');
            return value;
        }
    }

    @Controller('lifecycle')
    class LifecycleController {
        @Post('')
        create(@Body() body: unknown): unknown {
            calls.push('handler');
            return body;
        }
    }

    const container = new Container();
    container.register(LifecycleController, { useClass: LifecycleController });
    const router = new Router();
    router.registerController(LifecycleController);

    const dispatcher = new Dispatcher(router, container, {
        middlewares: [new OrderMiddleware()],
        guards: [new OrderGuard()],
        interceptors: [new OrderInterceptor()],
        pipe: new OrderPipe(),
    });
    const { server, port } = await dispatcher.listen();
    t.after(() => server.close());

    const response = await fetch(`http://127.0.0.1:${port}/lifecycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: true }),
    });

    assert.equal(response.status, 201);
    assert.deepEqual(calls, [
        'middleware',
        'guard',
        'interceptor:before',
        'pipe',
        'handler',
        'interceptor:after',
    ]);
});
