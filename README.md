# SQLLab

SQLLab is a browser based SQL learning platform. Learners can explore lessons, work through SQL exercises, submit queries, and review the result and their progress. The repository is a TypeScript monorepo with a React web client, an Express API, PostgreSQL persistence, and a Redis backed job queue for query submissions.

## Product tour

The frontend currently has these main areas:

- **Overview** — learning progress and a starting point for the platform.
- **Learning path** — lessons and their exercises.
- **SQL workspace** — exercise prompt and starter SQL, query submission, and result feedback.
- **Cheat sheet** — SQL reference material.
- **Blogs** — navigation area for learning content.

The app includes learner signup/login by email, sample lesson and exercise data for an offline-friendly initial view, and persistent UI preferences in browser local storage. Live lesson, exercise, submission, and progress data use the API when it is available.

## Screenshots

There are no captured product screenshots in this repository yet. Add genuine screenshots to `docs/images/` and embed them here so reviewers can see the running product. Suggested captures:

| View | Suggested file | What it shows |
| --- | --- | --- |
| Overview | `docs/images/overview.png` | Progress summary and platform navigation |
| Learning path | `docs/images/learning-path.png` | Lesson list and exercise progression |
| SQL workspace | `docs/images/sql-workspace.png` | Exercise prompt, SQL editor, and feedback/results |
| Cheat sheet | `docs/images/cheat-sheet.png` | SQL reference content |

When those files exist, add them with standard Markdown image links, for example `![SQL workspace](docs/images/sql-workspace.png)`. Do not use mockups as product screenshots.

## Technology stack

| Area | Technologies | Role |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 | Single page learning interface and development/build tooling |
| API | Node.js, Express 5, TypeScript, tsx | REST endpoints for learners, lessons, exercises, submissions, and reference content |
| Database | PostgreSQL, `pg`, Drizzle ORM and Drizzle Kit | Relational data, typed queries, schema definitions, and migrations |
| Background jobs | Redis, ioredis, BullMQ | Queueing submissions and running them in a worker |
| Monorepo | npm workspaces, Turborepo | Shared packages and coordinated development tasks |
| Shared code | `@sqllab/types`, `@repo/ui`, TypeScript and ESLint config packages | Shared data types, reusable UI components, and tooling configuration |

## Architecture

```mermaid
flowchart LR
    Learner[Learner in browser] --> Web[React + Vite frontend]
    Web -->|REST / JSON| API[Express API]
    API -->|typed queries| DB[(PostgreSQL)]
    API -->|enqueue submission| Queue[(Redis / BullMQ queue)]
    Queue --> Worker[BullMQ worker]
    Worker -->|load exercise, dataset and test cases| DB
    Worker -->|save status and result| DB
    Web -->|poll submission status| API
```

The frontend requests published lessons and exercises from the API and presents the SQL workspace. A submission is recorded and queued by the backend; the BullMQ worker processes the job, checks the submitted SQL against the exercise data and expected test cases, and saves its outcome. The frontend polls for the submission status and displays feedback. PostgreSQL stores the learning content, datasets, users, and submission/progress records. Redis provides queue transport; it is not the system of record for learning data.

The worker contains SQL validation and output comparison logic. Read [apps/backend/src/bullmq/README.md](apps/backend/src/bullmq/README.md) for its current operational details. This project is an educational application; review and harden query execution isolation before exposing it to untrusted public workloads.

## Repository structure

```text
.
├── apps/
│   ├── frontend/          # React/Vite app, pages, components, styles and API client
│   └── backend/           # Express routes/controllers and BullMQ worker
├── packages/
│   ├── db/                # Drizzle schema, migrations, seed data and DB connection
│   ├── types/             # Shared TypeScript domain types
│   ├── ui/                # Shared React UI components
│   ├── eslint-config/     # Shared lint configuration
│   └── typescript-config/ # Shared TypeScript configuration
├── project_structure.md   # Expanded code map and interview walkthrough
├── package.json           # npm workspaces and root scripts
└── turbo.json             # Turborepo task configuration
```

For a more detailed map of important files and an interview walkthrough, see [project_structure.md](project_structure.md).

## Clone and run locally

### Requirements

- Git
- Node.js 24 or newer (as specified in the root `package.json`)
- npm 11.19.x (the repository declares this package manager version)
- PostgreSQL
- Redis

### 1. Clone the repository

```bash
git clone https://github.com/shaikrasheed6341/sqllab.git
cd sqllab
npm install
```

### 2. Configure environment variables

Create a root `.env` file (it is ignored by Git) with local service credentials:

```dotenv
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/sqllab
JWT_SECRET=replace_with_a_random_secret_at_least_32_characters_long
REDIS_HOST=localhost
REDIS_PORT=6379
PORT=5000
```

The frontend defaults to `http://localhost:5000`. To use a different API address, create `apps/frontend/.env.local` and set:

```dotenv
VITE_API_URL=http://localhost:5000
```

Start PostgreSQL and Redis before starting the application. Create the `sqllab` PostgreSQL database if it does not already exist.

### 3. Set up the database

Apply the checked-in Drizzle migrations and load the project seed data:

```bash
npm run migrate --workspace=db
npm run db:seed
```

If you change a schema in `packages/db/src/schema/`, generate a migration with `npm run generate --workspace=db`, review the generated SQL, then apply it with the migration command above. `npm run db:push --workspace=db` is also available for direct schema pushes during local development.

### 4. Start the services

In a terminal, start the API and its background worker:

```bash
npm run dev --workspace=backend
```

In another terminal, start the frontend:

```bash
npm run dev --workspace=vite-project
```

Open the Vite URL printed in the frontend terminal (usually `http://localhost:5173`). Check the API at `http://localhost:5000/health`.

The root `npm run dev` runs Turbo tasks for packages that define a `dev` script. Starting the backend and frontend separately is the documented local workflow because it makes each service's output visible and avoids treating the worker as an independent app.

## Useful commands

```bash
npm run build                         # Build configured workspaces through Turbo
npm run lint                          # Lint configured workspaces through Turbo
npm run check-types                   # Type check configured workspaces through Turbo
npm run db:seed                       # Load seed data
npm run studio --workspace=db         # Open Drizzle Studio
```

## API overview

The API listens on port `5000` by default. The frontend uses these route groups:

| Route | Purpose |
| --- | --- |
| `/health` | API health check |
| `/auth` | Email-based learner login |
| `/users` | Learner profile operations |
| `/lessons` | Lesson listing and detail |
| `/exercises` | Exercise listing, detail, and dataset previews |
| `/submission` | Submit SQL, inspect submissions, and poll status |
| `/sheet` | SQL cheat sheet content |
| `/queue/check` | Background queue counts for development inspection |

The API is implemented in `apps/backend/src/routes/` and `apps/backend/src/controller/`. Check those route files for the exact methods and parameters.

## Current limitations to know

- The `blogs` frontend navigation area exists, but the repository does not currently define a corresponding blog API/content package.
- Screenshots are not checked in yet; add real captures as described above.
- Local setup depends on a working PostgreSQL database and Redis instance.
- Some UI content can fall back to in-app sample lessons/exercises while the API is unavailable; database-backed submission and progress features need the backend services.

## Interview walkthrough

1. Start with the learner flow: choose a lesson, open an exercise, write SQL, submit it, and inspect the feedback.
2. Trace a submission from the frontend request to the Express controller, BullMQ queue, worker, database records, and frontend status polling.
3. Explain how Drizzle schemas in `packages/db/src/schema/` represent learning content and learner activity.
4. Show the monorepo boundaries and the shared types package, then discuss the validation and expected-output comparison in the worker.
5. Point out areas for future work: stronger execution isolation, automated integration coverage, richer error reporting, and captured product screenshots.
