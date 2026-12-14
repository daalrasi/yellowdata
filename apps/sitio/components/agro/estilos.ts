/** Clases compartidas de la demo agro. El color de marca llega por --marca (ver marco.tsx). */
export const FOCO =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--marca)]";

const BASE_BTN = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCO}`;

export const BTN_MARCA = `${BASE_BTN} bg-[var(--marca)] text-white hover:brightness-95`;
export const BTN_BORDE = `${BASE_BTN} border border-border bg-card text-foreground hover:bg-secondary`;
export const BTN_PELIGRO = `${BASE_BTN} border border-red-300 bg-card text-red-800 hover:bg-red-50`;

export const CAMPO = `min-h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground ${FOCO}`;
export const ETIQUETA = "mb-1.5 block text-sm font-medium text-foreground";
export const TARJETA = "rounded-2xl border border-border bg-card";
export const PRECIO = "font-mono tabular-nums";
export const AYUDA = "text-xs text-muted-foreground";
export const ERROR = "mt-1.5 text-sm text-red-800";

export const ESTILO_ESTADO: Record<string, string> = {
  pendiente: "bg-amber-100 text-amber-900",
  aceptada: "bg-emerald-100 text-emerald-900",
  aprobada: "bg-emerald-100 text-emerald-900",
  rechazada: "bg-red-100 text-red-900",
};
