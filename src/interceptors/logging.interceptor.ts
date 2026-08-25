import { ExecutionContext, Interceptor } from "../interfaces";


export class LoggingInterceptor implements Interceptor {
    async intercept(ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown> {
        const { request } = ctx;
        const startTime = performance.now();

        try {
            return await next();
        } finally {
            const duration = performance.now() - startTime;
            const path = new URL(request.url ?? '/', 'http://localhost').pathname;
            console.log(`${request.method ?? 'GET'} ${path} — ${duration.toFixed(1)} ms`);
        }
    }
}
