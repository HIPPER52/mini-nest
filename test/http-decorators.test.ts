import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Controller, Get, Post, getControllerPrefix, getControllerRoutes, isController } from '../src/decorators/controller';
import { Injectable } from '../src/decorators/injectable';
import { Body, Param, Query, getParamsMetadata } from '../src/decorators/params';
import { CreateUserDto } from '../src/dto/create-user.dto';
import { INJECTABLE_KEY, SCOPE_KEY } from '../src/tokens';
import { ScopeEnum } from '../src/types';
import { UsersController } from './fixtures';

@Controller('/orders/')
class SlashyController {
    @Get('/:id/')
    findOne() {}
}

@Injectable({ scope: ScopeEnum.Transient })
@Controller('above')
class InjectableAbove {}

@Controller('below')
@Injectable({ scope: ScopeEnum.Transient })
class InjectableBelow {}

class Plain {}

describe('@Controller(prefix)', () => {
    it('stores the prefix and normalises stray slashes', () => {
        assert.equal(getControllerPrefix(UsersController), '/users');
        assert.equal(getControllerPrefix(SlashyController), '/orders');
    });

    it('marks the class as constructible by the container', () => {
        assert.equal(Reflect.getMetadata(INJECTABLE_KEY, UsersController), true);
        assert.equal(Reflect.getMetadata(SCOPE_KEY, UsersController), ScopeEnum.Singleton);
    });

    it('leaves an explicitly declared scope alone, whichever decorator sits on top', () => {
        assert.equal(Reflect.getMetadata(SCOPE_KEY, InjectableAbove), ScopeEnum.Transient);
        assert.equal(Reflect.getMetadata(SCOPE_KEY, InjectableBelow), ScopeEnum.Transient);
    });

    it('recognises controllers and rejects anything else', () => {
        assert.equal(isController(UsersController), true);
        assert.equal(isController(Plain), false);
    });
});

describe('@Get / @Post', () => {
    it('accumulates one entry per decorated method, in declaration order', () => {
        const routes = getControllerRoutes(UsersController).map((route) => route.methodName);

        assert.deepEqual(routes, ['boom', 'nothing', 'search', 'requestId', 'profile', 'findOne', 'findAll', 'create']);
    });

    it('records the HTTP verb and the normalised method path', () => {
        const create = getControllerRoutes(UsersController).find((route) => route.methodName === 'create');
        const findOne = getControllerRoutes(SlashyController).find((route) => route.methodName === 'findOne');

        assert.equal(create?.httpMethod, 'POST');
        assert.equal(create?.path, '');
        assert.equal(findOne?.path, '/:id');
    });

    it('survives running before @Controller, which is applied afterwards', () => {
        assert.equal(getControllerRoutes(SlashyController).length, 1);
    });
});

describe('@Body / @Param / @Query', () => {
    class Handlers {
        two(@Param('id') id: string, @Query('verbose') verbose: string) {}
        body(@Body() dto: CreateUserDto) {}
        gap(plain: string, @Query('page') page: number) {}
    }

    it('keys each entry by parameter index, not by call order', () => {
        const params = getParamsMetadata(Handlers.prototype, 'two');

        assert.deepEqual(params.get(0), { type: 'param', name: 'id' });
        assert.deepEqual(params.get(1), { type: 'query', name: 'verbose' });
    });

    it('records a nameless @Body() as the whole body', () => {
        assert.deepEqual(getParamsMetadata(Handlers.prototype, 'body').get(0), { type: 'body', name: undefined });
    });

    it('leaves an undecorated parameter out of the map entirely', () => {
        const params = getParamsMetadata(Handlers.prototype, 'gap');

        assert.equal(params.has(0), false);
        assert.deepEqual(params.get(1), { type: 'query', name: 'page' });
    });

    it('exposes the DTO class through the method design:paramtypes', () => {
        const paramTypes = Reflect.getMetadata('design:paramtypes', Handlers.prototype, 'body');

        assert.equal(paramTypes[0], CreateUserDto);
    });

    it('erases a plain parameter to its wrapper type', () => {
        const paramTypes = Reflect.getMetadata('design:paramtypes', Handlers.prototype, 'gap');

        assert.deepEqual(paramTypes, [String, Number]);
    });
});
