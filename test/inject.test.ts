import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Container } from '../src/container';
import { Injectable } from '../src/decorators/injectable';
import { Inject } from '../src/decorators/inject';
import { CONFIG } from '../src/tokens';
import { registerClasses, registerValue } from './support';

interface AppConfig {
    port: number;
}

const FIRST = Symbol.for('FIRST');
const SECOND = Symbol.for('SECOND');

@Injectable()
class Database {
    readonly kind = 'postgres';
}

@Injectable()
class NeedsConfig {
    constructor(@Inject(CONFIG) readonly config: AppConfig) {}
}

@Injectable()
class NeedsBoth {
    constructor(readonly database: Database, @Inject(CONFIG) readonly config: AppConfig) {}
}

@Injectable()
class TwoTokens {
    constructor(@Inject(FIRST) readonly first: string, @Inject(SECOND) readonly second: string) {}
}

describe('@Inject(token)', () => {
    it('resolves a dependency registered under Symbol.for("CONFIG")', () => {
        const container = new Container();
        registerValue(container, CONFIG, { port: 3000 });
        registerClasses(container, NeedsConfig);

        assert.deepEqual(container.resolve<NeedsConfig>(NeedsConfig).config, { port: 3000 });
    });

    it('resolves by token rather than by the parameter type', () => {
        const paramTypes: unknown[] = Reflect.getMetadata('design:paramtypes', NeedsConfig);
        assert.equal(paramTypes[0], Object);

        const container = new Container();
        registerValue(container, CONFIG, { port: 8080 });
        registerClasses(container, NeedsConfig);

        assert.equal(container.resolve<NeedsConfig>(NeedsConfig).config.port, 8080);
    });

    it('mixes a type-resolved and a token-resolved parameter in one constructor', () => {
        const container = new Container();
        registerValue(container, CONFIG, { port: 5432 });
        registerClasses(container, NeedsBoth, Database);

        const service = container.resolve<NeedsBoth>(NeedsBoth);

        assert.ok(service.database instanceof Database);
        assert.equal(service.database.kind, 'postgres');
        assert.equal(service.config.port, 5432);
    });

    it('keeps each token on its own parameter position', () => {
        const container = new Container();
        registerValue(container, FIRST, 'first value');
        registerValue(container, SECOND, 'second value');
        registerClasses(container, TwoTokens);

        const instance = container.resolve<TwoTokens>(TwoTokens);

        assert.equal(instance.first, 'first value');
        assert.equal(instance.second, 'second value');
    });

    it('uses the global symbol registry, so the same token is shared across modules', () => {
        assert.equal(CONFIG, Symbol.for('CONFIG'));
        assert.notEqual(Symbol('CONFIG'), Symbol('CONFIG'));
    });
});
