import { prisma } from "./prisma";

/** Records one attempt and says whether `key` has gone past `max` attempts in the last `seconds`. */
export async function limited(key: string, max: number, seconds: number) {
  const since = new Date(Date.now() - seconds * 1000);
  const count = await prisma.rateHit.count({ where: { key, createdAt: { gte: since } } });
  if (count >= max) return true;
  await prisma.rateHit.create({ data: { key } });
  // Keep the table small.
  if (Math.random() < 0.02) await prisma.rateHit.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
  return false;
}
