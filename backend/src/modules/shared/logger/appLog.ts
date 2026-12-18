import { createAppLog } from "@elvis8899/kit-server";
import "@shared/utils/config/dotenv";
import { appInfo } from "@src/app.info";
import { get } from "env-var";

/** The app's one log: the requests' (`requestLog`) and every other line
 * (`logger`, the container's Logger and what a spec logs with). */
export const appLog = createAppLog({
  name: appInfo.name,
  level: get("LOG_LEVEL")
    .required()
    .asEnum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]),
  pretty: get("LOG_PRETTIFY").required().asBool(),
});
