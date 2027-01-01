import { markAppOpened } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/postgres";

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "monitor");
  },
);
