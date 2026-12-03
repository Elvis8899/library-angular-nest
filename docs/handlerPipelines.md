# Handler pipelines: fp-ts in one page

Every command and query is a single fp-ts pipeline. This page is what you need to read and write one. The reference for each helper is its doc comment in [`@elvis8899/kit-server`](../packages/kitServer/README.md) (`packages/kitServer/src/application/`).

## The four types

| Type                                  | Is                                                | Built with                                          |
| ------------------------------------- | ------------------------------------------------- | --------------------------------------------------- |
| `O.Option<A>`                         | a value or nothing (`O.some(a)`, `O.none`)        | repositories' `find…ById` answer one                |
| `E.Either<Error, A>`                  | a value or an error (`E.right(a)`, `E.left(err)`) | pure rules that can refuse return one               |
| `TE.TaskEither<Error, A>`             | a lazy async `Either` (`() => Promise<Either>`)   | every port method (repository, storage) returns one |
| `RTE.ReaderTaskEither<Env, Error, A>` | a `TaskEither` that also needs an environment     | the pipeline itself                                 |

The environment is `UseCaseEnv`: `{ logger, events }`. The use case's run supplies it, so a pipeline never passes it by hand. Import every fp-ts name from `@elvis8899/kit-server` (`RTE`, `TE`, `O`, `E`, `A`, `FPF`), never from `fp-ts/*`.

## A pipeline, read top to bottom

`FPF.pipe(first, step, step, …)` hands each step's result to the next. While a step succeeds the value flows on; the first step that fails (a `Left`) skips the rest and becomes the use case's error, which the server's error handler (`errorAnswer`) turns into the HTTP answer. So a pipeline reads as the happy path, and each refusal is the line that can fail.

A use case's input is parsed before its pipeline runs: `Command(Input)` takes the Zod schema of what it takes, and `execute` answers a 422 named for the use case when it doesn't parse, so the pipeline starts from parsed values. Most pipelines carry a **scope**, an object of named values that grows step by step. This is `createUser`, written as a scope:

```ts
const Input = z.object({ user: NewUserInput });
type Input = z.output<typeof Input>;

export class CreateUser extends Command(Input) {
  // Its constructor takes its own dependencies, declared after the class:
  // injectable(CreateUser, [Clock, RealUUIDGeneratorService, UserRepository, PasswordHasher])

  protected pipeline({ user }: Input) {
    return FPF.pipe(
      // 1. Start the scope from the parsed input and a new id: { id, input }
      RTE.right({ id: this.uuidGeneratorService.generateUUID(), input: user }),

      // 2. Two checks that don't need each other, at once; the scope stays
      RTE.tap(({ input }) =>
        allRTE({
          cpf: orConflict(perform(this.userRepository).findByCPF(input.cpf), userCPFAlreadyExistsException),
          email: orConflict(perform(this.userRepository).findByEmail(input.email), userEmailAlreadyExistsException),
        }),
      ),

      // 3. Add a value to the scope: { id, input, password }
      RTE.bind("password", ({ input }) => RTE.fromTask(() => this.passwordHasher.hash(input.password))),

      // 4. Apply the pure rule: the value is now the new user, no longer the scope
      RTE.map(({ id, input, password }) => registerUser(id, input, password, this.clock.now())),

      // 5. Store it, announce it, tell the screens, answer nothing
      RTE.tap(perform(this.userRepository).save),
      RTE.tap(publishRTE(userCreated)),
      RTE.tap((user) => changedRTE({ resource: Resource.Users, key: user.id })),
      RTE.asUnit,
    );
  }
}
```

A lookup that must find something reads `RTE.bind("book", ({ id }) => orFail(perform(this.bookInfoRepository).findById(id), bookInfoNotFoundException))`; two that don't need each other, `bindAll(({ rental }) => ({ user: …, bookItem: … }))` (`rentBook`).

## The operators you'll use

| Operator                            | Use it to                                    | Value after      |
| ----------------------------------- | -------------------------------------------- | ---------------- |
| `RTE.bind("name", (scope) => rte)`  | look something up and keep it                | scope + `name`   |
| `RTE.bindTo("name")`                | start a scope from a plain value             | `{ name }`       |
| `RTE.let("name", (scope) => value)` | add a computed value (no I/O)                | scope + `name`   |
| `RTE.tap((v) => rte)`               | run a check or a write and keep the value    | unchanged        |
| `RTE.map((v) => w)`                 | transform with a pure function               | `w`              |
| `RTE.chain((v) => rte)`             | continue with a step that needs the value    | the step's value |
| `RTE.chainEitherK(rule)`            | apply a pure rule that can refuse (`Either`) | the rule's value |
| `RTE.fromEither(e)`                 | lift a rule's `Either` inside `tap`/`bind`   | —                |
| `RTE.filterOrElseW(pred, err)`      | fail unless a condition holds                | unchanged        |
| `RTE.asUnit`                        | answer `void`                                | `undefined`      |

The `W` variants (`chainW`, `bindW`) accept a step whose error or environment type differs from the pipeline's. Use them only when TypeScript asks for them.

## The project's helpers

| Helper                                                                         | Does                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `given<T>()`                                                                   | A field of the input taken as given, unparsed: who asks, what the route's checks checked.                                                                               |
| `inputsRTE({ a: [Schema, "name", raw], … })` / `inputRTE(Schema, "name", raw)` | Parses with Zod in the pipeline, a 422 on the first input that doesn't parse: for what must wait for an earlier check (the input itself is parsed before the pipeline). |
| `perform(port).method(args)`                                                   | Runs a port's method as a step, logged as `UserRepository.findById failed` or `succeeded`.                                                                              |
| `orFail(step, notFound)`                                                       | Turns an empty `Option` into an error. The usual "must exist".                                                                                                          |
| `orConflict(step, conflict, isConflict?)`                                      | Turns a found `Option` into an error: uniqueness checks. The predicate lets an update skip its own row.                                                                 |
| `allRTE({ a: step, b: step })`                                                 | Runs steps at once and gives their values by name. If several fail, the first key wins.                                                                                 |
| `bindAll((scope) => ({ a: step, b: step }))`                                   | `allRTE`, bound into the scope like `RTE.bind`. Refuses (in its types) to rebind a name the scope already has.                                                          |
| `publishRTE(eventFactory)`                                                     | Publishes the event the factory builds from the value.                                                                                                                  |
| `changedRTE({ resource, key? }, …)` / `nothingChangedRTE`                      | Tells the screens what changed. Every write command ends with one.                                                                                                      |
| `this.recordingBy(requesterId)`                                                | Who and when, for rules that stamp new rows (the use case's base holds the clock and UUIDs).                                                                            |

## Where things go

- **Rules are pure functions next to the entity** (`registerUser`, `changeUserDetails`). They take plain values and return the new value or an `Either`. No repositories, no `Date.now()` (take the time as an argument: `this.clock.now()`, or `this.recordingBy(userId)` for rules that stamp new rows).
- **The use case only looks up, applies rules and stores.** If you're writing an `if` with business meaning inside the pipeline, it probably belongs in a rule.
- **Order is meaning.** The first failing step is the answer, so put access checks first and a check that guards a write right before it. Lookups that don't depend on each other go in one `bindAll`/`allRTE`, access check first.
- **A rule concurrent requests could break** is also enforced by the repository's conditional write (`ensureWritten`, `*.changed`) or a check constraint.

## When TypeScript complains

- **The whole `pipe(...)` is `unknown`, or "not assignable to `UseCaseHandler`"** (the pipeline's answer isn't the one `Command(Input)<R>` names): inference broke at one step and everything after it lost its type. Look for the _first_ error in the pipe, not the last.
- **"Property 'events' is missing"**: a step needs `UseCaseEnv`, but something earlier fixed the environment to `{ logger }`. Give the step's environment explicitly (`perform(repo).findById<UseCaseEnv>(id)`), or use the `W` variant.
- **A branch's types don't line up** (`RTE.right(null)` against a lookup): annotate the branch, e.g. `RTE.right<UseCaseEnv, Error, Item | null>(null)`.
- **`bindAll would rebind x`**: a lookup's name is already in the scope. Rename it.

## Testing a use case

Unit specs build the use case with fakes and run it as its route's binding would:

```ts
const ctx = useHandlerModule({ providers: [CreateUser] }, (get) => ({
  handler: get(CreateUser),
  users: get(UserRepository),
}));

await expect(ctx.handler.execute({ user })).resolves.toEqual(undefined); // created
await expect(ctx.handler.execute({ user: taken })).rejects.toBeInstanceOf(UserEmailAlreadyExistsException); // refused
```

`execute` rejects with the pipeline's error. Rules tested on their own return `Either`: check them with `leftOf(result)` (`test/util/either.ts`).

## Logs

Each run logs its input (`logged(input)` narrows it; never log passwords or tokens), then one line per `perform` step, under the use case's name (the command's class, or the query's without `Query`), and is timed in `Metrics`. When a request fails, the last `… failed` line names the port and method that failed.
