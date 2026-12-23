import { pgSchema } from "drizzle-orm/pg-core";

// Campaigns' tables in the suite's shared database. Soroi Account owns the "auth" schema next to it.
export const campaignsSchema = pgSchema("campaigns");
