# ◆ Spendly

A personal finance app for people who spend in more than one currency. Type a payment the way you would say it, such as `nasi lemak 8.50 semalam` or `¥1280 ramen in Shibuya`, and Spendly works out the amount, currency, category and date. It then tells you how much you can safely spend today.

English and Bahasa Melayu · light and dark themes · 14 currencies · works on phones.

## What it does

- **Quick add in plain words.** It understands English and Malay, more than 480 shop and brand words, dates like "last friday", "kelmarin" or "2 dec", and repeating payments ("netflix 54.90 monthly"). When you correct a category, it learns that word for next time.
- **Safe to spend.** This is expected income minus what you have spent, the bills still to come and your savings plan, spread over the days left in the month.
- **Cashflow forecast.** A month-end projection based on your recent daily spending and your scheduled bills, shown against last month.
- **Budgets with pace.** Each budget shows whether you are on track, getting close or likely to go over, and on which day.
- **Bills and subscriptions.** A calendar of monthly bills, which post themselves on their due date. Spendly also spots payments that repeat at the same price and offers to track them as bills.
- **Goals.** Savings jars with deposits, undo and a finish-date estimate.
- **Insights and "Ask Spendly".** Plain-language notes on spending spikes, large payments, weekend habits and upcoming bills. You can also ask questions like "can I afford 300 on shoes?" or "berapa belanja makan bulan lepas?".
- **Import in bulk.** Snap a receipt and Spendly reads every item, then saves it as one payment per category (groceries and medicine from the same shop become two). You can also paste payment messages from your bank or e-wallet, or load a CSV statement. You check every row before it is saved, and importing the same statement twice adds nothing.
- **Multi-currency.** Every transaction keeps the amount you paid and its value in your home currency at that day's ECB rate. Changing your home currency re-expresses your whole history.
- **Command palette** (Ctrl K), keyboard shortcuts, undo on delete and CSV export.
- **Demo sandbox.** "Try the demo" creates a private, throwaway account with a year of realistic data. It is deleted after 24 hours.

### About the assistant

Receipts are read **on your device** with [Tesseract.js](https://tesseract.projectnaptha.com/). The OCR engine and its English model are served from this app, and the photo is never uploaded.

"Ask Spendly" and the insights are **rule-based**. They use intent matching and statistics computed from your own data. No AI service is called and no data leaves the app. Exchange rates come from the free [Frankfurter](https://frankfurter.dev) API (ECB reference rates). If that API cannot be reached, Spendly uses built-in rates.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, Server Actions), React 19, TypeScript |
| Data | PostgreSQL with Prisma |
| Auth | NextAuth (email and password, bcrypt, JWT sessions), with sign-in rate limiting |
| Charts | Recharts plus hand-built SVG (heatmap, rings, jars) |
| Validation | Zod on every server action |
| Tests | Vitest: unit tests, plus integration tests against a real database |

Every server action reads the user from the session and checks that the rows it touches belong to that user. The integration tests confirm that one account cannot read or change another account's data.

## Run it locally

You need Node 22 and a PostgreSQL database.

```bash
cp .env.example .env            # then set DATABASE_URL and NEXTAUTH_SECRET
npm install
npm run db:deploy               # create the tables
npm run db:seed                 # optional: demo@spendly.app / demo1234
npm run dev                     # http://localhost:3200
```

Tests need a separate database whose name contains `test`:

```bash
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/spendly_test npm test
```

## Project layout

```
app/(public)     landing, sign in, register
app/(app)        dashboard, transactions, budgets, bills, goals, insights, assistant, settings
app/actions.ts   all server actions
lib/parse.ts     the quick-add parser
lib/finance.ts   period totals, forecast, budget pace, goal estimates
lib/insights.ts  insight rules and subscription detection
lib/ask.ts       the question answerer
lib/importing    receipt, message and CSV statement readers
lib/i18n         English and Malay text
prisma/          schema, migrations, demo seed
tests/           unit and integration tests
```
