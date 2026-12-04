import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, types } from "pg";
import dotenv from "dotenv";

// Return DATE (OID 1082) as YYYY-MM-DD string instead of Date object
types.setTypeParser(1082, (val: string) => val);
import path from "path";
import { fileURLToPath } from "url";
import * as userSchema from "./schema/user.js";
import * as lessonSchema from "./schema/lesson.js";
import * as exercisesSchema from "./schema/exercises.js";
import * as exerciseTestCasesSchema from "./schema/exercise_test_cases.js";
import * as datasetsSchema from "./schema/datasets.js";
import * as submissionsSchema from "./schema/submissions.js";
import * as userProgressSchema from "./schema/user_progress.js";
import * as exerciseProgressSchema from "./schema/exercise_progress.js";
import * as sqlCheatSheetsSchema from "./schema/sql_cheat_sheets.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

export const schema = {
  ...userSchema,
  ...lessonSchema,
  ...exercisesSchema,
  ...exerciseTestCasesSchema,
  ...datasetsSchema,
  ...submissionsSchema,
  ...userProgressSchema,
  ...exerciseProgressSchema,
  ...sqlCheatSheetsSchema,
};

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = drizzle({ client: pool });

export const checkDbConnection = async (): Promise<boolean> => {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch (error) {
    console.error("Database connection failed:", error);
    return false;
  }
};

export const closeDb = async (): Promise<void> => {
  await pool.end();
};
