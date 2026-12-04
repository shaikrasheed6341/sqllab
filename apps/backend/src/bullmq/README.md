# SQLLab Evaluation Worker

This document explains what the **BullMQ Evaluation Worker** (`worker.ts`) does, its lifecycle, safety design, and how submissions are evaluated.

---

## 1. Overview & Architecture

When a user submits SQL code in SQLLab, the API does not execute the query synchronously in the HTTP request. Instead, it pushes a job to a Redis queue, and the background **Worker** picks it up to safely execute and grade it.

```mermaid
flowchart TD
    A["User submits SQL via POST /submission/sudmitted"] --> B["API inserts submission with status PENDING"]
    B --> C["Job pushed to BullMQ Queue: sudmissionqueue"]
    C --> D["Redis"]
    D --> E["BullMQ Worker (worker.ts)"]
    E --> F["PostgreSQL: Fetch exercise expected_output"]
    E --> G["PostgreSQL: Run user SQL in Sandboxed Transaction"]
    G --> H["ALWAYS ROLLBACK (Never commit changes)"]
    G --> I["Compare actual rows with the selected test case"]
    I --> J{"Does it match?"}
    J -- "Yes" --> K["Evaluation: ACCEPTED; submission: SUCCEEDED"]
    J -- "No" --> L["Evaluation: WRONG_ANSWER; submission: FAILED"]
    G -- "SQL Syntax / Execution Error" --> M["Evaluation: RUNTIME_ERROR; submission: FAILED"]
    K --> N["Update submissions & exercise_progress tables"]
    L --> N
    M --> N
```

---

## 2. Step-by-Step Job Lifecycle

### Step 1: Receiving the Job
The worker listens to the BullMQ queue (`sudmissionqueue`). When a job arrives, it extracts:
- `submission_id`: UUID of the submission record in the database.
- `exercise_id`: The ID of the exercise being solved.
- `user_id`: The user submitting the answer.
- `submitted_sql`: The raw SQL string written by the user.

### Step 2: Fetching the Expected Output
The worker queries the database for the exercise:
```ts
const [exercise] = await db
  .select()
  .from(exercises)
  .where(eq(exercises.id, exerciseId));
```
The expected rows come from the first test case in `exercise_test_cases`, ordered by `position`. The worker also loads the exercise dataset’s `seed_sql`; it prepares those tables in the query transaction before executing the learner’s SQL.

---

### Step 2.5: Pre-Execution SQL Security Validation

Before running any SQL in PostgreSQL, the query undergoes strict AST/lexical security checks via `validateSubmittedSql()`:

1. **Transaction Hijacking Prevention**:
   - Forbids `COMMIT`, `END`, `ROLLBACK`, `BEGIN`, `START TRANSACTION`, and `SAVEPOINT`.
   - Prevents an attacker from writing `SELECT * FROM employees; COMMIT; DROP TABLE employees;` to terminate the sandbox transaction and run commands in autocommit mode.
2. **Multi-Statement Chaining Prevention**:
   - Rejects queries that chain multiple statements using semicolons (e.g. `SELECT 1; DROP TABLE users;`).
   - Semicolons inside string literals (e.g. `'hello; world'`) or trailing single semicolons are safely preserved.
3. **Dangerous & Administrative Command Blocklist**:
   - `pg_sleep()` (prevents Denial of Service hanging workers)
   - `COPY ... TO/FROM PROGRAM` and filesystem access (`pg_read_file`, `pg_write_file`)
   - `GRANT` / `REVOKE` and role/user management (`CREATE ROLE`, `DROP USER`, etc.)
   - `ALTER SYSTEM` / `ALTER DATABASE` / `DISCARD ALL` / `VACUUM`

If validation fails, the worker immediately sets status to `RUNTIME_ERROR` without querying PostgreSQL.

---

### Step 3: Prepare the Exercise Dataset and Execute in a Sandboxed Transaction (`BEGIN` ... `ROLLBACK`)

To ensure that user queries cannot damage or mutate the database, queries are executed inside a **guaranteed rollback transaction**:

```ts
const client = await pool.connect();
try {
  await client.query("BEGIN;");
  await client.query("SET LOCAL statement_timeout = '5000';"); // 5s timeout
  if (dataset?.seed_sql) await client.query(dataset.seed_sql);

  const startTime = performance.now();
  const result = await client.query(submittedSql);
  executionTimeMs = Math.round(performance.now() - startTime);

  userRows = result.rows || [];
} catch (error) {
  queryError = error.message;
} finally {
  // CRITICAL: Changes are NEVER committed!
  await client.query("ROLLBACK;");
  client.release();
}
```

#### Why is this safe?
1. **Never Commits**: Even if a user enters `DELETE FROM employees;` or `DROP TABLE products;`, the `ROLLBACK;` statement discards all changes. The database remains completely untouched.
2. **Dedicated Connection**: `pool.connect()` locks the transaction to one dedicated client connection until released.
3. **Statement Timeout**: `SET LOCAL statement_timeout = '5000'` ensures queries taking longer than 5 seconds (e.g. Cartesian products or heavy loops) are terminated immediately.

---

### Step 4: Normalization & Result Comparison

PostgreSQL query outputs and JSON expected outputs often have type differences:
- **Dates**: PostgreSQL `DATE` types default to JavaScript `Date` objects (`"2021-03-15T00:00:00.000Z"`), whereas expected output stores `"2021-03-15"`.
- **Numbers**: Decimals / Numeric types might return as strings (`"29.99"` vs `29.99`).
- **Column Ordering**: A query like `SELECT *` might return columns in a different key order than defined in the expected JSON.

The worker normalizes these with `normalizeValue()`:
- Truncates full ISO Date strings down to `YYYY-MM-DD`.
- Normalizes numbers and numeric strings.
- Matches column keys case-insensitively and regardless of column order.

#### Grading Outcomes & Diagnostic Feedback:
| Status | Condition | Feedback Provided |
| :--- | :--- | :--- |
| **Accepted evaluation** | Query succeeded and normalized rows match the test case output completely. | `error_message: null`; submission status is `SUCCEEDED`. |
| **Wrong answer** | Query ran successfully, but output is incorrect. | Specific feedback generated via `diagnoseMismatch()`; submission status is `FAILED`. |
| **Runtime error** | Query failed with a SQL syntax error, missing table, or timeout. | PostgreSQL error message, hint, and character position when available; submission status is `FAILED`. |

---

### Step 5: Database Updates

Once evaluated, the worker automatically persists the result:

1. **`submissions` table**:
   - Updates `status` to `SUCCEEDED` for accepted answers or `FAILED` for wrong answers and runtime errors. The evaluator category is returned separately as `evaluationStatus`.
   - Updates `execution_time_ms`.
   - Stores `error_message` (detailed diagnostic explaining where it went wrong).
   - Stores `actual_output` (the exact JSON rows returned by the user's query).

2. **`exercise_progress` table**:
   - Increments the user's `attempts` count by `1`.
   - If accepted, marks `is_solved = true` and records `solved_at`.

---

## 3. How to Run

### Prerequisites
- Redis running on `localhost:6379` (or configured via `REDIS_HOST` / `REDIS_PORT` in `.env`).
- PostgreSQL running with seeded SQLLab database.

### Start the Worker
From the `apps/backend` directory:
```bash
npm run worker
```

### Check Queue Status
You can inspect pending, active, and completed jobs by visiting:
```
GET http://localhost:5000/queue/check
```
or by running the script:
```bash
npx tsx src/bullmq/check-queue.ts
```
