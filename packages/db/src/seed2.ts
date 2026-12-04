import { db } from "./index.js";
import { sqlCheatSheets } from "../src/schema/sql_cheat_sheets.js";
import { cheatSheetData } from "./cheetsheetdata.js";

export async function seedCheatSheets() {
  await db
    .insert(sqlCheatSheets)
    .values(cheatSheetData)
    .onConflictDoNothing({
      target: sqlCheatSheets.slug,
    });

  console.log("SQL Cheat Sheet seeded successfully");
}
seedCheatSheets()   ;