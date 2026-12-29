import { createServerFn } from "@tanstack/react-start";
import { playerName } from "~/features/runs/server/service";
import { auth } from "~/platform/auth";

// Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  return {
    email: user.email,
    name: user.name,
    playerName: await playerName(user.id),
  };
});

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);
