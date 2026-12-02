
import {
  pgTable,
  integer,
  varchar,
  pgEnum,
  timestamp
} from "drizzle-orm/pg-core";

export const roleenum = pgEnum("role", [
  "ADMIN",
  "STUDENT"
]);

export const user = pgTable("users", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),

  name: varchar({ length: 100 }).notNull(),

  email: varchar({ length: 255 }).unique().notNull(),

  role: roleenum().default("STUDENT").notNull(),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull(),

  updated_at: timestamp("updated_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
