import { HttpMethod } from "./types";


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
