
import {
  pgTable,
  integer,
  text,
  jsonb,
  boolean,
  timestamp
} from "drizzle-orm/pg-core";

import { exercises } from "./exercises.js";

export const exerciseTestCases = pgTable("exercise_test_cases", {
  id: integer()
    .primaryKey()
    .generatedAlwaysAsIdentity(),

  exercise_id: integer()
    .references(() => exercises.id, {
      onDelete: "cascade"
    })
    .notNull(),

  // Optional SQL to prepare data before running the test
  input_sql: text(),

  // Expected SELECT query result
  expected_output: jsonb(),

  // Expected database schema after execution (DDL exercises)
  expected_schema_state: jsonb(),

  // Expected database data after execution (INSERT, UPDATE, DELETE)
  expected_data_state: jsonb(),

  // Expected error message or error details
  expected_error: text(),

  // Hide test cases from students
  is_hidden: boolean()
    .default(false)
    .notNull(),

  // Whether row order must strictly match expected_output
  order_sensitive: boolean("order_sensitive")
    .default(false)
    .notNull(),

  // Whether tie-breaking order differences are accepted
  tolerant: boolean()
    .default(false)
    .notNull(),

  position: integer()
    .notNull(),

  created_at: timestamp("created_at", {
    withTimezone: true
  })
    .defaultNow()
    .notNull()
});
