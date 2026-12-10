import { promises as fs } from "fs";
import path from "path";

export type Tx = {
  id: string;
  t: "in" | "out";
  amt: number;
  cat: string;
  note: string;
  d: string; // YYYY-MM-DD
  at: number; // created, ms
};
// open: money on hand at the start of openDate (or before the first entry when openDate is empty)
export type Settings = { cur: string; budget: number; open: number; openDate: string };
export type Db = { tx: Tx[]; settings: Settings };

export const DEFAULTS: Settings = { cur: "USD", budget: 0, open: 0, openDate: "" };

// On Render, set DATA_DIR to the persistent disk's mount path (e.g. /var/data).
const DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const FILE = path.join(DIR, "db.json");

export function cleanTx(v: any): Tx | null {
  if (!v || typeof v !== "object") return null;
  const amt = Math.round((Number(v.amt) || 0) * 100) / 100;
  const d = String(v.d || "");
  const id = String(v.id || "").slice(0, 40);
  if (!id || !(amt > 0) || !/^\d{4}-\d\d-\d\d$/.test(d)) return null;
  return {
    id,
    t: v.t === "in" ? "in" : "out",
    amt,
    cat: String(v.cat || "Other").trim().slice(0, 40) || "Other",
    note: String(v.note || "").trim().slice(0, 120),
    d,
    at: Number(v.at) || Date.now(),
  };
}

export function cleanSettings(v: any): Settings {
  return {
    cur: /^[A-Z]{3}$/.test(String(v?.cur)) ? String(v.cur) : DEFAULTS.cur,
    budget: Math.max(0, Number(v?.budget) || 0),
    open: Math.round((Number(v?.open) || 0) * 100) / 100,
    openDate: /^\d{4}-\d\d-\d\d$/.test(String(v?.openDate)) ? String(v.openDate) : "",
  };
}

export async function read(): Promise<Db> {
  try {
    const j = JSON.parse(await fs.readFile(FILE, "utf8"));
    return {
      tx: (Array.isArray(j.tx) ? j.tx : []).map(cleanTx).filter(Boolean) as Tx[],
      settings: cleanSettings(j.settings),
    };
  } catch (e: any) {
    if (e.code === "ENOENT") return { tx: [], settings: { ...DEFAULTS } };
    throw e;
  }
}

// Writes go one at a time, and through a temp file so a crash never leaves half a file.
const g = globalThis as unknown as { __budgetChain?: Promise<unknown> };
export function update(fn: (db: Db) => void): Promise<Db> {
  const run = (g.__budgetChain || Promise.resolve()).then(async () => {
    const db = await read();
    fn(db);
    await fs.mkdir(DIR, { recursive: true });
    const tmp = FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(db, null, 1));
    await fs.rename(tmp, FILE);
    return db;
  });
  g.__budgetChain = run.catch(() => {});
  return run;
}
