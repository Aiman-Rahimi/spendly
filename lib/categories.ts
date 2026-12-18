/** Built-in categories every new account starts with. Names are translated by key. */
export const DEFAULT_CATEGORIES = [
  { key: "food", kind: "EXPENSE", icon: "utensils", color: "#f47230" },
  { key: "groceries", kind: "EXPENSE", icon: "basket", color: "#008a17" },
  { key: "transport", kind: "EXPENSE", icon: "car", color: "#257de0" },
  { key: "housing", kind: "EXPENSE", icon: "home", color: "#6a4ce2" },
  { key: "bills", kind: "EXPENSE", icon: "zap", color: "#f2a600" },
  { key: "subscriptions", kind: "EXPENSE", icon: "repeat", color: "#ee7fac" },
  { key: "shopping", kind: "EXPENSE", icon: "bag", color: "#ec4647" },
  { key: "entertainment", kind: "EXPENSE", icon: "film", color: "#00b894" },
  { key: "health", kind: "EXPENSE", icon: "heart", color: "#b5426e" },
  { key: "education", kind: "EXPENSE", icon: "cap", color: "#0c8599" },
  { key: "travel", kind: "EXPENSE", icon: "plane", color: "#1098ad" },
  { key: "family", kind: "EXPENSE", icon: "users", color: "#ae3ec9" },
  { key: "giving", kind: "EXPENSE", icon: "gift", color: "#37b24d" },
  { key: "other", kind: "EXPENSE", icon: "dot", color: "#868e96" },
  { key: "salary", kind: "INCOME", icon: "briefcase", color: "#2f9e44" },
  { key: "freelance", kind: "INCOME", icon: "laptop", color: "#1971c2" },
  { key: "gifts", kind: "INCOME", icon: "gift", color: "#d6336c" },
  { key: "refunds", kind: "INCOME", icon: "undo", color: "#f08c00" },
  { key: "investments", kind: "INCOME", icon: "trend", color: "#0ca678" },
  { key: "other_income", kind: "INCOME", icon: "dot", color: "#868e96" },
] as const;

export type CategoryKey = (typeof DEFAULT_CATEGORIES)[number]["key"];
export type KindName = "EXPENSE" | "INCOME";

/** Categories where cutting back is a real choice. Rent and bills are not on this list. */
export const FLEXIBLE: CategoryKey[] = ["food", "shopping", "entertainment", "subscriptions", "travel", "transport"];

/**
 * Words that point to a category, in English and Malay, plus common shops and apps.
 * A weight of 3 is a brand that only means one thing (Netflix). 1 is a loose hint (bought).
 */
export const KEYWORDS: Record<CategoryKey, Record<string, number>> = {
  food: {
    lunch: 2, dinner: 2, breakfast: 2, brunch: 2, supper: 2, coffee: 2, kopi: 2, latte: 2, tea: 1, teh: 1, cafe: 2, restaurant: 2,
    makan: 2, "nasi lemak": 3, nasi: 2, mee: 2, roti: 2, "roti canai": 3, mamak: 3, satay: 2, sushi: 2, ramen: 3, pizza: 2, burger: 2,
    kfc: 3, mcd: 3, mcdonalds: 3, "mcdonald's": 3, starbucks: 3, "zus": 3, "tealive": 3, "chagee": 3, subway: 2, dominos: 3, "domino's": 3,
    foodpanda: 3, "grabfood": 3, "shopeefood": 3, deliveroo: 3, ubereats: 3, "uber eats": 3, doordash: 3, bubble: 1, boba: 2, snack: 2, kuih: 2,
    "char kuey teow": 3, laksa: 3, durian: 2, dim: 1, "dim sum": 3, bakery: 2, kebab: 2, noodles: 2, food: 2, makanan: 2, minum: 1, drinks: 1,
  },
  groceries: {
    groceries: 3, grocery: 3, barang: 1, "barang dapur": 3, dapur: 1, tesco: 3, lotus: 2, "lotus's": 3, aeon: 2, mydin: 3, giant: 2, "jaya grocer": 3,
    "village grocer": 3, "99 speedmart": 3, speedmart: 3, "7-eleven": 2, "7eleven": 2, "family mart": 2, familymart: 2, supermarket: 3, market: 1, pasar: 2,
    "pasar malam": 2, "fairprice": 3, "ntuc": 3, "cold storage": 3, aldi: 3, lidl: 3, sainsbury: 3, "sainsbury's": 3, waitrose: 3, "whole foods": 3,
    walmart: 2, costco: 3, kroger: 3, woolworths: 2, coles: 3, "trader joe's": 3, rewe: 3, edeka: 3, carrefour: 3, ikan: 1, ayam: 1, sayur: 2, beras: 2, milk: 1, susu: 1, eggs: 1, telur: 1,
  },
  transport: {
    grab: 3, uber: 3, lyft: 3, bolt: 2, gojek: 3, taxi: 3, teksi: 3, "e-hailing": 3, petrol: 3, minyak: 2, fuel: 3, gas: 1, shell: 3, petronas: 3, caltex: 3, bhp: 2, petron: 3,
    toll: 3, tol: 3, "touch n go": 3, tng: 2, parking: 3, "letak kereta": 3, mrt: 3, lrt: 3, ktm: 3, monorail: 3, bus: 2, bas: 2, train: 2, keretapi: 2, rapidkl: 3,
    "rapid kl": 3, oyster: 2, metro: 2, subway: 1, transport: 2, service: 1, servis: 1, tyre: 2, tayar: 2, carwash: 3, "car wash": 3,
  },
  housing: {
    rent: 3, sewa: 3, rental: 2, mortgage: 3, "home loan": 3, "pinjaman rumah": 3, "loan rumah": 3, maintenance: 2, "service charge": 3, condo: 1, apartment: 1, airbnb: 1, landlord: 3, "tuan rumah": 3,
  },
  bills: {
    electric: 3, electricity: 3, elektrik: 3, tnb: 3, "tenaga nasional": 3, water: 2, air: 1, "syabas": 3, "air selangor": 3, internet: 3, wifi: 3, unifi: 3, "time fibre": 3, maxis: 3,
    celcom: 3, digi: 3, "celcomdigi": 3, umobile: 3, "u mobile": 3, yes: 1, phone: 2, "phone bill": 3, telefon: 2, "bil": 2, bill: 2, astro: 3, insurance: 2, insurans: 2, takaful: 3,
    "singtel": 3, "starhub": 3, "vodafone": 3, "verizon": 3, "at&t": 3, "t-mobile": 3, gas: 1, utilities: 3, utiliti: 3, iwk: 3, cukai: 2, "cukai pintu": 3, "council tax": 3,
  },
  subscriptions: {
    netflix: 3, spotify: 3, youtube: 2, "youtube premium": 3, disney: 2, "disney+": 3, hbo: 3, "apple music": 3, icloud: 3, "google one": 3, "chatgpt": 3, "claude": 3,
    "prime video": 3, "amazon prime": 3, viu: 3, "iqiyi": 3, canva: 3, adobe: 3, notion: 3, figma: 3, github: 2, "xbox game pass": 3, "playstation plus": 3, "ps plus": 3,
    subscription: 3, langganan: 3, membership: 2, gym: 2, "anytime fitness": 3, "fitness first": 3, "celebrity fitness": 3, patreon: 3, duolingo: 3, "microsoft 365": 3, "office 365": 3,
  },
  shopping: {
    shopee: 3, lazada: 3, amazon: 2, "zalora": 3, taobao: 3, temu: 3, shein: 3, uniqlo: 3, "h&m": 3, zara: 3, ikea: 2, "mr diy": 3, mrdiy: 3, daiso: 3, "watsons": 2, guardian: 2,
    clothes: 3, baju: 3, kasut: 3, shoes: 3, seluar: 2, tudung: 3, handbag: 3, beg: 2, gadget: 2, phone: 1, laptop: 1, headphones: 2, "apple store": 3, shopping: 3, belanja: 1, bought: 1, beli: 1, mall: 2,
  },
  entertainment: {
    movie: 3, movies: 3, wayang: 3, cinema: 3, gsc: 3, tgv: 3, "mbo": 3, concert: 3, konsert: 3, karaoke: 3, bowling: 3, game: 2, games: 2, steam: 3, "nintendo": 3, playstation: 2,
    tickets: 2, tiket: 2, ticket: 2, museum: 2, "theme park": 3, sunway: 1, "genting": 2, "escape room": 3, bar: 2, club: 1, party: 2, outing: 2, hobby: 2,
  },
  health: {
    clinic: 3, klinik: 3, doctor: 3, doktor: 3, hospital: 3, dentist: 3, "doktor gigi": 3, pharmacy: 3, farmasi: 3, ubat: 3, medicine: 3, vitamin: 2, vitamins: 2, panadol: 3,
    "caring pharmacy": 3, "big pharmacy": 3, physio: 3, optometrist: 3, spectacles: 2, "cermin mata": 3, checkup: 3, "medical": 3, gp: 2,
  },
  education: {
    tuition: 3, yuran: 3, "school fees": 3, "yuran sekolah": 3, course: 3, kursus: 3, udemy: 3, coursera: 3, book: 2, books: 2, buku: 2, "popular bookstore": 3, mph: 3, kinokuniya: 3,
    exam: 2, peperiksaan: 2, ptptn: 3, university: 2, universiti: 2, college: 2, kolej: 2, stationery: 3, "alat tulis": 3, workshop: 2, seminar: 2, certification: 2,
  },
  travel: {
    flight: 3, flights: 3, "air asia": 3, airasia: 3, "malaysia airlines": 3, mas: 1, "batik air": 3, scoot: 3, "singapore airlines": 3, emirates: 3, hotel: 3, hostel: 3, agoda: 3,
    "booking.com": 3, airbnb: 2, trip: 2, travel: 3, holiday: 3, cuti: 2, "percutian": 3, visa: 2, passport: 3, pasport: 3, luggage: 2, souvenir: 2, "travel insurance": 3, jr: 1, "jr pass": 3, shinkansen: 3,
  },
  family: {
    parents: 3, "mak ayah": 3, mak: 2, ayah: 2, mum: 2, mom: 2, dad: 2, "duit raya": 2, kids: 2, anak: 2, "anak-anak": 3, babysitter: 3, nursery: 3, taska: 3, tadika: 3, diapers: 3, lampin: 3, "susu anak": 3, family: 2, keluarga: 2,
  },
  giving: {
    zakat: 3, sedekah: 3, infaq: 3, wakaf: 3, donation: 3, derma: 3, charity: 3, amal: 2, "tabung masjid": 3, masjid: 2, mosque: 2, church: 2, temple: 2, kenduri: 2, gift: 2, hadiah: 2, present: 2, angpau: 2, "ang pau": 2,
  },
  other: {},
  salary: { salary: 3, gaji: 3, payroll: 3, paycheck: 3, payslip: 3, wages: 3, upah: 2, bonus: 3, "elaun": 3, allowance: 3, stipend: 3, "ot": 1, overtime: 3 },
  freelance: { freelance: 3, "side job": 3, kerja: 1, project: 2, projek: 2, client: 3, klien: 3, invoice: 3, gig: 3, commission: 3, komisen: 3, design: 1, consulting: 3, upwork: 3, fiverr: 3 },
  gifts: { "duit raya": 3, angpau: 3, "ang pau": 3, birthday: 2, "hari jadi": 2, gift: 2, hadiah: 2, present: 2 },
  refunds: { refund: 3, "bayar balik": 3, cashback: 3, rebate: 3, reimbursement: 3, claim: 2, tuntutan: 2, returned: 2 },
  investments: { dividend: 3, dividen: 3, interest: 2, faedah: 2, "asb": 3, "asnb": 3, "tabung haji": 3, kwsp: 2, epf: 2, stocks: 2, saham: 2, crypto: 2, profit: 2, untung: 2, "fd": 2 },
  other_income: { income: 1, pendapatan: 1, received: 1, terima: 1, sold: 2, jual: 2 },
};

/** Words that mean money coming in. */
export const INCOME_WORDS = [
  "salary", "gaji", "payroll", "bonus", "freelance", "refund", "cashback", "rebate", "dividend", "dividen", "interest", "faedah",
  "received", "receive", "got paid", "dapat", "terima", "income", "pendapatan", "allowance", "elaun", "sold", "jual", "client paid",
  "reimbursement", "duit raya", "commission", "komisen", "stipend", "masuk",
];

export function defaultKind(key: string): KindName {
  return DEFAULT_CATEGORIES.find((c) => c.key === key)?.kind ?? "EXPENSE";
}
