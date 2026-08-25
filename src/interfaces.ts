import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpMethod, HttpResponse, ParamSource } from "./types";


export interface RouteMetadata {
    methodName: string | symbol;
    httpMethod: HttpMethod;
    path: string;
}

export interface RouteDefinition {
    method: HttpMethod;
    fullPath: string;
    handlerName: string | symbol;
    controllerClass: any;
}

export interface MatchedRoute {
    route: RouteDefinition;
    params: Record<string, string>;
}

export interface ExecutionContext {
    request: IncomingMessage;
    response: ServerResponse;
    params: Record<string, string>;
    body: unknown;
    query: Record<string, string>;
}

export interface CanActivate {
    canActivate(ctx: ExecutionContext): boolean | Promise<boolean>;
}

export interface Interceptor {
    intercept(ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown>;
}

export interface Middleware {
    use(ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown>;
}

export interface ArgumentMetadata {
    type?: ParamSource;
    metatype?: unknown;
    name?: string;
}

export interface PipeTransform {
    transform(value: unknown, metadata: ArgumentMetadata): unknown | Promise<unknown>;
}

export interface ExceptionFilter {
    catch(err: unknown, ctx: ExecutionContext): HttpResponse;
}

export interface DispatcherOptions {
    middlewares?: Middleware[];
    guards?: CanActivate[];
    interceptors?: Interceptor[];
    pipe?: PipeTransform;
    exceptionFilter?: ExceptionFilter;
}
