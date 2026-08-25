import { Injectable } from "../decorators/injectable";
import { CanActivate, ExecutionContext } from "../interfaces";


@Injectable()
export class AuthGuard implements CanActivate {
    canActivate(ctx: ExecutionContext): boolean {
        const authHeader = ctx.request.headers['authorization'];
        return authHeader === 'Bearer valid-token';
    }
}
