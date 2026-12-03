/**
 * A refusal outside the domain (no token, a check's 403, an input of the
 * wrong shape), answered with its status and its body as they are: the
 * bodies Nest's exceptions had, which the frontend (an open tab running
 * the previous one too) reads. A domain error is a `DomainError` instead.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: Readonly<Record<string, unknown>>,
  ) {
    super(typeof body.message === "string" ? body.message : String(status));
    this.name = "HttpError";
  }
}

/** No token, or one that isn't valid: the frontend logs out. */
export const unauthorized = (): HttpError =>
  new HttpError(401, { message: "Unauthorized", statusCode: 401 });

/** A route's check refused without a code: the frontend logs out. */
export const forbidden = (): HttpError =>
  new HttpError(403, {
    message: "Forbidden resource",
    error: "Forbidden",
    statusCode: 403,
  });

/** An input of the wrong shape, named by `error` (`invalid-AddMachine`). */
export const unprocessable = (
  message: string,
  error = "Unprocessable Entity",
): HttpError => new HttpError(422, { message, error, statusCode: 422 });

/** Too many requests in the window (login's limit). */
export const tooManyRequests = (message: string): HttpError =>
  new HttpError(429, { statusCode: 429, message });
