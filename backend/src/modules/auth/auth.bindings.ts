import { bind, bindRoutes } from "@elvis8899/kit-server";
import { authRoutes } from "@library/contracts";
import { loginRateLimit } from "@modules/auth/checks/loginRateLimit";
import { ChangePasswordCommand } from "@modules/auth/commands/changePassword.command";
import { LoginCommand } from "@modules/auth/commands/login.command";
import { LogoutCommand } from "@modules/auth/commands/logout.command";
import { RefreshTokenCommand } from "@modules/auth/commands/refreshToken.command";

/** The auth module's routes. */
export const authBindings = bindRoutes("Login", authRoutes, {
  login: {
    summary: "Login a user",
    public: true,
    rateLimit: loginRateLimit,
    responses: {
      200: "Authentication a user with email and password credentials and return token",
      429: "Muitas tentativas de login para este email.",
    },
    run: bind(LoginCommand, ({ body }) => ({ login: body })),
  },
  refresh: {
    summary: "Renovar tokens de acesso",
    public: true,
    responses: {
      200: "Retorna novos tokens a partir de um token de atualização",
    },
    run: bind(RefreshTokenCommand, ({ body }) => ({ refresh: body })),
  },
  logout: {
    summary: "Encerrar sessão",
    description:
      "Encerra a sessão de quem pede, só neste dispositivo: seu token de atualização deixa de valer, seus tokens de acesso são recusados (auth.accessChanged) na próxima requisição e seus sockets fecham. As outras sessões do usuário continuam.",
    responses: { 204: "Sessão encerrada.", 401: "Token de acesso inválido." },
    run: bind(LogoutCommand, (_, { user }) => ({
      userId: user.sub,
      sid: user.sid,
    })),
  },
  changePassword: {
    summary: "Trocar a própria senha",
    description:
      "Troca a senha de quem pede, dada a atual. As outras sessões da conta terminam (seus sockets fecham); esta recebe tokens novos na resposta, e seu socket continua aberto.",
    responses: {
      200: "A senha trocada, e os tokens novos desta sessão.",
      401: "Token de acesso inválido.",
    },
    run: bind(ChangePasswordCommand, ({ body }, { user }) => ({
      change: body,
      userId: user.sub,
      sid: user.sid,
    })),
  },
});
