import { FPF, HttpError } from "@elvis8899/kit-server";
import { authConfig, jwtOptions } from "@modules/auth/auth.config";
import { AuthCheck } from "@modules/auth/checks/auth.check";
import { FakeTokenRevocationRepository } from "@modules/auth/database/fakeTokenRevocation.repository";
import { revokeAccessTokens } from "@modules/auth/domain/tokenRevocation.entity";
import { JwtService } from "@modules/auth/utils/jwtService";
import { generateTokens } from "@modules/auth/utils/tokens";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { FastifyRequest } from "fastify";

// Uses the real JwtService configured as the app does, unlike
// auth.check.unit-spec.ts which mocks token verification
describe("[Unit] JWT verification", () => {
  const jwtService = new JwtService(jwtOptions());
  const revocations = new FakeTokenRevocationRepository();
  const authCheck = new AuthCheck(jwtService, revocations);
  const user = new UserBuilder().build();
  const session = {
    sessionId: createTestId(TableNameEnum.RefreshSession, 1),
    jti: createTestId(TableNameEnum.None, 1),
  };

  const contextWithToken = (token: string) =>
    FPF.unsafeCoerce<unknown, FastifyRequest>({
      headers: { authorization: `Bearer ${token}` },
    });

  const signAccessToken = (options: { audience: string; issuer: string }) =>
    jwtService.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      { secret: authConfig.secret, ...options },
    );

  it("Should accept an access token issued at login", async () => {
    const { accessToken } = await generateTokens(jwtService)(user, session);

    await expect(
      authCheck.check(contextWithToken(accessToken)),
    ).resolves.toBeUndefined();
  });

  it("Should reject a token with the wrong audience", async () => {
    const token = await signAccessToken({
      audience: "another-app",
      issuer: authConfig.issuer,
    });

    await expect(
      authCheck.check(contextWithToken(token)),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it("Should reject a token with the wrong issuer", async () => {
    const token = await signAccessToken({
      audience: authConfig.audience,
      issuer: "another-issuer",
    });

    await expect(
      authCheck.check(contextWithToken(token)),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it("Should reject an access token a revocation went past, not a newer one", async () => {
    const at = new Date();
    const { accessToken: before } = await generateTokens(jwtService)(
      user,
      session,
    );
    revocations.revoke(revokeAccessTokens(user.id, 1, at), at);
    const { accessToken: after } = await generateTokens(jwtService)(
      { ...user, tokenVersion: 1 },
      session,
    );

    await expect(
      authCheck.check(contextWithToken(before)),
    ).rejects.toBeInstanceOf(HttpError);
    await expect(
      authCheck.check(contextWithToken(after)),
    ).resolves.toBeUndefined();
    revocations.removeUser(user.id);
  });

  it("Should reject a refresh token used as access token", async () => {
    const { refreshToken } = await generateTokens(jwtService)(user, session);

    await expect(
      authCheck.check(contextWithToken(refreshToken)),
    ).rejects.toBeInstanceOf(HttpError);
  });
});
