
import {
  pgTable,
  varchar,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";

export const datasets = pgTable("datasets", {
  id: uuid().primaryKey().defaultRandom(),

  name: varchar({ length: 150 }).notNull(),

  description: text(),

  seed_sql: text().notNull(),

  asset_url: text(),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
