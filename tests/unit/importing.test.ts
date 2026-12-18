import { describe, expect, it } from "vitest";
import { fromYmd } from "@/lib/dates";
import { readAmount, readDate, tidyName, type ImportCtx } from "@/lib/importing/common";
import { parseReceipt, receiptToDrafts } from "@/lib/importing/receipt";
import { parseNotifications } from "@/lib/importing/notify";
import { csvToDrafts, guessMapping, parseCsv } from "@/lib/importing/csv";
import { cats } from "../ledger";

const ctx: ImportCtx = { today: fromYmd("2026-12-18"), currency: "MYR", categories: cats, rules: [] };
const ymd = (d: Date | null) => d && d.toISOString().slice(0, 10);

describe("reading figures and dates", () => {
  it("reads amounts the way banks print them", () => {
    expect(readAmount("1,234.50")).toBe(1234.5);
    expect(readAmount("RM 12.90")).toBe(12.9);
    expect(readAmount("(45.00)")).toBe(-45);
    expect(readAmount("-12.00")).toBe(-12);
    expect(readAmount("12.00-")).toBe(-12);
    expect(readAmount("88.00 DR")).toBe(-88);
    expect(readAmount("88.00 CR")).toBe(88);
    expect(readAmount("1.234,50")).toBe(1234.5);
    expect(readAmount("abc")).toBeNull();
  });

  it("reads day-first and written dates", () => {
    expect(ymd(readDate("18/12/2026"))).toBe("2026-12-18");
    expect(ymd(readDate("18-12-26 14:02"))).toBe("2026-12-18");
    expect(ymd(readDate("2026-12-03"))).toBe("2026-12-03");
    expect(ymd(readDate("Date: 5 Dis 2026"))).toBe("2026-12-05");
    expect(ymd(readDate("17 December 2026"))).toBe("2026-12-17");
    expect(ymd(readDate("Dec 17, 2026"))).toBe("2026-12-17");
    expect(readDate("12 items")).toBeNull();
    expect(readDate("31/02/2026")).toBeNull();
  });

  it("tidies shouting names but keeps short codes", () => {
    expect(tidyName("ZUS COFFEE - KLCC")).toBe("Zus Coffee - KLCC");
    expect(tidyName("Already Fine")).toBe("Already Fine");
  });
});

const LOTUS_STYLE = `
KEDAI RUNCIT MESRA SDN BHD (123456-X)
No. 12, Jalan Mawar 3, Taman Melati
Tel: 03-1234 5678
TAX INVOICE
Date: 17/12/2026  Time: 18:42
GARDENIA ORIGINAL 400G     4.20
SUSU SEGAR 1L              7.90
TELUR GRED A 30BJ         15.60
BERAS 5KG                 23.50
2 X 3.50 MILO KOTAK        7.00
PANADOL ACTIFAST          12.90
DISKAUN                    1.00-
SUBTOTAL                  70.10
SST 0%                     0.00
ROUNDING                  -0.00
TOTAL                     70.10
CASH                     100.00
CHANGE                    29.90
TERIMA KASIH`;

describe("receipts", () => {
  it("finds the shop, date, items and total", () => {
    const r = parseReceipt(LOTUS_STYLE, ctx);
    expect(r.merchant).toBe("Kedai Runcit Mesra");
    expect(ymd(r.date)).toBe("2026-12-17");
    expect(r.total).toBe(70.1);
    expect(r.items.map((i) => [i.name, i.amount])).toEqual([
      ["Gardenia Original 400G", 4.2],
      ["Susu Segar 1L", 7.9],
      ["Telur Gred A 30BJ", 15.6],
      ["Beras 5KG", 23.5],
      ["Milo Kotak", 7],
      ["Panadol Actifast", 11.9],
    ]);
    expect(r.extra).toBe(0);
    expect(r.doubtful).toBe(false);
  });

  it("splits by category and keeps the total", () => {
    const r = parseReceipt(LOTUS_STYLE, ctx);
    r.items.find((i) => i.name.startsWith("Panadol"))!.categoryId = "c-health";
    const drafts = receiptToDrafts(r, ctx);
    expect(drafts.map((d) => [d.categoryId, d.amount])).toEqual([
      ["c-groceries", 58.2],
      ["c-health", 11.9],
    ]);
    expect(drafts[0].note).toBe("Kedai Runcit Mesra · Gardenia Original 400G, Susu Segar 1L, Telur Gred A 30BJ +2");
    expect(drafts.every((d) => d.date === "2026-12-17" && d.key)).toBe(true);
  });

  it("shares tax and service charge across the groups", () => {
    const r = parseReceipt(`NASI KANDAR PELITA\n18/12/2026\nNASI BRIYANI AYAM 14.00\nTEH TARIK 3.50\nSERVICE CHARGE 10% 1.75\nTOTAL 19.25`, ctx);
    expect(r.items).toHaveLength(2);
    expect(r.extra).toBe(1.75);
    const d = receiptToDrafts(r, ctx);
    expect(d).toHaveLength(1);
    expect(d[0].amount).toBe(19.25);
    expect(d[0].categoryId).toBe("c-food");
  });

  it("flags a receipt where items and total disagree", () => {
    const r = parseReceipt(`SHOP\nITEM ONE 5.00\nTOTAL 50.00`, ctx);
    expect(r.doubtful).toBe(true);
  });
});

describe("pasted notifications", () => {
  it("reads payments, transfers and money in", () => {
    const text = `You have paid RM12.90 to ZUS COFFEE KLCC on 17/12/2026.

RM6,800.00 has been credited to your account from SYARIKAT MAJU SDN BHD (salary) on 25/11/2026.

Your card ending 1234 was charged RM45.00 at SHELL JALAN AMPANG on 16 Dec 2026.

Pindahan RM50.00 kepada AHMAD BIN ALI berjaya.`;
    const d = parseNotifications(text, ctx);
    expect(d.map((x) => [x.kind, x.amount, x.note, x.categoryId, x.date])).toEqual([
      ["EXPENSE", 12.9, "Zus Coffee KLCC", "c-food", "2026-12-17"],
      ["INCOME", 6800, "Syarikat Maju Sdn Bhd", "c-salary", "2026-11-25"],
      ["EXPENSE", 45, "Shell Jalan Ampang", "c-transport", "2026-12-16"],
      ["EXPENSE", 50, "Ahmad Bin Ali", "c-other", "2026-12-18"],
    ]);
  });

  it("does not file a wallet payment under transport because of the wallet's name", () => {
    const [d] = parseNotifications("Touch 'n Go eWallet: You paid RM8.50 to NASI LEMAK ANTARABANGSA.", ctx);
    expect(d.categoryId).toBe("c-food");
    expect(d.note).toBe("Nasi Lemak Antarabangsa");
  });

  it("gives the same key to the same message", () => {
    const a = parseNotifications("Paid RM5.00 to KOPITIAM on 1/12/2026", ctx)[0].key;
    const b = parseNotifications("Paid  RM5.00 to KOPITIAM on 1/12/2026 ", ctx)[0].key;
    expect(a).toBe(b);
  });
});

describe("bank statements", () => {
  it("finds the header below account details and reads debit and credit columns", () => {
    const csv = `Account Statement
Account No,1234567890
Date,Description,Debit,Credit,Balance
01/12/2026,OPENING BALANCE,,,5000.00
02/12/2026,"GRAB* A-5XYZ, KUALA LUMPUR",23.00,,4977.00
03/12/2026,SALARY DEC SYARIKAT MAJU,,6800.00,11777.00
03/12/2026,ZUS COFFEE,5.00,,11772.00
03/12/2026,ZUS COFFEE,5.00,,11767.00`;
    const rows = parseCsv(csv);
    const map = guessMapping(rows);
    expect(map.header).toBe(2);
    const d = csvToDrafts(rows, map, ctx);
    expect(d.map((x) => [x.date, x.kind, x.amount, x.categoryId])).toEqual([
      ["2026-12-02", "EXPENSE", 23, "c-transport"],
      ["2026-12-03", "INCOME", 6800, "c-salary"],
      ["2026-12-03", "EXPENSE", 5, "c-food"],
      ["2026-12-03", "EXPENSE", 5, "c-food"],
    ]);
    expect(d[0].note).toBe("Grab* A-5XYZ, Kuala Lumpur");
    expect(new Set(d.map((x) => x.key)).size).toBe(4);
    // The same file gives the same keys, so a second import adds nothing.
    expect(csvToDrafts(parseCsv(csv), map, ctx).map((x) => x.key)).toEqual(d.map((x) => x.key));
  });

  it("reads one signed amount column and semicolons", () => {
    const rows = parseCsv(`Tarikh;Keterangan;Amaun\n05/12/2026;TNB ELECTRIC;-129.00\n06/12/2026;REFUND SHOPEE;30.00`);
    const d = csvToDrafts(rows, guessMapping(rows), ctx);
    expect(d.map((x) => [x.kind, x.amount, x.categoryId])).toEqual([
      ["EXPENSE", 129, "c-bills"],
      ["INCOME", 30, "c-refunds"],
    ]);
  });

  it("reads Spendly's own export back in", () => {
    const rows = parseCsv(`date,type,note,category,amount,currency,amount_myr\r\n2026-12-01,expense,Ramen,food,1280,JPY,37.12\r\n2026-12-25,income,Salary,salary,6800,MYR,6800`);
    const d = csvToDrafts(rows, guessMapping(rows), ctx);
    expect(d.map((x) => [x.kind, x.amount, x.currency, x.categoryId])).toEqual([
      ["EXPENSE", 1280, "JPY", "c-food"],
      ["INCOME", 6800, "MYR", "c-salary"],
    ]);
  });
});
