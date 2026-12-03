import { z } from "zod/v4";

// Every page with photos takes ?photo=<id> for the viewer.
export const photoSearch = z.object({
  photo: z.string().optional().catch(undefined),
});
