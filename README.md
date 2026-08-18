# mini-nest

A hand-written IoC container that does what NestJS does under the hood: reads
constructor parameter types from metadata and assembles the dependency graph itself.

## Run

Node.js 22+ (tests use the built-in `node:test`).

```bash
npm ci
npm test
docker compose run --rm api npm test
```

## Usage

```ts
import 'reflect-metadata';
import { Container } from './src/container';
import { Injectable } from './src/decorators/injectable';
import { Inject } from './src/decorators/inject';
import { CONFIG } from './src/tokens';

interface AppConfig { port: number }

@Injectable()
class Database {}

@Injectable()
class UserService {
    constructor(
        readonly database: Database,
        @Inject(CONFIG) readonly config: AppConfig,
    ) {}
}

const container = new Container();
container.register(CONFIG, { useValue: { port: 3000 } });
container.register(Database, { useClass: Database });
container.register(UserService, { useClass: UserService });

container.resolve<UserService>(UserService);
```

`singleton` (default) is one instance per container - two containers do not share the
cache. `transient` is a new instance per `resolve`; a transient held by a singleton is
built once, when that singleton is built, as in Nest. There is no auto-registration:
every class in a graph needs its own `register`.

## How it works

When a class carries at least one decorator and `emitDecoratorMetadata` is on,
TypeScript emits `Reflect.metadata('design:paramtypes', [...])` holding the **runtime
values** of the constructor parameter types. The container reads that list via
`Reflect.getMetadata('design:paramtypes', SomeClass)`, treats each entry as a token,
resolves them recursively, and only then calls `new SomeClass(...deps)`.

Both tsconfig options are therefore mandatory. Without `experimentalDecorators` the
decorators do not compile; without `emitDecoratorMetadata` they compile but emit
nothing — `getMetadata` returns `undefined`, every class is built with no arguments,
and there is no error at all: dependencies simply arrive as `undefined`. Same trap with
esbuild-based tooling (`tsx`, plain `vitest`): esbuild does not type-check, so it cannot
emit `design:paramtypes` whatever the flag says. Hence the real `tsc` build here.

Two consequences of metadata being erased types rather than a description of the code:

- **A class without a constructor gets no `design:paramtypes` at all** — not an empty
  array. So "no metadata" has to mean "no dependencies", or every leaf of every graph
  would fail; what marks a class constructible is the `@Injectable()` flag, not the
  presence of paramtypes.
- **Interfaces erase to `Object`, primitives to their wrappers** (`number` becomes
  `Number`). Runtime knows nothing about interfaces, which is exactly why
  `@Inject(token)` exists. It stores tokens **by parameter index**, because parameter
  decorators are applied right-to-left and collecting them in call order would swap the
  arguments.

Cycles are caught before the stack overflows: the resolve path is threaded through the
recursion, and re-entering a token already on it throws with the whole chain
(`A -> B -> A`) instead of `RangeError: Maximum call stack size exceeded`. The path is
copied per branch, so a dependency shared by two branches (a diamond) is not a cycle.
A cycle between two classes cannot be expressed with plain type annotations at all: the
metadata of the first class references the second before it is initialised, and the
module dies with `ReferenceError: Cannot access 'B' before initialization` — that is
what `forwardRef()` exists for in Nest.

Out of scope for part 1: `forwardRef`, modules and their visibility, `useFactory`,
request scope, lazy providers.
