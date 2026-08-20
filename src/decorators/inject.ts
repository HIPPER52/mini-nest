import 'reflect-metadata';
import { Token } from '../types';

export const INJECT_TOKENS = Symbol('inject:tokens');

export const Inject = (token: Token): ParameterDecorator => {
    return (target, _propertyKey, parameterIndex) => {
        const existing: Map<number, Token> =
            Reflect.getOwnMetadata(INJECT_TOKENS, target) ?? new Map(Reflect.getMetadata(INJECT_TOKENS, target) ?? []);

        existing.set(parameterIndex, token);

        Reflect.defineMetadata(INJECT_TOKENS, existing, target);
    };
};
