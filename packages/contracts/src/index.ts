// The wire's building blocks, the routes and the named contracts' registry
export * from "@elvis8899/kit-routes";
export * from "./apiRoutes.js";
export * from "./audit/routes.js";
export * from "./audit/schemas.js";
export * from "./auth/routes.js";
export * from "./auth/schemas.js";
export * from "./book/routes.js";
export * from "./book/schemas.js";
export * from "./book/values.js";
export * from "./common.js";
export * from "./dates.js";
// The app's codes, narrower than the kit's, win over its names
export {
  errorCodes,
  locales,
  type ApiErrorBody,
  type ErrorCode,
  type ErrorDetails,
} from "./errors.js";
export * from "./files.js";
export * from "./liveUpdates.js";
export * from "./rental/routes.js";
export * from "./rental/schemas.js";
export * from "./rental/values.js";
export * from "./text.js";
export * from "./user/routes.js";
export * from "./user/schemas.js";
export * from "./user/values.js";
