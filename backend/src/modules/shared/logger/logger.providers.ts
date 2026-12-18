import { Logger, Provider } from "@elvis8899/kit-server";
import { appLog } from "@shared/logger/appLog";

export const loggerProviders: readonly Provider[] = [
  { provide: Logger, useValue: appLog.logger },
];
