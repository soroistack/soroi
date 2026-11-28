import { pgSchema } from "drizzle-orm/pg-core";

// Translate's tables live in their own Postgres schema of the shared suite database,
// next to the "auth" schema that Soroi Account owns.
export const translateSchema = pgSchema("translate");
