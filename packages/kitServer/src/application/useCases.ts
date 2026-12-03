import { z } from "zod";
import { type Class, Container, injectable } from "./container.js";
import { FPF } from "./monads.js";
import { CommandUseCase, QueryUseCase, UseCaseHandler } from "./useCase.js";

/** A use case's class, made with `Command(Input)` or `Query(Input)`. */
export type UseCaseClass<R = unknown> = Class<UseCaseHandler<z.ZodType, R>>;

/** What a use case takes, as given: `InputOf<typeof MoveActivity>["move"]`. */
export type InputOf<U extends UseCaseClass> = Parameters<
  InstanceType<U>["execute"]
>[0];

/** What a use case answers. */
export type AnswerOf<U extends UseCaseClass> = Awaited<
  ReturnType<InstanceType<U>["execute"]>
>;

/** A use case to run and its input, answering `R`: a route's binding
 * builds one, UseCases runs it. */
export interface Run<R> {
  readonly useCase: UseCaseClass<R>;
  readonly input: unknown;
}

/** The use case with its input, typed by the use case:
 * `run(UpdateMachine, { id, machine: body, requester })`. */
export const run = <S extends z.ZodType, R>(
  useCase: Class<UseCaseHandler<S, R>>,
  // None for a query taking nothing (`Query()`)
  ...[input]: undefined extends z.input<S> ? [] : [input: z.input<S>]
): Run<R> => ({ useCase, input });

/** Whether the value is a use case's class (not one of the bases). */
export const isUseCase = (value: unknown): value is UseCaseClass =>
  typeof value === "function" &&
  value !== CommandUseCase &&
  value !== QueryUseCase &&
  Object.prototype.isPrototypeOf.call(
    UseCaseHandler.prototype,
    value.prototype,
  );

/**
 * Runs a use case wherever its module is (a route's binding, a query asking
 * another module's, a subscriber), found in the container on its first run:
 * `useCases.execute(run(WarehouseQuery, { id, requesterId }))`.
 */
export class UseCases {
  constructor(private readonly container: Container) {}

  execute<R>({ useCase, input }: Run<R>): Promise<R> {
    return this.container
      .get(useCase)
      .execute(FPF.unsafeCoerce<unknown, never>(input));
  }
}
injectable(UseCases, [Container]);
