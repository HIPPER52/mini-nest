import 'reflect-metadata';
import { Container } from '../src/container';
import { Controller, Get, Post } from '../src/decorators/controller';
import { Injectable } from '../src/decorators/injectable';
import { Body, Param, Query } from '../src/decorators/params';
import { Dispatcher } from '../src/dispatcher';
import { CreateUserDto, CreateUserSchema } from '../src/dto/create-user.dto';
import { ZodValidationPipe } from '../src/pipes/zod-validation.pipe';
import { RequestIdService } from '../src/services/request-id.service';
import { Router } from '../src/router';

@Injectable()
export class UsersService {
    constructor(private readonly requestIds: RequestIdService) {}

    findOneCalls = 0;

    findOne(id: string) {
        this.findOneCalls += 1;
        return { id, name: 'Ada' };
    }

    currentRequestId(): string | undefined {
        return this.requestIds.currentRequestId();
    }
}


@Controller('users')
export class UsersController {
    constructor(readonly service: UsersService) {}

    @Get('boom')
    boom(): never {
        throw new Error('boom');
    }

    @Get('void')
    nothing(): void {}

    @Get('search')
    search(@Query() query: Record<string, string>) {
        return { query };
    }

    @Get('request-id')
    requestId() {
        return { requestId: this.service.currentRequestId() };
    }

    @Get(':id/profile')
    profile(@Param() params: Record<string, string>) {
        return { params };
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return { ...this.service.findOne(id), receivedType: typeof id };
    }

    @Get('')
    findAll(@Query('limit') limit: number) {
        return { limit, receivedType: typeof limit };
    }

    @Post('')
    create(@Body() dto: CreateUserDto) {
        return { isDtoInstance: dto instanceof CreateUserDto, email: dto.email, username: dto.username };
    }
}

@Controller('')
export class RootController {
    @Get('health')
    health() {
        return { status: 'ok' };
    }

    @Get('')
    index() {
        return { root: true };
    }
}

export class NotAController {}

type Ctor = new (...args: any[]) => unknown;

@Controller('base')
export class BaseController {
    @Get('item/:id')
    item(@Param('id') id: string, @Query('q') q: string) {
        return { id, q };
    }
}

@Controller('child')
export class InheritingController extends BaseController {}

export const buildRouter = (): Router => {
    const router = new Router();
    router.registerControllers(UsersController, RootController);
    return router;
};

export const buildContainer = (): Container => {
    const container = new Container();
    container.register(UsersController, { useClass: UsersController });
    container.register(RootController, { useClass: RootController });
    container.register(UsersService, { useClass: UsersService });
    container.register(RequestIdService, { useClass: RequestIdService });
    return container;
};

export type Harness = {
    port: number;
    container: Container;
    close: () => void;
    get: (path: string) => Promise<Response>;
    post: (path: string, body: unknown) => Promise<Response>;
    postRaw: (path: string, body: string) => Promise<Response>;
};


export const boot = (): Promise<Harness> => start(buildContainer(), buildRouter());

export const bootWith = (...controllers: Ctor[]): Promise<Harness> => {
    const container = new Container();
    const router = new Router();

    for (const controller of controllers) {
        container.register(controller, { useClass: controller });
        router.registerController(controller);
    }

    return start(container, router);
};

const start = async (container: Container, router: Router): Promise<Harness> => {
    const { server, port } = await new Dispatcher(router, container, {
        pipe: new ZodValidationPipe(CreateUserSchema),
    }).listen();
    const base = `http://127.0.0.1:${port}`;
    const authHeaders = { Authorization: 'Bearer valid-token' };

    return {
        port,
        container,
        close: () => server.close(),
        get: (path) => fetch(`${base}${path}`, { headers: authHeaders }),
        post: (path, body) => fetch(`${base}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify(body),
        }),
        postRaw: (path, body) => fetch(`${base}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body,
        }),
    };
};

export const validUser = {
    email: 'ada@example.com',
    username: 'adalovelace',
    password: 'secret123',
};
