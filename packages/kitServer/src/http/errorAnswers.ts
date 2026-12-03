import type { ApiErrorBody } from "@elvis8899/kit-routes";
import type { FastifyReply, FastifyRequest } from "fastify";
import { STATUS_CODES } from "node:http";
import { DomainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { HttpError } from "./httpError.js";

/** The HTTP status of each kind of domain error. */
export const domainErrorStatuses: Record<DomainErrorKindEnum, number> = {
  [DomainErrorKindEnum.NotFound]: 404,
  [DomainErrorKindEnum.Conflict]: 409,
  [DomainErrorKindEnum.Invalid]: 422,
  [DomainErrorKindEnum.Unauthorized]: 401,
  [DomainErrorKindEnum.Forbidden]: 403,
  [DomainErrorKindEnum.Unknown]: 500,
};

const reasons: Record<DomainErrorKindEnum, string> = {
  [DomainErrorKindEnum.NotFound]: "Not Found",
  [DomainErrorKindEnum.Conflict]: "Conflict",
  [DomainErrorKindEnum.Invalid]: "Unprocessable Entity",
  [DomainErrorKindEnum.Unauthorized]: "Unauthorized",
  [DomainErrorKindEnum.Forbidden]: "Forbidden",
  [DomainErrorKindEnum.Unknown]: "Internal Server Error",
};

/**
 * The body of a domain error's answer, kit-routes' `ApiErrorBody`: its
 * status and reason, its `message`, its `code`, its text in each language
 * where it has them (`messages`, which a client shows in its own), whether
 * it changed meanwhile (`changedMeanwhile`, which reloads the screen) and
 * its `details` when it has some.
 */
export const domainErrorBody = (error: DomainError): ApiErrorBody => ({
  statusCode: domainErrorStatuses[error.kind],
  error: reasons[error.kind],
  message: error.message,
  ...(error.messages ? { messages: error.messages } : {}),
  code: error.code,
  ...(error.changedMeanwhile && { changedMeanwhile: true }),
  ...(error.details === undefined ? {} : { details: error.details }),
});

/** An answer to an error: its status and body. */
export interface ErrorAnswer {
  status: number;
  body: object;
  // Not the client's doing: logged
  unexpected?: true;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

// Fastify's own refusals (malformed JSON, a body over the limit, a type it
// doesn't read) and "http-errors"-shaped ones, which carry their status
const httpErrorOf = (
  error: unknown,
): { statusCode: number; message: string } | undefined => {
  if (!isRecord(error)) return undefined;
  const { statusCode, message, code, expose } = error;
  if (
    typeof statusCode !== "number" ||
    !Number.isInteger(statusCode) ||
    statusCode < 400 ||
    statusCode >= 600 ||
    typeof message !== "string"
  )
    return undefined;
  const fromFastify =
    typeof error.constructor === "function" &&
    error.constructor.name === "FastifyError" &&
    typeof code === "string";
  const fromHttpErrors =
    error instanceof Error &&
    typeof expose === "boolean" &&
    error.status === statusCode;
  const plain = !(error instanceof Error) && message !== "";
  if (!fromFastify && !fromHttpErrors && !plain) return undefined;
  return {
    statusCode,
    // A 5xx's message isn't for the client
    message:
      expose === false ? (STATUS_CODES[statusCode] ?? unknownMessage) : message,
  };
};

const unknownMessage = "Internal server error";

/**
 * What an error answers, with the bodies NestJS's exception filters give
 * (the apps' clients were written for them): a domain error its `ApiErrorBody`, an
 * `HttpError` its own body, Fastify's refusals `{ statusCode, message }`,
 * anything else a 500 telling nothing of it.
 */
export const errorAnswer = (error: unknown): ErrorAnswer => {
  if (error instanceof DomainError) {
    const body = domainErrorBody(error);
    return { status: body.statusCode, body };
  }
  if (error instanceof HttpError)
    return { status: error.status, body: error.body };
  const http = httpErrorOf(error);
  if (http) return { status: http.statusCode, body: http };
  return {
    status: 500,
    body: { statusCode: 500, message: unknownMessage },
    unexpected: true,
  };
};

/**
 * Answers an error (Fastify's error handler, for every route),
 * logging the unexpected ones.
 */
export const answerError =
  (logError: (error: unknown) => void) =>
  (error: unknown, _request: FastifyRequest, reply: FastifyReply) => {
    const { status, body, unexpected } = errorAnswer(error);
    if (unexpected) logError(error);
    return reply.status(status).send(body);
  };
