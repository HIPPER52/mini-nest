import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BaseController, boot, bootWith, InheritingController, UsersController, UsersService, validUser } from './fixtures';

describe('Dispatcher — request flow', () => {
    it('answers a prefixed route built from @Controller and @Get', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.get('/users/42');

        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
    });

    it('passes a :param to the handler as an argument', async (t) => {
        const api = await boot();
        t.after(api.close);

        const body = await (await api.get('/users/42')).json();

        assert.equal(body.id, '42');
        assert.equal(body.name, 'Ada');
        assert.equal(body.receivedType, 'string');
    });

    it('passes a query value to the handler as a separate argument', async (t) => {
        const api = await boot();
        t.after(api.close);

        const body = await (await api.get('/users?limit=5')).json();

        assert.equal(body.limit, 5);
        assert.equal(body.receivedType, 'number');
    });

    it('hands the whole params or query object over when no name is given', async (t) => {
        const api = await boot();
        t.after(api.close);

        const params = await (await api.get('/users/42/profile')).json();
        const query = await (await api.get('/users/search?a=1&b=2')).json();

        assert.deepEqual(params.params, { id: '42' });
        assert.deepEqual(query.query, { a: '1', b: '2' });
    });

    it('parses a JSON body and hands it to the handler', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.post('/users', validUser);
        const body = await response.json();

        assert.equal(response.status, 201);
        assert.equal(body.email, validUser.email);
        assert.equal(body.username, validUser.username);
    });

    it('serves a controller mounted on the root prefix', async (t) => {
        const api = await boot();
        t.after(api.close);

        assert.deepEqual(await (await api.get('/health')).json(), { status: 'ok' });
        assert.deepEqual(await (await api.get('/')).json(), { root: true });
    });

    it('answers 404 for an unknown route', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.get('/nope');
        const body = await response.json();

        assert.equal(response.status, 404);
        assert.equal(body.statusCode, 404);
        assert.match(body.message, /Cannot GET \/nope/);
    });

    it('answers 400 for a malformed JSON body', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.postRaw('/users', '{oops');

        assert.equal(response.status, 400);
        assert.match((await response.json()).message, /Malformed JSON/);
    });

    it('answers 204 without a body when the handler returns nothing', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.get('/users/void');

        assert.equal(response.status, 204);
        assert.equal(await response.text(), '');
    });

    it('answers 500 without leaking the handler error', async (t) => {
        const api = await boot();
        const silenced = console.error;
        console.error = () => {};
        t.after(() => {
            console.error = silenced;
            api.close();
        });

        const response = await api.get('/users/boom');
        const body = await response.json();

        assert.equal(response.status, 500);
        assert.equal(body.message, 'Internal Server Error');
        assert.doesNotMatch(JSON.stringify(body), /boom|\.ts:|\bat\s/);
    });

    it('returns 403 before resolving or invoking the handler when Authorization is missing', async (t) => {
        const api = await boot();
        t.after(api.close);
        const service = api.container.resolve<UsersService>(UsersService);

        const response = await fetch(`http://127.0.0.1:${api.port}/users/42`);

        assert.equal(response.status, 403);
        assert.equal(service.findOneCalls, 0);
    });

    it('logs METHOD, route path and elapsed milliseconds from the interceptor', async (t) => {
        const api = await boot();
        const originalLog = console.log;
        const lines: string[] = [];
        console.log = (...values: unknown[]) => lines.push(values.join(' '));
        t.after(() => {
            console.log = originalLog;
            api.close();
        });

        assert.equal((await api.get('/users/42')).status, 200);
        assert.ok(lines.some((line) => /GET \/users\/42 — [0-9]+(?:\.[0-9]+)? ms/.test(line)));
    });

    it('builds the controller through the container, sharing the service singleton', async (t) => {
        const api = await boot();
        t.after(api.close);

        const controller = api.container.resolve<UsersController>(UsersController);

        assert.ok(controller.service instanceof UsersService);
        assert.equal(controller.service, api.container.resolve(UsersService));
    });
    it('rejects a query value that cannot become the declared number', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.get('/users?limit=abc');
        const body = await response.json();

        assert.equal(response.status, 400);
        assert.match(body.message, /query parameter "limit" must be a number/);
    });

    it('keeps rejecting values that only look numeric', async (t) => {
        const api = await boot();
        t.after(api.close);

        assert.equal((await api.get('/users?limit=Infinity')).status, 400);
        assert.equal((await api.get('/users?limit=')).status, 400);
        assert.equal((await api.get('/users?limit=7')).status, 200);
    });

    it('binds arguments for a handler inherited from a base controller', async (t) => {
        const api = await bootWith(BaseController, InheritingController);
        t.after(api.close);

        const parent = await (await api.get('/base/item/77?q=hello')).json();
        const child = await (await api.get('/child/item/77?q=hello')).json();

        assert.deepEqual(parent, { id: '77', q: 'hello' });
        assert.deepEqual(child, { id: '77', q: 'hello' });
    });
});
