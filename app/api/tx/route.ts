import { cleanTx, putTx } from "@/lib/store";

export const dynamic = "force-dynamic";

// Add or update one entry (matched by id).
export async function POST(req: Request) {
  const t = cleanTx(await req.json().catch(() => null));
  if (!t) return Response.json({ error: "Invalid entry" }, { status: 400 });
  return Response.json(await putTx(t));
}
