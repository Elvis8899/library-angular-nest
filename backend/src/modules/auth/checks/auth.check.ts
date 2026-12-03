import {
  executeTask,
  injectable,
  RouteCheck,
  unauthorized,
} from "@elvis8899/kit-server";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { isRevoked } from "@modules/auth/domain/tokenRevocation.entity";
import { JwtService } from "@modules/auth/utils/jwtService";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { FastifyRequest } from "fastify";

/**
 * Every route's first check but a public one's: the Bearer access token,
 * verified with JwtService's secret, audience and issuer, sets the
 * request's user. No token, an invalid one or one revoked since (logout,
 * deactivation, a change of password, email or role) is a 401 without a
 * code, on which the frontend logs out.
 */
export class AuthCheck implements RouteCheck {
  constructor(
    private readonly jwtService: JwtService,
    private readonly revocations: TokenRevocationRepository,
  ) {}

  async check(request: FastifyRequest): Promise<void> {
    const token = this.extractTokenFromHeader(request);
    if (!token) throw unauthorized();
    const payload = await this.jwtService
      .verifyAsync<RequestJWTPayload>(token)
      .catch(() => {
        throw unauthorized();
      });
    // A failed read is a 500
    const revocation = await executeTask(
      this.revocations.findByUserId(payload.sub),
    );
    if (isRevoked(revocation, payload.ver)) throw unauthorized();
    // The bindings read the claims from the request
    request.user = payload;
  }

  private extractTokenFromHeader(request: FastifyRequest): string | undefined {
    const [type, token] = request.headers.authorization?.split(" ") ?? [];
    return type === "Bearer" ? token : undefined;
  }
}
injectable(AuthCheck, [JwtService, TokenRevocationRepository]);
