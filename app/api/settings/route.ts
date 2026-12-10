import { cleanSettings, putSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  return Response.json(await putSettings(cleanSettings(await req.json().catch(() => null))));
}
