import { pgSchema } from "drizzle-orm/pg-core";

// The suite apps share one database. Issues keeps its tables and enums in its own schema.
export const issuesSchema = pgSchema("issues");
