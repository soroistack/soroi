import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { forget, listSaved, save } from "~/features/saved/server/saved-places";
import { auth } from "~/platform/auth";

const kind = z.enum(["home", "work"]);
const savedSchema = z.object({
  kind,
  ref: z.string().min(1).max(60),
  name: z.string().min(1).max(200),
  position: z.tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ]),
});

/** Home and work of the signed-in person. Null when signed out. */
export const savedPlacesFn = createServerFn().handler(async () => {
  const user = await auth.user();
  return user ? await listSaved(user.id) : null;
});

export const savePlaceFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => savedSchema.parse(data))
  .handler(async ({ data }) => {
    const user = await auth.user();
    if (!user) throw new Error("Sign in to save home and work.");
    await save(user.id, data);
  });

export const forgetPlaceFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => kind.parse(data))
  .handler(async ({ data }) => {
    const user = await auth.user();
    if (!user) throw new Error("Sign in to save home and work.");
    await forget(user.id, data);
  });
