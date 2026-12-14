import { DetalleProducto } from "@/components/agro/detalle-producto";
import { PRODUCTOS_SEMILLA } from "@/lib/agro/datos";

/** Los productos de la semilla se pregeneran; las fichas aprobadas se resuelven en el navegador. */
export function generateStaticParams() {
  return PRODUCTOS_SEMILLA.map((p) => ({ id: p.id }));
}

export default async function PaginaProducto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetalleProducto id={id} />;
}
