import "@shared/utils/config/dotenv";
import { appInfo } from "@src/app.info";
import { get } from "env-var";
import { randomUUID } from "node:crypto";
import { LoggerOptions, stdTimeFunctions } from "pino";
import { GenReqId, Options } from "pino-http";

declare module "http" {
  interface IncomingMessage {
    requestId: string;
  }
}

interface LoggerEnv {
  prettify: boolean;
  level: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
}

export const loggerEnv: LoggerEnv = {
  prettify: get("LOG_PRETTIFY").required().asBool(),
  level: get("LOG_LEVEL")
    .required()
    .asEnum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]),
};

export const getGenReqId: GenReqId = (req) => req.requestId || randomUUID();

export const getLoggerOptions = (env: LoggerEnv): LoggerOptions & Options => ({
  name: appInfo.name,
  genReqId: getGenReqId,
  formatters: { bindings: () => ({}) },
  // redact
  timestamp: stdTimeFunctions.isoTime,
  level: env.level,
  transport: env.prettify
    ? {
        target: "pino-pretty",
        options: {
          singleLine: true,
        },
      }
    : undefined,
});
