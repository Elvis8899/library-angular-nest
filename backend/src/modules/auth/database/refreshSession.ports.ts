import {
  MemoryRefreshSessions,
  RefreshSessionStore,
} from "@elvis8899/kit-server/sessions";
import { RealRefreshSessionRepository } from "@modules/auth/database/realRefreshSession.repository";
import { portBinding } from "@shared/utils/database/portBinding";

/** The kit's RefreshSessionStore's adapters (`portBinding.ts`): this app's
 * table, and the kit's sessions in memory as its fake. */
export const refreshSessionPorts = portBinding({
  port: RefreshSessionStore,
  real: RealRefreshSessionRepository,
  fake: MemoryRefreshSessions,
});
