import { describe, expect, it } from "vitest";
import * as sessions from "./index.js";

describe("The package's sessions entry", () => {
  it("Should export a login's sessions", () => {
    expect(Object.keys(sessions).sort()).toEqual(
      [
        "AccessTokenCheck",
        "AccessVersionStore",
        "AccessVersions",
        "ClaimCheck",
        "MemoryRefreshSessions",
        "JwtService",
        "RefreshClaims",
        "RefreshSessionStore",
        "Sessions",
        "SocketSessions",
        "bearerToken",
        "jwtOptionsOf",
        "refreshGraceMs",
        "rotatedSession",
        "rotationUpdates",
        "sessionProviders",
        "sessionRoom",
        "sessionRoomsOf",
        "toUsers",
        "userRoom",
      ].sort(),
    );
  });
});
