import { closeDb } from "./db.js";
import { seedBeginnerQuestions } from "./quationseed.js";

try {
  await seedBeginnerQuestions();
} catch (error) {
  console.error("Error seeding beginner SQL questions:", error);
  process.exitCode = 1;
} finally {
  await closeDb();
}
