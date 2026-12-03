import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Logger } from "../logger/logger.js";
import { spyLogger } from "../specHelpers.js";
import { executeTask, executeTasks } from "./executeTask.js";
import { fromInputRE, inputRTE, inputsRTE } from "./fromInput.js";
import { loggerOnLeftR, summaryOf } from "./handleLog.js";
import { E, FPF, O, RTE, TE } from "./monads.js";
import { noop } from "./noop.js";
import { allRTE, bindAll, orConflict, orFail, perform } from "./perform.js";
import { validateFromUnknown, validateWith } from "./validateWith.js";

const { root, logger } = spyLogger();
const env = { logger };
const conflict = () => new Error("conflict");
const user = { id: "u1", name: "Ana" };

beforeEach(() => {
  vi.clearAllMocks();
});

const run = <A>(task: RTE.ReaderTaskEither<{ logger: Logger }, Error, A>) =>
  task(env)();

describe("perform, orFail, orConflict and bindAll", () => {
  class FakeUserRepository {
    findById = (id: string) => TE.right(id === user.id ? O.some(user) : O.none);
    failing = () => TE.left(conflict());
  }
  const users = new FakeUserRepository();

  it("Should run a port's method as a step logged under its name", async () => {
    expect(await run(perform(users).findById("u1"))).toEqual(
      E.right(O.some(user)),
    );
    expect(root.debug).toHaveBeenCalledWith(
      { value: { some: { id: user.id } } },
      "UserRepository.findById succeeded",
    );

    expect(await run(perform(users).failing())).toEqual(E.left(conflict()));
    expect(root.warn).toHaveBeenCalledWith(
      "Error - UserRepository.failing failed",
    );
  });

  it("Should return what orFail finds, or fail", async () => {
    expect(await run(orFail(perform(users).findById("u1"), conflict))).toEqual(
      E.right(user),
    );
    expect(await run(orFail(perform(users).findById("u2"), conflict))).toEqual(
      E.left(conflict()),
    );
  });

  it("Should fail orConflict only on a conflicting row", async () => {
    expect(
      await run(orConflict(perform(users).findById("u2"), conflict)),
    ).toEqual(E.right(undefined));
    expect(
      await run(orConflict(perform(users).findById("u1"), conflict)),
    ).toEqual(E.left(conflict()));
    expect(
      await run(
        orConflict(
          perform(users).findById("u1"),
          conflict,
          (other) => other.id !== user.id,
        ),
      ),
    ).toEqual(E.right(undefined));
  });

  it("Should run bindAll's lookups at once and bind them to the scope", async () => {
    const started: string[] = [];
    const lookup =
      (
        name: string,
        value: number,
      ): RTE.ReaderTaskEither<unknown, Error, number> =>
      () =>
      async () => {
        started.push(name);
        // Each waits for the other to start
        await new Promise((resolve) => setTimeout(resolve, 5));
        return E.right(started.length === 2 ? value : -1);
      };
    expect(
      await run(
        FPF.pipe(
          RTE.right({ id: "u1" }),
          bindAll(({ id }) => ({
            user: orFail(perform(users).findById(id), conflict),
            a: lookup("a", 1),
            b: lookup("b", 2),
          })),
        ),
      ),
    ).toEqual(E.right({ id: "u1", user, a: 1, b: 2 }));
  });

  it("Should refuse, in its types, a bindAll lookup named as the scope's", () => {
    const rebinds = FPF.pipe(
      RTE.right({ id: "u1" }),
      bindAll(() => ({ id: perform(users).findById("u2") })),
    );
    // @ts-expect-error: a lookup can't rebind a name the scope has
    const checked: RTE.ReaderTaskEither<unknown, Error, unknown> = rebinds;
    expect(checked).toBe(rebinds);
  });

  it("Should fail bindAll with the first lookup, in order, that fails", async () => {
    const notFound = () => new Error("notFound");
    expect(
      await run(
        FPF.pipe(
          RTE.right({ id: "u2" }),
          bindAll(({ id }) => ({
            user: orFail(perform(users).findById(id), notFound),
            other: perform(users).failing(),
          })),
        ),
      ),
    ).toEqual(E.left(notFound()));
  });

  it("Should give allRTE's values by name", async () => {
    expect(await run(allRTE({ a: RTE.right(1), b: RTE.right("b") }))).toEqual(
      E.right({ a: 1, b: "b" }),
    );
  });
});

describe("inputRTE and inputsRTE", () => {
  it("Should parse one input, logging it", async () => {
    expect(await run(inputRTE(z.coerce.number(), "count", "2"))).toEqual(
      E.right(2),
    );
    expect(root.debug).toHaveBeenCalledWith(
      { value: 2 },
      "count parsed successfully.",
    );
  });

  it("Should parse every input, failing with the first that doesn't parse", async () => {
    expect(
      await run(
        inputsRTE({
          id: [z.string(), "id", "u1"],
          count: [z.number(), "count", 2],
        }),
      ),
    ).toEqual(E.right({ id: "u1", count: 2 }));

    const failed = await run(
      inputsRTE({
        id: [z.string(), "id", "u1"],
        count: [z.number(), "count", FPF.unsafeCoerce<string, number>("x")],
        other: [z.number(), "other", FPF.unsafeCoerce<string, number>("y")],
      }),
    );
    expect(E.isLeft(failed) && failed.left.message).toMatch(
      /^The data count is invalid/,
    );
    expect(root.warn).toHaveBeenCalledWith(
      "HttpError - count corrupted or outdated",
    );
    expect(root.warn).toHaveBeenCalledWith(
      "HttpError - other corrupted or outdated",
    );
  });

  it("Should give a parser for any environment with a logger", () => {
    expect(fromInputRE(z.string(), "name")("Ana")(env)).toEqual(E.right("Ana"));
  });
});

describe("validateWith", () => {
  it("Should parse, or fail with a 422 naming the data", () => {
    expect(validateWith(z.string(), "Name")("Ana")).toEqual(E.right("Ana"));
    expect(validateFromUnknown(z.string(), "Name")(1)).toMatchObject(
      E.left({ status: 422, body: { error: "invalid-Name" } }),
    );
  });
});

describe("loggerOnLeftR", () => {
  it("Should log the error's cause, which the client never sees", () => {
    const cause = new Error("connection refused");

    loggerOnLeftR("Save failed")(new Error("down", { cause }))(env);
    loggerOnLeftR("Save failed")(new Error("plain", { cause: "text" }))(env);

    expect(root.error).toHaveBeenCalledWith(
      expect.stringMatching(/^Caused by - connection refused - /),
    );
    expect(root.error).toHaveBeenCalledTimes(3);
  });
});

describe("summaryOf", () => {
  it("Should sum a value up for the debug log", () => {
    expect(summaryOf([1, 2])).toEqual({ count: 2 });
    expect(summaryOf(null)).toBeNull();
    expect(summaryOf("text")).toBe("text");
    expect(summaryOf(O.none)).toBe("none");
    expect(summaryOf(O.some([1]))).toEqual({ some: { count: 1 } });
    expect(summaryOf({ _tag: "Right", right: 1 })).toEqual({
      fields: ["_tag", "right"],
    });
    expect(summaryOf({ _tag: "Some" })).toEqual({ fields: ["_tag"] });
    expect(summaryOf({ id: "u1", name: "Ana" })).toEqual({ id: "u1" });
    expect(summaryOf({ id: 1, name: "Ana" })).toEqual({
      fields: ["id", "name"],
    });
  });
});

describe("executeTask and executeTasks", () => {
  it("Should resolve a task's value, or reject with its error", async () => {
    await expect(executeTask(TE.right(1))).resolves.toBe(1);
    await expect(executeTask(TE.left(conflict()))).rejects.toThrow("conflict");
    await expect(
      executeTask(() => Promise.reject(new Error("thrown"))),
    ).rejects.toThrow("thrown");
  });

  it("Should run several at once, their values in order", async () => {
    await expect(executeTasks(TE.right(1), TE.right("b"))).resolves.toEqual([
      1,
      "b",
    ]);
  });
});

describe("noop", () => {
  it("Should do nothing", () => {
    expect(noop()).toBeUndefined();
  });
});
