import { Worker, type Job } from "bullmq";
import redis from "../config/redis.js";
import {
  db,
  pool,
  submissions,
  exercises,
  datasets,
  exerciseTestCases,
  exerciseProgress,
  eq,
  and,
  asc,
} from "db";



// Helper function to normalize values for safe comparison (Dates, numbers, strings)
function normalizeValue(val: any): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    return val.toISOString().split("T")[0]!;
  }
  const str = String(val).trim();
  // Handle ISO date format string "2021-03-15T00:00:00.000Z" -> "2021-03-15"
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    return str.split("T")[0]!;
  }
  // Handle numeric comparison (e.g. 85000 vs "85000" or 29.99 vs "29.99")
  if (!isNaN(Number(str)) && str !== "") {
    return String(Number(str));
  }
  return str;
}

// Compare two single row objects (case-insensitive keys, normalized values)
function rowsMatch(rowA: Record<string, any>, rowB: Record<string, any>): boolean {
  const keysA = Object.keys(rowA);
  const keysB = Object.keys(rowB);

  if (keysA.length !== keysB.length) return false;

  return keysA.every((key) => {
    const matchKey = keysB.find((k) => k.toLowerCase() === key.toLowerCase());
    if (!matchKey) return false;
    return normalizeValue(rowA[key]) === normalizeValue(rowB[matchKey]);
  });
}

// Helper function to deep-compare actual query rows with expected output
function compareOutputs(
  actualRows: any[],
  expectedOutput: any,
  orderSensitive = false
): boolean {
  if (!expectedOutput || !Array.isArray(actualRows)) {
    // console.log("Comparison failed: invalid inputs", { actualIsArray: Array.isArray(actualRows), expectedOutput }); 
    return false;
  }

  const expectedRows = Array.isArray(expectedOutput) ? expectedOutput : [expectedOutput];
  if (actualRows.length !== expectedRows.length) {
    // console.log(`Comparison failed: row count mismatch. Actual: ${actualRows.length}, Expected: ${expectedRows.length}`);
    return false;
  }

  // 1. Try order-sensitive sequential match
  const sequentialMatch = actualRows.every((actualRow, index) => {
    const expectedRow = expectedRows[index];
    if (!expectedRow) return false;
    return rowsMatch(actualRow, expectedRow);
  });

  if (sequentialMatch) {
    return true;
  }

  if (orderSensitive) {
    // console.log("Comparison failed: row ordering mismatch (order_sensitive = true)");
    return false;
  }

  // 2. Fallback to order-insensitive multiset match (for queries without ORDER BY)
  const remainingExpected = [...expectedRows];
  const multisetMatch = actualRows.every((actRow) => {
    const matchIndex = remainingExpected.findIndex((expRow) => rowsMatch(actRow, expRow));
    if (matchIndex === -1) return false;
    remainingExpected.splice(matchIndex, 1);
    return true;
  });

  if (!multisetMatch) {
    // console.log("Comparison failed: rows content does not match expected output");
  }

  return multisetMatch;
}

// Generate human-friendly diagnostic message explaining exactly what and where it went wrong
export function diagnoseMismatch(actualRows: any[], expectedOutput: any): string {
  if (!Array.isArray(actualRows)) {
    return "Invalid query result: expected rows array.";
  }

  const expectedRows = Array.isArray(expectedOutput) ? expectedOutput : [expectedOutput];

  // 1. Check if user returned 0 rows
  if (actualRows.length === 0 && expectedRows.length > 0) {
    return `Your query returned 0 rows, but ${expectedRows.length} rows were expected. Check your WHERE condition or table name.`;
  }

  // 2. Check row count mismatch
  if (actualRows.length !== expectedRows.length) {
    return `Row count mismatch: your query returned ${actualRows.length} rows, but ${expectedRows.length} rows were expected.`;
  }

  // 3. Inspect columns
  const actualSample = actualRows[0] || {};
  const expectedSample = expectedRows[0] || {};
  const actualKeys = Object.keys(actualSample);
  const expectedKeys = Object.keys(expectedSample);

  // Check missing columns
  const missingColumns = expectedKeys.filter(
    (expKey) => !actualKeys.some((actKey) => actKey.toLowerCase() === expKey.toLowerCase())
  );
  if (missingColumns.length > 0) {
    return `Missing expected column(s): ${missingColumns.map((c) => `'${c}'`).join(", ")}. Columns returned by your query: [${actualKeys.map((c) => `'${c}'`).join(", ")}].`;
  }

  // Check extra unexpected columns
  const extraColumns = actualKeys.filter(
    (actKey) => !expectedKeys.some((expKey) => expKey.toLowerCase() === actKey.toLowerCase())
  );
  if (extraColumns.length > 0) {
    return `Unexpected extra column(s) returned: ${extraColumns.map((c) => `'${c}'`).join(", ")}. Expected columns: [${expectedKeys.map((c) => `'${c}'`).join(", ")}].`;
  }

  // 4. Value mismatch at a specific row
  for (let i = 0; i < actualRows.length; i++) {
    const actRow = actualRows[i];
    const expRow = expectedRows[i];
    for (const key of actualKeys) {
      const matchKey = expectedKeys.find((k) => k.toLowerCase() === key.toLowerCase());
      if (matchKey) {
        const actVal = normalizeValue(actRow[key]);
        const expVal = normalizeValue(expRow[matchKey]);
        if (actVal !== expVal) {
          return `Value mismatch at row ${i + 1} for column '${key}': expected '${expVal}', but your query returned '${actVal}'.`;
        }
      }
    }
  }

  // 5. Order mismatch (if rows exist but in different order)
  return "Row ordering mismatch: your query returned the correct records, but not in the expected order. Check your ORDER BY clause.";
}

// Validate submitted SQL before executing to prevent transaction tampering or dangerous commands
export function validateSubmittedSql(rawSql: string): { isValid: boolean; error?: string } {
  if (!rawSql || typeof rawSql !== "string" || !rawSql.trim()) {
    return { isValid: false, error: "Submitted SQL cannot be empty" };
  }

  // 1. Strip comments and string literals to inspect actual SQL structure
  const stripped = rawSql
    .replace(/\/\*[\s\S]*?\*\//g, " ")                  // multi-line comments
    .replace(/--.*$/gm, " ")                             // single-line comments
    .replace(/\$([a-zA-Z0-9_]*)\$[\s\S]*?\$\1\$/g, " ") // dollar quotes ($$ or $tag$)
    .replace(/'(?:''|[^'])*'/g, " ")                     // single-quoted string literals
    .replace(/"(?:""|[^"])*"/g, " ");                   // double-quoted string literals / identifiers

  // 2. Reject multi-statement queries (e.g. "SELECT 1; DROP TABLE employees;")
  const withoutTrailingSemicolons = stripped.trim().replace(/;+\s*$/, "");
  if (withoutTrailingSemicolons.includes(";")) {
    return {
      isValid: false,
      error: "Multiple statements are not permitted in a single submission.",
    };
  }

  // 3. Block transaction control commands that could disrupt or commit the worker's transaction
  const transactionRegex = /\b(commit|rollback|begin|start\s+transaction|savepoint|release\s+savepoint)\b/i;
  if (transactionRegex.test(stripped)) {
    return {
      isValid: false,
      error: "Transaction control statements (BEGIN, COMMIT, ROLLBACK, SAVEPOINT) are not allowed.",
    };
  }

  // Check standalone 'END' (which commits a transaction block in PostgreSQL)
  // Strip out 'CASE ... END' blocks first so valid SQL CASE queries are not flagged
  let withoutCase = stripped;
  while (/\bcase\b[\s\S]*?\bend\b/i.test(withoutCase)) {
    withoutCase = withoutCase.replace(/\bcase\b[\s\S]*?\bend\b/gi, " ");
  }
  if (/\bend\b/i.test(withoutCase)) {
    return {
      isValid: false,
      error: "Transaction control statement (END) is not allowed.",
    };
  }

  // 4. Block dangerous system, administrative, and maintenance commands
  const forbiddenPatterns = [
    { regex: /\bpg_sleep\s*\(/i, message: "pg_sleep is not allowed." },
    { regex: /\b(alter\s+system|alter\s+database)\b/i, message: "System / database alterations are not allowed." },
    { regex: /\b(create|drop|alter)\s+(role|user|group)\b/i, message: "Role and user management is not allowed." },
    { regex: /\b(grant|revoke)\b/i, message: "Privilege modifications (GRANT / REVOKE) are not allowed." },
    { regex: /\bcopy\b[\s\S]+?\b(to|from)\s+(program|stdin|stdout)?/i, message: "COPY commands are not allowed." },
    { regex: /\b(pg_read_file|pg_write_file|pg_ls_dir)\s*\(/i, message: "Server filesystem functions are not allowed." },
    { regex: /\b(discard\s+all|reset\s+all)\b/i, message: "Session reset commands are not allowed." },
    { regex: /\b(vacuum|cluster)\b/i, message: "Maintenance commands are not allowed." },
    { regex: /\b(create|drop|alter)\s+tablespace\b/i, message: "Tablespace management is not allowed." },
  ];

  for (const { regex, message } of forbiddenPatterns) {
    if (regex.test(stripped)) {
      return { isValid: false, error: message };
    }
  }

  return { isValid: true };
}

export const worker = new Worker(
  "sudmissionqueue", // Must match Queue name in queue.ts
  async (job: Job) => {
    // console.log("🔥 JOB RECEIVED!");
    // console.log("Job ID:", job.id);
    // console.log("Job Name:", job.name);
    // console.log("Job Data:", job.data);

    // Extract fields (supporting both camelCase and snake_case)
    const submissionId = job.data.submission_id || job.data.submissionId;
    const exerciseId = Number(job.data.exercise_id || job.data.exerciseId || job.data.questionId);
    const userId = Number(job.data.user_id || job.data.userId);
    const submittedSql = (job.data.submitted_sql || job.data.submittedSql || "").trim();

    if (!userId || !submittedSql || !exerciseId) {
      // console.error("Job data is incomplete:", job.data);
      return { success: false, message: "Job data is incomplete" };
    }

    if (submissionId) {
      await db.update(submissions).set({ status: "RUNNING", error_message: null }).where(eq(submissions.id, submissionId));
    }

    // 1. Fetch exercise and its test case expected_output
    const [exercise] = await db
      .select()
      .from(exercises)
      .where(eq(exercises.id, exerciseId));

    if (!exercise) {
      // console.error(`Exercise with id ${exerciseId} not found`);
      if (submissionId) await db.update(submissions).set({ status: "FAILED", error_message: `Exercise ${exerciseId} not found` }).where(eq(submissions.id, submissionId));
      return { success: false, message: `Exercise ${exerciseId} not found` };
    }

    // Each exercise runs against its own dataset. Prepare that dataset in the
    // same transaction as the answer so seeded tables are available and all
    // setup changes are rolled back when the submission finishes.
    const [dataset] = exercise.dataset_id
      ? await db
          .select({ seed_sql: datasets.seed_sql })
          .from(datasets)
          .where(eq(datasets.id, exercise.dataset_id))
      : [];

    const [testCase] = await db
      .select()
      .from(exerciseTestCases)
      .where(eq(exerciseTestCases.exercise_id, exerciseId))
      .orderBy(asc(exerciseTestCases.position))
      .limit(1);

    if (!testCase) {
      // console.error(`No test cases found for exercise ${exerciseId}`);
      if (submissionId) await db.update(submissions).set({ status: "FAILED", error_message: `No test cases found for exercise ${exerciseId}` }).where(eq(submissions.id, submissionId));
      return { success: false, message: `No test cases found for exercise ${exerciseId}` };
    }

    // 2. Validate submitted SQL before executing in DB
    const validation = validateSubmittedSql(submittedSql);
    let userRows: any[] = [];
    let executionTimeMs = 0;
    let queryError: string | null = null;

    if (!validation.isValid) {
      // console.warn("SQL Validation rejected query:", validation.error);
      queryError = validation.error || "Disallowed SQL query";
    } else {
      // 3. Transaction-level execution (NEVER COMMIT, ALWAYS ROLLBACK)
      const client = await pool.connect();
      try {
        // Start transaction
        await client.query("BEGIN;");

        // Set query timeout for safety (5 seconds)
        await client.query("SET LOCAL statement_timeout = '5000';");

        if (dataset?.seed_sql) {
          await client.query(dataset.seed_sql);
        }

        // Execute user query and measure execution time
        const startTime = performance.now();
        const result = await client.query(submittedSql);
        executionTimeMs = Math.round(performance.now() - startTime);

        if (Array.isArray(result)) {
          userRows = result[result.length - 1]?.rows || [];
        } else {
          userRows = result?.rows || [];
        }

        // console.log(`Query executed in ${executionTimeMs}ms, returned ${userRows.length} rows`);
      } catch (error: any) {
        // console.error("SQL Execution error:", error.message);
        let detailedError = error.message || "Failed to execute query";
        if (error.hint) {
          detailedError += ` (Hint: ${error.hint})`;
        }
        if (error.position && !isNaN(Number(error.position))) {
          detailedError += ` at character ${error.position}`;
        }
        queryError = detailedError;
      } finally {
        // ALWAYS ROLLBACK: never commit any user query changes!
        try {
          await client.query("ROLLBACK;");
        } catch (rollbackErr) {
          // console.error("Error during rollback:", rollbackErr);
        }
        client.release();
      }
    }

    // 4. Determine submission status and exact error diagnostics
    let evaluationStatus: "ACCEPTED" | "WRONG_ANSWER" | "RUNTIME_ERROR" = "WRONG_ANSWER";
    let errorMessage: string | null = null;

    if (queryError) {
      evaluationStatus = "RUNTIME_ERROR";
      errorMessage = queryError;
    } else {
      const orderSensitive = testCase.order_sensitive && !testCase.tolerant;
      const isMatch = compareOutputs(userRows, testCase.expected_output, orderSensitive);
      if (isMatch) {
        evaluationStatus = "ACCEPTED";
        errorMessage = null;
      } else {
        evaluationStatus = "WRONG_ANSWER";
        errorMessage = diagnoseMismatch(userRows, testCase.expected_output);
      }
    }

    const finalStatus = evaluationStatus === "ACCEPTED" ? "SUCCEEDED" : "FAILED";
    // console.log(`Evaluation result: status = ${evaluationStatus}, time = ${executionTimeMs}ms, error = ${errorMessage}`);

    // 5. Update the submission record in DB with feedback and output
    if (submissionId) {
      await db
        .update(submissions)
        .set({
          status: finalStatus,
          execution_time_ms: executionTimeMs,
          error_message: errorMessage,
          actual_output: userRows,
        })
        .where(eq(submissions.id, submissionId));
    }

    // 6. Update user exercise progress
    try {
      const [existingProgress] = await db
        .select()
        .from(exerciseProgress)
        .where(
          and(
            eq(exerciseProgress.user_id, userId),
            eq(exerciseProgress.exercise_id, exerciseId)
          )
        );

      if (existingProgress) {
        await db
          .update(exerciseProgress)
          .set({
            attempts: existingProgress.attempts + 1,
            is_solved: existingProgress.is_solved || evaluationStatus === "ACCEPTED",
            solved_at:
              evaluationStatus === "ACCEPTED"
                ? existingProgress.solved_at || new Date()
                : existingProgress.solved_at,
          })
          .where(eq(exerciseProgress.id, existingProgress.id));
      } else {
        await db.insert(exerciseProgress).values({
          user_id: userId,
          exercise_id: exerciseId,
          attempts: 1,
          is_solved: evaluationStatus === "ACCEPTED",
          solved_at: evaluationStatus === "ACCEPTED" ? new Date() : null,
        });
      }
    } catch (progressError) {
      // console.error("Failed to update exercise_progress:", progressError);
    }

    return {
      success: true,
      status: finalStatus,
      evaluationStatus,
      executionTimeMs,
      error_message: errorMessage,
      actualRows: userRows,
      expectedOutput: testCase.expected_output,
      error: errorMessage,
    };
  },
  {
    connection: redis,
    concurrency: 5,
  }
);

worker.on("ready", () => {
  // console.log("Worker is ready and waiting for jobs");
});

worker.on("active", (job) => {
  // console.log("Job became active:", job.id);
});

worker.on("completed", (job, result) => {
  // console.log(`Job completed: ${job.id}, Status: ${result?.status}`);
});

worker.on("failed", (job, err) => {
  // console.log("Job failed:", job?.id, err.message);
  const submissionId = job?.data?.submission_id || job?.data?.submissionId;
  if (submissionId) {
    void db.update(submissions)
      .set({ status: "FAILED", error_message: err.message })
      .where(eq(submissions.id, String(submissionId)))
      // .catch((dbError) => console.error("Failed to persist worker failure:", dbError));
  }
});

worker.on("error", (err) => {
  // console.error("Worker error:", err);
});
