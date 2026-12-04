# SQLLab project structure and architecture

This document is a code map for reviewers and interviewers. For the overview, requirements, and local setup, start with the [README](README.md).

## What the application does

SQLLab is a browser based SQL learning application. A learner can browse lessons, choose an exercise, write SQL in the workspace, submit an answer, receive pass/fail feedback, and review learning activity. The frontend includes overview, learning path, workspace, cheat sheet, and blogs navigation areas. The backend and database currently focus on users, lessons, exercises, datasets, submissions, and progress.

## Stack at a glance

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Toastify.
- **Backend:** Node.js, Express 5, TypeScript, tsx.
- **Relational data:** PostgreSQL with `pg`, Drizzle ORM, and Drizzle Kit.
- **Asynchronous work:** Redis with BullMQ and ioredis.
- **Workspace/tooling:** npm workspaces, Turborepo, shared types/UI and lint/TypeScript config packages.

## System design

```mermaid
sequenceDiagram
    actor Learner
    participant UI as React frontend
    participant API as Express API
    participant PG as PostgreSQL
    participant Redis as Redis / BullMQ
    participant Worker as Submission worker

    Learner->>UI: Open lesson and exercise
    UI->>API: GET lessons / exercises
    API->>PG: Read published learning content
    PG-->>API: Lessons and exercise data
    API-->>UI: JSON response
    Learner->>UI: Submit SQL
    UI->>API: POST submission
    API->>PG: Store queued submission
    API->>Redis: Enqueue submission job
    Redis-->>Worker: Deliver job
    Worker->>PG: Load exercise, dataset and test cases
    Worker->>Worker: Validate SQL and compare output
    Worker->>PG: Save final status and result
    UI->>API: Poll submission status
    API->>PG: Read submission state
    API-->>UI: Status and feedback
    UI-->>Learner: Show result
```

The API owns HTTP requests and persistence access. A submission is sent to BullMQ so the worker can process it separately from the request path. The worker uses the exercise/test-case data to evaluate the result and updates the submission. The frontend polls the API for status. PostgreSQL is the durable source for application records; Redis transports queued jobs.

## Folder and file map

```text
apps/
  frontend/
    src/
      App.tsx                 # Page state, data loading, authentication and submission flow
      main.tsx                # React entry point
      lib/catalog.ts          # API base URL and local sample lesson/exercise records
      types/                  # Frontend-facing data types
      components/             # Shared shell, icons, welcome flow and footer
      features/
        overview/             # Overview page
        learning/             # Learning path page
        workspace/            # SQL exercise workspace
        resources/            # Cheat sheet/resources page
    public/                   # Static public assets
    vite.config.ts            # Vite and Tailwind setup

  backend/
    src/
      server.ts               # Express app, middleware, route mounting and health endpoint
      routes/                 # HTTP route declarations
      controller/             # Request handling and DB operations by feature
      config/redis.ts         # Redis connection
      bullmq/queue.ts         # Submission queue definition and queue inspection
      bullmq/worker.ts        # Background query evaluation and result persistence

packages/
  db/
    src/db.ts                 # PostgreSQL pool and Drizzle client
    src/schema/               # Typed database tables and enums
    src/seed.ts               # Seed data loader
    drizzle/                  # Versioned SQL migrations and snapshots
    drizzle.config.ts         # Drizzle Kit database/schema configuration
  types/                      # Shared learner, lesson, exercise and submission types
  ui/src/                     # Reusable React UI components
  eslint-config/              # Shared ESLint presets
  typescript-config/          # Shared TypeScript compiler presets

project_structure.md          # This architecture and code map
README.md                     # Product overview and clone/setup guide
package.json                  # npm workspace declaration and root scripts
turbo.json                    # Task graph and Turborepo configuration
```

### Database model

Database table definitions live in `packages/db/src/schema/` and migrations in `packages/db/drizzle/`.

| Schema | Purpose |
| --- | --- |
| `user.ts` | Learner accounts and roles |
| `lesson.ts` | Lesson catalog and difficulty values |
| `exercises.ts` | Exercise prompts, SQL starter/solution, metadata, lesson relationship |
| `datasets.ts` | Dataset definitions used by exercises |
| `exercise_test_cases.ts` | Expected checks for submitted answers |
| `submissions.ts` | Learner SQL submissions, state, result and timing |
| `user_progress.ts`, `exercise_progress.ts` | Learner progress records |
| `sql_cheat_sheets.ts` | Reference/cheat sheet content |

## Important application flows

### Learner opens content

`apps/frontend/src/App.tsx` requests lessons and exercises from the API. `apps/frontend/src/lib/catalog.ts` provides the API base URL and sample records used as an initial fallback. The corresponding API routes are defined under `apps/backend/src/routes/`, with handlers in `apps/backend/src/controller/`.

### Learner submits an answer

1. The workspace sends the learner, exercise, and SQL submission to the API.
2. The submission controller records the submission and enqueues work using `apps/backend/src/bullmq/queue.ts`.
3. `apps/backend/src/bullmq/worker.ts` picks up the job, loads exercise data and test cases, checks the SQL, compares returned rows to expected output, and updates the submission record.
4. The frontend polls the submission status endpoint and displays the resulting state and feedback.

See [the BullMQ notes](apps/backend/src/bullmq/README.md) for queue/worker configuration details. Query execution safety is a key area to discuss: SQL validation exists in the worker, and public multi-tenant deployment needs robust database isolation and resource limits.

### Authentication

The UI creates or logs in a learner with an email address through the users and auth endpoints. The API auth handler reads `JWT_SECRET`; configure a sufficiently long secret in the root `.env`. Review `apps/backend/src/controller/auth.ts` for the current behavior and token handling.

## Clone and start

The complete commands and environment variable descriptions are in [README.md](README.md#clone-and-run-locally). Short version:

```bash
git clone https://github.com/shaikrasheed6341/sqllab.git
cd sqllab
npm install
# Configure DATABASE_URL, JWT_SECRET, REDIS_HOST, REDIS_PORT and PORT in .env
npm run migrate --workspace=db
npm run db:seed
npm run dev --workspace=backend
# In a second terminal:
npm run dev --workspace=vite-project
```

PostgreSQL and Redis must be available. The frontend defaults to `http://localhost:5000` for its API; set `VITE_API_URL` in `apps/frontend/.env.local` to override it.

## Product screenshots

No product screenshots are currently checked in. For interview materials, capture the running app (avoid seeded mockups or invented screens) and save the images in `docs/images/`:

- `overview.png` — overview and learner progress.
- `learning-path.png` — lesson catalog and progression.
- `sql-workspace.png` — a real exercise with query submission/result feedback.
- `cheat-sheet.png` — reference content.

Embed each image in the README with a relative Markdown image link once captured. Keep this section updated if the product navigation or page names change.

## Interview walkthrough

1. **Product:** show the overview, learning path, exercise workspace, and a successful or failed query result.
2. **Frontend:** trace a selected exercise and its submission/status state in `apps/frontend/src/App.tsx` and the workspace feature.
3. **API:** show route/controller separation and how the API talks to the database and queue.
4. **Async processing:** follow the BullMQ queue into the worker and explain the test-case comparison.
5. **Data model:** show how lessons, exercises, datasets, test cases, submissions, and progress relate in Drizzle schemas.
6. **Tradeoffs and next steps:** discuss SQL execution isolation, API validation/authorization, automated end-to-end coverage, and adding real product screenshots.

## Areas for future improvement

- Add integration/e2e checks that cover the learner and submission flows.
- Make query execution isolated with strict time, memory, and connection limits before public deployment.
- Add explicit API authorization and request validation where needed.
- Capture and maintain real platform screenshots for reviewers.
- Define and document the blog content/API if the blogs navigation is intended to be a working product area.
