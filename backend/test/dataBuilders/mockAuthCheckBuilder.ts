import { RouteCheck } from "@elvis8899/kit-server";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { createTestId, TableNameEnum } from "@test/util/defaultIds";
import { FastifyRequest } from "fastify";

/** AccessTokenCheck's stand-in, itself or `build()`: every request is its
 * account's, an admin unless `withRole` says otherwise. */
export class MockAuthCheckBuilder implements RouteCheck {
  private sub = createTestId(TableNameEnum.User, 1);
  private email = "admin@admin.com";
  private role = UserRoleEnum.Admin;
  private iat = 0;
  private exp = 0;
  private aud = "";
  private iss = "";

  private defaultProperties: RequestJWTPayload;
  private overrides: RequestJWTPayload;

  constructor(index = 1) {
    this.sub = createTestId(TableNameEnum.User, index);
    this.defaultProperties = {
      sub: this.sub,
      email: this.email,
      role: this.role,
      iat: this.iat,
      exp: this.exp,
      aud: this.aud,
      iss: this.iss,
    };
    this.overrides = {
      ...this.defaultProperties,
    };
  }

  reset() {
    this.overrides = {
      ...this.defaultProperties,
    };
    return this;
  }

  withSub(sub: string) {
    this.overrides.sub = sub;
    return this;
  }

  withSid(sid: string) {
    this.overrides.sid = sid;
    return this;
  }

  withRole(role: UserRoleEnum) {
    this.overrides.role = role;
    return this;
  }

  build(): RouteCheck {
    return { check: this.check.bind(this) };
  }

  check(request: FastifyRequest): void {
    request.user = { ...this.overrides };
  }
}
