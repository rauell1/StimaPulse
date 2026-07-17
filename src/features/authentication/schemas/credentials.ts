import { z } from "zod";

/**
 * Client-side credential validation for the sign-in / sign-up form.
 *
 * This validates shape and obvious mistakes before a network round-trip; the
 * Neon Auth server remains the authority on password policy and uniqueness.
 * The minimum length mirrors Better Auth's default (8) so we never accept a
 * password locally that the provider will reject.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.");

const passwordSchema = z
  .string()
  .min(
    PASSWORD_MIN_LENGTH,
    `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`,
  );

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(120, "Name is too long."),
});

export const recoveryEmailSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords must match.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type RecoveryEmailInput = z.infer<typeof recoveryEmailSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export interface CredentialParseResult<T> {
  data?: T;
  /** First human-readable problem, suitable for direct display. */
  error?: string;
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

export function parseSignIn(
  raw: Record<string, unknown>,
): CredentialParseResult<SignInInput> {
  const result = signInSchema.safeParse(raw);
  return result.success
    ? { data: result.data }
    : { error: firstIssue(result.error) };
}

export function parseSignUp(
  raw: Record<string, unknown>,
): CredentialParseResult<SignUpInput> {
  const result = signUpSchema.safeParse(raw);
  return result.success
    ? { data: result.data }
    : { error: firstIssue(result.error) };
}

export function parseRecoveryEmail(
  raw: Record<string, unknown>,
): CredentialParseResult<RecoveryEmailInput> {
  const result = recoveryEmailSchema.safeParse(raw);
  return result.success
    ? { data: result.data }
    : { error: firstIssue(result.error) };
}

export function parseResetPassword(
  raw: Record<string, unknown>,
): CredentialParseResult<ResetPasswordInput> {
  const result = resetPasswordSchema.safeParse(raw);
  return result.success
    ? { data: result.data }
    : { error: firstIssue(result.error) };
}
