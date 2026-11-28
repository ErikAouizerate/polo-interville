CREATE TYPE "public"."match_status" AS ENUM('pending', 'finished');--> statement-breakpoint
CREATE TYPE "public"."round_status" AS ENUM('proposed', 'playing', 'finished');--> statement-breakpoint
CREATE TYPE "public"."tournament_status" AS ENUM('draft', 'running', 'finished');--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"field" integer NOT NULL,
	"score1" integer DEFAULT 0 NOT NULL,
	"score2" integer DEFAULT 0 NOT NULL,
	"status" "match_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matches_round_field_uq" UNIQUE("round_id","field"),
	CONSTRAINT "matches_id_round_uq" UNIQUE("id","round_id"),
	CONSTRAINT "matches_scores_ck" CHECK ("matches"."score1" >= 0 and "matches"."score2" >= 0),
	CONSTRAINT "matches_field_ck" CHECK ("matches"."field" >= 1)
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"name" text NOT NULL,
	"level" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"joined_after_round" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_id_tournament_uq" UNIQUE("id","tournament_id"),
	CONSTRAINT "players_level_ck" CHECK ("players"."level" in ('A+','A','A-','B+','B','B-','C+','C','C-'))
);
--> statement-breakpoint
CREATE TABLE "round_players" (
	"round_id" uuid NOT NULL,
	"tournament_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"match_id" uuid,
	"team" smallint,
	"rating_at_generation" real NOT NULL,
	CONSTRAINT "round_players_round_id_player_id_pk" PRIMARY KEY("round_id","player_id"),
	CONSTRAINT "round_players_team_ck" CHECK (("round_players"."match_id" is null) = ("round_players"."team" is null)),
	CONSTRAINT "round_players_team_value_ck" CHECK ("round_players"."team" is null or "round_players"."team" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"status" "round_status" DEFAULT 'proposed' NOT NULL,
	"seed" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rounds_tournament_number_uq" UNIQUE("tournament_id","number"),
	CONSTRAINT "rounds_id_tournament_uq" UNIQUE("id","tournament_id"),
	CONSTRAINT "rounds_number_ck" CHECK ("rounds"."number" >= 1)
);
--> statement-breakpoint
CREATE TABLE "tournaments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_slug" text NOT NULL,
	"name" text NOT NULL,
	"date" date NOT NULL,
	"status" "tournament_status" DEFAULT 'draft' NOT NULL,
	"settings" jsonb NOT NULL,
	"pin_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournaments_public_slug_unique" UNIQUE("public_slug")
);
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_players" ADD CONSTRAINT "round_players_round_fk" FOREIGN KEY ("round_id","tournament_id") REFERENCES "public"."rounds"("id","tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_players" ADD CONSTRAINT "round_players_player_fk" FOREIGN KEY ("player_id","tournament_id") REFERENCES "public"."players"("id","tournament_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_players" ADD CONSTRAINT "round_players_match_fk" FOREIGN KEY ("match_id","round_id") REFERENCES "public"."matches"("id","round_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "players_tournament_name_uq" ON "players" USING btree ("tournament_id",lower("name"));--> statement-breakpoint
CREATE INDEX "round_players_match_idx" ON "round_players" USING btree ("match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rounds_one_open_per_tournament_uq" ON "rounds" USING btree ("tournament_id") WHERE "rounds"."status" <> 'finished';