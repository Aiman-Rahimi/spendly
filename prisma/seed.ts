/**
 * Local development seed: one account with six months of sample data.
 * Log in with demo@spendly.app / demo1234. Visitors to a deployed site use the
 * "Try the demo" button instead, which makes a private sandbox each time.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedDemo } from "../lib/demo";
import { BUILTIN_RATES } from "../lib/fx";
import { today } from "../lib/dates";

const db = new PrismaClient();

async function main() {
  const email = "demo@spendly.app";
  await db.user.deleteMany({ where: { email } });
  const user = await db.user.create({
    data: { email, name: "Nadia Rahman", passwordHash: await bcrypt.hash("demo1234", 10), currency: "MYR" },
  });
  const n = await seedDemo(db, user.id, today(new Date(), -480), BUILTIN_RATES);
  console.log(`Seeded ${email} with ${n} transactions.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
