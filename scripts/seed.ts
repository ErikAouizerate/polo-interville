/** pnpm db:seed — creates the « Dimanche Intervilles » demo tournament. */
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { hashSecret } from "../src/lib/auth/pin";
import { getDb } from "../src/lib/db";
import { players, tournaments } from "../src/lib/db/schema";
import { DEMO_PLAYERS } from "../src/lib/engine/demo";
import { settingsSchema } from "../src/lib/engine/settings";

const NAME = "Dimanche Intervilles";

async function main() {
  const db = getDb();
  const existing = await db.select({ id: tournaments.id }).from(tournaments).where(eq(tournaments.name, NAME));
  if (existing.length) {
    console.log(`« ${NAME} » existe déjà (${existing[0]!.id}), rien à faire.`);
    return;
  }
  const pin = process.env.SEED_PIN || "1234";
  const [t] = await db
    .insert(tournaments)
    .values({
      name: NAME,
      date: new Date().toISOString().slice(0, 10),
      publicSlug: randomBytes(6).toString("base64url"),
      settings: settingsSchema.parse({ teamSize: 3, fields: 1 }),
      pinHash: await hashSecret(pin),
    })
    .returning();
  await db.insert(players).values(DEMO_PLAYERS.map((p) => ({ tournamentId: t!.id, name: p.name, level: p.level })));
  console.log(`Tournoi « ${NAME} » créé : /t/${t!.id} (PIN ${pin}), vue publique /p/${t!.publicSlug}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
