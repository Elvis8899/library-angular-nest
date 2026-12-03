import { FPF } from "@elvis8899/kit-server";
import jsonwebtoken, { SignOptions, VerifyOptions } from "jsonwebtoken";

/** Signing options; `secret` replaces the default one. */
export type JwtSignOptions = SignOptions & { secret?: string };

/** Verifying options; `secret` replaces the default one. */
export type JwtVerifyOptions = VerifyOptions & { secret?: string };

/** The secret and options a token is signed and verified with unless a
 * call says otherwise. */
export interface JwtOptions {
  secret: string;
  signOptions?: SignOptions;
  verifyOptions?: VerifyOptions;
}

/**
 * Signs and verifies JSON Web Tokens with jsonwebtoken, as @nestjs/jwt did:
 * a call's options over the defaults, its `secret` over the default secret.
 */
export class JwtService {
  constructor(private readonly options: JwtOptions) {}

  signAsync(
    payload: object,
    { secret, ...options }: JwtSignOptions = {},
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      jsonwebtoken.sign(
        payload,
        secret ?? this.options.secret,
        { ...this.options.signOptions, ...options },
        (error, token) => {
          if (error) reject(error);
          else resolve(FPF.unsafeCoerce<string | undefined, string>(token));
        },
      );
    });
  }

  /** The token's claims, once its signature and options check out. */
  verifyAsync<T extends object>(
    token: string,
    { secret, ...options }: JwtVerifyOptions = {},
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      jsonwebtoken.verify(
        token,
        secret ?? this.options.secret,
        { ...this.options.verifyOptions, ...options },
        (error, claims) => {
          if (error) reject(error);
          else resolve(FPF.unsafeCoerce(claims));
        },
      );
    });
  }
}
