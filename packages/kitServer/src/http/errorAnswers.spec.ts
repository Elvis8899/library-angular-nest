import type { FastifyReply, FastifyRequest } from "fastify";
import { describe, expect, it, vi } from "vitest";
import { FPF } from "../application/monads.js";
import {
  changedMeanwhileError,
  DomainError,
  domainError,
  DomainErrorKindEnum,
} from "../domain/domain.errors.js";
import { answerError, errorAnswer } from "./errorAnswers.js";
import {
  forbidden,
  HttpError,
  tooManyRequests,
  unauthorized,
  unprocessable,
} from "./httpError.js";

class ProbeTakenException extends domainError(
  DomainErrorKindEnum.Conflict,
  "probe.answerTaken",
  "Já existe.",
) {}

class ProbeChangedException extends changedMeanwhileError(
  "probe.changed",
  "Outra pessoa alterou.",
) {}

// What Fastify throws for a body it can't read
class FastifyError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(message);
  }
}

// What "http-errors" builds, its message hidden on a 5xx
class HttpErrors extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly expose: boolean,
  ) {
    super(message);
  }
  get status() {
    return this.statusCode;
  }
}

describe("errorAnswer", () => {
  it("Should answer a domain error with its kind's status and the error body", () => {
    expect(errorAnswer(new ProbeTakenException())).toEqual({
      status: 409,
      body: {
        statusCode: 409,
        error: "Conflict",
        message: "Já existe.",
        code: "probe.answerTaken",
      },
    });
    expect(errorAnswer(new ProbeChangedException()).body).toEqual({
      statusCode: 409,
      error: "Conflict",
      message: "Outra pessoa alterou.",
      code: "probe.changed",
      changedMeanwhile: true,
    });
  });

  it("Should send a domain error's text in each language, and its details", () => {
    // What an app naming its languages (ErrorLocales) and its codes'
    // details (ErrorDetailsOf) gives
    const error = new DomainError(
      DomainErrorKindEnum.Forbidden,
      "probe.notAllowed",
      FPF.unsafeCoerce({ "pt-BR": "Não pode.", "en-US": "Not allowed." }),
      { details: FPF.unsafeCoerce({ probeId: "p1" }) },
    );

    expect(errorAnswer(error)).toEqual({
      status: 403,
      body: {
        statusCode: 403,
        error: "Forbidden",
        message: "Não pode.",
        messages: { "pt-BR": "Não pode.", "en-US": "Not allowed." },
        code: "probe.notAllowed",
        details: { probeId: "p1" },
      },
    });
  });

  it("Should answer the refusals outside the domain with their bodies", () => {
    expect(
      [unauthorized(), forbidden(), tooManyRequests("Calma.")].map(errorAnswer),
    ).toEqual([
      { status: 401, body: { message: "Unauthorized", statusCode: 401 } },
      {
        status: 403,
        body: {
          message: "Forbidden resource",
          error: "Forbidden",
          statusCode: 403,
        },
      },
      { status: 429, body: { statusCode: 429, message: "Calma." } },
    ]);
  });

  it("Should answer an HttpError with its own status and body", () => {
    expect(errorAnswer(unprocessable("Não.", "invalid-Probe"))).toEqual({
      status: 422,
      body: { message: "Não.", error: "invalid-Probe", statusCode: 422 },
    });
    expect(new HttpError(418, { statusCode: 418 }).message).toBe("418");
  });

  it.each([
    [
      "Fastify's refusal",
      new FastifyError(
        "Request body is too large",
        413,
        "FST_ERR_CTP_BODY_TOO_LARGE",
      ),
      { statusCode: 413, message: "Request body is too large" },
    ],
    [
      "an exposed http-errors one",
      new HttpErrors("Bad thing", 400, true),
      { statusCode: 400, message: "Bad thing" },
    ],
    [
      "a hidden http-errors one",
      new HttpErrors("Secret", 503, false),
      { statusCode: 503, message: "Service Unavailable" },
    ],
    [
      "a hidden one of a status without a reason",
      new HttpErrors("Secret", 599, false),
      { statusCode: 599, message: "Internal server error" },
    ],
    [
      "a plain object with a status",
      { statusCode: 404, message: "Gone" },
      { statusCode: 404, message: "Gone" },
    ],
  ])("Should answer %s with its status and message", (_case, error, body) => {
    expect(errorAnswer(error)).toEqual({ status: body.statusCode, body });
  });

  it.each([
    ["an error", new Error("database down")],
    ["a status outside the errors'", { statusCode: 302, message: "Moved" }],
    ["a fractional status", { statusCode: 400.5, message: "Half" }],
    ["a status without a message", { statusCode: 400, message: 4 }],
    ["an empty plain message", { statusCode: 400, message: "" }],
    ["a status as text", { statusCode: "400", message: "Text" }],
    [
      "an Error with a status but neither Fastify's nor http-errors'",
      Object.assign(new Error("x"), { statusCode: 400 }),
    ],
    ["something else", "boom"],
  ])("Should answer %s with a 500 telling nothing", (_case, error) => {
    expect(errorAnswer(error)).toEqual({
      status: 500,
      body: { statusCode: 500, message: "Internal server error" },
      unexpected: true,
    });
  });
});

describe("answerError", () => {
  const reply = () => {
    const sent: { status: number; body: unknown } = {
      status: 0,
      body: undefined,
    };
    const fake = {
      status: (status: number) => {
        sent.status = status;
        return fake;
      },
      send: (body: unknown) => {
        sent.body = body;
        return fake;
      },
    };
    return { sent, reply: FPF.unsafeCoerce<object, FastifyReply>(fake) };
  };
  const request = FPF.unsafeCoerce<object, FastifyRequest>({});

  it("Should send the answer, logging only what wasn't the client's doing", () => {
    const logError = vi.fn();
    const handle = answerError(logError);
    const failure = new Error("database down");
    const refused = reply();
    const failed = reply();

    handle(unprocessable("Não."), request, refused.reply);
    handle(failure, request, failed.reply);

    expect(refused.sent).toEqual({
      status: 422,
      body: {
        message: "Não.",
        error: "Unprocessable Entity",
        statusCode: 422,
      },
    });
    expect(failed.sent.status).toBe(500);
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(failure);
  });
});
