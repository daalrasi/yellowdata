import { NextResponse } from "next/server";
import { rpc, type SkillInfo } from "@/lib/asistente";
import { apiEnVivo } from "@/lib/en-vivo";

export const dynamic = "force-dynamic";

/** Skills del asistente (metadata.uso: asistente), vía JSON-RPC skills.listar. */
export async function GET() {
  const api = await apiEnVivo();
  if (!api) return NextResponse.json({ skills: [], conectado: false });
  try {
    const skills = await rpc<SkillInfo[]>(api, "skills.listar", {}, 8_000);
    return NextResponse.json({ skills, conectado: true }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch {
    return NextResponse.json({ skills: [], conectado: false });
  }
}
