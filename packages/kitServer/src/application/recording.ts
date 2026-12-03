import { Clock } from "../clock/clock.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { UUID } from "../uuid/uuid.js";

/**
 * Who records a change, and when: what a rule needs to stamp the rows it
 * makes, so it stays pure. Ids for new rows come from `newId`.
 */
export interface Recording {
  newId: () => UUID;
  recordedById: string;
  // The business day, yyyy-MM-dd (`Clock.today`)
  today: string;
  now: Date;
}

/** A recording from a clock and UUIDs, read once: handlers take theirs
 * from `UseCaseHandler.recordingBy`. */
export const recordingOf = (
  clock: Clock,
  uuids: RealUUIDGeneratorService,
  recordedById: string,
): Recording => ({
  newId: uuids.generateUUID,
  recordedById,
  today: clock.today(),
  now: clock.now(),
});
