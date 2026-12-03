import { z } from "zod";
import { Clock } from "../clock/clock.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import type { DomainEvent } from "../events/domainEvents.js";
import { Logger } from "../logger/logger.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { preparation } from "./container.js";
import { executeTask } from "./executeTask.js";
import { inputRTE } from "./fromInput.js";
import { FPF, RTE } from "./monads.js";
import { perform } from "./perform.js";
import { type Recording, recordingOf } from "./recording.js";
import { type RunEnded, type RunHook, RunHooks } from "./runHooks.js";

/** What a handler's pipeline reads: the logger and the event publisher. */
export interface UseCaseEnv {
  logger: Logger;
  events: RunEvents;
}

/** A run's publisher: the app's, keeping what the run published (and
 * whether it changed nothing on purpose) for the run's hooks. */
export type RunEvents = Pick<RunEventPublisher, "publishEvent" | "unchanged">;

class RunEventPublisher {
  readonly published: string[] = [];
  changedNothing = false;

  constructor(private readonly events: DomainEventPublisher) {}

  publishEvent: DomainEventPublisher["publishEvent"] = (event) => {
    this.published.push(event.eventKey);
    return this.events.publishEvent(event);
  };

  unchanged = (): void => {
    this.changedNothing = true;
  };
}

/** What UseCase knows of the use case it runs for. */
interface UseCaseOf {
  // What its runs are logged, timed and audited under: the command's class
  // name, or the query's without "Query" (WoodBatchQuery runs as WoodBatch)
  name: string;
  // Commands are audited, queries aren't
  command: boolean;
}

/** The name a use case runs under (logged, timed, audited): its class's,
 * a query's without "Query" (`WoodBatchQuery` runs as `WoodBatch`). */
export const runNameOf = (useCase: { name: string }): string =>
  useCase.name.replace(/Query$/, "");

const useCaseOf = (handler: object): UseCaseOf | undefined =>
  handler instanceof UseCaseHandler
    ? {
        name: runNameOf(handler.constructor),
        command: handler instanceof CommandUseCase,
      }
    : undefined;

/**
 * Runs a command's or query's pipeline and turns the task into a Promise,
 * between the app's hooks (`RunHooks`): each starts in order before the
 * pipeline runs, and each one's end is awaited in the same order before
 * the run answers (the app's log the request, audit a command that
 * succeeded, announce it to its subscribers and time the run). One per
 * handler, built with it by the container (`useCaseRunContext` below), so
 * each has its own logger context and knows whose it is; only a `Command`
 * or `Query` has one.
 */
export class UseCase {
  private readonly name: string;
  private readonly command: boolean;

  private readonly logger: Logger;

  constructor(
    logger: Logger,
    private readonly events: DomainEventPublisher,
    private readonly hooks: readonly RunHook[],
    // The handler it runs for
    handler?: object,
  ) {
    const useCase = handler && useCaseOf(handler);
    if (!useCase) throw new Error("UseCase runs only a command or a query");
    this.name = useCase.name;
    this.command = useCase.command;
    // Its lines under its name
    this.logger = logger.withContext(useCase.name);
  }

  /**
   * @param logged what is logged with the request, and a command's audit
   * entry keeps; leave out secrets (passwords, tokens), or pass undefined to
   * log none
   * @param given the input as given, for the hooks (a command's
   * subscribers, the specs' checks)
   */
  run<A>(
    logged: unknown,
    task: RTE.ReaderTaskEither<UseCaseEnv, Error, A>,
    given?: unknown,
  ): Promise<A> {
    const start = {
      name: this.name,
      command: this.command,
      logged,
      given,
      logger: this.logger,
    };
    const ends = this.hooks.flatMap((hook): RunEnded[] => {
      const ended = hook(start);
      return ended ? [ended] : [];
    });
    const events = new RunEventPublisher(this.events);
    return executeTask(async () => {
      const result = await task({ logger: this.logger, events })();
      for (const ended of ends)
        await ended({
          result,
          published: events.published,
          changedNothing: events.changedNothing,
        });
      return result;
    });
  }
}

const runContext = Symbol("runContext");

/** What the container gives a handler besides its own dependencies. */
interface RunContext {
  useCase: UseCase;
  clock: Clock;
  uuids: RealUUIDGeneratorService;
}

/**
 * A use case: the schema of what it takes (`Command(Input)`), how to
 * answer it (`pipeline`), and `execute`, which parses the input (a 422
 * named for the use case when it doesn't parse) and runs the pipeline on
 * what the schema gave, through its UseCase, so every one is logged, timed
 * and, a command, audited. Extend `Command(Input)` or `Query(Input)`, never
 * this.
 */
export abstract class UseCaseHandler<S extends z.ZodType, R> {
  // Given by the container once it built the handler (below), so use cases'
  // constructors take only their own dependencies
  [runContext]?: RunContext;

  // Set by `Command(Input)` and `Query(Input)`'s classes
  declare protected readonly inputSchema: S;

  protected abstract pipeline(
    input: z.output<S>,
  ): RTE.ReaderTaskEither<UseCaseEnv, Error, R>;

  /** What the run logs and a command's audit entry keeps: the input as
   * given, or less (never passwords or tokens; undefined logs none). */
  protected logged(input: z.input<S>): unknown {
    return input;
  }

  /** Who records a change and when, for the rules that stamp rows: the
   * clock read once, ids from the use case's UUIDs. */
  protected recordingBy(recordedById: string): Recording {
    const { clock, uuids } = this.context();
    return recordingOf(clock, uuids, recordedById);
  }

  execute(input: z.input<S>): Promise<R> {
    return this.context().useCase.run(
      this.logged(input),
      FPF.pipe(
        inputRTE(this.inputSchema, this.constructor.name, input),
        RTE.chain((parsed) => this.pipeline(parsed)),
      ),
      input,
    );
  }

  private context(): RunContext {
    const context = this[runContext];
    if (!context)
      throw new Error(
        `${this.constructor.name} runs only once built by a container that prepares use cases (useCaseRunContext)`,
      );
    return context;
  }
}

/** Each handler's UseCase, with the app's run hooks, and the clock and
 * UUIDs its recordings read: what a container that builds use cases
 * prepares them with (`createApp`'s and the handler specs'). */
export const useCaseRunContext = preparation(
  UseCaseHandler,
  [Logger, DomainEventPublisher, RunHooks, Clock, RealUUIDGeneratorService],
  (handler, logger, events, { hooks }, clock, uuids) => {
    handler[runContext] = {
      useCase: new UseCase(logger, events, hooks, handler),
      clock,
      uuids,
    };
  },
);

/** A write: what `Command(Input)` makes (audited when it succeeds, by the
 * app's hooks). */
export abstract class CommandUseCase<
  S extends z.ZodType,
  R,
> extends UseCaseHandler<S, R> {}

/** A read: what `Query(Input)` makes. */
export abstract class QueryUseCase<
  S extends z.ZodType,
  R,
> extends UseCaseHandler<S, R> {}

/**
 * A write taking what `input` parses and answering `R` (nothing by
 * default), audited when it succeeds:
 *
 *   const Input = z.object({ user: NewUserInput, manager: given<AccountManager>() });
 *   type Input = z.output<typeof Input>;
 *
 *   export class CreateUser extends Command(Input)<User> {
 *     constructor(private readonly users: UserRepository) { super(); }
 *     protected pipeline(command: Input) { return FPF.pipe(…); }
 *   }
 *   injectable(CreateUser, [UserRepository]);
 */
export const Command = <S extends z.ZodType>(input: S): CommandBase<S> => {
  abstract class Write<R = void> extends CommandUseCase<S, R> {
    protected override readonly inputSchema = input;
  }
  return Write;
};

/** The class `Command(Input)` makes, extended with what it answers:
 * `extends Command(Input)<User>`. */
export type CommandBase<S extends z.ZodType> = abstract new <
  R = void,
>() => CommandUseCase<S, R>;

/** The class `Query(Input)` makes, extended with what it answers:
 * `extends Query(Input)<User[]>`. */
export type QueryBase<S extends z.ZodType> = abstract new <R>() => QueryUseCase<
  S,
  R
>;

/** A read taking what `input` parses (nothing when there's none) and
 * answering `R`; its runs are named without "Query" (WoodBatchQuery runs
 * as WoodBatch). */
export const Query = <S extends z.ZodType = z.ZodVoid>(
  input: S = FPF.unsafeCoerce(z.void()),
): QueryBase<S> => {
  abstract class Read<R> extends QueryUseCase<S, R> {
    protected override readonly inputSchema = input;
  }
  return Read;
};

/**
 * A field of a use case's input it takes as given, unparsed: who asks
 * (`requesterId: given<string>()`), what the route's checks already
 * checked, or what its pipeline checks itself, after a check that must
 * come first.
 */
export const given = <T>() => z.custom<T>();

/**
 * Publishes the event built from the pipeline's value, which it keeps:
 * `RTE.tap(publishRTE(usersChanged))`. A factory may build several (a write
 * that changes more than one screen), published in order.
 */
export const publishRTE =
  <A>(toEvent: (data: A) => DomainEvent | readonly DomainEvent[]) =>
  (data: A): RTE.ReaderTaskEither<UseCaseEnv, Error, void> =>
    RTE.asksReaderTaskEither(({ events }) => {
      const built = toEvent(data);
      return FPF.pipe(
        "eventKey" in built ? [built] : built,
        RTE.traverseSeqArray((event) => perform(events).publishEvent(event)),
        RTE.asUnit,
      );
    });

/**
 * A command's branch that writes nothing, so tells no screen, on purpose:
 * `O.match(() => nothingChangedRTE, …)` for a worker already active.
 */
export const nothingChangedRTE: RTE.ReaderTaskEither<UseCaseEnv, never, void> =
  RTE.asks(({ events }) => {
    events.unchanged();
  });
