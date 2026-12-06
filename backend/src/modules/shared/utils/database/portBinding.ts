import { portBindings } from "@elvis8899/kit-server";
import { PrismaService } from "@shared/prisma/prisma.service";

/**
 * A repository port's adapters, declared once beside the port
 * (`database/<x>.ports.ts`): its Prisma repository, which the module binds
 * (`repositoryOf`), its fake, which the handler specs bind, the Reads other
 * modules take of it (`readsOf`) and what its module exports (`exportedOf`).
 * The test harnesses find every binding themselves (kit-server/testing's
 * `findPortBindings`, `test/util/portBindings.ts`), so a new port is one
 * file.
 */
export const { portBinding, repositoryOf, readsOf, exportedOf } =
  portBindings(PrismaService);
