import {
  changeCheck,
  routeErrorCheck,
  runChecks,
} from "@elvis8899/kit-server/testing";
import { RESOURCE_CHANGED } from "@shared/domainEventPublisher/resourceChanged.event";
import { appModules } from "@src/app.modules";

/** The commands that change no screen: sessions only. */
export const changesNoScreen: readonly string[] = [
  "LoginCommand",
  "LogoutCommand",
  "RefreshTokenCommand",
  "ChangePasswordCommand",
];

/**
 * The specs' observer of every use case's run (the kit's `runChecks`),
 * which the harnesses give their containers: a command that succeeded must
 * have published a resource.changed (`changedRTE`), or the screens showing
 * what it wrote stay stale, unless it says it wrote nothing
 * (`nothingChangedRTE`); and a refusal must be one the run's route
 * documents in its contract's `errors`, or Swagger (and so the frontend's
 * authors) don't know the route answers it. Every command's success and
 * every refusal runs in some spec (coverage is 100%), so a forgotten one
 * fails there, after the test (`runChecks.setup.ts`).
 */
export const appRunChecks = runChecks(
  changeCheck({ eventKey: RESOURCE_CHANGED, exempt: changesNoScreen }),
  // The bindings read who asks from the token's claims
  routeErrorCheck(appModules, {
    user: (id) => ({ sub: id, email: id, role: id }),
  }),
);
