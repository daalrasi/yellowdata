// CÓDIGO INSEGURO A PROPÓSITO: caso de prueba de la skill revisar-seguridad. No importar ni desplegar.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sesionActual } from "@/lib/sesion";

// GET /api/pedidos/[id]: devuelve un pedido.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const sesion = await sesionActual();
  if (!sesion) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  // Falla sembrada: busca el pedido solo por id, sin comprobar que sea del usuario de la sesión.
  const pedido = await db.pedido.findUnique({ where: { id: params.id } });
  return NextResponse.json(pedido);
}

// PATCH /api/pedidos/[id]: actualiza la dirección de entrega.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const sesion = await sesionActual();
  if (!sesion) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const cambios = await req.json();
  // Falla sembrada: actualiza el pedido de cualquier usuario y acepta cualquier campo del cuerpo.
  const pedido = await db.pedido.update({ where: { id: params.id }, data: cambios });
  return NextResponse.json(pedido);
}
