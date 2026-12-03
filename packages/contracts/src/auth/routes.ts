import { route } from "@elvis8899/kit-routes";
import { AuthResponse, LoginRequest, RefreshTokenRequest } from "./schemas.js";

/** The auth module's routes: login and refresh need no token. */
export const authRoutes = {
  login: route.post("login", {
    body: LoginRequest,
    answers: AuthResponse,
    errors: [
      ["auth.wrongCredentials", "email ou senha incorretos"],
      ["auth.accountDeactivated", "a conta está desativada"],
    ],
  }),
  refresh: route.post("refresh", {
    body: RefreshTokenRequest,
    answers: AuthResponse,
    errors: [
      [
        "auth.sessionExpired",
        "token de atualização inválido, vencido, já usado ou revogado, ou a conta desativada",
      ],
    ],
  }),
  logout: route.post("logout", { status: 204 }),
};
