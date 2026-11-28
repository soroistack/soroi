import { z } from "zod/v4";

// Same as minPasswordLength in server/auth-config.ts. A test keeps them equal.
export const PASSWORD_MIN_LENGTH = 10;

const emailSchema = z.email("Enter a valid email address.");
const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(80, "Use at most 80 characters.");
const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(128, "Use at most 128 characters.");

export const signUpSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({ password: newPasswordSchema, confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export const changeNameSchema = z.object({ name: nameSchema });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: newPasswordSchema,
});

export const redirectSearchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
});

// Accepts only same-site paths, so a crafted link cannot send a user to another site after sign-in.
export function safeRedirectPath(value: string | undefined) {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  )
    return "/";
  return value;
}

// Percent-encodes every character except letters, digits and "-._". better-auth accepts a
// relative callbackURL only when its query has no other characters.
export function encodeCallbackParam(value: string) {
  return encodeURIComponent(value).replace(
    /[!'()*~]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

// Where the email confirmation link lands. It keeps `redirect`, so the next step survives the email round trip.
export function verifyEmailCallback(redirect: string | undefined) {
  const target = safeRedirectPath(redirect);
  return target === "/"
    ? "/verify-email"
    : `/verify-email?redirect=${encodeCallbackParam(target)}`;
}
