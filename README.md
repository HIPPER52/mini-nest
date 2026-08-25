# mini-nest

A hand-written IoC container that does what NestJS does under the hood: reads
constructor parameter types from metadata and assembles the dependency graph itself.
It also serves HTTP: routing, the complete request lifecycle, argument binding and
Zod validation are built on `node:http`, with no framework underneath.

## Run

Node.js 22+ (tests use the built-in `node:test`).

```bash
npm ci
npm test
docker compose run --rm api npm test
```

## Usage

### Dependency injection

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

### HTTP

```ts
import { Controller, Get, Post } from './src/decorators/controller';
import { Body, Param, Query } from './src/decorators/params';
import { CreateUserDto, CreateUserSchema } from './src/dto/create-user.dto';
import { Dispatcher } from './src/dispatcher';
import { ZodValidationPipe } from './src/pipes/zod-validation.pipe';
import { Router } from './src/router';

@Controller('users')
class UsersController {
    constructor(readonly users: UserService) {}

    @Get(':id')
    findOne(@Param('id') id: string) { return this.users.findOne(id); }

    @Get('')
    findAll(@Query('limit') limit: number) { return this.users.findAll(limit); }

    @Post('')
    create(@Body() dto: CreateUserDto) { return this.users.create(dto); }
}

container.register(UsersController, { useClass: UsersController });

const router = new Router();
router.registerController(UsersController);

const dispatcher = new Dispatcher(router, container, {
    pipe: new ZodValidationPipe(CreateUserSchema),
});
const { port } = await dispatcher.listen(3000);
```

`@Controller` also marks the class injectable, so the dispatcher can build it through
the container. `listen()` with no argument takes an ephemeral port, which is what the
tests use. The default `AuthGuard` expects `Authorization: Bearer valid-token`.

A `GET` answers 200, a `POST` 201, a handler returning nothing 204, an unknown route
404, a missing/invalid Authorization header 403, and a body that fails validation 400 with
`{ statusCode, message, errors: [{ field, constraints }] }`. Matching is
first-match-wins, so a static segment has to be declared above a parametric one that
would also fit it.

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


## How a parameter decorator knows where to substitute a value

A parameter decorator receives `(target, propertyKey, parameterIndex)` and never sees
the request. All `@Body()`, `@Param(name)` and `@Query(name)` do is leave a note:
argument N of this method comes from that source, under that name. The note is stored
on `(prototype, methodName)` — the four-argument form of `defineMetadata` — because a
method's parameters belong to the method, unlike constructor parameters, which belong
to the class.

It is keyed by `parameterIndex` rather than appended. Parameter decorators are applied
right-to-left (`param2 → param1 → param0`, then the method decorator, then the class
decorator), so a list would come out reversed and silently swap the arguments.

At request time the dispatcher reads two pieces of metadata for the matched handler:
that map, and `design:paramtypes` for the same method. It allocates an array as long as
the declared parameter list and fills each slot by its key, so a parameter with no
decorator stays `undefined` instead of shifting its neighbours. The declared type in
the same slot tells the dispatcher how to cast a path or query value, which always
arrives as a string, into `Number` or `Boolean`. Body validation is deliberately
explicit: a `ZodValidationPipe` receives the runtime Zod schema in its constructor.
TypeScript's `design:paramtypes` cannot contain a Zod schema, so trying to infer it from
the handler parameter would silently skip validation.

So the decorators carry no behaviour at all. Routes, argument sources and DTO classes
exist only as metadata, and the dispatcher is the single place that interprets them.
That is also where Lecture 8 fits: guards, interceptors and filters are points inside
this one function, not separate machinery.

Out of scope: `forwardRef`, modules and their visibility, `useFactory`, request
scope, lazy providers, wildcard and optional path segments, route ordering by
specificity.

## HTTP request lifecycle

```text
Request
  |
  v
Middleware -> Guard -> Interceptor (before) -> Pipe -> Handler
                                                       |
Response  <- Interceptor (after) <---------------------+

Exception Filter surrounds the complete chain and maps every thrown value to HTTP.
```

Middleware runs first. The guard can stop the request with 403 before validation or
the handler. An interceptor wraps the handler side of the chain, so it sees both entry
and exit and logs `METHOD /path — 12.3 ms`. The Zod pipe validates and transforms the
body immediately before argument delivery. The exception filter maps `NotFoundError`
to 404, validation failures to 400 with field details, and unexpected errors to a
generic 500 without exposing messages or stack traces.

Every request takes `X-Request-Id` from the client or receives a generated UUID. The
dispatcher places it in `AsyncLocalStorage`, and the same id is returned in the response
header. A global variable is unsafe here: while one request is suspended at `await`,
Node may start another request and overwrite that global before the first request logs
or calls a repository. `AsyncLocalStorage.run()` associates the value with the current
asynchronous call chain, so services can call `getRequestId()` without threading an id
parameter through every method, and concurrent requests retain separate values.
