// Storage for the API routes. With DATABASE_URL set, data lives in Postgres (see lib/db.ts);
// without it, in a JSON file (data/db.json, or $DATA_DIR/db.json) — handy for local use.
import { promises as fs } from "fs";
import path from "path";
import { getDb } from "./db";
import { DEFAULTS, cleanSettings, cleanTx, type Db, type Settings, type Tx } from "./types";

export type { Db, Settings, Tx } from "./types";
export { DEFAULTS, cleanSettings, cleanTx } from "./types";

const URL = process.env.DATABASE_URL;

/* ---------- Postgres ---------- */

// App traffic uses the pooled DATABASE_URL. Tables are created by `npm run db:sync`
// (over the direct DATABASE_URL_UNPOOLED), not at runtime.
async function models() {
  return getDb(URL!);
}

const fromRow = (r: any) =>
  cleanTx({ id: r.id, t: r.type, amt: r.amount, cat: r.category, note: r.note, d: r.date, at: r.enteredAt });
const toRow = (t: Tx) => ({ id: t.id, type: t.t, amount: t.amt, category: t.cat, note: t.note, date: t.d, enteredAt: t.at });

const sql = {
  async read(): Promise<Db> {
    const { Transaction, Setting } = await models();
    const [rows, s] = await Promise.all([
      Transaction.findAll({ raw: true, order: [["date", "ASC"], ["enteredAt", "ASC"]] }),
      Setting.findByPk(1, { raw: true }) as Promise<any>,
    ]);
    return {
      tx: rows.map(fromRow).filter(Boolean) as Tx[],
      settings: s ? cleanSettings({ cur: s.currency, budget: s.monthlyLimit, open: s.openingBalance, openDate: s.openingDate }) : { ...DEFAULTS },
    };
  },
  async putTx(t: Tx) { const { Transaction } = await models(); await Transaction.upsert(toRow(t)); },
  async deleteTx(id: string) { const { Transaction } = await models(); await Transaction.destroy({ where: { id } }); },
  async putSettings(s: Settings) {
    const { Setting } = await models();
    await Setting.upsert({ id: 1, currency: s.cur, monthlyLimit: s.budget, openingBalance: s.open, openingDate: s.openDate || null });
  },
};

/* ---------- JSON file ---------- */

const DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DIR, "db.json");

async function fileRead(): Promise<Db> {
  try {
    const j = JSON.parse(await fs.readFile(FILE, "utf8"));
    return { tx: (Array.isArray(j.tx) ? j.tx : []).map(cleanTx).filter(Boolean) as Tx[], settings: cleanSettings(j.settings) };
  } catch (e: any) {
    if (e.code === "ENOENT") return { tx: [], settings: { ...DEFAULTS } };
    throw e;
  }
}
// Writes go one at a time, and through a temp file so a crash never leaves half a file.
const g = globalThis as unknown as { __budgetChain?: Promise<unknown> };
function fileUpdate(fn: (db: Db) => void): Promise<void> {
  const run = (g.__budgetChain || Promise.resolve()).then(async () => {
    const db = await fileRead();
    fn(db);
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(FILE + ".tmp", JSON.stringify(db, null, 1));
    await fs.rename(FILE + ".tmp", FILE);
  });
  g.__budgetChain = run.catch(() => {});
  return run;
}
const file = {
  read: fileRead,
  putTx: (t: Tx) => fileUpdate((db) => { const i = db.tx.findIndex((x) => x.id === t.id); if (i >= 0) db.tx[i] = t; else db.tx.push(t); }),
  deleteTx: (id: string) => fileUpdate((db) => { db.tx = db.tx.filter((x) => x.id !== id); }),
  putSettings: (s: Settings) => fileUpdate((db) => { db.settings = s; }),
};

/* ---------- public API: every write returns the fresh data ---------- */

const backend = URL ? sql : file;
export const storageKind = URL ? "postgres" : "file";
export const read = () => backend.read();
export async function putTx(t: Tx) { await backend.putTx(t); return backend.read(); }
export async function deleteTx(id: string) { await backend.deleteTx(id); return backend.read(); }
export async function putSettings(s: Settings) { await backend.putSettings(s); return backend.read(); }
