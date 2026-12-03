import { Provider } from "@elvis8899/kit-server";
import { PrismaService } from "@shared/prisma/prisma.service";

export const prismaProviders: readonly Provider[] = [PrismaService];
