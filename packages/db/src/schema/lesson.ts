
import {
  pgTable,
  integer,
  varchar,
  pgEnum,
  timestamp,
  text
} from "drizzle-orm/pg-core";

export const difficultylevel = pgEnum("difficulty", [
  "EASY",
  "MEDIUM",
  "HARD"
]);

export const lessons = pgTable("lessons", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),

  title: varchar({ length: 200 }).unique().notNull(),

  slug: varchar({ length: 200 }).unique().notNull(),

  description: text().notNull(),

  difficulty: difficultylevel().default("EASY").notNull(),

  status: varchar({ length: 20 }).default("DRAFT").notNull(),

  position: integer().notNull(),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull(),

  updated_at: timestamp("updated_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
