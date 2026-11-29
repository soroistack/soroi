import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";

// Ends the shared Soroi session, so every app signs out.
export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);
