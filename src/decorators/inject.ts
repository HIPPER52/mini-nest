import 'reflect-metadata';
import { Token } from '../types';

export const INJECT_TOKENS = Symbol('inject:tokens');

export const Inject = (token: Token): ParameterDecorator => {
    return (target, _propertyKey, parameterIndex) => {
        const existing: Map<number, Token> = Reflect.getMetadata(INJECT_TOKENS, target) ?? new Map();

        existing.set(parameterIndex, token);

        Reflect.defineMetadata(INJECT_TOKENS, existing, target);
    };
};
