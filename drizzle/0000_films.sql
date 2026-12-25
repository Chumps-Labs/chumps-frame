CREATE TABLE "attachments" (
	"id" text PRIMARY KEY NOT NULL,
	"film_id" text NOT NULL,
	"kind" text NOT NULL,
	"use" text NOT NULL,
	"name" text NOT NULL,
	"link" text,
	"note" text DEFAULT '' NOT NULL,
	"pictures" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "films" (
	"id" text PRIMARY KEY NOT NULL,
	"visitor" text NOT NULL,
	"name" text NOT NULL,
	"style" text NOT NULL,
	"format" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY NOT NULL,
	"film_id" text NOT NULL,
	"body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versions" (
	"id" text PRIMARY KEY NOT NULL,
	"film_id" text NOT NULL,
	"number" integer NOT NULL,
	"why" text NOT NULL,
	"rendered" boolean DEFAULT false NOT NULL,
	"board" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versions" ADD CONSTRAINT "versions_film_id_films_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."films"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachments_film_idx" ON "attachments" USING btree ("film_id","created_at");--> statement-breakpoint
CREATE INDEX "films_visitor_idx" ON "films" USING btree ("visitor","updated_at");--> statement-breakpoint
CREATE INDEX "messages_film_idx" ON "messages" USING btree ("film_id","created_at");--> statement-breakpoint
CREATE INDEX "versions_film_idx" ON "versions" USING btree ("film_id","number");