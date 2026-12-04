
import {
  pgTable,
  integer,
  text,
  jsonb,
  timestamp,
  uuid,
  varchar,
  boolean,
  pgEnum
} from "drizzle-orm/pg-core";

import { difficultylevel, lessons } from "./lesson.js";
import { datasets } from "./datasets.js";

export const exerciseType = pgEnum("exercise_type", [
  "QUERY",
  "DDL",
  "DML",
  "TRANSACTION",
  "INDEX",
  "FUNCTION",
  "PROCEDURE",
  "TRIGGER"
]);

export const exercises = pgTable("exercises", {
  id: integer()
    .primaryKey()
    .generatedAlwaysAsIdentity(),

  lesson_id: integer()
    .references(() => lessons.id, {
      onDelete: "cascade"
    })
    .notNull(),

  dataset_id: uuid()
    .references(() => datasets.id),

  title: varchar({ length: 200 }).notNull(),

  slug: varchar({ length: 200 }).unique().notNull(),

  question: text().notNull(),

  instructions: text(),

  starter_sql: text(),

  hints: jsonb().$type<string[]>(),

  solution_sql: text().notNull(),

  explanation: text().notNull(),

  exercise_type: exerciseType()
    .default("QUERY")
    .notNull(),

  difficulty: difficultylevel()
    .default("EASY")
    .notNull(),

  status: varchar({ length: 20 })
    .default("DRAFT")
    .notNull(),

  position: integer().notNull(),

  created_at: timestamp("created_at", {
    withTimezone: true
  }).defaultNow().notNull(),

  updated_at: timestamp("updated_at", {
    withTimezone: true
  }).defaultNow().notNull()
});
