import { pgSchema } from "drizzle-orm/pg-core";

// The suite apps share one database. Meet keeps its tables in its own schema.
// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const meetSchema = pgSchema("meet");
