import { z } from "zod/v4";

export const PASSWORD_MIN_LENGTH = 10;

export interface Viewer {
  id: string;
  email: string;
  name: string;
}

export const messages = {
  badEmail: "Enter a valid email",
  shortPassword: `Password needs at least ${PASSWORD_MIN_LENGTH} characters`,
  emailTaken: "That email already has an account",
  wrongLogin: "Wrong email or password",
  signupClosed: "Sign-up is closed",
};

export const loginInput = z.object({
  email: z.string().transform((value) => value.trim().toLowerCase()),
  password: z.string(),
  next: z.string().optional(),
});

export const signupInput = z.object({
  email: z.string().transform((value) => value.trim().toLowerCase()),
  password: z.string(),
});

export type SignupInput = z.infer<typeof signupInput>;

// Only same-site paths, so a login link cannot send someone to another site.
export function safeNextPath(next: string | undefined) {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return next;
}

export function signupProblem(input: SignupInput) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) return messages.badEmail;
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    return messages.shortPassword;
  }
  return null;
}
