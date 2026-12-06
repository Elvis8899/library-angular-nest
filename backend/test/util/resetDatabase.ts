import { Prisma } from "@db/generated/client";
import { resetDatabase as emptyTables } from "@elvis8899/kit-server/testing";
import { PrismaService } from "@shared/prisma/prisma.service";

// Every model's table, so a new model is emptied too
const models = Object.values(Prisma.ModelName);

/** Empties every table of the test database. */
export const resetDatabase = (prisma: PrismaService): Promise<void> =>
  emptyTables(prisma, models);
