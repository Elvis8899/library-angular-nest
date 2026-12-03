import { Container, FPF, HttpError, TE } from "@elvis8899/kit-server";
import { AuthCheck } from "@modules/auth/checks/auth.check";
import { FakeTokenRevocationRepository } from "@modules/auth/database/fakeTokenRevocation.repository";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { revokeAccessTokens } from "@modules/auth/domain/tokenRevocation.entity";
import { JwtService } from "@modules/auth/utils/jwtService";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { FastifyRequest } from "fastify";

// A request as the check reads it: its headers, and the user it sets
const requestWith = (headers: Record<string, string>) =>
  FPF.unsafeCoerce<object, FastifyRequest & { user?: RequestJWTPayload }>({
    headers,
  });

describe("AuthCheck", () => {
  let check: AuthCheck;
  let revocations: FakeTokenRevocationRepository;
  let fnToUse: () => unknown = () => ({ sub: "user-1", ver: 0 });
  beforeEach(() => {
    const module = new Container([
      AuthCheck,
      {
        provide: JwtService,
        useValue: FPF.unsafeCoerce({
          verifyAsync: vi.fn(() => Promise.resolve().then(fnToUse)),
        }),
      },
      FakeTokenRevocationRepository,
      {
        provide: TokenRevocationRepository,
        useExisting: FakeTokenRevocationRepository,
      },
    ]);

    check = module.get(AuthCheck);
    revocations = module.get(FakeTokenRevocationRepository);
  });

  const bearer = { authorization: "Bearer token" };

  it("should set the request's user from a valid token", async () => {
    fnToUse = () => ({ sub: "user-1", ver: 0 });
    const request = requestWith(bearer);

    await check.check(request);

    expect(request.user).toEqual({ sub: "user-1", ver: 0 });
  });

  it.each([
    ["no token", {}],
    ["another scheme", { authorization: "Basic token" }],
  ])("should refuse %s", async (_, headers) => {
    await expect(check.check(requestWith(headers))).rejects.toMatchObject({
      status: 401,
    });
  });

  it("should refuse an invalid token", async () => {
    fnToUse = () => {
      throw new Error();
    };
    await expect(check.check(requestWith(bearer))).rejects.toBeInstanceOf(
      HttpError,
    );
  });

  it.each([
    ["below the revocation", 0, false],
    ["without a version", undefined, false],
    ["issued since", 1, true],
  ])(
    "should check a token %s against the user's revocation",
    async (_, ver, accepted) => {
      const at = new Date();
      revocations.revoke(revokeAccessTokens("user-1", 1, at), at);
      fnToUse = () => ({ sub: "user-1", ver });

      const result = check.check(requestWith(bearer));

      await (accepted
        ? expect(result).resolves.toBeUndefined()
        : expect(result).rejects.toMatchObject({ status: 401 }));
    },
  );

  it("should fail with the read's error, not as unauthorized", async () => {
    const failure = new Error("database down");
    vi.spyOn(revocations, "findByUserId").mockReturnValue(TE.left(failure));

    await expect(check.check(requestWith(bearer))).rejects.toBe(failure);
  });
});
