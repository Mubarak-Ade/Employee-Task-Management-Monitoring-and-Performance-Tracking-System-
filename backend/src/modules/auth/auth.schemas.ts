import { z } from "zod";

export const loginBodySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

const accountPasswordSchema = z.string().min(8).max(200);
const accountTokenSchema = z.string().trim().min(1).max(500);

export const accountTokenParamsSchema = z.object({
  token: accountTokenSchema,
});

export const activateAccountBodySchema = z.object({
  token: accountTokenSchema,
  password: accountPasswordSchema,
});

export const forgotPasswordBodySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const resetPasswordBodySchema = z.object({
  token: accountTokenSchema,
  password: accountPasswordSchema,
});

export type LoginBody = z.infer<typeof loginBodySchema>;
export type AccountTokenParams = z.infer<typeof accountTokenParamsSchema>;
export type ActivateAccountBody = z.infer<typeof activateAccountBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
