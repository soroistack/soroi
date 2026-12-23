import { pgSchema } from "drizzle-orm/pg-core";

// The suite apps share one database. Support keeps its tables in its own schema.
// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const supportSchema = pgSchema("support");
