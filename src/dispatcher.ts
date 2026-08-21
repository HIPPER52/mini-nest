import { createServer as createHttpServer, IncomingMessage, Server, ServerResponse } from "node:http";
import { AddressInfo } from "node:net";
import { Container } from "./container";
import { getParamsMetadata } from "./decorators/params";
import { BadRequestError, HttpError, NotFoundError } from "./errors";
import { MatchedRoute } from "./interfaces";
import { Router } from "./router";
import { HttpMethodEnum, ParamMetadata, ParamSourceEnum, RequestSource } from "./types";
import { ValidationPipe } from "./pipes/validation.pipe";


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
    constructor(
        private readonly router: Router,
        private readonly container: Container,
        private readonly validationPipe: ValidationPipe = new ValidationPipe(),
    ) {}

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
        try {
            const url = new URL(req.url ?? '/', 'http://localhost');
            const method = req.method ?? HttpMethodEnum.GET;

            const matched = this.router.match(method, url.pathname);
            if (matched === null) {
                throw new NotFoundError(`Cannot ${method} ${url.pathname}`);
            }

            const body = method === HttpMethodEnum.GET ? undefined : await readBody(req);
            const args = await this.buildArgs(matched, { body, query: url.searchParams });

            const controller = this.container.resolve<any>(matched.route.controllerClass);
            const result = await controller[matched.route.handlerName](...args);

            this.send(res, method === HttpMethodEnum.POST ? 201 : 200, result);
        } catch (error) {
            this.sendError(res, error);
        }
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

                return this.validationPipe.transform(raw, { metatype });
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

    private sendError(res: ServerResponse, error: unknown): void {
        if (error instanceof HttpError) {
            this.send(res, error.status, {
                statusCode: error.status,
                message: error.message,
                ...(error.details === undefined ? {} : { errors: error.details }),
            });
            return;
        }

        console.error('Unhandled error while dispatching request:', error);
        this.send(res, 500, { statusCode: 500, message: 'Internal Server Error' });
    }
}
