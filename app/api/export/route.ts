import { prisma } from "@/lib/prisma";
import { getUser } from "@/lib/server";
import { ymd } from "@/lib/dates";

const cell = (v: string | number) => {
  const s = String(v);
  // Quote everything and neutralise spreadsheet formulas.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET() {
  const u = await getUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  const rows = await prisma.transaction.findMany({ where: { userId: u.id }, include: { category: true }, orderBy: { date: "desc" } });
  const head = ["date", "type", "note", "category", "amount", "currency", `amount_${u.currency.toLowerCase()}`];
  const lines = rows.map((t) =>
    [ymd(t.date), t.kind.toLowerCase(), t.note, t.category.name, t.amount.toString(), t.currency, t.amountBase.toString()].map(cell).join(","),
  );
  return new Response([head.join(","), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="spendly-${ymd(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
