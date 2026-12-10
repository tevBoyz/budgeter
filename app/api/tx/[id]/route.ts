import { update } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await update((db) => {
    db.tx = db.tx.filter((x) => x.id !== id);
  });
  return Response.json(db);
}
