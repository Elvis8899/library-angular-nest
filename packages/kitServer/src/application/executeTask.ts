import { E, FPF, TE } from "./monads.js";

/** Runs a TaskEither and gives its value as a Promise, rejected with its
 * error when it fails: where fp-ts meets code that awaits (a use case's
 * run, a repository spec). */
export const executeTask = <E, A>(task: TE.TaskEither<E, A>): Promise<A> =>
  new Promise((resolve, reject) => {
    (async () => {
      const result = await task();
      E.fold(reject, resolve)(result);
    })().catch(reject);
  });

/**
 * Several tasks at once, their values in order; the first to fail rejects:
 * `const [stock, lines] = await executeTasks(findStock(id), findLines(id))`.
 */
export const executeTasks = <
  T extends readonly TE.TaskEither<unknown, unknown>[],
>(
  ...tasks: T
): Promise<{
  -readonly [K in keyof T]: T[K] extends TE.TaskEither<unknown, infer A>
    ? A
    : never;
}> => FPF.unsafeCoerce(Promise.all(tasks.map((task) => executeTask(task))));
