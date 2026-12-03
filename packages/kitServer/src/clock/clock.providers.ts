import type { Provider } from "../application/container.js";
import { Clock, SystemClock } from "./clock.js";

/** The system's clock, its days in the business's time zone. */
export const clockProviders = (timeZone: string): readonly Provider[] => [
  { provide: Clock, useValue: new SystemClock(timeZone) },
];
