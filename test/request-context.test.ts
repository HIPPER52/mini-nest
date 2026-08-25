import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { boot } from './fixtures';

const authorization = { Authorization: 'Bearer valid-token' };

describe('AsyncLocalStorage request context', () => {
    it('returns a client-supplied X-Request-Id in the response and deep service', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await fetch(`http://127.0.0.1:${api.port}/users/request-id`, {
            headers: { ...authorization, 'X-Request-Id': 'client-request-123' },
        });
        const body = await response.json();

        assert.equal(response.headers.get('x-request-id'), 'client-request-123');
        assert.equal(body.requestId, 'client-request-123');
    });

    it('generates an id when the request does not provide one', async (t) => {
        const api = await boot();
        t.after(api.close);

        const response = await api.get('/users/request-id');
        const body = await response.json();
        const responseId = response.headers.get('x-request-id');

        assert.ok(responseId);
        assert.equal(body.requestId, responseId);
    });

    it('does not mix request ids between ten concurrent requests', async (t) => {
        const api = await boot();
        t.after(api.close);
        const expectedIds = Array.from({ length: 10 }, (_, index) => `parallel-${index}`);

        const results = await Promise.all(expectedIds.map(async (requestId) => {
            const response = await fetch(`http://127.0.0.1:${api.port}/users/request-id`, {
                headers: { ...authorization, 'X-Request-Id': requestId },
            });
            const body = await response.json();
            return { requestId, responseId: response.headers.get('x-request-id'), serviceId: body.requestId };
        }));

        for (const result of results) {
            assert.equal(result.responseId, result.requestId);
            assert.equal(result.serviceId, result.requestId);
        }
        assert.equal(new Set(results.map((result) => result.serviceId)).size, 10);
    });
});
