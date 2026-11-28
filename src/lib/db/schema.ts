import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Settings } from "../engine/settings";

export const tournamentStatus = pgEnum("tournament_status", ["draft", "running", "finished"]);
export const roundStatus = pgEnum("round_status", ["proposed", "playing", "finished"]);
export const matchStatus = pgEnum("match_status", ["pending", "finished"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const tournaments = pgTable("tournaments", {
  id: uuid("id").primaryKey().defaultRandom(),
  publicSlug: text("public_slug").notNull().unique(),
  name: text("name").notNull(),
  date: date("date").notNull(),
  status: tournamentStatus("status").notNull().default("draft"),
  settings: jsonb("settings").$type<Settings>().notNull(),
  pinHash: text("pin_hash").notNull(),
  ...timestamps,
});

export const players = pgTable(
  "players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    level: text("level").notNull(),
    active: boolean("active").notNull().default(true),
    joinedAfterRound: integer("joined_after_round").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("players_tournament_name_uq").on(t.tournamentId, sql`lower(${t.name})`),
    check("players_level_ck", sql`${t.level} in ('A+','A','A-','B+','B','B-','C+','C','C-')`),
    // allows composite FKs from round_players to guarantee same-tournament players
    unique("players_id_tournament_uq").on(t.id, t.tournamentId),
  ],
);

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    status: roundStatus("status").notNull().default("proposed"),
    seed: integer("seed").notNull(),
    ...timestamps,
  },
  (t) => [
    unique("rounds_tournament_number_uq").on(t.tournamentId, t.number),
    uniqueIndex("rounds_one_open_per_tournament_uq")
      .on(t.tournamentId)
      .where(sql`${t.status} <> 'finished'`),
    unique("rounds_id_tournament_uq").on(t.id, t.tournamentId),
    check("rounds_number_ck", sql`${t.number} >= 1`),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roundId: uuid("round_id")
      .notNull()
      .references(() => rounds.id, { onDelete: "cascade" }),
    field: integer("field").notNull(),
    score1: integer("score1").notNull().default(0),
    score2: integer("score2").notNull().default(0),
    status: matchStatus("status").notNull().default("pending"),
    ...timestamps,
  },
  (t) => [
    unique("matches_round_field_uq").on(t.roundId, t.field),
    unique("matches_id_round_uq").on(t.id, t.roundId),
    check("matches_scores_ck", sql`${t.score1} >= 0 and ${t.score2} >= 0`),
    check("matches_field_ck", sql`${t.field} >= 1`),
  ],
);

/** One row per (round, player): either on a team of a match, or resting. */
export const roundPlayers = pgTable(
  "round_players",
  {
    roundId: uuid("round_id").notNull(),
    tournamentId: uuid("tournament_id").notNull(),
    playerId: uuid("player_id").notNull(),
    matchId: uuid("match_id"),
    team: smallint("team"),
    ratingAtGeneration: real("rating_at_generation").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roundId, t.playerId] }),
    foreignKey({
      name: "round_players_round_fk",
      columns: [t.roundId, t.tournamentId],
      foreignColumns: [rounds.id, rounds.tournamentId],
    }).onDelete("cascade"),
    foreignKey({
      name: "round_players_player_fk",
      columns: [t.playerId, t.tournamentId],
      foreignColumns: [players.id, players.tournamentId],
    }).onDelete("cascade"),
    foreignKey({
      name: "round_players_match_fk",
      columns: [t.matchId, t.roundId],
      foreignColumns: [matches.id, matches.roundId],
    }).onDelete("cascade"),
    check("round_players_team_ck", sql`(${t.matchId} is null) = (${t.team} is null)`),
    check("round_players_team_value_ck", sql`${t.team} is null or ${t.team} in (1, 2)`),
    index("round_players_match_idx").on(t.matchId),
  ],
);

export type TournamentRow = typeof tournaments.$inferSelect;
export type PlayerRow = typeof players.$inferSelect;
export type RoundRow = typeof rounds.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type RoundPlayerRow = typeof roundPlayers.$inferSelect;
