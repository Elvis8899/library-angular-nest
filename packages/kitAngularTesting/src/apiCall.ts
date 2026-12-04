import type { ApiCall } from "@elvis8899/kit-angular";
import type { ErrorCode } from "@elvis8899/kit-routes";
import type { Observable } from "rxjs";

/**
 * A stand-in for an API call in a spec that mocks the service making it:
 * the answer, typed as an `ApiCall` that may fail with any code, so a
 * mocked method's `mockReturnValue(apiCall(of(book)))` takes it whatever
 * its route's codes. An `ApiCall` is an Observable at run time; its codes
 * are only in its type, which a plain Observable lacks.
 */
export const apiCall = <T>(answer: Observable<T>): ApiCall<T, ErrorCode> =>
  answer as ApiCall<T, ErrorCode>;
