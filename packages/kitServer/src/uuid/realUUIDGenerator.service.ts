import { randomUUID } from "node:crypto";
import { UUID } from "./uuid.js";

/** New ids, random (version 4) UUIDs. */
export class RealUUIDGeneratorService {
  generateUUID = (): UUID => UUID.parse(randomUUID());
}
