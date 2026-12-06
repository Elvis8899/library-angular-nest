import { beforeEach, describe, expect, it, vi } from "vitest";
import { injectable } from "../application/container.js";
import { executeTask } from "../application/executeTask.js";
import { sessionAccount, sessionsContainer } from "../specHelpers.js";
import { checkedRequest } from "../testing/routeChecks.js";
import { AccessTokenCheck } from "./accessTokenCheck.js";
import { ClaimCheck, type ClaimRequest } from "./claimCheck.js";
import {
  Sessions,
  type AccessClaims,
  type SessionHandshake,
} from "./sessions.js";

// What the app's claim check takes: the tenants, by host
class Tenants {
  readonly byHost = new Map([["a.example", "tenant-a"]]);
  tenantOf = (host: string | string[] | undefined) =>
    Promise.resolve(
      typeof host === "string" ? this.byHost.get(host) : undefined,
    );
}

// A tenant's token opens only its tenant's host
class TenantClaims extends ClaimCheck<{ tnt?: string }> {
  constructor(private readonly tenants: Tenants) {
    super();
  }
  readonly seen: ClaimRequest[] = [];
  async accepts(
    claims: { tnt?: string } & AccessClaims,
    request: ClaimRequest,
  ) {
    this.seen.push(request);
    const tenant = await this.tenants.tenantOf(request.headers.host);
    return tenant !== undefined && claims.tnt === tenant;
  }
}
injectable(TenantClaims, [Tenants]);

describe("The app's claim check", () => {
  let ctx: ReturnType<typeof sessionsContainer>;
  let accessToken: string;
  beforeEach(async () => {
    ctx = sessionsContainer({ claimCheck: TenantClaims });
    ctx.container.provide(Tenants);
    ctx.versions.versions.set("user-1", 0);
    const claims = { email: "ana@example.com", tnt: "tenant-a" };
    ({ accessToken } = await executeTask(
      ctx.container.get(Sessions).start(sessionAccount({ claims })),
    ));
  });
  const requestTo = (host: string) =>
    checkedRequest({
      headers: { authorization: `Bearer ${accessToken}`, host },
    });

  it("Should let a request through when the check accepts its token's claims", async () => {
    const request = requestTo("a.example");

    await ctx.container.get(AccessTokenCheck).check(request);

    expect(request).toMatchObject({ user: { sub: "user-1", tnt: "tenant-a" } });
  });

  it("Should refuse a request the check refuses with a 401 without a code, no user set", async () => {
    const request = requestTo("b.example");

    await expect(
      ctx.container.get(AccessTokenCheck).check(request),
    ).rejects.toMatchObject({
      status: 401,
      body: { message: "Unauthorized", statusCode: 401 },
    });
    expect(request).not.toHaveProperty("user");
  });

  it("Should check a socket's handshake by its headers too", async () => {
    const sessions = ctx.container.get(Sessions);
    const auth = { token: accessToken };

    await expect(
      sessions.handshake(auth, { headers: { host: "a.example" } }),
    ).resolves.toMatchObject({ sub: "user-1", tnt: "tenant-a" });
    await expect(
      sessions.handshake(auth, { headers: { host: "b.example" } }),
    ).rejects.toMatchObject({ status: 401 });
    // Nothing to check against: no headers, refused by this check
    await expect(sessions.handshake(auth)).rejects.toMatchObject({
      status: 401,
    });
    expect(ctx.container.get(ClaimCheck)).toBeInstanceOf(TenantClaims);
  });

  it("Should check the claims before the access version, refusing as invalid", async () => {
    ctx.versions.versions.set("user-1", 1);
    const sessions = ctx.container.get(Sessions);

    expect(
      await Promise.all([
        sessions.verifyAccess(accessToken, { headers: { host: "b.example" } }),
        sessions.verifyAccess(accessToken),
      ]),
    ).toEqual([{ status: "invalid" }, { status: "invalid" }]);
    expect(ctx.versions.reads).toBe(0);
  });

  it("Should fail a request, and refuse a handshake, when the check fails", async () => {
    const failure = new Error("tenants down");
    vi.spyOn(ctx.container.get(Tenants), "tenantOf").mockRejectedValue(failure);

    await expect(
      ctx.container.get(AccessTokenCheck).check(requestTo("a.example")),
    ).rejects.toBe(failure);
    await expect(
      ctx.container
        .get(Sessions)
        .handshake({ token: accessToken }, { headers: { host: "a.example" } }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("Should ask nothing of the app without one", async () => {
    const plain = sessionsContainer();
    plain.versions.versions.set("user-1", 0);

    await expect(
      plain.container
        .get(Sessions)
        .handshake({ token: accessToken }, { headers: { host: "b.example" } }),
    ).resolves.toMatchObject({ sub: "user-1" });
    expect(() => plain.container.get(ClaimCheck)).toThrow();
  });
});

describe("SessionHandshake", () => {
  it("Should be what Sessions is to a gateway, and what a spec stands in for without a cast", async () => {
    interface Claims {
      sub: string;
      email: string;
      iat: number;
      exp: number;
      aud: string;
      iss: string;
    }
    const claims: Claims = {
      sub: "user-1",
      email: "ana@example.com",
      iat: 0,
      exp: 1,
      aud: "library",
      iss: "kit",
    };
    const asGateway = (sessions: SessionHandshake<Claims>) => sessions;

    const real = asGateway(sessionsContainer().container.get(Sessions));
    const standIn = asGateway({
      handshake: vi.fn(() => Promise.resolve(claims)),
    });

    expect(real).toBeInstanceOf(Sessions);
    await expect(standIn.handshake({})).resolves.toBe(claims);
  });
});
