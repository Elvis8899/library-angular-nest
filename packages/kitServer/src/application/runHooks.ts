import { Logger } from "../logger/logger.js";
import { E } from "./monads.js";

/** A use case's run as it starts, as its hooks see it. */
export interface RunStart {
  // What it runs under: the command's class name, or the query's without
  // "Query" (WoodBatchQuery runs as WoodBatch)
  name: string;
  command: boolean;
  // What it logs of its input (`logged`), undefined for none
  logged: unknown;
  // Its input as given
  given: unknown;
  // The use case's logger, its lines under its name
  logger: Logger;
}

/** How a run ended: its outcome, the keys of the events it published, in
 * order, and whether it changed nothing on purpose (`nothingChangedRTE`). */
export interface RunEnd {
  result: E.Either<Error, unknown>;
  published: readonly string[];
  changedNothing: boolean;
}

/** What a hook does once the run ended, awaited before the run answers. */
export type RunEnded = (end: RunEnd) => void | Promise<void>;

/**
 * A step of every use case's run besides its pipeline: told of the run as
 * it starts, it answers what it does once the run ended, if anything (the
 * log, the metrics, the audit, a command's announcement, the specs'
 * checks). The kernel starts each hook in order before the pipeline runs,
 * then awaits each one's end in the same order before the run answers, so
 * a hook that ends later sees the time the earlier ones took. A hook's
 * error fails the run: one whose failure mustn't (the audit's write) logs
 * it instead.
 */
export type RunHook = (run: RunStart) => RunEnded | undefined;

/**
 * The runs' hooks, in order: the container gives the use cases those the
 * app lists (`factory(RunHooks, [Metrics, …], (metrics, …) => ({ hooks:
 * [logReceived, …, timedRuns(metrics), …] }))`).
 */
export abstract class RunHooks {
  abstract readonly hooks: readonly RunHook[];
}

/** Logs the request under the use case's name, with what it logs of its
 * input (only the name when that's none). */
export const logReceived: RunHook = ({ name, logged, logger }) => {
  if (logged === undefined) logger.info(`${name} received`);
  else logger.info(logged, `${name} received`);
  return undefined;
};
