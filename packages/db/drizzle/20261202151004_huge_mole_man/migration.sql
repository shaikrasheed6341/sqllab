CREATE TYPE "exercise_type" AS ENUM('QUERY', 'DDL', 'DML', 'TRANSACTION', 'INDEX', 'FUNCTION', 'PROCEDURE', 'TRIGGER');--> statement-breakpoint
CREATE TABLE "exercise_test_cases" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "exercise_test_cases_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"exercise_id" integer NOT NULL,
	"input_sql" text,
	"expected_output" jsonb,
	"expected_schema_state" jsonb,
	"expected_data_state" jsonb,
	"expected_error" text,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "title" varchar(200) NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "slug" varchar(200) NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "instructions" text;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "starter_sql" text;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "hints" jsonb;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "solution_sql" text NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "explanation" text NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "exercise_type" "exercise_type" DEFAULT 'QUERY'::"exercise_type" NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "difficulty" "difficulty" DEFAULT 'EASY'::"difficulty" NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "status" varchar(20) DEFAULT 'DRAFT' NOT NULL;--> statement-breakpoint
ALTER TABLE "exercises" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "error_message" text;--> statement-breakpoint
ALTER TABLE "submissions" ADD COLUMN "actual_output" jsonb;--> statement-breakpoint
ALTER TABLE "exercises" DROP COLUMN "expected_output";--> statement-breakpoint
ALTER TABLE "exercises" ADD CONSTRAINT "exercises_slug_key" UNIQUE("slug");--> statement-breakpoint
ALTER TABLE "exercise_test_cases" ADD CONSTRAINT "exercise_test_cases_exercise_id_exercises_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "exercises"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "exercises" DROP CONSTRAINT "exercises_lesson_id_lessons_id_fkey", ADD CONSTRAINT "exercises_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;