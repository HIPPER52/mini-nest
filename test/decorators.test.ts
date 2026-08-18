import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Inject, INJECT_TOKENS } from '../src/decorators/inject';
import { INJECTABLE_KEY, SCOPE_KEY, CONFIG } from '../src/tokens';
import { ScopeEnum, Token } from '../src/types';

interface Logger {
    log(message: string): void;
}

@Injectable()
class Marked {}

@Injectable({ scope: ScopeEnum.Transient })
class MarkedTransient {}

class Unmarked {}

@Injectable()
class WithDependency {
    constructor(marked: Marked) {}
}

@Injectable()
class WithErasedTypes {
    constructor(logger: Logger, port: number, marked: Marked) {}
}

@Injectable()
class WithTwoTokens {
    constructor(@Inject('left') left: unknown, @Inject('right') right: unknown) {}
}

describe('@Injectable()', () => {
    it('marks the class as constructible by the container', () => {
        assert.equal(Reflect.getMetadata(INJECTABLE_KEY, Marked), true);
    });

    it('leaves an undecorated class unmarked', () => {
        assert.equal(Reflect.getMetadata(INJECTABLE_KEY, Unmarked), undefined);
    });

    it('defaults the scope to singleton', () => {
        assert.equal(Reflect.getMetadata(SCOPE_KEY, Marked), ScopeEnum.Singleton);
    });

    it('stores an explicitly requested scope', () => {
        assert.equal(Reflect.getMetadata(SCOPE_KEY, MarkedTransient), ScopeEnum.Transient);
    });
});

describe('design:paramtypes emission', () => {
    it('records constructor parameter types for a decorated class', () => {
        assert.deepEqual(Reflect.getMetadata('design:paramtypes', WithDependency), [Marked]);
    });

    it('emits nothing for a decorated class without a constructor', () => {
        assert.equal(Reflect.hasMetadata('design:paramtypes', Marked), false);
    });

    it('emits nothing for a class that carries no decorator at all', () => {
        assert.equal(Reflect.hasMetadata('design:paramtypes', Unmarked), false);
    });

    it('erases interfaces to Object and keeps real classes intact', () => {
        assert.deepEqual(Reflect.getMetadata('design:paramtypes', WithErasedTypes), [Object, Number, Marked]);
    });
});

describe('@Inject(token) metadata', () => {
    it('keys the collected tokens by parameter index', () => {
        const tokens: Map<number, Token> = Reflect.getMetadata(INJECT_TOKENS, WithTwoTokens);

        assert.equal(tokens.get(0), 'left');
        assert.equal(tokens.get(1), 'right');
        assert.equal(tokens.size, 2);
    });

    it('accepts symbol tokens from the global registry', () => {
        @Injectable()
        class NeedsSymbol {
            constructor(@Inject(CONFIG) config: unknown) {}
        }

        const tokens: Map<number, Token> = Reflect.getMetadata(INJECT_TOKENS, NeedsSymbol);
        assert.equal(tokens.get(0), CONFIG);
    });
});
