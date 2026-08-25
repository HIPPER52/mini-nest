import { createServer as createHttpServer, IncomingMessage, Server, ServerResponse } from "node:http";
import { randomUUID } from 'node:crypto';
import { AddressInfo } from "node:net";
import { Container } from "./container";
import { requestContextStorage } from './context/request-context';
import { getParamsMetadata } from "./decorators/params";
import { BadRequestError, ForbiddenError, NotFoundError } from "./errors";
import { ExceptionsFilter } from './filters/exception.filter';
import { AuthGuard } from './guards/auth.guard';
import {
    CanActivate,
    DispatcherOptions,
    ExceptionFilter,
    ExecutionContext,
    Interceptor,
    MatchedRoute,
    Middleware,
    PipeTransform,
} from "./interfaces";
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { ZodValidationPipe } from './pipes/zod-validation.pipe';
import { Router } from "./router";
import { HttpMethodEnum, HttpResponse, ParamMetadata, ParamSourceEnum, RequestSource } from "./types";


const readBody = (req: IncomingMessage): Promise<unknown> =>
    new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];

        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('error', reject);
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');

            if (raw.length === 0) {
                resolve(undefined);
                return;
            }

            try {
                resolve(JSON.parse(raw));
            } catch {
                reject(new BadRequestError('Malformed JSON body'));
            }
        });
    });


const coerce = (value: string | undefined, metatype: unknown, source: string, name: string): unknown => {
    if (value === undefined) {
        return undefined;
    }
    if (metatype === Number) {
        const parsed = value.trim() === '' ? Number.NaN : Number(value);

        if (!Number.isFinite(parsed)) {
            throw new BadRequestError(`${source} "${name}" must be a number, received "${value}"`);
        }

        return parsed;
    }
    if (metatype === Boolean) {
        return value === 'true' || value === '1';
    }
    return value;
};

export class Dispatcher {
    private readonly middlewares: Middleware[];
    private readonly guards: CanActivate[];
    private readonly interceptors: Interceptor[];
    private readonly pipe: PipeTransform;
    private readonly exceptionFilter: ExceptionFilter;

    constructor(
        private readonly router: Router,
        private readonly container: Container,
        options: DispatcherOptions = {},
    ) {
        this.middlewares = options.middlewares ?? [];
        this.guards = options.guards ?? [new AuthGuard()];
        this.interceptors = options.interceptors ?? [new LoggingInterceptor()];
        this.pipe = options.pipe ?? new ZodValidationPipe();
        this.exceptionFilter = options.exceptionFilter ?? new ExceptionsFilter();
    }

    createServer(): Server {
        return createHttpServer((req, res) => {
            void this.handle(req, res);
        });
    }

    async listen(port = 0): Promise<{ server: Server; port: number }> {
        const server = this.createServer();
        await new Promise<void>((resolve) => server.listen(port, resolve));
        return { server, port: (server.address() as AddressInfo).port };
    }

    private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
        const incomingRequestId = req.headers['x-request-id'];
        const requestId = (
            Array.isArray(incomingRequestId) ? incomingRequestId[0] : incomingRequestId
        )?.trim() || randomUUID();

        res.setHeader('X-Request-Id', requestId);

        await requestContextStorage.run({ requestId }, async () => {
            const url = new URL(req.url ?? '/', 'http://localhost');
            const method = req.method ?? HttpMethodEnum.GET;
            const ctx: ExecutionContext = {
                request: req,
                response: res,
                params: {},
                body: undefined,
                query: Object.fromEntries(url.searchParams),
            };

            try {
                const result = await this.runMiddlewares(ctx, () => this.invokeRoute(ctx, method, url));

                if (!res.writableEnded) {
                    this.send(res, method === HttpMethodEnum.POST ? 201 : 200, result);
                }
            } catch (error) {
                if (!res.writableEnded) {
                    this.sendResponse(res, this.exceptionFilter.catch(error, ctx));
                }
            }
        });
    }

    private async invokeRoute(ctx: ExecutionContext, method: string, url: URL): Promise<unknown> {
        const matched = this.router.match(method, url.pathname);
        if (matched === null) {
            throw new NotFoundError(`Cannot ${method} ${url.pathname}`);
        }

        ctx.params = matched.params;

        for (const guard of this.guards) {
            if (!await guard.canActivate(ctx)) {
                throw new ForbiddenError();
            }
        }

        ctx.body = method === HttpMethodEnum.GET ? undefined : await readBody(ctx.request);

        return this.runInterceptors(ctx, async () => {
            const args = await this.buildArgs(matched, { body: ctx.body, query: url.searchParams });
            const controller = this.container.resolve<any>(matched.route.controllerClass);
            return controller[matched.route.handlerName](...args);
        });
    }

    private runMiddlewares(
        ctx: ExecutionContext,
        handler: () => Promise<unknown>,
        index = 0,
    ): Promise<unknown> {
        const middleware = this.middlewares[index];
        return middleware === undefined
            ? handler()
            : middleware.use(ctx, () => this.runMiddlewares(ctx, handler, index + 1));
    }

    private runInterceptors(
        ctx: ExecutionContext,
        handler: () => Promise<unknown>,
        index = 0,
    ): Promise<unknown> {
        const interceptor = this.interceptors[index];
        return interceptor === undefined
            ? handler()
            : interceptor.intercept(ctx, () => this.runInterceptors(ctx, handler, index + 1));
    }

    private async buildArgs(matched: MatchedRoute, source: RequestSource): Promise<unknown[]> {
        const { controllerClass, handlerName } = matched.route;
        const prototype = controllerClass.prototype;

        const paramTypes: unknown[] = Reflect.getMetadata('design:paramtypes', prototype, handlerName) ?? [];
        const paramsMetadata = getParamsMetadata(prototype, handlerName);

        const args: unknown[] = new Array(paramTypes.length).fill(undefined);

        for (const [index, metadata] of paramsMetadata) {
            args[index] = await this.extract(metadata, paramTypes[index], matched, source);
        }

        return args;
    }

    private async extract(
        metadata: ParamMetadata,
        metatype: unknown,
        matched: MatchedRoute,
        source: RequestSource,
    ): Promise<unknown> {
        switch (metadata.type) {
            case ParamSourceEnum.Body: {
                const raw = metadata.name === undefined
                    ? source.body
                    : (source.body as Record<string, unknown> | undefined)?.[metadata.name];

                return this.pipe.transform(raw, {
                    type: metadata.type,
                    metatype,
                    name: metadata.name,
                });
            }

            case ParamSourceEnum.Param:
                return metadata.name === undefined
                    ? matched.params
                    : coerce(matched.params[metadata.name], metatype, 'path parameter', metadata.name);

            case ParamSourceEnum.Query:
                return metadata.name === undefined
                    ? Object.fromEntries(source.query)
                    : coerce(source.query.get(metadata.name) ?? undefined, metatype, 'query parameter', metadata.name);
        }
    }

    private send(res: ServerResponse, status: number, payload: unknown): void {
        if (payload === undefined) {
            res.writeHead(204).end();
            return;
        }

        const body = JSON.stringify(payload);

        res.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(body),
        });
        res.end(body);
    }

    private sendResponse(res: ServerResponse, response: HttpResponse): void {
        for (const [name, value] of Object.entries(response.headers ?? {})) {
            res.setHeader(name, value);
        }
        this.send(res, response.statusCode, response.body);
    }
}
