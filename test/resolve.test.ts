import 'reflect-metadata';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Container } from '../src/container';
import { Injectable } from '../src/decorators/injectable';
import { registerClasses } from './support';

@Injectable()
class Wheels {
    readonly count = 4;
}

@Injectable()
class Engine {
    start(): string {
        return 'running';
    }
}

@Injectable()
class Chassis {
    constructor(readonly wheels: Wheels) {}
}

@Injectable()
class Car {
    constructor(readonly engine: Engine, readonly chassis: Chassis) {}
}

@Injectable()
class Shared {}

@Injectable()
class Left {
    constructor(readonly shared: Shared) {}
}

@Injectable()
class Right {
    constructor(readonly shared: Shared) {}
}

@Injectable()
class Diamond {
    constructor(readonly left: Left, readonly right: Right) {}
}

class NotDecorated {}

interface Repository {
    find(id: string): unknown;
}

@Injectable()
class NeedsErasedType {
    constructor(repository: Repository) {}
}

describe('resolve — dependency graph', () => {
    it('walks the graph recursively and injects live instances at every level', () => {
        const container = new Container();
        registerClasses(container, Car, Engine, Chassis, Wheels);

        const car = container.resolve<Car>(Car);

        assert.ok(car instanceof Car);
        assert.ok(car.engine instanceof Engine);
        assert.ok(car.chassis instanceof Chassis);

        assert.ok(car.chassis.wheels instanceof Wheels);
        assert.equal(car.chassis.wheels.count, 4);
        assert.equal(car.engine.start(), 'running');
    });

    it('creates a leaf class that declares no constructor', () => {
        const container = new Container();
        registerClasses(container, Wheels);

        assert.ok(container.resolve(Wheels) instanceof Wheels);
    });

    it('shares one instance across two parents instead of reporting a cycle', () => {
        const container = new Container();
        registerClasses(container, Diamond, Left, Right, Shared);

        const diamond = container.resolve<Diamond>(Diamond);

        assert.ok(diamond.left.shared instanceof Shared);
        assert.equal(diamond.left.shared, diamond.right.shared);
    });

    it('names the missing token when no provider is registered', () => {
        const container = new Container();

        assert.throws(
            () => container.resolve(Symbol.for('NOT_REGISTERED')),
            (error: Error) => {
                assert.match(error.message, /No provider found/);
                assert.match(error.message, /NOT_REGISTERED/);
                return true;
            },
        );
    });

    it('refuses to construct a class that is missing @Injectable()', () => {
        const container = new Container();
        registerClasses(container, NotDecorated);

        assert.throws(
            () => container.resolve(NotDecorated),
            (error: Error) => {
                assert.match(error.message, /NotDecorated/);
                assert.match(error.message, /not injectable/);
                return true;
            },
        );
    });
    it('explains that an erased parameter type needs an explicit token', () => {
        const container = new Container();
        registerClasses(container, NeedsErasedType);

        assert.throws(
            () => container.resolve(NeedsErasedType),
            (error: Error) => {
                assert.match(error.message, /parameter #0 of NeedsErasedType/);
                assert.match(error.message, /erased at runtime/);
                assert.match(error.message, /@Inject/);
                return true;
            },
        );
    });
});
