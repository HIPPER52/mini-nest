import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Container } from '../src/container';
import { Injectable } from '../src/decorators/injectable';
import { ScopeEnum } from '../src/types';
import { registerClasses } from './support';

@Injectable()
class ImplicitSingleton {}

@Injectable({ scope: ScopeEnum.Singleton })
class ExplicitSingleton {}

@Injectable({ scope: ScopeEnum.Transient })
class TransientRequest {}

@Injectable()
class SingletonHoldingTransient {
    constructor(readonly request: TransientRequest) {}
}

describe('scopes', () => {
    it('treats a class without an explicit scope as a singleton', () => {
        const container = new Container();
        registerClasses(container, ImplicitSingleton);

        assert.equal(container.resolve(ImplicitSingleton), container.resolve(ImplicitSingleton));
    });

    it('honours an explicitly declared singleton scope', () => {
        const container = new Container();
        registerClasses(container, ExplicitSingleton);

        assert.equal(container.resolve(ExplicitSingleton), container.resolve(ExplicitSingleton));
    });

    it('returns a fresh instance on every resolve for a transient class', () => {
        const container = new Container();
        registerClasses(container, TransientRequest);

        const first = container.resolve(TransientRequest);
        const second = container.resolve(TransientRequest);

        assert.notEqual(first, second);
        assert.ok(first instanceof TransientRequest);
        assert.ok(second instanceof TransientRequest);
    });

    it('scopes singletons per container, not globally', () => {
        const first = new Container();
        const second = new Container();
        registerClasses(first, ImplicitSingleton);
        registerClasses(second, ImplicitSingleton);

        assert.notEqual(first.resolve(ImplicitSingleton), second.resolve(ImplicitSingleton));
    });

    it('freezes a transient dependency inside the singleton that holds it', () => {
        const container = new Container();
        registerClasses(container, SingletonHoldingTransient, TransientRequest);

        const holder = container.resolve<SingletonHoldingTransient>(SingletonHoldingTransient);

        assert.equal(holder.request, container.resolve<SingletonHoldingTransient>(SingletonHoldingTransient).request);
        assert.notEqual(holder.request, container.resolve(TransientRequest));
    });
});
