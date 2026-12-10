import { cleanSettings, update } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const s = cleanSettings(await req.json().catch(() => null));
  const db = await update((db) => {
    db.settings = s;
  });
  return Response.json(db);
}
