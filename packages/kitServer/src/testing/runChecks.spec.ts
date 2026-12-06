import { afterEach, describe, expect, it } from "vitest";
import type { UseCaseRun } from "../application/useCaseObserver.js";
import { changeCheck, type RunCheck, runChecks } from "./runChecks.js";
import { testingState } from "./state.js";

const run = (changes: Partial<UseCaseRun> = {}): UseCaseRun => ({
  name: "SaveThing",
  command: true,
  succeeded: true,
  published: ["resource.changed"],
  changedNothing: false,
  ...changes,
});

describe("runChecks", () => {
  afterEach(() => {
    testingState().failures.splice(0);
  });

  it("Should keep each check's failures, under its title, until taken", () => {
    const checks = runChecks(
      { title: "odd", check: ({ name }) => [name] },
      { title: "fine", check: () => [] },
    );

    checks.ran(run());
    checks.ran(run());
    checks.ran(run({ name: "Other" }));

    expect(checks.failures()).toEqual(["odd: SaveThing", "odd: Other"]);
    expect(checks.failures()).toEqual([]);
  });

  it("Should share the failures between instances, as a setup file loaded again would", () => {
    const check: RunCheck = { title: "any", check: () => ["failed"] };

    runChecks(check).ran(run());

    expect(runChecks(check).failures()).toEqual(["any: failed"]);
  });

  it("Should get every check ready, and those without a ready() too", async () => {
    let read = false;
    const checks = runChecks(
      {
        title: "reads",
        ready: () => {
          read = true;
          return Promise.resolve();
        },
        check: () => [],
      },
      { title: "plain", check: () => [] },
    );

    await checks.ready();

    expect(read).toBe(true);
  });

  it("Should keep its state where any copy of it finds it", () => {
    expect(testingState()).toBe(testingState());
  });
});

describe("changeCheck", () => {
  const check = changeCheck({
    eventKey: "resource.changed",
    exempt: ["LoginCommand"],
  }).check;

  it("Should refuse a command that succeeded without announcing its change", () => {
    expect(check(run({ published: ["other"] }))).toEqual(["SaveThing"]);
  });

  it.each([
    ["one that announced it", run()],
    [
      "one that changed nothing on purpose",
      run({ published: [], changedNothing: true }),
    ],
    ["a failed one", run({ published: [], succeeded: false })],
    ["a query", run({ published: [], command: false })],
    ["an exempt one", run({ published: [], name: "LoginCommand" })],
  ])("Should let %s through", (_, ran) => {
    expect(check(ran)).toEqual([]);
  });

  it("Should exempt nothing by default, and name the event in its title", () => {
    const { title, check: exempting } = changeCheck({ eventKey: "x.changed" });

    expect(title).toBe("a command that succeeded without publishing x.changed");
    expect(exempting(run({ name: "LoginCommand", published: [] }))).toEqual([
      "LoginCommand",
    ]);
  });
});
