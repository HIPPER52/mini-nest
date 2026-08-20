import { INJECT_TOKENS } from "./decorators/inject";
import { INJECTABLE_KEY, SCOPE_KEY } from "./tokens";
import { Provider, ScopeEnum, Token } from "./types";

const tokenName = (token: Token): string =>
    typeof token === 'function' ? (token.name || '<anonymous class>') : String(token);

export class Container {
    providers: Map<Token, Provider> = new Map<Token, any>();
    instances: Map<Token, unknown> = new Map<Token, unknown>();

    register(token: Token, provider: Provider): void {
        this.providers.set(token, provider);
    }

    resolve<T>(token: Token, path: Token[] = []): T {
        if (path.includes(token)) {
            throw new Error(`Circular dependency detected: ${[...path, token].map(tokenName).join(' -> ')}`);
        }

        if (this.instances.has(token)) {
            return this.instances.get(token) as T;
        }

        const provider = this.providers.get(token);
        if (provider && 'useValue' in provider) {
            return provider.useValue as T;
        }

        if (!provider) {
            throw new Error(`No provider found for ${tokenName(token)}`);
        }

        const targetClass = provider.useClass;
        if (!targetClass) {
            throw new Error(`Provider for ${tokenName(token)} has no useClass`);
        }

        if (!Reflect.getOwnMetadata(INJECTABLE_KEY, targetClass)) {
            throw new Error(`${tokenName(targetClass)} is not injectable: add the @Injectable() decorator`);
        }

        const paramTypes: any[] = Reflect.getMetadata('design:paramtypes', targetClass) || [];
        const injectTokens: Map<number, Token> = Reflect.getMetadata(INJECT_TOKENS, targetClass) || new Map();

        const dependencies = paramTypes.map((paramType, index) => {
            const injectToken = injectTokens.get(index);

            if (!injectToken && (paramType === Object || paramType === undefined)) {
                throw new Error(
                    `Cannot resolve parameter #${index} of ${tokenName(targetClass)}: `
                    + `its type is erased at runtime. Add @Inject(token) for it.`,
                );
            }

            const dependencyToken = injectToken || paramType;
            return this.resolve(dependencyToken, [...path, token]);
        });

        const instance = new targetClass(...dependencies);

        const scope = Reflect.getMetadata(SCOPE_KEY, targetClass) ?? ScopeEnum.Singleton;
        if (scope === ScopeEnum.Singleton) {
            this.instances.set(token, instance);
        }
        return instance;
    }
}
