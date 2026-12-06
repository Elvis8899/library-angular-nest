import { route } from "@elvis8899/kit-routes";
import {
  AuthResponse,
  ChangePasswordRequest,
  LoginRequest,
  RefreshTokenRequest,
} from "./schemas.js";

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
  // The user's own password: the account's other sessions end, and this one
  // gets new tokens in the answer
  changePassword: route.put("users/me/password", {
    body: ChangePasswordRequest,
    answers: AuthResponse,
    errors: [
      ["auth.wrongCurrentPassword", "a senha atual não confere"],
      ["auth.samePassword", "a nova senha é a atual"],
      ["user.notFound", "a conta do token não existe mais"],
    ],
  }),
};
