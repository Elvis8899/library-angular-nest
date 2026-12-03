import type { Provider } from "../application/container.js";
import { RealUUIDGeneratorService } from "./realUUIDGenerator.service.js";

// The ids every module's records and the audit's entries take, provided
// once for all of them
export const uuidProviders: readonly Provider[] = [RealUUIDGeneratorService];
