import { z } from "zod/v4";

export const oneLine = z
  .string()
  .max(300)
  .refine((value) => !/\p{Cc}/u.test(value), "Line breaks do not fit here.");
