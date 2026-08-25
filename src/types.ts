export enum ScopeEnum {
    Singleton = "singleton",
    Transient = "transient"
}

export enum HttpMethodEnum {
    GET = "GET",
    POST = "POST"
}

export enum ParamSourceEnum {
    Body = "body",
    Param = "param",
    Query = "query"
}

export type Scope = ScopeEnum.Singleton | ScopeEnum.Transient | 'singleton' | 'transient';

export type Token = string | symbol | Function;

export type HttpMethod = HttpMethodEnum.GET | HttpMethodEnum.POST;

export type ParamSource = ParamSourceEnum.Body | ParamSourceEnum.Param | ParamSourceEnum.Query;

export type ParamMetadata = {
    type: ParamSource;
    name?: string;
};

export type RequestSource = {
    body: unknown;
    query: URLSearchParams;
};

export type Provider<T = any> = {
    provide?: Token;
    useClass?: new (...args: any[]) => T;
    useValue?: T;
};

export type HttpResponse<T = any> = {
    statusCode: number;
    body: T;
    headers?: Record<string, string>;
}
