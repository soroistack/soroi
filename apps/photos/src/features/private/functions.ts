import { createServerFn } from "@tanstack/react-start";
import { markLocked } from "~/features/private/server/unlock-cookie";

// The private page calls this when the person leaves it.
export const lockPrivate = createServerFn({ method: "POST" }).handler(() => {
  markLocked();
});
