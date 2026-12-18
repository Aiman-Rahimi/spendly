import { isCurrency } from "@/lib/money";
import { categorise, draftId, fingerprint, readAmount, readDate, tidyName, ymd, type Draft, type ImportCtx } from "./common";

const SYMBOLS: [RegExp, string][] = [
  [/\b(?:RM|MYR)\s?/i, "MYR"],
  [/\bS\$\s?|\bSGD\s?/i, "SGD"],
  [/\bUS\$\s?|\bUSD\s?/i, "USD"],
  [/€\s?|\bEUR\s?/i, "EUR"],
  [/£\s?|\bGBP\s?/i, "GBP"],
  [/¥\s?|\bJPY\s?/i, "JPY"],
  [/\bIDR\s?|\bRp\s?/, "IDR"],
  [/฿\s?|\bTHB\s?/i, "THB"],
];
const NUM = String.raw`(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;

// Words that say money left the account, and words that say it came in.
const OUT = /\b(paid|pay(ment)?|spent|purchase[ds]?|debited|charged|deducted|withdrawn|withdrawal|transferred\s+to|transfer\s+to|sent|dibayar|bayaran|pembayaran|belian|didebitkan|ditolak|dipindahkan\s+ke|pindahan\s+ke)\b/i;
const IN = /\b(received|credited|deposited|refund(ed)?|cashback|reversal|diterima|dikreditkan|terima|masuk|bayaran\s+balik|pulangan)\b/i;
// Wallet and bank names say how, not where: never use them for the category.
const CHANNEL = /\b(touch\s*'?n\s*go|tng|e-?wallet|grabpay|boost|shopeepay|bigpay|maybank2u|maybank|m2u|cimb|cimb\s*clicks|public\s*bank|pbe|rhb|hong\s*leong|hlb|ambank|bank\s*islam|bsn|affin|alliance|uob|ocbc|hsbc|standard\s*chartered|gxbank|aeon\s*bank|ryt|duitnow|fpx|jompay|ibg|instant\s*transfer|card|kad|debit|credit|visa|mastercard|account|akaun|acc|a\/c|ending|berakhir|\d{4})\b/gi;

function findMoney(text: string) {
  for (const [re, code] of SYMBOLS) {
    const m = new RegExp(re.source + NUM, re.flags.replace("g", "")).exec(text);
    if (m) return { amount: readAmount(m[1]), currency: code, index: m.index };
  }
  const m = /\b(\d{1,3}(?:,\d{3})*\.\d{2})\b/.exec(text);
  return m ? { amount: readAmount(m[1]), currency: null, index: m.index } : null;
}

const STOP = String.raw`(?=\s+(?:on|pada|at|di|using|via|with|dengan|from|dari|for|untuk|ref|reference|rujukan|txn|trx|bal|baki|balance|is|has|was|telah)\b|\s*[.,;:!|(]|\s+\d{1,2}[\-/.]\d|\s*$)`;
const NAME = String.raw`([A-Za-z0-9][A-Za-z0-9&'.\-/ ]{1,48}?)`;

function findPayee(text: string, incoming: boolean) {
  const words = incoming ? ["from", "dari", "daripada", "by", "oleh"] : ["to", "at", "kepada", "ke", "di", "merchant", "payee", "for"];
  for (const w of words) {
    const m = new RegExp(String.raw`\b${w}\b[:\s]+${NAME}${STOP}`, "i").exec(text);
    if (!m) continue;
    let name = m[1].replace(CHANNEL, " ").replace(/\s+/g, " ").trim();
    // "AHMAD BIN ALI berjaya": a name in capitals ends where ordinary words begin.
    const caps = /^([A-Z0-9][A-Z0-9&'.\-/ ]*[A-Z0-9])(?=\s+[a-z])/.exec(name);
    if (caps && /[A-Z]{2}/.test(caps[1])) name = caps[1];
    if (name.replace(/[^A-Za-z]/g, "").length >= 2 && !/^(your|you|anda|the|a|an)$/i.test(name)) return tidyName(name);
  }
  return "";
}

/** Splits pasted text into separate messages: blank lines, or one per line when each line has an amount. */
export function splitMessages(text: string) {
  const blocks = text
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length > 1) return blocks;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 1 && lines.filter((l) => findMoney(l)).length >= Math.ceil(lines.length * 0.6)) return lines.filter((l) => findMoney(l));
  return blocks;
}

/**
 * Reads payment notifications copied from a bank or e-wallet app:
 * "You have paid RM12.90 to ZUS COFFEE on 17/12/2026", "RM6,800.00 has been
 * credited to your account from SYARIKAT ABC". Each becomes a draft row.
 */
export function parseNotifications(text: string, ctx: ImportCtx): Draft[] {
  const out: Draft[] = [];
  for (const msg of splitMessages(text)) {
    const money = findMoney(msg);
    if (!money || !money.amount) continue;
    const outHit = OUT.exec(msg);
    const inHit = IN.exec(msg);
    // When both appear ("refund of a payment"), the first one decides.
    const incoming = Boolean(inHit && (!outHit || inHit.index < outHit.index));
    const payee = findPayee(msg, incoming);
    const kind = incoming ? "INCOME" : "EXPENSE";
    const currency = money.currency && isCurrency(money.currency) ? money.currency : ctx.currency;
    const date = readDate(msg, ctx.today) ?? ctx.today;
    const note = payee || msg.replace(/\s+/g, " ").slice(0, 60);
    out.push({
      id: draftId(),
      include: true,
      kind,
      amount: Math.abs(money.amount),
      currency,
      // Spending is filed by who was paid; money in by what the message says ("salary", "refund").
      categoryId: categorise(incoming ? `${payee} ${msg.replace(CHANNEL, " ")}` : payee, kind, ctx, incoming && /refund|bayaran balik|pulangan|reversal/i.test(msg) ? "refunds" : undefined),
      note,
      date: ymd(date),
      key: `nt:${fingerprint(msg.replace(/\s+/g, " ").toLowerCase())}`,
      source: msg,
    });
  }
  return out;
}
