import jsonwebtoken from "jsonwebtoken";
import { FPF } from "../application/monads.js";

/** The claims a token is held to: who issued it and for whom. */
export interface JwtClaimOptions {
  audience?: string;
  issuer?: string;
}

/** Signing options; `secret` replaces the default one. `expiresIn` is in
 * seconds. */
export interface JwtSignOptions extends JwtClaimOptions {
  secret?: string;
  expiresIn?: number;
}

/** Verifying options; `secret` replaces the default one. */
export interface JwtVerifyOptions extends JwtClaimOptions {
  secret?: string;
}

/** The secret and options a token is signed and verified with unless a
 * call says otherwise. */
export interface JwtOptions {
  secret: string;
  signOptions?: Omit<JwtSignOptions, "secret">;
  verifyOptions?: Omit<JwtVerifyOptions, "secret">;
}

/**
 * Signs and verifies JSON Web Tokens with jsonwebtoken (HS256): a call's
 * options over the defaults, its `secret` over the default secret.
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
