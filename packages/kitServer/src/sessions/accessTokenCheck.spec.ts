import { beforeEach, describe, expect, it } from "vitest";
import { executeTask } from "../application/executeTask.js";
import {
  AccessChanged,
  sessionAccount,
  sessionsContainer,
} from "../specHelpers.js";
import { checkedRequest } from "../testing/routeChecks.js";
import { AccessTokenCheck, bearerToken } from "./accessTokenCheck.js";
import { AccessVersions } from "./accessVersions.js";
import { Sessions } from "./sessions.js";

describe("AccessTokenCheck", () => {
  let ctx: ReturnType<typeof sessionsContainer>;
  let check: AccessTokenCheck;
  let accessToken: string;
  beforeEach(async () => {
    ctx = sessionsContainer();
    ctx.versions.versions.set("user-1", 0);
    check = ctx.container.get(AccessTokenCheck);
    ({ accessToken } = await executeTask(
      ctx.container.get(Sessions).start(sessionAccount()),
    ));
  });
  const requestWith = (authorization?: string) =>
    checkedRequest({ headers: authorization ? { authorization } : {} });

  it("Should set the request's user from a current token", async () => {
    const request = requestWith(`Bearer ${accessToken}`);

    await check.check(request);

    expect(request).toMatchObject({
      user: { sub: "user-1", email: "ana@example.com", av: 0 },
    });
  });

  it("Should refuse an outdated token with the app's error, its user set", async () => {
    ctx.versions.versions.set("user-1", 1);
    await executeTask(ctx.container.get(AccessVersions).changed(["user-1"]));
    const request = requestWith(`Bearer ${accessToken}`);

    await expect(check.check(request)).rejects.toBeInstanceOf(AccessChanged);
    expect(request).toMatchObject({ user: { sub: "user-1" } });
  });

  it.each([
    ["no token", undefined],
    ["another scheme", `Basic ${"token"}`],
    ["a token that isn't ours", "Bearer not-a-jwt"],
  ])("Should refuse %s with a 401 without a code", async (_, authorization) => {
    await expect(check.check(requestWith(authorization))).rejects.toMatchObject(
      { status: 401, body: { message: "Unauthorized", statusCode: 401 } },
    );
  });

  it("Should read the Bearer token of a request", () => {
    expect(
      [{ authorization: "Bearer abc" }, { authorization: "Basic abc" }, {}].map(
        (headers) => bearerToken({ headers }),
      ),
    ).toEqual(["abc", undefined, undefined]);
  });
});
