import { cleanTx, update } from "@/lib/store";

export const dynamic = "force-dynamic";

// Add or update one entry (matched by id).
export async function POST(req: Request) {
  const t = cleanTx(await req.json().catch(() => null));
  if (!t) return Response.json({ error: "Invalid entry" }, { status: 400 });
  const db = await update((db) => {
    const i = db.tx.findIndex((x) => x.id === t.id);
    if (i >= 0) db.tx[i] = t;
    else db.tx.push(t);
  });
  return Response.json(db);
}
