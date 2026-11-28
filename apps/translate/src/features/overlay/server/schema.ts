import { project } from "~/features/projects/server/schema";
import { translateSchema } from "~/platform/db-schema";

// Lets the in-page editor on one dev or staging origin edit one project as one person, for a few hours.
export const overlayGrant = translateSchema.table("overlay_grant", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  projectId: t
    .uuid()
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  userId: t.uuid().notNull(),
  // The exact origin, e.g. "https://staging.shop.ee". The API answers only that origin.
  origin: t.text().notNull(),
  tokenHash: t.text().notNull().unique(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
  expiresAt: t.timestamp({ withTimezone: true }).notNull(),
}));
