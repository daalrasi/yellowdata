"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { CircleCheck, Send } from "lucide-react";
import { formatoCOP, totalEstimado } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { RUTAS } from "@/lib/agro/datos";
import { formatoKg, precioPorKg, RUTA_DEMO_AGRO } from "@/lib/agro/presentacion";
import type { Producto } from "@/lib/agro/tipos";
import { MAX_MENSAJE } from "@/lib/agro/validacion";
import { cn } from "@/lib/utils";
import { AYUDA, BTN_MARCA, CAMPO, ERROR, ETIQUETA, PRECIO, TARJETA } from "./estilos";

const RUTAS_ACTIVAS = RUTAS.filter((r) => r.activa);

/** Simulador de compra (R4): cantidad × precio + logística por ruta = total estimado; «Enviar oferta» la deja pendiente. */
export function Simulador({ producto }: { producto: Producto }) {
  const { enviarOferta } = useAgro();
  const id = useId();
  const [cantidad, setCantidad] = useState("");
  const [rutaId, setRutaId] = useState(RUTAS_ACTIVAS[0]?.id ?? "");
  const [mensaje, setMensaje] = useState("");
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);

  const ruta = RUTAS_ACTIVAS.find((r) => r.id === rutaId);
  const calculo = ruta
    ? totalEstimado({ cantidad, precioKg: producto.precioKg, costoKg: ruta.costoKg, disponibleKg: producto.disponibleKg })
    : ({ ok: false, error: "Elige una ruta activa." } as const);
  const hayTexto = cantidad.trim() !== "";
  const errorCampo = hayTexto && !calculo.ok ? calculo.error : null;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    setEnviada(false);
    if (!calculo.ok) {
      setErrorEnvio(calculo.error);
      return;
    }
    const r = enviarOferta({ productoId: producto.id, rutaId, cantidad, mensaje: mensaje.trim() || undefined });
    if (r.ok) {
      setErrorEnvio(null);
      setEnviada(true);
      setCantidad("");
      setMensaje("");
    } else {
      setErrorEnvio(r.error);
    }
  };

  const agotado = producto.disponibleKg <= 0;

  return (
    <form onSubmit={enviar} noValidate aria-label="Simulador de compra">
      <div className={cn(TARJETA, "space-y-4 p-4")}>
        <h2 className="text-base font-semibold">Simulador de compra</h2>

        <div>
          <label htmlFor={`${id}-cantidad`} className={ETIQUETA}>
            Cantidad (kg)
          </label>
          <input
            id={`${id}-cantidad`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            value={cantidad}
            disabled={agotado}
            onChange={(e) => {
              setCantidad(e.target.value);
              setEnviada(false);
              setErrorEnvio(null);
            }}
            aria-invalid={errorCampo ? true : undefined}
            aria-describedby={`${id}-ayuda`}
            className={CAMPO}
          />
          <p id={`${id}-ayuda`} className={cn(AYUDA, "mt-1")}>
            Kilos enteros. Disponible: {formatoKg(producto.disponibleKg)}.
          </p>
        </div>

        <div>
          <label htmlFor={`${id}-ruta`} className={ETIQUETA}>
            Ruta de entrega
          </label>
          <select id={`${id}-ruta`} value={rutaId} onChange={(e) => setRutaId(e.target.value)} className={CAMPO}>
            {RUTAS_ACTIVAS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.origen.municipio} → {r.destino} · {formatoCOP(r.costoKg)}/kg
              </option>
            ))}
          </select>
        </div>

        <div className="min-h-6" aria-live="polite" role="status">
          {errorCampo && <p className={ERROR}>{errorCampo}</p>}
          {errorEnvio && !errorCampo && <p className={ERROR}>{errorEnvio}</p>}
        </div>

        <dl className="space-y-2 border-t border-border pt-3 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              Producto ({precioPorKg(formatoCOP(producto.precioKg))})
            </dt>
            <dd data-cifra className={PRECIO}>{calculo.ok ? formatoCOP(calculo.valor.subtotal) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Logística</dt>
            <dd data-cifra className={PRECIO}>{calculo.ok ? formatoCOP(calculo.valor.logistica) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
            <dt>Total estimado</dt>
            <dd data-cifra className={PRECIO} data-testid="total-estimado">
              {calculo.ok ? formatoCOP(calculo.valor.total) : "—"}
            </dd>
          </div>
        </dl>

        <div>
          <label htmlFor={`${id}-mensaje`} className={ETIQUETA}>
            Nota para el productor (opcional)
          </label>
          <textarea
            id={`${id}-mensaje`}
            rows={2}
            maxLength={MAX_MENSAJE}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            className={cn(CAMPO, "py-2")}
          />
          <p className={cn(AYUDA, "mt-1")}>No escribas datos personales: esta demo es ficticia.</p>
        </div>

        {enviada && (
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-emerald-100 p-3 text-sm text-emerald-900">
            <span className="flex items-center gap-2 font-medium">
              <CircleCheck className="h-4 w-4" aria-hidden="true" />
              Oferta enviada · pendiente
            </span>
            <Link href={`${RUTA_DEMO_AGRO}/productor`} className="underline underline-offset-2">
              Ver como productor
            </Link>
          </div>
        )}
      </div>

      {/* Barra fija con el total, por encima de la barra de roles en celular. */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card md:bottom-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0">
            <p className={AYUDA}>Total estimado</p>
            <p data-cifra className={cn(PRECIO, "text-lg font-semibold")}>{calculo.ok ? formatoCOP(calculo.valor.total) : "—"}</p>
          </div>
          <button type="submit" disabled={agotado} className={cn(BTN_MARCA, "shrink-0")}>
            <Send className="h-4 w-4" aria-hidden="true" />
            Enviar oferta
          </button>
        </div>
      </div>
    </form>
  );
}
