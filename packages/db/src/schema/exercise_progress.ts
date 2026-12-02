
import {
  pgTable,
  integer,
  boolean,
  timestamp,
  uuid,
  unique
} from "drizzle-orm/pg-core";

import { user } from "./user.js";
import { exercises } from "./exercises.js";

export const exerciseProgress = pgTable(
  "exercise_progress",
  {
    id: uuid().primaryKey().defaultRandom(),

    user_id: integer()
      .references(() => user.id)
      .notNull(),

    exercise_id: integer()
      .references(() => exercises.id)
      .notNull(),

    is_solved: boolean().default(false).notNull(),

    attempts: integer().default(0).notNull(),

    solved_at: timestamp("solved_at", {
      withTimezone: true
    })
  },
  (table) => [
    unique().on(table.user_id, table.exercise_id)
  ]
);
