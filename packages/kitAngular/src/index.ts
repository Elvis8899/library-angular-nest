// The API client
export * from "./api/apiRoutes";
export * from "./api/apiService";
export * from "./errors/apiError";
export * from "./utils/queryParams";
// The interceptors
export * from "./interceptors/authInterceptor";
export * from "./interceptors/errorInterceptor";
// This browser's login
export * from "./session/browserLogin";
// Lists asked of the API a page at a time
export * from "./lists/pageRequest";
export * from "./lists/paginatedDataSource";
// Light or dark
export * from "./theme/theme.service";
// The app's texts' keys
export * from "./texts/textRegister";
// A screen's data
export { LiveChanges, type Change, type Watched } from "./screenData/changes";
export * from "./screenData/loading";
export * from "./screenData/notifier";
export * from "./screenData/screenData";
// Screens' building blocks
export * from "./directives/authSrc.directive";
export * from "./directives/cellDef.directive";
export * from "./directives/scrollArea.directive";
export * from "./directives/selectOnFocus.directive";
export * from "./directives/templateContext.directive";
export * from "./utils/explicitRouteReuse.strategy";
export * from "./utils/listLimit";
export * from "./utils/logger";
export * from "./utils/matching";
export * from "./utils/objectUrl";
export * from "./utils/offered";
export * from "./utils/pastedRows";
export * from "./utils/preference";
export * from "./utils/saving";
export * from "./utils/smallScreen";
export * from "./utils/startFrom";
// The other entries' own, not the apps'
export {
  ChangedPage as ɵChangedPage,
  tellsItsChanges as ɵtellsItsChanges,
  type HasUnsavedChanges as ɵHasUnsavedChanges,
} from "./navigation/changedPage";
export { HeldBackStrategy as ɵHeldBackStrategy } from "./navigation/heldBack.strategy";
export { OPEN_DIALOGS as ɵOPEN_DIALOGS } from "./navigation/openDialogs";
