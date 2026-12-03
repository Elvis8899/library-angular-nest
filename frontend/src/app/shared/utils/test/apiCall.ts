import type { ApiCall } from "@elvis8899/kit-angular";
import type { ErrorCode } from "@library/contracts";
import type { Observable } from "rxjs";

/**
 * A stand-in for a service's API call in a spec: the answer, typed as an
 * `ApiCall` that may fail with any code, so a mocked method's
 * `mockReturnValue` takes it whatever its route's codes.
 */
export const apiCall = <T>(answer: Observable<T>): ApiCall<T, ErrorCode> =>
  answer as ApiCall<T, ErrorCode>;
