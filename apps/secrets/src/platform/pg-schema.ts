import { pgSchema } from "drizzle-orm/pg-core";

// The suite's database also holds the "auth" schema and other apps.
export const secretsSchema = pgSchema("secrets");
