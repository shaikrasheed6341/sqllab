# SQLLab Backend

Express + Drizzle ORM + BullMQ backend service for SQLLab.

## Features
- **REST API**: User management, exercises, lessons, and submission ingestion.
- **Asynchronous Execution**: Submissions are queued in Redis via BullMQ.
- **Sandboxed Evaluation Worker**: Evaluates user SQL in rollback transactions without mutating database state.

## Question and Output Audit

The live PostgreSQL audit covers every published exercise and compares its official solution with the first stored test case after loading the exercise dataset in a rollback transaction. On 2026-12-04, **178 of 178 questions passed**. The per-question status and question text are in [QUESTION_AUDIT.md](QUESTION_AUDIT.md).

The audit found and fixed two beginner expected-output records: the OR question had an unrelated row, and the AVG question rounded 3.8333333333333333 to 4. The dataset seed routine now updates existing test cases when rerun. The worker also loads each exercise’s dataset seed inside the evaluation transaction, then rolls back both setup and submitted SQL.

## Worker Documentation
For detailed information on how the background worker processes, sandboxes, compares, and grades SQL submissions, see [BullMQ Worker Documentation](src/bullmq/README.md).

## Scripts
- `npm run dev` - Starts the Express API server and BullMQ evaluation worker with `tsx watch`.
- `npm run worker` - Starts BullMQ background evaluation worker.
