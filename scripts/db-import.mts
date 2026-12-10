// Copies entries and settings from the local JSON file (data/db.json) into the Neon database.
// Existing rows with the same id are updated; nothing is deleted.
//   npm run db:import
import { promises as fs } from "fs";
import { getDb } from "../lib/db.ts";
import { cleanSettings, cleanTx, type Tx } from "../lib/types.ts";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("No DATABASE_URL found. Run `neon env pull` or add one to .env.local.");
  process.exit(1);
}
const file = process.argv[2] || "data/db.json";
const j = JSON.parse(await fs.readFile(file, "utf8"));
const tx = (Array.isArray(j.tx) ? j.tx : []).map(cleanTx).filter(Boolean) as Tx[];
const s = cleanSettings(j.settings);

const { sequelize, Transaction, Setting } = getDb(url);
try {
  await sequelize.transaction(async (transaction) => {
    for (const t of tx)
      await Transaction.upsert({ id: t.id, type: t.t, amount: t.amt, category: t.cat, note: t.note, date: t.d, enteredAt: t.at }, { transaction });
    await Setting.upsert({ id: 1, currency: s.cur, monthlyLimit: s.budget, openingBalance: s.open, openingDate: s.openDate || null }, { transaction });
  });
  console.log(`Imported ${tx.length} entries and settings (${s.cur}, limit ${s.budget}, starting balance ${s.open}${s.openDate ? " as of " + s.openDate : ""}) from ${file}.`);
} finally {
  await sequelize.close();
}
