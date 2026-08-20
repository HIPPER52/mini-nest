import { getControllerPrefix, getControllerRoutes, isController } from "./decorators/controller";
import { MatchedRoute, RouteDefinition } from "./interfaces";


const toSegments = (path: string): string[] => path.split('/').filter(Boolean);

const matchPath = (template: string, pathname: string): Record<string, string> | null => {
    const templateSegments = toSegments(template);
    const pathSegments = toSegments(pathname);

    if (templateSegments.length !== pathSegments.length) {
        return null;
    }

    const params: Record<string, string> = {};

    for (const [index, templateSegment] of templateSegments.entries()) {
        const pathSegment = pathSegments[index]!;

        if (templateSegment.startsWith(':')) {
            params[templateSegment.slice(1)] = decodeURIComponent(pathSegment);
            continue;
        }

        if (templateSegment !== pathSegment) {
            return null;
        }
    }

    return params;
};

export class Router {
    routes: RouteDefinition[] = [];

    register(route: RouteDefinition) {
        this.routes.push(route);
    }

    registerController(controllerClass: Function): void {
        if (!isController(controllerClass)) {
            throw new Error(`${controllerClass.name} is not a controller: add the @Controller(prefix) decorator`);
        }

        const prefix = getControllerPrefix(controllerClass);

        for (const route of getControllerRoutes(controllerClass)) {
            this.register({
                method: route.httpMethod,
                fullPath: `${prefix}${route.path}` || '/',
                handlerName: route.methodName,
                controllerClass,
            });
        }
    }

    registerControllers(...controllerClasses: Function[]): void {
        for (const controllerClass of controllerClasses) {
            this.registerController(controllerClass);
        }
    }

    getRoutes(): RouteDefinition[] {
        return this.routes;
    }

    match(method: string, pathname: string): MatchedRoute | null {
        for (const route of this.routes) {
            if (route.method !== method) {
                continue;
            }

            const params = matchPath(route.fullPath, pathname);

            if (params !== null) {
                return { route, params };
            }
        }

        return null;
    }
}
