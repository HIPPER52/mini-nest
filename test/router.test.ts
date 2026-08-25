import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Router } from '../src/router';
import { buildRouter, NotAController, RootController, UsersController } from './fixtures';

describe('Router — collecting routes from metadata', () => {
    it('builds the route table from decorators, with no hardcoded path list', () => {
        const routes = buildRouter().getRoutes().map((route) => `${route.method} ${route.fullPath}`);

        assert.deepEqual(routes, [
            'GET /users/boom',
            'GET /users/void',
            'GET /users/search',
            'GET /users/request-id',
            'GET /users/:id/profile',
            'GET /users/:id',
            'GET /users',
            'POST /users',
            'GET /health',
            'GET /',
        ]);
    });

    it('joins the controller prefix with the method path', () => {
        const route = buildRouter()
            .getRoutes()
            .find((candidate) => candidate.handlerName === 'findOne');

        assert.equal(route?.fullPath, '/users/:id');
        assert.equal(route?.controllerClass, UsersController);
    });

    it('collapses an empty prefix and an empty path into the root path', () => {
        const router = new Router();
        router.registerController(RootController);

        assert.ok(router.getRoutes().some((route) => route.fullPath === '/'));
    });

    it('refuses a class that is missing @Controller()', () => {
        assert.throws(
            () => new Router().registerController(NotAController),
            (error: Error) => {
                assert.match(error.message, /NotAController/);
                assert.match(error.message, /not a controller/);
                return true;
            },
        );
    });
});

describe('Router - matching', () => {
    it('matches a static path and captures nothing', () => {
        const matched = buildRouter().match('GET', '/users');

        assert.equal(matched?.route.handlerName, 'findAll');
        assert.deepEqual(matched?.params, {});
    });

    it('captures a :param segment', () => {
        const matched = buildRouter().match('GET', '/users/42');

        assert.equal(matched?.route.handlerName, 'findOne');
        assert.deepEqual(matched?.params, { id: '42' });
    });

    it('captures several segments around a param', () => {
        const matched = buildRouter().match('GET', '/users/42/profile');

        assert.equal(matched?.route.handlerName, 'profile');
        assert.deepEqual(matched?.params, { id: '42' });
    });

    it('decodes a percent-encoded param value', () => {
        assert.deepEqual(buildRouter().match('GET', '/users/ada%20lovelace')?.params, { id: 'ada lovelace' });
    });

    it('ignores trailing slashes', () => {
        assert.equal(buildRouter().match('GET', '/users/42/')?.route.handlerName, 'findOne');
    });

    it('does not match a path with a different number of segments', () => {
        assert.equal(buildRouter().match('GET', '/users/42/extra'), null);
    });

    it('does not match the same path under a different HTTP method', () => {
        assert.equal(buildRouter().match('DELETE', '/users/42'), null);
        assert.equal(buildRouter().match('POST', '/users/42'), null);
    });

    it('returns the first declared route when two templates overlap', () => {
        assert.equal(buildRouter().match('GET', '/users/boom')?.route.handlerName, 'boom');
    });

    it('returns null instead of an empty match for an unknown path', () => {
        assert.equal(buildRouter().match('GET', '/nope'), null);
    });
});
