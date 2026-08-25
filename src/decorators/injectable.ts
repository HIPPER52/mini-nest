import 'reflect-metadata';
import { INJECTABLE_KEY, SCOPE_KEY } from '../tokens';
import { Scope, ScopeEnum } from '../types';

interface InjectableOptions {
    scope?: Scope;
}

export const Injectable = (options?: InjectableOptions): ClassDecorator => {
	return (target: Function) => {
        Reflect.defineMetadata(INJECTABLE_KEY, true, target);
        Reflect.defineMetadata(SCOPE_KEY, options?.scope ?? ScopeEnum.Singleton, target);
	};
};
