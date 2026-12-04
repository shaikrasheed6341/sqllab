CREATE TABLE "sql_cheat_sheets" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sql_cheat_sheets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL UNIQUE,
	"category" varchar(100) NOT NULL,
	"description" text NOT NULL,
	"purpose" text NOT NULL,
	"keywords" text[] NOT NULL,
	"syntax" text NOT NULL,
	"example_sql" text NOT NULL,
	"explanation" text NOT NULL,
	"when_to_use" text NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exercise_test_cases" ADD COLUMN "order_sensitive" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "exercise_test_cases" ADD COLUMN "tolerant" boolean DEFAULT false NOT NULL;