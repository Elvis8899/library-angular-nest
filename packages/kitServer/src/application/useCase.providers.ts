import type { Provider } from "./container.js";
import { FPF } from "./monads.js";
import { UseCaseObserver } from "./useCaseObserver.js";
import { UseCases } from "./useCases.js";

export const useCaseProviders: readonly Provider[] = [
  UseCases,
  // Nobody watches the runs in the app; specs bind their own
  { provide: UseCaseObserver, useValue: { ran: FPF.constVoid } },
];
