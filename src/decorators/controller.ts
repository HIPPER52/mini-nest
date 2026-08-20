import 'reflect-metadata';
import { CONTROLLER_PREFIX_KEY, INJECTABLE_KEY, ROUTES_KEY, SCOPE_KEY } from '../tokens';
import { HttpMethod, HttpMethodEnum, ScopeEnum } from '../types';
import { RouteMetadata } from '../interfaces';


export const Controller = (prefix: string): ClassDecorator => {
    return (target: Function) => {
        Reflect.defineMetadata(CONTROLLER_PREFIX_KEY, normalizePath(prefix), target);
        if (!Reflect.hasMetadata(ROUTES_KEY, target)) {
            Reflect.defineMetadata(ROUTES_KEY, [], target);
        }

        Reflect.defineMetadata(INJECTABLE_KEY, true, target);
        if (!Reflect.hasOwnMetadata(SCOPE_KEY, target)) {
            Reflect.defineMetadata(SCOPE_KEY, ScopeEnum.Singleton, target);
        }
    };
}


export const isController = (target: Function): boolean => {
    return typeof target === 'function' && Reflect.hasMetadata(CONTROLLER_PREFIX_KEY, target);
};

export const getControllerPrefix = (target: Function): string => {
    return Reflect.getMetadata(CONTROLLER_PREFIX_KEY, target);
};

export const getControllerRoutes = (target: Function): RouteMetadata[] => {
    return Reflect.getMetadata(ROUTES_KEY, target) || [];
};


export const Get = (path: string): MethodDecorator => {
    return (target: any, methodName: string | symbol, descriptor: PropertyDescriptor) => {
        addRouteMetadata(target, methodName, HttpMethodEnum.GET, path);
    };
};

export const Post = (path: string): MethodDecorator => {
    return (target: any, methodName: string | symbol, descriptor: PropertyDescriptor) => {
        addRouteMetadata(target, methodName, HttpMethodEnum.POST, path);
    };
};


const addRouteMetadata = (target: any, methodName: string | symbol, httpMethod: HttpMethod, path: string) => {
    const routes: RouteMetadata[] =
        Reflect.getOwnMetadata(ROUTES_KEY, target.constructor) ?? [...(Reflect.getMetadata(ROUTES_KEY, target.constructor) ?? [])];
        
    routes.push({
        methodName,
        httpMethod,
        path: normalizePath(path)
    });
    Reflect.defineMetadata(ROUTES_KEY, routes, target.constructor);
};


const normalizePath = (path: string): string => {
    if (!path.startsWith('/')) {
        path = '/' + path;
    }
    if (path.endsWith('/')) {
        path = path.slice(0, -1);
    }
    return path;
}

