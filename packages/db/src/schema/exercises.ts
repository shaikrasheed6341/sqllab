
import {
  pgTable,
  integer,
  text,
  jsonb,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";

import { lessons } from "./lesson.js";
import { datasets } from "./datasets.js";
export const exercises = pgTable("exercises", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),

  lesson_id: integer()
    .references(() => lessons.id)
    .notNull(),

  dataset_id: uuid()
    .references(() => datasets.id),

  question: text().notNull(),

  expected_output: jsonb(),

  position: integer().notNull(),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
