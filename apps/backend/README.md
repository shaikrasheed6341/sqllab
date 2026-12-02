# SQLLab Backend

Express + Drizzle ORM + BullMQ backend service for SQLLab.

## Features
- **REST API**: User management, exercises, lessons, and submission ingestion.
- **Asynchronous Execution**: Submissions are queued in Redis via BullMQ.
- **Sandboxed Evaluation Worker**: Evaluates user SQL in rollback transactions without mutating database state.

## Worker Documentation
For detailed information on how the background worker processes, sandboxes, compares, and grades SQL submissions, see [BullMQ Worker Documentation](src/bullmq/README.md).

## Scripts
- `npm run dev` - Starts Express API server with `tsx watch`.
- `npm run worker` - Starts BullMQ background evaluation worker.
