import 'reflect-metadata';
import { CUSTOM_PARAMS_TYPE_KEY } from '../tokens';
import { ParamMetadata, ParamSource, ParamSourceEnum } from '../types';

const createParamDecorator = (paramType: ParamSource) => {
    return (paramName?: string): ParameterDecorator => {
        return (
            target: Object,
            propertyKey?: string | symbol,
            parameterIndex?: number
        ) => {
            if (propertyKey === undefined || parameterIndex === undefined) {
                return;
            }

            const existingParams: Map<number, ParamMetadata> =
                Reflect.getOwnMetadata(CUSTOM_PARAMS_TYPE_KEY, target, propertyKey)
                ?? new Map(Reflect.getMetadata(CUSTOM_PARAMS_TYPE_KEY, target, propertyKey) ?? []);

            existingParams.set(parameterIndex, { type: paramType, name: paramName });
            Reflect.defineMetadata(CUSTOM_PARAMS_TYPE_KEY, existingParams, target, propertyKey);
        };
    };
};


export const Body = (paramName?: string): ParameterDecorator => {
    return createParamDecorator(ParamSourceEnum.Body)(paramName);
};

export const Param = (paramName?: string): ParameterDecorator => {
    return createParamDecorator(ParamSourceEnum.Param)(paramName);
};

export const Query = (paramName?: string): ParameterDecorator => {
    return createParamDecorator(ParamSourceEnum.Query)(paramName);
};


export const getParamsMetadata = (target: Object, propertyKey: string | symbol): Map<number, ParamMetadata> => {
    return Reflect.getMetadata(CUSTOM_PARAMS_TYPE_KEY, target, propertyKey) ?? new Map();
};
