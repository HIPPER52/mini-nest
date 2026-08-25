import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Container } from '../src/container';
import { Injectable } from '../src/decorators/injectable';
import { Inject } from '../src/decorators/inject';
import { registerClasses } from './support';

@Injectable()
class SelfReferencing {
    constructor(self: SelfReferencing) {}
}

@Injectable()
class ServiceA {
    constructor(@Inject('ServiceB') b: unknown) {}
}

@Injectable()
class ServiceB {
    constructor(@Inject('ServiceA') a: unknown) {}
}

@Injectable()
class ChainA {
    constructor(@Inject('ChainB') b: unknown) {}
}

@Injectable()
class ChainB {
    constructor(@Inject('ChainC') c: unknown) {}
}

@Injectable()
class ChainC {
    constructor(@Inject('ChainA') a: unknown) {}
}

@Injectable()
class MixedHead {
    constructor(@Inject('mixed-tail') tail: unknown) {}
}

@Injectable()
class MixedTail {
    constructor(head: MixedHead) {}
}

describe('circular dependencies', () => {
    it('reports the whole chain instead of blowing the stack', () => {
        const container = new Container();
        container.register('ServiceA', { useClass: ServiceA });
        container.register('ServiceB', { useClass: ServiceB });

        assert.throws(
            () => container.resolve('ServiceA'),
            (error: Error) => {
                assert.match(error.message, /ServiceA -> ServiceB -> ServiceA/);
                return true;
            },
        );
    });

    it('fails with a deliberate error, not a RangeError from infinite recursion', () => {
        const container = new Container();
        container.register('ServiceA', { useClass: ServiceA });
        container.register('ServiceB', { useClass: ServiceB });

        try {
            container.resolve('ServiceA');
            assert.fail('resolve should have thrown');
        } catch (error) {
            assert.ok(error instanceof Error);
            assert.ok(!(error instanceof RangeError), 'must not be a stack overflow');
            assert.match(error.message, /Circular dependency/);
        }
    });

    it('lists every node of a longer chain', () => {
        const container = new Container();
        container.register('ChainA', { useClass: ChainA });
        container.register('ChainB', { useClass: ChainB });
        container.register('ChainC', { useClass: ChainC });

        assert.throws(
            () => container.resolve('ChainA'),
            (error: Error) => {
                assert.match(error.message, /ChainA -> ChainB -> ChainC -> ChainA/);
                return true;
            },
        );
    });

    it('detects a class that depends on itself through design:paramtypes', () => {
        const paramTypes: unknown[] = Reflect.getMetadata('design:paramtypes', SelfReferencing);
        assert.equal(paramTypes[0], SelfReferencing);

        const container = new Container();
        registerClasses(container, SelfReferencing);

        assert.throws(
            () => container.resolve(SelfReferencing),
            (error: Error) => {
                assert.match(error.message, /SelfReferencing -> SelfReferencing/);
                return true;
            },
        );
    });
    it('renders class names, not class source, in the chain', () => {
        const container = new Container();
        container.register(MixedHead, { useClass: MixedHead });
        container.register('mixed-tail', { useClass: MixedTail });

        assert.throws(
            () => container.resolve(MixedHead),
            (error: Error) => {
                assert.match(error.message, /MixedHead -> mixed-tail -> MixedHead/);
                assert.doesNotMatch(error.message, /constructor/);
                return true;
            },
        );
    });
});
