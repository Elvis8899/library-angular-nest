import { Logger, Provider } from "@elvis8899/kit-server";
import { appLogger } from "@shared/logger/httpLogger";

export const loggerProviders: readonly Provider[] = [
  { provide: Logger, useValue: appLogger() },
];
