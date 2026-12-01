# Polo Mêlée

Mobile-first web app to run **adaptive mêlée bike polo tournaments**: teams are reshuffled every round, wins count individually, and each new round is balanced using dynamic ratings updated from the previous results.

The UI is in French and built for the side of the pitch: big buttons (usable with gloves), high contrast, dark mode, undo on most actions.

- **Stack:** Next.js 16 (App Router) · TypeScript strict · Tailwind CSS 4 · Drizzle ORM · Postgres (Neon) · Zod · Vitest
- **Hosting:** Vercel (free tier) + Neon Postgres (free tier, through the Vercel Marketplace). No other service is needed.

---

## Features

- Tournaments with an admin PIN (hashed with scrypt, signed httpOnly session cookie) and a read-only public link.
- Players: quick add, paste a « Nom Niveau » list, letter levels (A+ … C-), withdraw or reactivate, change the level (ratings are recomputed).
- Adaptive round generation: fair playing time, no back-to-back rests when it can be avoided, balanced teams, mixed levels, fewer repeated teammates and opponents, balanced pitches.
- When a round ends, the next one is generated automatically as a proposal (shown publicly as « à valider »). Proposed round → regenerate, swap two players (tap then tap) with the strength gap updated live, validate.
- Tournament reset (settings): deletes all rounds and scores, keeps players, their initial level and the settings. Tournament deletion (settings, retype the name to confirm).
- Live scoring with big +/− buttons, « Terminer le match », fullscreen match timer (keeps the screen awake).
- Individual standings (points or points per match) with tie-breaks, a minimum number of matches, and admin-only ratings.
- History with score correction: ratings are **recomputed by replaying the history**.
- Public view refreshing automatically: live round and standings, full match history, and a page per player (results round by round, every match with teammates and opponents, best teammates and toughest opponents, rating evolution chart with the matching letter level), also reachable from the admin screens. CSV exports (standings, matches).

## Local development

Requirements: Node 22+ (24 recommended), pnpm 10+, Docker or Podman for a local Postgres. You can also point `DATABASE_URL` at a Neon branch instead.

```bash
pnpm install
cp .env.example .env.local        # then edit SESSION_SECRET and CREATOR_PASSWORD
docker compose up -d              # local Postgres 17 on localhost:5432 (or: podman compose up -d)
pnpm db:migrate                   # apply versioned migrations from ./drizzle
pnpm db:seed                      # demo tournament « Dimanche Intervilles » (PIN = SEED_PIN, default 1234)
pnpm dev                          # http://localhost:3000
```

The seed prints the admin URL (`/t/<id>`) and the public URL (`/p/<slug>`).

The database client picks its driver from the URL: `localhost`/`127.0.0.1` goes through `node-postgres`, anything else through Neon's serverless WebSocket driver (needed for transactions on Vercel).

### Scripts

| Script | Description |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | ESLint, `tsc` (after `next typegen`), Vitest |
| `pnpm simulate` | Simulated tournament in the terminal, with fairness and balance stats (see below) |
| `pnpm db:generate` | Create a new migration after editing `src/lib/db/schema.ts` |
| `pnpm db:migrate` | Apply pending migrations (uses `DATABASE_URL_UNPOOLED` if set, otherwise `DATABASE_URL`) |
| `pnpm db:seed` | Create the demo tournament (idempotent) |
| `pnpm db:studio` | Drizzle Studio |

## Deploying to Vercel (step by step)

1. **Push the repository to GitHub** (it is already set up if you cloned it from there).
2. On [vercel.com](https://vercel.com): **Add New… → Project**, import the repository. The framework is detected as Next.js; keep the defaults.
3. **Create the database:** in the project, open **Storage → Create Database → Neon (Serverless Postgres)** from the Marketplace. Choose the free plan and a region close to you (e.g. Frankfurt `fra1`), then connect it to the project for every environment. The integration injects `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and other `PG*` variables.
4. **Add the remaining environment variables** (Settings → Environment Variables):
   - `SESSION_SECRET`: a long random string (`openssl rand -base64 32`)
   - `CREATOR_PASSWORD`: the password that will be required to create tournaments
5. **Deploy** (or redeploy if the first build ran before the database was connected). The `vercel-build` script runs `drizzle-kit migrate && next build`, so migrations are applied automatically on every deployment.
6. Optional: seed the demo tournament against the production database from your machine:
   ```bash
   vercel env pull .env.local     # or copy DATABASE_URL from the Neon dashboard
   pnpm db:seed
   ```

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string (pooled on Neon). Injected by the Neon integration. |
| `DATABASE_URL_UNPOOLED` | no | Direct connection used by migrations. Injected by the Neon integration. |
| `SESSION_SECRET` | yes | HMAC key for admin session cookies (16+ characters, 32+ recommended). |
| `CREATOR_PASSWORD` | yes | Password asked for when creating a tournament. |
| `SEED_PIN` | no | Admin PIN of the seeded demo tournament (default `1234`). |

## How the algorithm works

All business logic lives in `src/lib/engine/`: pure TypeScript, no database or Next.js imports, fully unit-tested. Every round is generated from the history alone, with a stored random seed, so results are reproducible.

### 1. Ratings: team Elo, event sourced

Each player starts at the value of their level (`levelScale`, default C- = 1 … A+ = 9). After each **finished round**, for each match:

- team strength `F = Σ ratings`
- expected result of team 1: `E1 = 1 / (1 + 10^((F2 − F1) / s))`
- actual result `R ∈ {1, 0.5, 0}`; each player of team 1 gets `Δ = K × (R − E1) × m`, and team 2 gets the opposite
- ratings are clamped to `[min, max]`

All matches of a round use the ratings from **before** that round, so the order of the pitches doesn't matter. Ratings are **never stored as mutable state**: they are recomputed by replaying finished rounds. Correcting an old score or changing a player's level updates everything downstream. Rounds that were already generated are not regenerated; the app shows a warning instead.

**Default `s = 4 × teamSize`** (12 in 3v3). With that scale, a one-letter advantage for every player (ΔF = teamSize) gives an expected score of about 0.64, and a two-letter advantage everywhere (all A vs all B) about 0.76. Tying `s` to the team size keeps the meaning *per player* when you switch from 3v3 to 2v2 or 4v4.

**Default `K = 1.5`**: an even match moves each player by 0.75 (up to about 1.3 with a big goal difference), less than one letter step. The goal-difference multiplier (on by default) is `m = min(1 + 0.25 × (|diff| − 1), cap)`, with a default cap of 1.75. Default bounds are `[-20, 20]`.

### 2. Who plays this round

Slots = `fields × 2 × teamSize`. Active players are sorted by:

1. **fewest matches played**, counting a catch-up offset: a player who arrives late, or is reactivated, is brought up to the current minimum, so they don't play every round in a row;
2. **rested last round** first (a player who just joined counts as rested, so they enter the next round);
3. **fewest consecutive matches** first;
4. seeded random tie-break.

If there are too few players for one pitch, the app suggests a smaller team size. If there are too few for every pitch, the round runs on fewer pitches and a notice is shown.

### 3. Building the teams

The layout with the lowest cost wins:

```
cost = w_strength  × Σ_matches (F1 − F2)²
     + w_mix       × Σ_teams (1 − range(team) / range(all selected))
     + w_teammates × Σ_pairs (times already teammates)²
     + w_team      × Σ_teams (2^(times this exact team already played) − 1)
     + w_opponents × Σ_pairs times already opponents
     + w_fields    × variance of match totals across pitches
```

- **Exhaustive search** when there are at most 50,000 distinct layouts (1 pitch of any size: 3v3 = 10 layouts; 2 pitches of 3v3 = 46,200).
- Otherwise **simulated annealing** with swap moves and 12 seeded restarts.
- Both run in well under 200 ms (about 20 ms on a laptop, even for 3–4 pitches).

### Tunable parameters (Réglages screen)

| Setting | Default | Effect |
| --- | --- | --- |
| Team size / pitches | 3 / 1 | Slots per round |
| Points W/D/L | 3 / 1 / 0 | Standings |
| Ranking mode | points per match | Fair when players join late |
| Min. matches to be ranked | 0 | Players below it are shown unranked (–) |
| Level scale | C- = 1 … A+ = 9 | Starting ratings |
| `s` | 4 × team size | Lower = results considered more predictable, bigger rating swings on upsets |
| `K` | 1.5 | Speed of adaptation |
| Goal-difference multiplier | on, cap 1.75 | Larger wins move ratings more |
| Rating bounds | −20 – 20 | Prevent drift |
| Weights strength / mix / teammates / opponents / pitches | 10 / 2 / 6 / 0.5 / 3 | Team-building priorities. Raising *teammates* spreads partnerships more evenly at the cost of slightly less balanced matches (demo roster, 15 rounds: 1.5 → worst repeated pair 5.1, mean gap 1.20; 6 → 4.5, 1.25; 12 → 4.2, 1.49) |
| Weight *team already formed* | 1000 | Penalises re-forming an exact team, doubling with each repeat. The default effectively forbids it (demo roster, 15 rounds, 20 runs: no team ever re-formed, mean gap 1.62 vs 1.36 without it) |

### Simulation

```bash
pnpm simulate                                  # demo roster, 3v3, 1 pitch, 15 rounds, 20 runs
pnpm simulate --players 20 --fields 3 --team-size 3 --rounds 15 --seed 7 --runs 50
```

Prints one tournament round by round, its final standings with ratings, then aggregate stats over all runs: spread of matches played, back-to-back rests, mean and worst strength gap, and most repeated teammate pair. Results are drawn from each player's *true* level, so you can watch the ratings converge.

## Project layout

```
src/lib/engine/     pure tournament logic (ratings, stats, selection, composition, standings, simulator)
src/lib/db/         Drizzle schema, client, snapshot loader
src/lib/auth/       PIN hashing and signed session cookies
src/app/actions/    server actions (each one checks the admin cookie)
src/app/t/[id]/     admin screens: round, players, standings, history, settings, CSV export
src/app/p/[slug]/   public read-only views: live + standings, /matchs, /joueur/[id] (+ /api/public/[slug] for polling)
scripts/            simulate.ts, seed.ts
drizzle/            versioned SQL migrations
```

Database integrity is enforced with constraints: a player appears at most once per round (PK `round_id, player_id`), there is at most one open round per tournament (partial unique index), names are unique per tournament regardless of case, levels and scores are checked, and composite foreign keys keep every row inside the same tournament.
