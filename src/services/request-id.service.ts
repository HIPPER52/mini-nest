import { getRequestId } from '../context/request-context';
import { Injectable } from '../decorators/injectable';

@Injectable()
export class RequestIdService {
    currentRequestId(): string | undefined {
        const requestId = getRequestId();
        return requestId;
    }
}
