
import {
  pgTable,
  integer,
  boolean,
  timestamp,
  uuid,
  unique
} from "drizzle-orm/pg-core";

import { user } from "./user.js";
import { lessons } from "./lesson.js";

export const userProgress = pgTable("user_progress", {
  id: uuid().primaryKey().defaultRandom(),

  user_id: integer()
    .references(() => user.id)
    .notNull(),

  lesson_id: integer()
    .references(() => lessons.id)
    .notNull(),

  is_completed: boolean().default(false).notNull(),

  completed_at: timestamp("completed_at", {
    withTimezone: true
  })
}, (table) => [
  unique().on(table.user_id, table.lesson_id)
]);
