import { executeTask, injectable, unauthorized } from "@elvis8899/kit-server";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { isRevoked } from "@modules/auth/domain/tokenRevocation.entity";
import { JwtService } from "@modules/auth/utils/jwtService";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { z } from "zod";

const HandshakeAuth = z.object({ token: z.string().min(1) });

export class SocketAuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly revocations: TokenRevocationRepository,
  ) {}

  /**
   * The claims of the access token a handshake sends (`auth.token`),
   * verified as AuthCheck does, with JwtService's secret, audience and
   * issuer. Rejects a missing, invalid or revoked token.
   */
  async authenticate(handshakeAuth: unknown): Promise<RequestJWTPayload> {
    const auth = HandshakeAuth.safeParse(handshakeAuth);
    if (!auth.success) throw unauthorized();
    const payload = await this.jwtService.verifyAsync<RequestJWTPayload>(
      auth.data.token,
    );
    const revocation = await executeTask(
      this.revocations.findByUserId(payload.sub),
    );
    if (isRevoked(revocation, payload.ver)) throw unauthorized();
    return payload;
  }
}
injectable(SocketAuthService, [JwtService, TokenRevocationRepository]);
