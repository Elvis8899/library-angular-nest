import { Container, FPF } from "@elvis8899/kit-server";
import { RefreshSessionStore } from "@elvis8899/kit-server/sessions";
import {
  realProviders,
  typedGet,
  TypedGet,
} from "@elvis8899/kit-server/testing";
import { RealRefreshSessionRepository } from "@modules/auth/database/realRefreshSession.repository";
import { PrismaService } from "@shared/prisma/prisma.service";
import { createHandlerModule } from "@test/util/handlerModule";
import { portBindings } from "@test/util/portBindings";
import { resetDatabase } from "@test/util/resetDatabase";

/** Which side of a port a suite runs against. */
export type RepositoryKind = "fake" | "real";

/**
 * The repositories a port's suite runs against, fresh for each test: the
 * in-memory fakes, or the Prisma repositories on an emptied database. A
 * suite (`<x>Repository.port-suite.ts`) takes the kind and is called from
 * `<x>Repository.unit-spec.ts` ("fake") and `.inte-spec.ts` ("real"), so a
 * handler passing with the fake passes with Prisma. Seed through the ports,
 * never Prisma, so the same cases run on both:
 *
 *   const ctx = useRepositories(kind, (get) => ({ users: get(UserRepository) }));
 *
 * Call it in the describe, before hooks that read ctx.
 */
export const useRepositories = <Context extends object>(
  kind: RepositoryKind,
  select: (get: TypedGet) => Context,
): Context => {
  // Filled in by beforeEach, before any test or later hook reads it
  const context: Context = FPF.unsafeCoerce({});
  if (kind === "fake") {
    beforeEach(async () => {
      const { get } = await createHandlerModule([]);
      Object.assign(context, select(get));
    });
    return context;
  }
  // One module for the file: the Prisma repositories hold no state
  let module: Container;
  beforeAll(async () => {
    // Each port bound to its Prisma repository, as the modules bind them,
    // and the kit's refresh sessions to this app's store
    module = new Container([
      PrismaService,
      ...realProviders(await portBindings()),
      { provide: RefreshSessionStore, useClass: RealRefreshSessionRepository },
    ]);
    await module.init();
  });
  beforeEach(async () => {
    await resetDatabase(module.get(PrismaService));
    Object.assign(context, select(typedGet(module)));
  });
  afterAll(async () => {
    await module.close();
  });
  return context;
};
