import { pgSchema } from "drizzle-orm/pg-core";

// The suite apps share one database. Ads keeps its tables in its own schema.
export const adsSchema = pgSchema("ads");
