import { pgSchema } from "drizzle-orm/pg-core";

// Design's tables live in their own Postgres schema of the shared suite database,
// next to the "auth" schema that Soroi Account owns.
export const designSchema = pgSchema("design");
