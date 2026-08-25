import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextStore {
    requestId: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

export const getRequestId = (): string | undefined =>
    requestContextStorage.getStore()?.requestId;
