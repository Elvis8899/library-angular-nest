import {
  factory,
  type Class,
  type Provider,
  type Token,
} from "../application/container.js";

/**
 * A repository port's adapters, declared once beside the port (an app's
 * `database/<x>.ports.ts`): its database repository, which the module
 * binds (`repositoryOf`), its fake, which the use cases' specs bind, the
 * Reads other modules take of it (`readsOf`) and what its module exports
 * to the modules that act through it (`exportedOf`). The specs' harnesses
 * find every binding themselves (kit-server/testing's `findPortBindings`),
 * so a new port is one file. `Db` is the database the repository is built
 * with: the instance of the token `portBindings` was given.
 */
export interface PortBinding<Port extends object = object, Db = never> {
  port: Token<Port>;
  real: new (db: Db) => Port;
  fake: Class<Port>;
  /** What other modules read of it: an abstract class the port extends. */
  reads?: Token<object>;
  /** What its module exports to another that acts on its rows (the
   * logins on the accounts): an abstract class the port extends, never the
   * port itself. */
  exported?: Token<object>;
}

type Adapters<Port extends object, Db> = Omit<
  PortBinding<Port, Db>,
  "reads" | "exported"
>;

/** A binding, checked: its Reads and what it exports are classes the port
 * extends. */
export interface PortBindingOf<Db> {
  <
    Port extends Reads & Exported,
    Reads extends object,
    Exported extends object,
  >(
    binding: Adapters<Port, Db> & {
      reads: Token<Reads>;
      exported: Token<Exported>;
    },
  ): PortBinding<Port, Db> & { reads: Token<Reads>; exported: Token<Exported> };
  <Port extends Reads, Reads extends object>(
    binding: Adapters<Port, Db> & { reads: Token<Reads> },
  ): PortBinding<Port, Db> & { reads: Token<Reads> };
  <Port extends Exported, Exported extends object>(
    binding: Adapters<Port, Db> & { exported: Token<Exported> },
  ): PortBinding<Port, Db> & { exported: Token<Exported> };
  <Port extends object>(binding: Adapters<Port, Db>): PortBinding<Port, Db>;
}

/** The port bindings of an app's database, each function typed by it. */
export interface PortBindings<Db> {
  portBinding: PortBindingOf<Db>;
  /** The owner module's binding: its port to the database repository. */
  repositoryOf: (binding: PortBinding<object, Db>) => Provider;
  /**
   * What another module reads of a module's tables is that module's Reads,
   * over a repository of its own (a function of the database). Every
   * module that reads it, the owner included, lists it itself, and the
   * container keeps one: the same binding gives the same provider.
   */
  readsOf: (
    binding: PortBinding<object, Db> & { reads: Token<object> },
  ) => Provider;
  /** The owner module's binding of what it exports: the port's own
   * repository, under the exported class. */
  exportedOf: (
    binding: PortBinding<object, Db> & { exported: Token<object> },
  ) => Provider;
}

// One Reads provider per binding, whichever module lists it
const readsProviders = new WeakMap<object, Provider>();

/**
 * The port bindings over the app's database token, given once (its
 * `portBinding.ts`), so each repository's constructor takes exactly that
 * token's instance, whatever the client is (an extended one included):
 *
 *   export const { portBinding, repositoryOf, readsOf, exportedOf } =
 *     portBindings(PrismaService);
 *
 * The kit reads nothing of the database: `readsOf` builds the Reads'
 * repository with the token's instance.
 */
export const portBindings = <Db>(db: Token<Db>): PortBindings<Db> => ({
  // The binding as given, its types checked by the overloads
  portBinding: <Binding>(binding: Binding): Binding => binding,
  repositoryOf: ({ port, real }) => ({ provide: port, useClass: real }),
  readsOf: (binding) => {
    const known =
      readsProviders.get(binding) ??
      factory(binding.reads, [db], (instance) => new binding.real(instance));
    readsProviders.set(binding, known);
    return known;
  },
  exportedOf: ({ port, exported }) => ({
    provide: exported,
    useExisting: port,
  }),
});
