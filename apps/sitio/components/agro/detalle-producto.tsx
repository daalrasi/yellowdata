"use client";

import Link from "next/link";
import { ArrowLeft, PackageSearch } from "lucide-react";
import { formatoCOP } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { ESTILO_LINEA, formatoKg, precioPorKg, productorPorId, RUTA_DEMO_AGRO } from "@/lib/agro/presentacion";
import { ETIQUETA_LINEA } from "@/lib/agro/tipos";
import { cn } from "@/lib/utils";
import { BTN_BORDE, FOCO, PRECIO, TARJETA } from "./estilos";
import { Simulador } from "./simulador";

function Volver() {
  return (
    <Link href={RUTA_DEMO_AGRO} className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground", FOCO)}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Volver al marketplace
    </Link>
  );
}

/** Detalle de producto (R4): ficha técnica, certificados, productor y simulador. Ids desconocidos muestran un aviso. */
export function DetalleProducto({ id }: { id: string }) {
  const { estado, hidratado } = useAgro();
  const producto = estado.productos.find((p) => p.id === id);

  if (!producto) {
    // Las fichas aprobadas viven en localStorage: hasta leerlo no sabemos si el id existe.
    if (!hidratado) return <p className="py-10 text-center text-sm text-muted-foreground">Cargando producto…</p>;
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
        <PackageSearch className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold">No encontramos este producto</h1>
        <p className="text-sm text-muted-foreground">Puede que el enlace esté mal escrito o que la demo se haya reiniciado.</p>
        <Link href={RUTA_DEMO_AGRO} className={cn(BTN_BORDE)}>
          Volver al marketplace
        </Link>
      </div>
    );
  }

  const estilo = ESTILO_LINEA[producto.linea];
  const Icono = estilo.icono;
  const productor = productorPorId(producto.productorId);
  const datos: [string, string][] = [
    ["Línea", ETIQUETA_LINEA[producto.linea]],
    ["Presentación", producto.presentacion],
    ["Disponible", formatoKg(producto.disponibleKg)],
    ["Origen", producto.departamento],
  ];

  return (
    <div className="min-w-0 space-y-4 pb-24">
      <Volver />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="min-w-0 space-y-4">
          <div className="flex items-start gap-3">
            <span className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl", estilo.fondo)}>
              <Icono className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold leading-tight">{producto.nombre}</h1>
              <p data-cifra className={cn(PRECIO, "text-lg")}>{precioPorKg(formatoCOP(producto.precioKg))}</p>
            </div>
          </div>

          <section className={cn(TARJETA, "p-4")} aria-labelledby="ficha-tecnica">
            <h2 id="ficha-tecnica" className="mb-2 text-base font-semibold">
              Ficha técnica
            </h2>
            <p className="mb-3 text-sm">{producto.descripcion}</p>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {datos.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-words font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className={cn(TARJETA, "p-4")} aria-labelledby="certificados">
            <h2 id="certificados" className="mb-2 text-base font-semibold">
              Certificados
            </h2>
            {producto.certificados.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {producto.certificados.map((c) => (
                  <li key={c} className="rounded-full bg-[var(--marca-suave)] px-3 py-1 text-sm font-medium">
                    {c}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Sin certificados registrados.</p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Certificado ficticio de demostración: no corresponde a ningún registro real.</p>
          </section>

          {productor && (
            <section className={cn(TARJETA, "p-4")} aria-labelledby="productor">
              <h2 id="productor" className="mb-1 text-base font-semibold">
                Productor
              </h2>
              <p className="font-medium">{productor.nombre}</p>
              <p className="text-sm text-muted-foreground">
                {productor.tipo === "finca" ? "Finca" : "Asociación"} · {productor.municipio}, {productor.departamento}
              </p>
            </section>
          )}
        </div>
        <div className="min-w-0">
          <Simulador key={producto.id} producto={producto} />
        </div>
      </div>
    </div>
  );
}
