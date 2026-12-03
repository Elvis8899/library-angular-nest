import { pinoHttp } from "pino-http";
import { describe, expect, it, vi } from "vitest";
import { FPF } from "../application/monads.js";
import { fakePino } from "../specHelpers.js";
import { Logger, logRequests } from "./logger.js";

describe("Logger's lines", () => {
  const levels = ["trace", "debug", "info", "warn", "error", "fatal"] as const;
  const root = fakePino();
  const logger = new Logger(() => FPF.unsafeCoerce(root));
  const inContext = logger.withContext("CreateUser");

  it.each(levels)("Should log at %s as given, without a context", (level) => {
    logger[level]({ id: 1 }, "saved");
    logger[level]("plain");

    expect(root[level]).toHaveBeenCalledWith({ id: 1 }, "saved");
    expect(root[level]).toHaveBeenCalledWith("plain");
  });

  it("Should add its context to the fields, as nestjs-pino did", () => {
    root.info.mockClear();
    inContext.info({ name: "Ana" }, "CreateUser received");
    inContext.info("CreateUser received");
    inContext.info(null);

    expect(root.info).toHaveBeenNthCalledWith(
      1,
      { context: "CreateUser", name: "Ana" },
      "CreateUser received",
    );
    expect(root.info).toHaveBeenNthCalledWith(
      2,
      { context: "CreateUser" },
      "CreateUser received",
    );
    expect(root.info).toHaveBeenNthCalledWith(3, { context: "CreateUser" });
  });

  it("Should name an error err", () => {
    const error = new Error("down");

    inContext.error(error);

    expect(root.error).toHaveBeenCalledWith({
      context: "CreateUser",
      err: error,
    });
  });
});

describe("logRequests", () => {
  it("Should give the raw response the headers Fastify holds", () => {
    const hooks = new Map<string, (...args: unknown[]) => void>();
    logRequests(
      FPF.unsafeCoerce({
        addHook: (name: string, hook: (...args: unknown[]) => void) =>
          hooks.set(name, hook),
      }),
      pinoHttp({ level: "silent" }),
    );
    const setHeader = vi.fn();
    const done = vi.fn();

    hooks.get("onSend")?.(
      {},
      {
        getHeaders: () => ({ "content-type": "text/plain", gone: undefined }),
        raw: { setHeader },
      },
      "",
      done,
    );

    expect(setHeader.mock.calls).toEqual([["content-type", "text/plain"]]);
    expect(done).toHaveBeenCalled();
  });
});
