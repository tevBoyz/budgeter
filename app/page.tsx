"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Settings, Tx } from "@/lib/types";

type View = "week" | "month" | "year";
type Panel = null | "menu" | "months" | "cats" | "entries" | "settings";
const VIEWS: View[] = ["week", "month", "year"];
const CATS = {
  out: ["Groceries", "Rent / mortgage", "Utilities", "Transport", "Dining out", "Health", "Shopping", "Kids", "Entertainment", "Gifts & giving", "Savings", "Other"],
  in: ["Salary", "Side income", "Gift", "Refund", "Interest", "Other"],
};
const CURS = ["USD", "ETB", "EUR", "GBP", "CAD", "AUD", "KES", "AED", "SAR", "INR", "ZAR", "NGN", "JPY", "CNY", "CHF", "SEK", "NOK"];
const DEF: Settings = { cur: "USD", budget: 0, open: 0, openDate: "" };
const PREV: Record<View, string> = { week: "last week", month: "last month", year: "last year" };
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* dates (always local, never UTC) */
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addD = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, o);
const monday = (d: Date) => addD(d, -((d.getDay() + 6) % 7));

function range(v: View, a: Date) {
  const y = a.getFullYear(), m = a.getMonth();
  if (v === "week") { const s = monday(a); return { s, e: addD(s, 6) }; }
  if (v === "month") return { s: new Date(y, m, 1), e: new Date(y, m + 1, 0) };
  return { s: new Date(y, 0, 1), e: new Date(y, 11, 31) };
}
// Move a period; land on today if the new period contains it, else on its first day.
function shift(v: View, a: Date, k: number) {
  const y = a.getFullYear(), m = a.getMonth();
  const n = v === "week" ? addD(a, 7 * k) : v === "month" ? new Date(y, m + k, 1) : new Date(y + k, 0, 1);
  if (v === "week") return n;
  const r = range(v, n), t = ymd(new Date());
  return t >= ymd(r.s) && t <= ymd(r.e) ? new Date() : n;
}
function label(v: View, r: { s: Date; e: Date }) {
  if (v === "week") return fmt(r.s, { month: "short", day: "numeric" }) + " – " + fmt(r.e, { month: "short", day: "numeric", year: "numeric" });
  if (v === "month") return fmt(r.s, { month: "long", year: "numeric" });
  return String(r.s.getFullYear());
}
const inR = (tx: Tx[], r: { s: Date; e: Date }) => { const a = ymd(r.s), b = ymd(r.e); return tx.filter((t) => t.d >= a && t.d <= b); };
function tot(l: Tx[]) { let i = 0, o = 0; for (const t of l) t.t === "in" ? (i += t.amt) : (o += t.amt); return { i, o, n: i - o }; }
function group(l: Tx[], key: (t: Tx) => string) {
  const m = new Map<string, number>();
  for (const t of l) m.set(key(t), (m.get(key(t)) || 0) + t.amt);
  return [...m].sort((a, b) => b[1] - a[1]);
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function api(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<{ tx: Tx[]; settings: Settings }>;
}

export default function Page() {
  const [mounted, setMounted] = useState(false);
  const [tx, setTx] = useState<Tx[]>([]);
  const [S, setS] = useState<Settings>(DEF);
  const [status, setStatus] = useState({ t: "Loading…", c: "" });
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(() => new Date()); // also the selected day
  const [q, setQ] = useState("");
  const [toast, setToast] = useState<{ m: string; undo?: () => void } | null>(null);
  // entry popup
  const dlg = useRef<HTMLDialogElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const amtRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<"in" | "out">("out");
  const [amt, setAmt] = useState("");
  const [cat, setCat] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  // settings
  const [setForm, setSetForm] = useState({ cur: "USD", budget: "", open: "", openDate: "" });
  const [csv, setCsv] = useState("");

  const money = useCallback((n: number) => {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: S.cur }).format(n); }
    catch { return n.toFixed(2) + " " + S.cur; }
  }, [S.cur]);
  const short = useCallback((n: number) => {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency: S.cur, notation: "compact", maximumFractionDigits: 1 }).format(n); }
    catch { return String(Math.round(n)); }
  }, [S.cur]);

  const showToast = (m: string, undo?: () => void) => setToast({ m, undo });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);

  const apply = (db: { tx: Tx[]; settings: Settings }) => { setTx(db.tx); setS(db.settings); };
  const load = useCallback(async () => {
    try { apply(await api("/api/data", "GET")); setStatus({ t: "Up to date", c: "ok" }); }
    catch { setStatus({ t: "Can't reach the server — retrying", c: "err" }); }
  }, []);

  useEffect(() => {
    setMounted(true);
    const route = () => { const h = location.hash.slice(1) as View; setView(VIEWS.includes(h) ? h : "month"); };
    route();
    addEventListener("hashchange", route);
    load();
    const iv = setInterval(load, 30000); // picks up entries made on other devices
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { removeEventListener("hashchange", route); clearInterval(iv); document.removeEventListener("visibilitychange", vis); };
  }, [load]);

  // Open the menu drawer whenever a panel is chosen; closing it (Esc, ×, backdrop) clears the panel.
  useEffect(() => { const d = drawer.current; if (!d) return; if (panel && !d.open) d.showModal(); if (!panel && d.open) d.close(); }, [panel]);

  useEffect(() => { setSetForm({ cur: S.cur, budget: S.budget > 0 ? String(S.budget) : "", open: S.open ? String(S.open) : "", openDate: S.openDate }); }, [S]);

  async function putTx(t: Tx) {
    setTx((l) => (l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t]));
    try { apply(await api("/api/tx", "POST", t)); } catch { showToast("Could not save — check your connection"); load(); }
  }
  async function delTx(t: Tx) {
    setTx((l) => l.filter((x) => x.id !== t.id));
    showToast(`Deleted ${money(t.amt)} · ${t.cat}`, () => putTx(t));
    try { apply(await api("/api/tx/" + encodeURIComponent(t.id), "DELETE")); } catch { showToast("Could not delete — check your connection"); load(); }
  }

  function openNew(d?: string) {
    setEditId(null); setAmt(""); setCat(""); setNote("");
    setDate(d || ymd(new Date()));
    dlg.current?.showModal();
    setTimeout(() => amtRef.current?.focus(), 30);
  }
  function openEdit(t: Tx) {
    setEditId(t.id); setType(t.t); setAmt(String(t.amt)); setCat(t.cat); setDate(t.d); setNote(t.note);
    dlg.current?.showModal();
    setTimeout(() => amtRef.current?.focus(), 30);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const a = Math.round(parseFloat(amt) * 100) / 100;
    if (!(a > 0)) return;
    const old = tx.find((x) => x.id === editId);
    const t: Tx = { id: editId || newId(), t: type, amt: a, cat: cat.trim() || "Other", note: note.trim(), d: date, at: old ? old.at : Date.now() };
    putTx(t);
    showToast(`${editId ? "Updated" : "Added"} ${money(a)} · ${t.cat}`);
    dlg.current?.close();
    setAnchor(parse(t.d)); // jump the calendar to the day you just logged
  }

  async function saveSettings() {
    const b = parseFloat(setForm.budget);
    const o = parseFloat(setForm.open);
    const s: Settings = { cur: setForm.cur, budget: b > 0 ? b : 0, open: Number.isFinite(o) ? Math.round(o * 100) / 100 : 0, openDate: setForm.openDate };
    setS(s);
    try { apply(await api("/api/settings", "PUT", s)); showToast("Settings saved"); setPanel(null); } catch { showToast("Could not save settings"); }
  }
  async function copyCsv() {
    const rows: (string | number)[][] = [["date", "type", "amount", "category", "note"], ...[...tx].sort((a, b) => a.d.localeCompare(b.d)).map((t) => [t.d, t.t, t.amt, t.cat, t.note])];
    const text = rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v)).join(",")).join("\n");
    try { await navigator.clipboard.writeText(text); setCsv(""); showToast(`Copied ${tx.length} entries as CSV`); }
    catch { setCsv(text); setPanel("settings"); showToast("Select all and copy the text below"); }
  }

  const R = useMemo(() => {
    const r = range(view, anchor), l = inR(tx, r);
    const byDay = new Map<string, { i: number; o: number }>();
    for (const t of tx) { const v = byDay.get(t.d) || { i: 0, o: 0 }; t.t === "in" ? (v.i += t.amt) : (v.o += t.amt); byDay.set(t.d, v); }
    // Money on hand at the end of day x: starting balance + everything in − everything out since the start date.
    const counted = S.openDate ? tx.filter((t) => t.d >= S.openDate) : tx;
    const bal = (x: string) => { let b = S.open; for (const t of counted) if (t.d <= x) b += t.t === "in" ? t.amt : -t.amt; return b; };
    return { bal, r, l, T: tot(l), P: tot(inR(tx, range(view, view === "week" ? addD(anchor, -7) : view === "month" ? new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1) : new Date(anchor.getFullYear() - 1, 0, 1)))), byDay };
  }, [tx, view, anchor, S.open, S.openDate]);

  if (!mounted) return <header className="band"><h1>Our budget</h1></header>;

  const { bal, r, l, T, P, byDay } = R;
  const today = ymd(new Date()), sel = ymd(anchor);
  const chg = (c: number, p: number) => { if (!p) return ""; const d = ((c - p) / Math.abs(p)) * 100; return `${d >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(d))}% vs ${PREV[view]}`; };
  const lim = view === "month" ? S.budget : view === "year" ? S.budget * 12 : 0;
  const pct = lim > 0 ? T.o / lim : 0;
  const outs = l.filter((t) => t.t === "out"), ins = l.filter((t) => t.t === "in");
  const ql = q.trim().toLowerCase();
  const shown = ql ? l.filter((t) => `${t.note} ${t.cat}`.toLowerCase().includes(ql)) : l;
  const days = new Map<string, Tx[]>();
  for (const t of [...shown].sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at)) { if (!days.has(t.d)) days.set(t.d, []); days.get(t.d)!.push(t); }
  const onHand = bal(today);
  // Tracking starts at the starting-balance date, or at the first entry.
  const firstDay = S.openDate || tx.reduce((m, t) => (!m || t.d < m ? t.d : m), "");
  const months = Array.from({ length: 12 }, (_, m) => {
    const s = new Date(r.s.getFullYear(), m, 1), e = new Date(r.s.getFullYear(), m + 1, 0);
    const ek = ymd(e) < today ? ymd(e) : today;
    return { k: ymd(s).slice(0, 7), s, name: fmt(s, { month: "long" }), start: bal(ymd(addD(s, -1))), end: bal(ek), t: tot(inR(tx, { s, e })) };
  }).filter((m) => ymd(m.s) <= today && (!firstDay || ymd(new Date(m.s.getFullYear(), m.s.getMonth() + 1, 0)) >= firstDay)).reverse();
  const startBal = bal(ymd(addD(r.s, -1)));
  const endKey = ymd(r.e) < today ? ymd(r.e) : today;
  const endBal = bal(endKey);
  const dayTx = tx.filter((t) => t.d === sel).sort((a, b) => b.at - a.at);
  const dT = tot(dayTx);
  const signed = (n: number) => (n < 0 ? "−" : "+") + money(Math.abs(n));
  const periodWord = view === "week" ? "this week" : view === "month" ? fmt(r.s, { month: "long" }) : String(r.s.getFullYear());

  const row = (t: Tx) => (
    <li key={t.id}>
      <button type="button" className="txb" onClick={() => openEdit(t)} aria-label={`Edit ${t.cat} ${money(t.amt)}`}>
        <span className="what"><b>{t.cat}</b>{t.note && <small>{t.note}</small>}</span>
        <span className={"amt " + (t.t === "in" ? "c-in" : "c-out")}>{(t.t === "in" ? "+" : "−") + money(t.amt)}</span>
      </button>
    </li>
  );

  /* calendar cells */
  const dayCell = (d: Date, outside = false) => {
    const k = ymd(d), v = byDay.get(k);
    return (
      <button key={k} type="button" className={"cell" + (k === today ? " today" : "") + (outside ? " out" : "") + (k > today ? " future" : "")}
        aria-pressed={k === sel} aria-label={fmt(d, { weekday: "long", month: "long", day: "numeric" }) + (v ? `, in ${money(v.i)}, out ${money(v.o)}` : "")}
        onClick={() => setAnchor(d)} onDoubleClick={() => openNew(k)}>
        <span className="dn">{d.getDate()}</span>
        {v && v.i > 0 && <span className="ci">+{short(v.i)}</span>}
        {v && v.o > 0 && <span className="co">−{short(v.o)}</span>}
        {v && <span className="dots">{v.i > 0 && <i className="di" />}{v.o > 0 && <i className="do" />}</span>}
      </button>
    );
  };
  let cal: React.ReactNode;
  if (view === "year") {
    cal = (
      <div className="yr">
        {Array.from({ length: 12 }, (_, m) => {
          const s = new Date(r.s.getFullYear(), m, 1), mt = tot(inR(tx, range("month", s)));
          const me = ymd(new Date(s.getFullYear(), m + 1, 0));
          const cur = today.slice(0, 7) === ymd(s).slice(0, 7);
          return (
            <button key={m} type="button" className={"cell" + (cur ? " today" : "")} onClick={() => { setAnchor(shift("month", s, 0)); location.hash = "month"; }}>
              <span className="dn">{fmt(s, { month: "short" })}</span>
              {mt.i > 0 && <span className="ci">+{short(mt.i)}</span>}
              {mt.o > 0 && <span className="co">−{short(mt.o)}</span>}
              {ymd(s) <= today && (!firstDay || me >= firstDay) && <span className="cb">= {short(bal(me < today ? me : today))}</span>}
            </button>
          );
        })}
      </div>
    );
  } else {
    const start = view === "week" ? r.s : monday(r.s);
    const end = view === "week" ? r.e : addD(monday(r.e), 6);
    const cells: React.ReactNode[] = [];
    for (let d = start; d <= end; d = addD(d, 1)) cells.push(dayCell(d, view === "month" && d.getMonth() !== r.s.getMonth()));
    cal = (
      <div className={"cal" + (view === "week" ? " wk" : "")}>
        {WD.map((w) => <span className="wd" key={w}>{w.slice(0, 2)}</span>)}
        {cells}
      </div>
    );
  }

  /* menu pages */
  const TITLES: Record<Exclude<Panel, null>, string> = { menu: "Menu", months: "Month by month", cats: "By category", entries: "All entries", settings: "Settings" };
  let page: React.ReactNode = null;
  if (panel === "menu") {
    page = (
      <ul className="menu">
        <li><button type="button" onClick={() => setPanel("months")}><b>Month by month</b><small>Balances to compare with your bank</small></button></li>
        <li><button type="button" onClick={() => setPanel("cats")}><b>By category</b><small>Where the money went · {periodWord}</small></button></li>
        <li><button type="button" onClick={() => setPanel("entries")}><b>All entries</b><small>Search everything in {periodWord}</small></button></li>
        <li><button type="button" onClick={() => setPanel("settings")}><b>Settings</b><small>Currency, spending limit, starting balance</small></button></li>
        <li><button type="button" onClick={copyCsv}><b>Copy all as CSV</b><small>Paste into Excel or Google Sheets</small></button></li>
      </ul>
    );
  } else if (panel === "months") {
    page = (
      <>
        <div className="yrnav">
          <button type="button" aria-label="Previous year" onClick={() => setAnchor(shift("year", anchor, -1))}>‹</button>
          <b>{r.s.getFullYear()}</b>
          <button type="button" aria-label="Next year" onClick={() => setAnchor(shift("year", anchor, 1))}>›</button>
        </div>
        <p className="hint">Each month starts with what the last one ended with. Compare “Ended with” to your bank balance on the month’s last day.</p>
        {!months.length ? <p className="empty">No months to show for this year.</p> : (
          <ul className="mlist">
            {months.map((m) => (
              <li key={m.k} className={m.k === today.slice(0, 7) ? "cur" : ""}>
                <div className="mh"><b>{m.name}</b><span>{m.k === today.slice(0, 7) ? "Now" : "Ended with"} <b>{money(m.end)}</b></span></div>
                <dl>
                  <div><dt>Started</dt><dd>{money(m.start)}</dd></div>
                  <div><dt>In</dt><dd className="c-in">+{money(m.t.i)}</dd></div>
                  <div><dt>Out</dt><dd className="c-out">−{money(m.t.o)}</dd></div>
                  <div><dt>Left over</dt><dd className={m.t.n < 0 ? "c-out" : ""}>{signed(m.t.n)}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  } else if (panel === "cats") {
    page = (
      <>
        <p className="hint">{label(view, r)} · change the period on the calendar.</p>
        <h3 className="sub">Money out</h3>
        <Bars rows={group(outs, (t) => t.cat)} total={T.o} color="var(--out)" money={money} />
        <h3 className="sub">Money in</h3>
        <Bars rows={group(ins, (t) => t.cat)} total={T.i} color="var(--in)" money={money} />
      </>
    );
  } else if (panel === "entries") {
    page = (
      <>
        <p className="hint">{label(view, r)} · tap an entry to edit it.</p>
        <input id="search" type="search" placeholder="Search by note or category" aria-label="Search entries" value={q} onChange={(e) => setQ(e.target.value)} />
        {!shown.length ? (
          <p className="empty">{ql ? "No entries match your search." : "No entries in this period."}</p>
        ) : (
          <div className="days">
            {[...days].map(([d, ts]) => (
              <div className="day" key={d}>
                <div className="st" />
                <h4>{fmt(parse(d), { weekday: "short", month: "short", day: "numeric" })}<span>{signed(tot(ts).n)}</span></h4>
                <ul className="tx">{ts.map(row)}</ul>
              </div>
            ))}
          </div>
        )}
      </>
    );
  } else if (panel === "settings") {
    page = (
      <form onSubmit={(e) => { e.preventDefault(); saveSettings(); }}>
        <label>Currency <select value={setForm.cur} onChange={(e) => setSetForm({ ...setForm, cur: e.target.value })}>{(CURS.includes(setForm.cur) ? CURS : [setForm.cur, ...CURS]).map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Monthly spending limit <input type="number" min="0" step="1" inputMode="decimal" placeholder="None" value={setForm.budget} onChange={(e) => setSetForm({ ...setForm, budget: e.target.value })} /></label>
        <h3 className="sub">Starting balance</h3>
        <p className="hint">What you had across your bank accounts and cash at the start of this date. Entries before it aren’t counted.</p>
        <div className="row2">
          <label>Amount <input type="number" step="0.01" inputMode="decimal" placeholder="0" value={setForm.open} onChange={(e) => setSetForm({ ...setForm, open: e.target.value })} /></label>
          <label>As of <input type="date" value={setForm.openDate} onChange={(e) => setSetForm({ ...setForm, openDate: e.target.value })} /></label>
        </div>
        <button className="pri">Save settings</button>
        {csv && <textarea id="csv" style={{ display: "block" }} readOnly value={csv} aria-label="CSV export" onFocus={(e) => e.target.select()} />}
        <p className="hint" style={{ marginTop: 16 }}>Weeks start on Monday. Entries refresh every 30 seconds, so every device shows the same numbers.</p>
      </form>
    );
  }

  return (
    <>
      <header className="band bar">
        <h1>Our budget</h1>
        <div className="hd">
          {status.c !== "ok" && <span className={"pill " + status.c}>{status.t}</span>}
          <button type="button" className="pri add" onClick={() => openNew(sel)}>+ Add entry</button>
          <button type="button" className="burger" aria-label="Open menu" onClick={() => setPanel("menu")}><i /><i /><i /></button>
        </div>
      </header>

      <main>
        <section className="band hero">
          <div className={"stat bal" + (onHand < 0 ? " neg" : "")}>
            <span>Balance on hand</span>
            <b>{(onHand < 0 ? "−" : "") + money(Math.abs(onHand))}</b>
            <small>{periodWord}: started {money(startBal)} → {endKey >= today ? "now" : "ended"} {money(endBal)}</small>
            {!S.open && !S.openDate && <button type="button" className="link" onClick={() => setPanel("settings")}>Set a starting balance to match your bank</button>}
          </div>
          <div className="stat"><span>In · {periodWord}</span><b className="c-in">{money(T.i)}</b><small>{chg(T.i, P.i)}</small></div>
          <div className="stat">
            <span>Out · {periodWord}</span><b className="c-out">{money(T.o)}</b><small>{chg(T.o, P.o)}</small>
            {lim > 0 && (
              <>
                <div className={"meter" + (pct > 1 ? " over" : pct > 0.8 ? " hot" : "")}><i style={{ width: Math.min(100, pct * 100) + "%" }} /></div>
                <small>{pct > 1 ? money(T.o - lim) + " over" : money(lim - T.o) + " left"} of {money(lim)}</small>
              </>
            )}
          </div>
        </section>

        <section className="band calwrap">
          <div className="card calcard">
            <div className="calhead">
              <nav className="tabs" aria-label="Calendar period">
                {VIEWS.map((v) => <a key={v} href={"#" + v} aria-current={v === view ? "page" : undefined}>{v[0].toUpperCase() + v.slice(1)}</a>)}
              </nav>
              <div className="nav">
                <button type="button" aria-label="Previous" onClick={() => setAnchor(shift(view, anchor, -1))}>‹</button>
                <h3>{label(view, r)}</h3>
                <button type="button" aria-label="Next" onClick={() => setAnchor(shift(view, anchor, 1))}>›</button>
                <button type="button" id="today" onClick={() => setAnchor(new Date())}>Today</button>
              </div>
            </div>
            {cal}
          </div>

          <div className="card daypanel">
            <div className="dayhead">
              <h2>{fmt(anchor, { weekday: "short", month: "short", day: "numeric" })}</h2>
              <span>Balance <b>{money(bal(sel))}</b></span>
            </div>
            {(dT.i > 0 || dT.o > 0) && <div className="daytot"><span className="c-in">In {money(dT.i)}</span><span className="c-out">Out {money(dT.o)}</span></div>}
            {dayTx.length ? <ul className="tx">{dayTx.map(row)}</ul> : <p className="empty">Nothing logged on this day.</p>}
            <button type="button" className="sec" onClick={() => openNew(sel)}>+ Add on this day</button>
          </div>
        </section>
      </main>

      <button type="button" className="fab" aria-label="Add entry" onClick={() => openNew(sel)}>+</button>

      <dialog ref={drawer} className="drawer" onClose={() => setPanel(null)} onClick={(e) => { if (e.target === drawer.current) drawer.current?.close(); }}>
        {panel && (
          <div className="dwin">
            <div className="dlghead">
              {panel !== "menu" ? <button type="button" className="x" aria-label="Back to menu" onClick={() => setPanel("menu")}>‹</button> : <span />}
              <h2>{TITLES[panel]}</h2>
              <button type="button" className="x" aria-label="Close" onClick={() => drawer.current?.close()}>×</button>
            </div>
            {page}
          </div>
        )}
      </dialog>

      <dialog ref={dlg} className="sheet" onClick={(e) => { if (e.target === dlg.current) dlg.current?.close(); }}>
        <form autoComplete="off" onSubmit={submit}>
          <div className="dlghead">
            <h2>{editId ? "Edit entry" : "Add an entry"}</h2>
            <button type="button" className="x" aria-label="Close" onClick={() => dlg.current?.close()}>×</button>
          </div>
          <div className="seg">
            {(["out", "in"] as const).map((t) => (
              <button key={t} type="button" data-t={t} aria-pressed={type === t} onClick={() => setType(t)}>{t === "out" ? "Money out" : "Money in"}</button>
            ))}
          </div>
          <label>Amount <input ref={amtRef} type="number" inputMode="decimal" step="0.01" min="0.01" required value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
          <label>Category <input list="cats" required maxLength={40} value={cat} onChange={(e) => setCat(e.target.value)} /></label>
          <datalist id="cats">{CATS[type].map((c) => <option key={c} value={c} />)}</datalist>
          <div className="chips">
            {CATS[type].slice(0, 8).map((c) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <div className="row2">
            <label>Date <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label>Note <input maxLength={120} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          </div>
          <button className="pri">{editId ? "Save changes" : "Add entry"}</button>
          {editId && <button type="button" className="del" onClick={() => { const t = tx.find((x) => x.id === editId); dlg.current?.close(); if (t) delTx(t); }}>Delete entry</button>}
        </form>
      </dialog>

      {toast && (
        <div id="toast" role="status" style={{ display: "flex" }}>
          <span>{toast.m}</span>
          {toast.undo && <button type="button" onClick={() => { const u = toast.undo!; setToast(null); u(); }}>Undo</button>}
        </div>
      )}
    </>
  );
}

function Bars({ rows, total, color, money }: { rows: [string, number][]; total: number; color: string; money: (n: number) => string }) {
  if (!rows.length) return <ul className="bars"><li className="empty">Nothing in this period.</li></ul>;
  return (
    <ul className="bars">
      {rows.map(([k, v]) => (
        <li key={k}>
          <span>{k}</span>
          <em>{money(v)} <small style={{ color: "var(--mute)", fontWeight: 400 }}>{Math.round((v / total) * 100)}%</small></em>
          <div className="meter"><i style={{ width: ((v / rows[0][1]) * 100).toFixed(1) + "%", background: color }} /></div>
        </li>
      ))}
    </ul>
  );
}
