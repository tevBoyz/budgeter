// Shapes shared by the API, the storage backends and the page.

export type Tx = {
  id: string;
  t: "in" | "out";
  amt: number;
  cat: string;
  note: string;
  d: string; // YYYY-MM-DD
  at: number; // when it was entered, ms
};
// open: money on hand at the start of openDate (or before the first entry when openDate is empty)
export type Settings = { cur: string; budget: number; open: number; openDate: string };
export type Db = { tx: Tx[]; settings: Settings };

export const DEFAULTS: Settings = { cur: "USD", budget: 0, open: 0, openDate: "" };

const DAY = /^\d{4}-\d\d-\d\d$/;
const cents = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;

export function cleanTx(v: any): Tx | null {
  if (!v || typeof v !== "object") return null;
  const amt = cents(v.amt);
  const d = String(v.d || "");
  const id = String(v.id || "").slice(0, 40);
  if (!id || !(amt > 0) || !DAY.test(d)) return null;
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
    budget: Math.max(0, cents(v?.budget)),
    open: cents(v?.open),
    openDate: DAY.test(String(v?.openDate)) ? String(v.openDate) : "",
  };
}
