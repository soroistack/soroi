"use server";

import type { AuthError } from "@kaaarel/auth/errors";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export type ActionState = { error?: AuthError; message?: string; token?: string; email?: string } | null;

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function signUpAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await auth.password.signUp({ email: field(form, "email"), password: field(form, "password") });
  if (!result.ok) return { error: result.error };
  return { message: result.next };
}

export async function signInAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await auth.password.signIn({
    email: field(form, "email"),
    password: field(form, "password"),
    next: field(form, "next") || undefined,
  });
  if (!result.ok) return { error: result.error, email: field(form, "email") };
  redirect(result.redirectTo);
}

export async function signInAndReadUserAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await auth.password.signIn({ email: field(form, "email"), password: field(form, "password") });
  if (!result.ok) return { error: result.error };
  const user = await auth.user();
  return { message: user?.email ?? "no user" };
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  redirect("/login");
}

export async function changePasswordAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await auth.account.changePassword({ current: field(form, "current"), next: field(form, "next") });
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  return { message: "Done." };
}

export async function revokeOthersAction(_: ActionState): Promise<ActionState> {
  const result = await auth.sessions.revokeOthers();
  if (!result.ok) return { error: result.error };
  revalidatePath("/settings");
  return { message: "Done." };
}

export async function createTokenAction(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await auth.tokens.create({ name: field(form, "name") || "token" });
  if (!result.ok) return { error: result.error };
  return { token: result.token };
}
