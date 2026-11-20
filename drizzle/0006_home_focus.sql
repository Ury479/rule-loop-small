CREATE TABLE "focus_reviews" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"outcome" text DEFAULT '' NOT NULL,
	"signal" text DEFAULT '' NOT NULL,
	"next_step" text DEFAULT '' NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "focus_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"timer_id" uuid,
	"title" text NOT NULL,
	"mode" text NOT NULL,
	"initial_target_seconds" integer,
	"target_seconds" integer,
	"elapsed_ms" bigint DEFAULT 0 NOT NULL,
	"boundary_ms" bigint,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"running_since" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"end_reason" text,
	"revision" integer DEFAULT 0 NOT NULL,
	"source_task_id" integer,
	"source_habit_id" uuid,
	"source_date_id" uuid,
	CONSTRAINT "focus_sessions_mode" CHECK (("focus_sessions"."mode" = 'stopwatch' and "focus_sessions"."target_seconds" is null and "focus_sessions"."initial_target_seconds" is null) or ("focus_sessions"."mode" = 'countdown' and "focus_sessions"."target_seconds" between 1 and 10800 and "focus_sessions"."initial_target_seconds" between 60 and 10800)),
	CONSTRAINT "focus_sessions_duration" CHECK ("focus_sessions"."elapsed_ms" >= 0 and ("focus_sessions"."boundary_ms" is null or "focus_sessions"."boundary_ms" >= 0)),
	CONSTRAINT "focus_sessions_ended" CHECK ("focus_sessions"."ended_at" is null or "focus_sessions"."running_since" is null),
	CONSTRAINT "focus_sessions_source" CHECK (num_nonnulls("focus_sessions"."source_task_id", "focus_sessions"."source_habit_id", "focus_sessions"."source_date_id") <= 1)
);
--> statement-breakpoint
CREATE TABLE "focus_timers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" text NOT NULL,
	"name" text NOT NULL,
	"mode" text DEFAULT 'countdown' NOT NULL,
	"target_seconds" integer,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "focus_timers_mode" CHECK (("focus_timers"."mode" = 'stopwatch' and "focus_timers"."target_seconds" is null) or ("focus_timers"."mode" = 'countdown' and "focus_timers"."target_seconds" between 60 and 10800))
);
--> statement-breakpoint
CREATE TABLE "important_dates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"userId" text NOT NULL,
	"title" text NOT NULL,
	"day" text NOT NULL,
	"due_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "important_dates_day" CHECK ("important_dates"."day" ~ '^\d{4}-\d{2}-\d{2}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "focus_sessions_owned_id" ON "focus_sessions" USING btree ("id","userId");
--> statement-breakpoint
CREATE UNIQUE INDEX "focus_timers_owned_id" ON "focus_timers" USING btree ("id","userId");
--> statement-breakpoint
CREATE UNIQUE INDEX "important_dates_owned_id" ON "important_dates" USING btree ("id","userId");
--> statement-breakpoint
ALTER TABLE "focus_reviews" ADD CONSTRAINT "focus_reviews_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_reviews" ADD CONSTRAINT "focus_reviews_owned_session" FOREIGN KEY ("session_id","userId") REFERENCES "public"."focus_sessions"("id","userId") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_owned_timer" FOREIGN KEY ("timer_id","userId") REFERENCES "public"."focus_timers"("id","userId") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_owned_task" FOREIGN KEY ("source_task_id","userId") REFERENCES "public"."tree_tasks"("id","userId") ON DELETE SET NULL ("source_task_id");--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_owned_habit" FOREIGN KEY ("source_habit_id","userId") REFERENCES "public"."habits"("id","userId") ON DELETE SET NULL ("source_habit_id");--> statement-breakpoint
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_owned_date" FOREIGN KEY ("source_date_id","userId") REFERENCES "public"."important_dates"("id","userId") ON DELETE SET NULL ("source_date_id");--> statement-breakpoint
ALTER TABLE "focus_timers" ADD CONSTRAINT "focus_timers_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "important_dates" ADD CONSTRAINT "important_dates_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "focus_reviews_recent" ON "focus_reviews" USING btree ("userId","saved_at");--> statement-breakpoint
CREATE UNIQUE INDEX "focus_sessions_one_active" ON "focus_sessions" USING btree ("userId") WHERE "focus_sessions"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "focus_sessions_recent" ON "focus_sessions" USING btree ("userId","started_at");--> statement-breakpoint
CREATE INDEX "focus_timers_account" ON "focus_timers" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "important_dates_account" ON "important_dates" USING btree ("userId","day");

--> statement-breakpoint
ALTER TABLE "important_dates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "important_dates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY account_owner ON "important_dates" USING ("userId" = current_setting('app.user_id', true)) WITH CHECK ("userId" = current_setting('app.user_id', true));

--> statement-breakpoint
ALTER TABLE "focus_timers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "focus_timers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY account_owner ON "focus_timers" USING ("userId" = current_setting('app.user_id', true)) WITH CHECK ("userId" = current_setting('app.user_id', true));

--> statement-breakpoint
ALTER TABLE "focus_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "focus_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY account_owner ON "focus_sessions" USING ("userId" = current_setting('app.user_id', true)) WITH CHECK ("userId" = current_setting('app.user_id', true));

--> statement-breakpoint
ALTER TABLE "focus_reviews" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "focus_reviews" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY account_owner ON "focus_reviews" USING ("userId" = current_setting('app.user_id', true)) WITH CHECK ("userId" = current_setting('app.user_id', true));
