import { contract } from "@elvis8899/kit-routes";
import { z } from "zod";
import { Id } from "../common.js";
import { Email, PlainPassword } from "../user/schemas.js";
import { UserRole } from "../user/values.js";

// Requests

export const LoginRequest = contract(
  z.object({
    email: Email.describe("Email do usuário"),
    password: z.string().min(1).describe("Senha do usuário"),
  }),
  { id: "LoginRequest" },
);
export type LoginRequest = z.input<typeof LoginRequest>;

export const RefreshTokenRequest = contract(
  z.object({
    refreshToken: z
      .string()
      .min(1)
      .describe("Token de atualização recebido no login"),
  }),
  { id: "RefreshTokenRequest" },
);
export type RefreshTokenRequest = z.input<typeof RefreshTokenRequest>;

export const ChangePasswordRequest = contract(
  z.object({
    currentPassword: z
      .string()
      .min(1)
      .describe("A senha atual, que prova que é o próprio usuário"),
    newPassword: PlainPassword.describe("A nova senha"),
  }),
  {
    id: "ChangePasswordRequest",
    description: "A troca da própria senha",
  },
);
export type ChangePasswordRequest = z.input<typeof ChangePasswordRequest>;

// Responses

export const AuthResponse = contract(
  z.object({
    accessToken: z.string().describe("Token de acesso"),
    refreshToken: z.string().describe("Token de atualização"),
    user: z.object({
      id: Id,
      name: z.string(),
      email: z.string(),
      role: z.enum(UserRole),
    }),
  }),
  { id: "AuthResponse", description: "Os tokens e o usuário que entrou" },
);
export type AuthResponse = z.input<typeof AuthResponse>;
