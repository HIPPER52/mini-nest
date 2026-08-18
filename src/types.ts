export enum ScopeEnum {
    Singleton = "singleton",
    Transient = "transient"
}

export type Scope = ScopeEnum.Singleton | ScopeEnum.Transient;

export type Provider<T = any> = {
    provide?: Token;
    useClass?: new (...args: any[]) => T;
    useValue?: T;
};

export type Token = string | symbol | Function;
