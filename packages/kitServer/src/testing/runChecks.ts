import {
  UseCaseObserver,
  type UseCaseRun,
} from "../application/useCaseObserver.js";
import { testingState } from "./state.js";

/**
 * A check of every use case's run in the specs, which fails the test it
 * ran in (`RunChecks`): `routeErrorCheck`, `changeCheck`, or the app's own.
 */
export interface RunCheck {
  /** What its failures are, heading each one: "a refusal its route
   * doesn't document". */
  readonly title: string;
  /** What it reads once, before the first run (the routes' literals). */
  readonly ready?: () => Promise<void>;
  /** The run's failures, none when it passes. */
  readonly check: (run: UseCaseRun) => readonly string[];
}

/**
 * The specs' `UseCaseObserver`: each run goes through every check, and
 * the failures wait for the test's end, when `failures()` takes them. The
 * containers of the specs get it in place of the app's silent observer
 * (`container.override(UseCaseObserver, checks)`), and the runner's setup
 * file awaits `ready()` before the tests and fails a test whose runs
 * failed:
 *
 *   beforeAll(() => appRunChecks.ready());
 *   afterEach(() => {
 *     expect(appRunChecks.failures(), "runs the checks refuse").toEqual([]);
 *   });
 *
 * No test runner of its own: the hooks are the app's.
 */
export class RunChecks extends UseCaseObserver {
  constructor(private readonly checks: readonly RunCheck[]) {
    super();
  }

  ran(run: UseCaseRun): void {
    const { failures } = testingState();
    for (const { title, check } of this.checks)
      for (const failure of check(run)) failures.push(`${title}: ${failure}`);
  }

  /** Reads what the checks need, once per worker. */
  async ready(): Promise<void> {
    await Promise.all(this.checks.map((check) => check.ready?.()));
  }

  /** The failures since the last call, each once, forgotten as taken. */
  failures(): string[] {
    return [...new Set(testingState().failures.splice(0))];
  }
}

/** The specs' observer, with these checks:
 * `runChecks(routeErrorCheck(appModules), changeCheck({ eventKey }))`. */
export const runChecks = (...checks: readonly RunCheck[]): RunChecks =>
  new RunChecks(checks);

/**
 * A command that succeeded must have published `eventKey` (a resource's
 * change, which the screens showing it reload on), or said it changed
 * nothing (`nothingChangedRTE`). Every command's success runs in some spec
 * when the coverage is complete, so a forgotten announcement fails there.
 * `exempt` names the commands that change nothing a screen shows (a
 * login), by their run's name.
 */
export const changeCheck = ({
  eventKey,
  exempt = [],
}: {
  eventKey: string;
  exempt?: readonly string[];
}): RunCheck => ({
  title: `a command that succeeded without publishing ${eventKey}`,
  check: ({ name, command, succeeded, published, changedNothing }) =>
    command &&
    succeeded &&
    !changedNothing &&
    !published.includes(eventKey) &&
    !exempt.includes(name)
      ? [name]
      : [],
});
