import { FPF } from "./monads.js";

/** A class the container builds, with its dependencies. */
export type Class<T = unknown> = new (...args: never) => T;

/** What a provider is found by: a class, or an abstract one (a port). */
export type Token<T = unknown> = abstract new (...args: never) => T;

/** The token of each of a constructor's parameters, in order. */
export type Tokens<Params extends readonly unknown[]> = {
  readonly [K in keyof Params]: Token<Params[K]>;
};

/**
 * What the container gives for a token: a class built with its declared
 * dependencies (itself, or `useClass` under another token), a value, another
 * token's instance (`useExisting`), or what a factory makes of its `inject`
 * tokens' instances (`factory(…)` types it).
 */
export type Provider<T = unknown> =
  | Class<T>
  | { provide: Token<T>; useClass: Class<T> }
  | { provide: Token<T>; useValue: T }
  | { provide: Token<T>; useExisting: Token<T> }
  | {
      provide: Token<T>;
      useFactory: (...deps: never) => T;
      inject: readonly Token[];
    };

/** Runs once the container built every provider (`init`), in dependency
 * order: a connection opened, a bucket created. */
export interface OnInit {
  onInit(): void | Promise<void>;
}

/** Runs when the container closes, in the reverse order. */
export interface OnClose {
  onClose(): void | Promise<void>;
}

const declared = new WeakMap<object, readonly Token[]>();

/**
 * Declares what a class's constructor takes, after the class, checked
 * against its parameters, so a wrong or missing token doesn't compile:
 * `injectable(UpdateMachine, [MachineRepository, Clock, PurchasingAccess])`.
 * A class taking nothing declares nothing; a subclass without a constructor
 * of its own takes its base's.
 */
export const injectable = <C extends Class>(
  type: C,
  dependencies: Tokens<ConstructorParameters<C>>,
): void => {
  declared.set(type, dependencies);
};

/** What a class declared it takes, or its closest base; undefined when
 * none did. */
export const dependenciesOf = (type: object): readonly Token[] | undefined => {
  for (
    let current: unknown = type;
    typeof current === "function";
    current = Object.getPrototypeOf(current)
  ) {
    const dependencies = declared.get(current);
    if (dependencies) return dependencies;
  }
  return undefined;
};

/**
 * What every instance of a base class gets once built, beside its
 * constructor's dependencies, from the container that built it: a use
 * case's run context (`useCaseRunContext`), so its subclasses'
 * constructors take only their own. A container applies the ones it's
 * given (`new Container(providers, { prepare })`).
 */
export interface Preparation {
  base: Token;
  dependencies: readonly Token[];
  prepare: (instance: never, ...dependencies: never) => void;
}

/** A preparation, its function typed by the base and the tokens it takes. */
export const preparation = <T, D extends readonly unknown[]>(
  base: Token<T>,
  dependencies: Tokens<D>,
  prepare: (instance: T, ...dependencies: D) => void,
): Preparation => ({ base, dependencies, prepare });

/** How a container builds, beyond its providers. */
export interface ContainerOptions {
  /** What instances of a base get once built (`preparation`). */
  prepare?: readonly Preparation[];
}

/** A factory provider, its function typed by the tokens it takes:
 * `factory(MachineReads, [PrismaService], (prisma) => new …(prisma))`. */
export const factory = <T, D extends readonly unknown[]>(
  provide: Token<T>,
  inject: Tokens<D>,
  useFactory: (...deps: D) => T,
): Provider<T> => ({ provide, inject, useFactory });

/** The token a provider binds. */
export const tokenOf = (provider: Provider): Token =>
  typeof provider === "function" ? provider : provider.provide;

// A token's name in the errors
const nameOf = (token: Token): string => token.name || "an anonymous class";

// Two declarations of a token that give the same thing (a module and
// another both providing a Reads, a class listed twice)
const sameProvider = (a: Provider, b: Provider): boolean => {
  if (a === b) return true;
  if (typeof a === "function" || typeof b === "function") return false;
  const kind = (provider: object) =>
    "useClass" in provider
      ? provider.useClass
      : "useValue" in provider
        ? provider.useValue
        : "useExisting" in provider
          ? provider.useExisting
          : provider;
  return a.provide === b.provide && kind(a) === kind(b);
};

const hasMethod = <K extends string>(
  value: unknown,
  method: K,
): value is Record<K, () => void | Promise<void>> =>
  typeof value === "object" &&
  value !== null &&
  method in value &&
  typeof Reflect.get(value, method) === "function";

/**
 * The app's providers, one instance of each, built on first use with what
 * they declare (`injectable`) and, for an instance of a prepared base, what
 * its preparation gives: `new Container([...providers]).get(Clock)`.
 * A token provided twice must be provided the same way. A cycle, or a
 * token nothing provides, fails naming the chain that led to it. `init()`
 * builds them all and runs their `onInit` in dependency order; `close()`
 * runs their `onClose` in the reverse.
 */
export class Container {
  private readonly providers = new Map<Token, Provider>();
  private readonly instances = new Map<Token, unknown>();
  // In the order they were built, dependencies first
  private readonly built: unknown[] = [];
  private readonly resolving: Token[] = [];
  private readonly preparations: readonly Preparation[];

  constructor(
    providers: readonly Provider[] = [],
    { prepare = [] }: ContainerOptions = {},
  ) {
    this.preparations = prepare;
    for (const provider of providers) {
      const token = tokenOf(provider);
      const known = this.providers.get(token);
      if (known && !sameProvider(known, provider))
        throw new Error(`${nameOf(token)} is provided twice, differently`);
      this.providers.set(token, known ?? provider);
    }
  }

  /** Adds providers or replaces a token's (the last wins), before it's
   * built: a spec's own. */
  provide(...providers: readonly Provider[]): this {
    for (const provider of providers) {
      const token = tokenOf(provider);
      if (this.instances.has(token))
        throw new Error(`${nameOf(token)} is already built`);
      this.providers.set(token, provider);
    }
    return this;
  }

  /** Gives the token this value instead, before it's built. */
  override<T>(token: Token<T>, value: T): this {
    return this.provide({ provide: token, useValue: value });
  }

  has(token: Token): boolean {
    return this.providers.has(token);
  }

  /** Every token provided. */
  tokens(): Token[] {
    return [...this.providers.keys()];
  }

  /** The token's instance, built on first use; the container itself for
   * Container (UseCases finds the use cases in it). */
  get<T>(token: Token<T>): T {
    if (Object.is(token, Container)) return FPF.unsafeCoerce(this);
    if (this.instances.has(token))
      return FPF.unsafeCoerce(this.instances.get(token));
    const chain = () => [...this.resolving, token].map(nameOf).join(" → ");
    if (this.resolving.includes(token))
      throw new Error(`Dependency cycle: ${chain()}`);
    const provider = this.providers.get(token);
    if (!provider)
      throw new Error(`Nothing provides ${nameOf(token)}: ${chain()}`);
    this.resolving.push(token);
    try {
      const instance = this.build(provider);
      this.instances.set(token, instance);
      if (!this.built.includes(instance)) this.built.push(instance);
      return FPF.unsafeCoerce(instance);
    } finally {
      this.resolving.pop();
    }
  }

  /** Builds every provider, then runs their `onInit`, dependencies first. */
  async init(): Promise<void> {
    this.tokens().forEach((token) => this.get(token));
    for (const instance of [...this.built])
      if (hasMethod(instance, "onInit")) await instance.onInit();
  }

  /** Runs what was built's `onClose`, dependents first. */
  async close(): Promise<void> {
    for (const instance of [...this.built].reverse())
      if (hasMethod(instance, "onClose")) await instance.onClose();
  }

  private build(provider: Provider): unknown {
    if (typeof provider === "function") return this.construct(provider);
    if ("useClass" in provider) return this.construct(provider.useClass);
    if ("useValue" in provider) return provider.useValue;
    if ("useExisting" in provider) return this.get(provider.useExisting);
    return Reflect.apply(
      provider.useFactory,
      undefined,
      provider.inject.map((token) => this.get(token)),
    );
  }

  private construct(type: Class): unknown {
    const dependencies = dependenciesOf(type);
    if (!dependencies && type.length > 0)
      throw new Error(
        `${nameOf(type)} takes ${String(type.length)} dependencies but declares none: injectable(${nameOf(type)}, [...])`,
      );
    const instance: unknown = Reflect.construct(
      type,
      (dependencies ?? []).map((token) => this.get(token)),
    );
    for (const { base, dependencies: needs, prepare } of this.preparations)
      if (instance instanceof base)
        Reflect.apply(prepare, undefined, [
          instance,
          ...needs.map((token) => this.get(token)),
        ]);
    return instance;
  }
}
