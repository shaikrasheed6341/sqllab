
import {
  pgTable,
  integer,
  text,
  varchar,
  timestamp,
} from "drizzle-orm/pg-core";

export const sqlCheatSheets = pgTable("sql_cheat_sheets", {
  id: integer("id")
    .primaryKey()
    .generatedAlwaysAsIdentity(),

  title: varchar("title", { length: 150 }).notNull(),

  slug: varchar("slug", { length: 150 })
    .notNull()
    .unique(),

  category: varchar("category", { length: 100 })
    .notNull(),

  description: text("description").notNull(),

  purpose: text("purpose").notNull(),

  keywords: text("keywords").array().notNull(),

  syntax: text("syntax").notNull(),

  exampleSql: text("example_sql").notNull(),

  explanation: text("explanation").notNull(),

  whenToUse: text("when_to_use").notNull(),

  sortOrder: integer("sort_order").notNull(),

  createdAt: timestamp("created_at")
    .defaultNow()
    .notNull(),

  updatedAt: timestamp("updated_at")
    .defaultNow()
    .notNull(),
});
