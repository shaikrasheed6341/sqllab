
import {
  pgTable,
  uuid,
  varchar,
  integer,
  text,
  jsonb,
  timestamp
} from "drizzle-orm/pg-core";

import { user } from "./user.js";
import { exercises } from "./exercises.js";

export const submissions = pgTable("submissions", {
  id: uuid().primaryKey().defaultRandom(),

  user_id: integer()
    .references(() => user.id)
    .notNull(),

  exercise_id: integer()
    .references(() => exercises.id)
    .notNull(),

  submitted_sql: text().notNull(),

  status: varchar({ length: 20 })
    .default("PENDING")
    .notNull(),

  execution_time_ms: integer(),

  error_message: text("error_message"),

  actual_output: jsonb("actual_output"),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
