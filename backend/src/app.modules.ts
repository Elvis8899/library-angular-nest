import { AppModule, Preparation } from "@elvis8899/kit-server";
import { auditModule } from "@modules/audit/audit.module";
import { authModule } from "@modules/auth/auth.module";
import { bookModule } from "@modules/book/book.module";
import { liveUpdatesModule } from "@modules/liveUpdates/liveUpdates.module";
import { rentalModule } from "@modules/rental/rental.module";
import { userModule } from "@modules/user/user.module";
import { sharedModule } from "@shared/shared.module";
import { useCasePreparations } from "@shared/useCaseRuns.providers";

/** The app's modules, each one value (`defineModule`): createApp joins
 * their providers in one container, serves their routes and subscribes
 * their subscriptions. */
export const appModules: readonly AppModule[] = [
  sharedModule,
  authModule,
  userModule,
  auditModule,
  liveUpdatesModule,
  // Lending example
  bookModule,
  rentalModule,
];

// What the app's container gives each instance of a base once built: the
// use cases' run context
export const appPreparations: readonly Preparation[] = useCasePreparations;
