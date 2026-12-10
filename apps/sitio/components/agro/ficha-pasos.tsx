"use client";

import { useId, useState } from "react";
import { Check, CircleCheck } from "lucide-react";
import { CANTIDAD_MAX_KG } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { PRODUCTORES } from "@/lib/agro/datos";
import { CERTIFICADOS, ETIQUETA_LINEA, LINEAS, type Certificado, type Linea } from "@/lib/agro/tipos";
import { MAX_DESCRIPCION, MAX_NOMBRE, MAX_PRESENTACION, esLinea, esTexto } from "@/lib/agro/validacion";
import { cn } from "@/lib/utils";
import { AYUDA, BTN_BORDE, BTN_MARCA, CAMPO, ERROR, ETIQUETA, FOCO, PRECIO, TARJETA } from "./estilos";
import { formatoCOP } from "@/lib/agro/calculos";

const DEPARTAMENTOS = Array.from(new Set(PRODUCTORES.map((p) => p.departamento))).sort((a, b) => a.localeCompare(b, "es"));
const PASOS = ["Producto", "Cantidad y precio", "Certificados", "Revisión"];

interface Borrador {
  nombre: string;
  linea: Linea;
  descripcion: string;
  departamento: string;
  disponible: string;
  precio: string;
  presentacion: string;
  certificados: Certificado[];
}

const VACIO: Borrador = {
  nombre: "",
  linea: "hortalizas",
  descripcion: "",
  departamento: DEPARTAMENTOS[0] ?? "",
  disponible: "",
  precio: "",
  presentacion: "",
  certificados: [],
};

type Errores = Partial<Record<keyof Borrador, string>>;

function errorEntero(texto: string, nombre: string, unidad: string): string | null {
  const t = texto.trim();
  if (!/^\d+$/.test(t)) return `${nombre}: escribe un número entero de ${unidad}, sin puntos ni letras.`;
  const n = Number(t);
  if (n <= 0) return `${nombre} debe ser mayor que cero.`;
  if (n > CANTIDAD_MAX_KG) return `${nombre} es demasiado grande.`;
  return null;
}

function validarPaso(paso: number, b: Borrador): Errores {
  const e: Errores = {};
  if (paso === 0) {
    if (!esTexto(b.nombre, 2, MAX_NOMBRE)) e.nombre = `Escribe un nombre de 2 a ${MAX_NOMBRE} caracteres.`;
    if (!esLinea(b.linea)) e.linea = "Elige una línea.";
    if (!esTexto(b.descripcion, 1, MAX_DESCRIPCION)) e.descripcion = `Escribe una descripción (hasta ${MAX_DESCRIPCION} caracteres).`;
    if (!DEPARTAMENTOS.includes(b.departamento)) e.departamento = "Elige un departamento.";
  }
  if (paso === 1) {
    const kg = errorEntero(b.disponible, "La cantidad", "kilos");
    if (kg) e.disponible = kg;
    const pr = errorEntero(b.precio, "El precio", "pesos");
    if (pr) e.precio = pr;
    if (!esTexto(b.presentacion, 1, MAX_PRESENTACION)) e.presentacion = `Indica la presentación (hasta ${MAX_PRESENTACION} caracteres).`;
  }
  return e;
}

/** Formulario de nueva ficha en 4 pasos (R5). La ficha queda «pendiente de moderación». No pide datos personales. */
export function FichaPasos() {
  const { crearFicha } = useAgro();
  const id = useId();
  const [paso, setPaso] = useState(0);
  const [b, setB] = useState<Borrador>(VACIO);
  const [errores, setErrores] = useState<Errores>({});
  const [errorFinal, setErrorFinal] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);

  const poner = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => ({ ...x, [k]: v }));

  const siguiente = () => {
    const e = validarPaso(paso, b);
    setErrores(e);
    if (Object.keys(e).length === 0) setPaso((p) => p + 1);
  };

  const enviar = () => {
    const r = crearFicha({
      nombre: b.nombre,
      linea: b.linea,
      descripcion: b.descripcion,
      departamento: b.departamento,
      disponibleKg: Number(b.disponible),
      precioKg: Number(b.precio),
      certificados: b.certificados,
      presentacion: b.presentacion,
    });
    if (r.ok) {
      setEnviada(true);
      setErrorFinal(null);
    } else {
      setErrorFinal(r.error);
    }
  };

  const reiniciar = () => {
    setB(VACIO);
    setPaso(0);
    setErrores({});
    setErrorFinal(null);
    setEnviada(false);
  };

  if (enviada) {
    return (
      <div role="status" className={cn(TARJETA, "space-y-3 p-5 text-center")}>
        <CircleCheck className="mx-auto h-9 w-9 text-emerald-700" aria-hidden="true" />
        <h3 className="text-base font-semibold">Ficha enviada</h3>
        <p className="text-sm text-muted-foreground">Pendiente de moderación: el operador la revisará y, si la aprueba, aparecerá en el marketplace.</p>
        <button type="button" onClick={reiniciar} className={BTN_BORDE}>
          Crear otra ficha
        </button>
      </div>
    );
  }

  const campoError = (k: keyof Borrador) => (errores[k] ? <p id={`${id}-${k}-error`} className={ERROR}>{errores[k]}</p> : null);
  const attrs = (k: keyof Borrador) => ({ "aria-invalid": errores[k] ? true : undefined, "aria-describedby": errores[k] ? `${id}-${k}-error` : undefined });

  return (
    <div className={cn(TARJETA, "space-y-4 p-4")}>
      <ol className="flex items-center gap-1" aria-label="Pasos de la ficha">
        {PASOS.map((nombre, i) => (
          <li key={nombre} aria-current={i === paso ? "step" : undefined} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium",
                i < paso ? "bg-[var(--marca)] text-white" : i === paso ? "border-2 border-[color:var(--marca)] bg-[var(--marca-suave)]" : "border border-border text-muted-foreground",
              )}
            >
              {i < paso ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("hidden truncate text-xs sm:block", i === paso ? "font-medium" : "text-muted-foreground")}>{nombre}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm font-medium" aria-live="polite">
        Paso {paso + 1} de {PASOS.length}: {PASOS[paso]}
      </p>

      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (paso < 3) siguiente();
          else enviar();
        }}
        className="space-y-4"
      >
        {paso === 0 && (
          <>
            <p className={AYUDA}>No escribas datos personales: esta demo es ficticia.</p>
            <div>
              <label htmlFor={`${id}-nombre`} className={ETIQUETA}>Nombre del producto</label>
              <input id={`${id}-nombre`} className={CAMPO} maxLength={MAX_NOMBRE} value={b.nombre} onChange={(e) => poner("nombre", e.target.value)} {...attrs("nombre")} />
              {campoError("nombre")}
            </div>
            <div>
              <label htmlFor={`${id}-linea`} className={ETIQUETA}>Línea</label>
              <select id={`${id}-linea`} className={CAMPO} value={b.linea} onChange={(e) => poner("linea", e.target.value as Linea)}>
                {LINEAS.map((l) => (
                  <option key={l} value={l}>{ETIQUETA_LINEA[l]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-descripcion`} className={ETIQUETA}>Descripción corta</label>
              <textarea id={`${id}-descripcion`} rows={3} className={cn(CAMPO, "py-2")} maxLength={MAX_DESCRIPCION} value={b.descripcion} onChange={(e) => poner("descripcion", e.target.value)} {...attrs("descripcion")} />
              {campoError("descripcion")}
            </div>
            <div>
              <label htmlFor={`${id}-departamento`} className={ETIQUETA}>Departamento de origen</label>
              <select id={`${id}-departamento`} className={CAMPO} value={b.departamento} onChange={(e) => poner("departamento", e.target.value)}>
                {DEPARTAMENTOS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {paso === 1 && (
          <>
            <div>
              <label htmlFor={`${id}-disponible`} className={ETIQUETA}>Cantidad disponible (kg)</label>
              <input id={`${id}-disponible`} inputMode="numeric" autoComplete="off" className={CAMPO} maxLength={10} value={b.disponible} onChange={(e) => poner("disponible", e.target.value)} {...attrs("disponible")} />
              {campoError("disponible")}
            </div>
            <div>
              <label htmlFor={`${id}-precio`} className={ETIQUETA}>Precio por kilo (COP)</label>
              <input id={`${id}-precio`} inputMode="numeric" autoComplete="off" className={CAMPO} maxLength={9} value={b.precio} onChange={(e) => poner("precio", e.target.value)} {...attrs("precio")} />
              {campoError("precio")}
            </div>
            <div>
              <label htmlFor={`${id}-presentacion`} className={ETIQUETA}>Presentación</label>
              <input id={`${id}-presentacion`} className={CAMPO} maxLength={MAX_PRESENTACION} placeholder="Ej.: Bulto de 50 kg" value={b.presentacion} onChange={(e) => poner("presentacion", e.target.value)} {...attrs("presentacion")} />
              {campoError("presentacion")}
            </div>
          </>
        )}

        {paso === 2 && (
          <fieldset className="space-y-1">
            <legend className={ETIQUETA}>Tipos de certificado (opcional)</legend>
            <p className={AYUDA}>Solo el tipo; la demo no pide ni guarda números de certificado.</p>
            {CERTIFICADOS.map((c) => (
              <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className={cn("h-5 w-5 accent-[var(--marca)]", FOCO)}
                  checked={b.certificados.includes(c)}
                  onChange={(e) => poner("certificados", e.target.checked ? [...b.certificados, c] : b.certificados.filter((x) => x !== c))}
                />
                {c}
              </label>
            ))}
          </fieldset>
        )}

        {paso === 3 && (
          <dl className="space-y-2 text-sm" aria-label="Resumen de la ficha">
            {[
              ["Producto", b.nombre],
              ["Línea", ETIQUETA_LINEA[b.linea]],
              ["Descripción", b.descripcion],
              ["Departamento", b.departamento],
              ["Disponible", `${b.disponible} kg`],
              ["Precio", `${formatoCOP(Number(b.precio))}/kg`],
              ["Presentación", b.presentacion],
              ["Certificados", b.certificados.length ? b.certificados.join(", ") : "Ninguno"],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 border-b border-border pb-2 sm:flex-row sm:gap-3">
                <dt className="w-32 shrink-0 text-muted-foreground">{k}</dt>
                <dd data-cifra={k === "Precio" || k === "Disponible" ? true : undefined} className={cn("min-w-0 break-words", (k === "Precio" || k === "Disponible") && PRECIO)}>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        <div aria-live="polite">{errorFinal && <p className={ERROR}>{errorFinal}</p>}</div>

        <div className="flex gap-2">
          {paso > 0 && (
            <button type="button" className={cn(BTN_BORDE, "flex-1")} onClick={() => { setErrores({}); setPaso((p) => p - 1); }}>
              Atrás
            </button>
          )}
          <button type="submit" className={cn(BTN_MARCA, "flex-1")}>
            {paso < 3 ? "Siguiente" : "Enviar a moderación"}
          </button>
        </div>
      </form>
    </div>
  );
}
