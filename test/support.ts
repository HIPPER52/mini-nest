import { Container } from '../src/container';
import { Token } from '../src/types';

type Ctor = new (...args: any[]) => unknown;


export const registerClasses = (container: Container, ...classes: Ctor[]): void => {
    for (const cls of classes) {
        container.register(cls, { useClass: cls });
    }
};

export const registerValue = (container: Container, token: Token, value: unknown): void => {
    container.register(token, { useValue: value });
};
