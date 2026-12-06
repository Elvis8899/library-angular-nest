import { describe, expect, it } from "vitest";
import { FPF } from "../application/monads.js";
import { JwtService } from "./jwtService.js";

describe("JwtService", () => {
  const jwt = new JwtService({
    secret: "a-secret-of-at-least-thirty-two-chars",
    signOptions: { issuer: "terra" },
    verifyOptions: { issuer: "terra" },
  });

  it("Should sign and verify with its defaults", async () => {
    const token = await jwt.signAsync({ sub: "u1" });

    await expect(jwt.verifyAsync(token)).resolves.toMatchObject({
      sub: "u1",
      iss: "terra",
    });
  });

  it("Should take a call's secret and options over its defaults", async () => {
    const secret = "another-secret-of-thirty-two-chars!";
    const token = await jwt.signAsync({ sub: "u1" }, { secret, issuer: "x" });

    await expect(jwt.verifyAsync(token)).rejects.toThrow();
    await expect(
      jwt.verifyAsync(token, { secret, issuer: "x" }),
    ).resolves.toMatchObject({ iss: "x" });
  });

  it("Should refuse options it can't sign with", async () => {
    await expect(
      jwt.signAsync({ sub: "u1" }, { expiresIn: FPF.unsafeCoerce("soon") }),
    ).rejects.toThrow();
  });
});
