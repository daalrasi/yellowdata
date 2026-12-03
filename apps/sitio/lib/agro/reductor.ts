import { RUTAS, estadoInicial } from "./datos";
import { subtotal, validarCantidad, validarPorcentaje, type Resultado } from "./calculos";
import { esMarcaId } from "./marcas";
import { ROLES, type EstadoDemo, type Ficha, type MarcaId, type Oferta, type Producto, type Rol } from "./tipos";
import { MAX_FICHAS, MAX_MENSAJE, MAX_OFERTAS, esTexto, validarDatosFicha } from "./validacion";

/** La demo no tiene sesión: el «productor demo» es siempre este productor de la semilla. */
export const PRODUCTOR_DEMO_ID = "prd-001";
export const COMPRADOR_DEMO = "Comprador demo (tú)";
/** Fecha fija de las ofertas nuevas: mantiene la demo determinista y dentro del mes de la semilla. */
export const FECHA_OFERTA_DEMO = "2026-11-30T12:00:00-05:00";

export type Accion =
  | { tipo: "cargar"; estado: EstadoDemo }
  | { tipo: "enviarOferta"; productoId: string; rutaId: string; cantidad: unknown; mensaje?: string }
  | { tipo: "responderOferta"; id: string; decision: "aceptar" | "rechazar" }
  | { tipo: "crearFicha"; datos: unknown }
  | { tipo: "moderarFicha"; id: string; decision: "aprobar" | "rechazar" }
  | { tipo: "setComision"; pct: unknown }
  | { tipo: "setMarca"; marcaId: unknown }
  | { tipo: "setRol"; rol: unknown }
  | { tipo: "reiniciar" };

const fallo = (error: string): Resultado<EstadoDemo> => ({ ok: false, error });
const ok = (estado: EstadoDemo): Resultado<EstadoDemo> => ({ ok: true, valor: estado });

function siguienteId(prefijo: string, ids: string[], digitos: number): string {
  let max = 0;
  for (const id of ids) {
    const n = Number(id.slice(prefijo.length + 1));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefijo}-${String(max + 1).padStart(digitos, "0")}`;
}

/**
 * Aplica una acción validándola contra el estado actual. No confía en nada calculado por la UI:
 * el precio de una oferta sale del producto y los límites se revalidan aquí. Si la acción no es
 * válida devuelve el error y el estado queda intacto.
 */
export function aplicarAccion(estado: EstadoDemo, accion: Accion): Resultado<EstadoDemo> {
  switch (accion.tipo) {
    case "cargar":
      return ok(accion.estado);

    case "reiniciar":
      return ok(estadoInicial());

    case "enviarOferta": {
      const producto = estado.productos.find((p) => p.id === accion.productoId);
      if (!producto) return fallo("El producto no existe.");
      const ruta = RUTAS.find((r) => r.id === accion.rutaId);
      if (!ruta) return fallo("La ruta no existe.");
      if (!ruta.activa) return fallo("La ruta no está activa.");
      const cantidad = validarCantidad(accion.cantidad, producto.disponibleKg);
      if (!cantidad.ok) return fallo(cantidad.error);
      if (cantidad.valor > ruta.capacidadKg) return fallo(`La ruta admite hasta ${ruta.capacidadKg} kg.`);
      if (accion.mensaje !== undefined && !esTexto(accion.mensaje, 0, MAX_MENSAJE)) {
        return fallo(`El mensaje admite hasta ${MAX_MENSAJE} caracteres.`);
      }
      if (estado.ofertas.length >= MAX_OFERTAS) return fallo("Hay demasiadas ofertas; reinicia la demo.");
      const base = subtotal(cantidad.valor, producto.precioKg);
      if (!base.ok) return fallo(base.error);
      const oferta: Oferta = {
        id: siguienteId("ofe", estado.ofertas.map((o) => o.id), 3),
        productoId: producto.id,
        rutaId: ruta.id,
        cantidadKg: cantidad.valor,
        precioKg: producto.precioKg, // del producto, nunca del formulario
        estado: "pendiente",
        fecha: FECHA_OFERTA_DEMO,
        comprador: COMPRADOR_DEMO,
      };
      const mensaje = accion.mensaje?.trim();
      if (mensaje) oferta.mensaje = mensaje;
      return ok({ ...estado, ofertas: [...estado.ofertas, oferta] });
    }

    case "responderOferta": {
      const oferta = estado.ofertas.find((o) => o.id === accion.id);
      if (!oferta) return fallo("La oferta no existe.");
      if (oferta.estado !== "pendiente") return fallo("La oferta ya fue respondida.");
      if (accion.decision === "rechazar") {
        return ok({
          ...estado,
          ofertas: estado.ofertas.map((o) => (o.id === oferta.id ? { ...o, estado: "rechazada" as const } : o)),
        });
      }
      if (accion.decision !== "aceptar") return fallo("Decisión no válida.");
      const producto = estado.productos.find((p) => p.id === oferta.productoId);
      if (!producto) return fallo("El producto de la oferta ya no existe.");
      const cantidad = validarCantidad(oferta.cantidadKg, producto.disponibleKg);
      if (!cantidad.ok) return fallo(cantidad.error);
      return ok({
        ...estado,
        ofertas: estado.ofertas.map((o) => (o.id === oferta.id ? { ...o, estado: "aceptada" as const } : o)),
        productos: estado.productos.map((p) =>
          p.id === producto.id ? { ...p, disponibleKg: p.disponibleKg - cantidad.valor } : p,
        ),
      });
    }

    case "crearFicha": {
      const datos = validarDatosFicha(accion.datos);
      if (!datos.ok) return fallo(datos.error);
      if (estado.fichas.length >= MAX_FICHAS) return fallo("Hay demasiadas fichas; reinicia la demo.");
      const ficha: Ficha = {
        id: siguienteId("fic", estado.fichas.map((f) => f.id), 3),
        productorId: PRODUCTOR_DEMO_ID,
        ...datos.valor,
        estado: "pendiente",
      };
      return ok({ ...estado, fichas: [...estado.fichas, ficha] });
    }

    case "moderarFicha": {
      const ficha = estado.fichas.find((f) => f.id === accion.id);
      if (!ficha) return fallo("La ficha no existe.");
      if (ficha.estado !== "pendiente") return fallo("La ficha ya fue moderada.");
      if (accion.decision !== "aprobar" && accion.decision !== "rechazar") return fallo("Decisión no válida.");
      const aprobada = accion.decision === "aprobar";
      const fichas = estado.fichas.map((f) =>
        f.id === ficha.id ? { ...f, estado: aprobada ? ("aprobada" as const) : ("rechazada" as const) } : f,
      );
      if (!aprobada) return ok({ ...estado, fichas });
      const producto: Producto = {
        id: siguienteId("pro", estado.productos.map((p) => p.id), 3),
        productorId: ficha.productorId,
        nombre: ficha.nombre,
        linea: ficha.linea,
        descripcion: ficha.descripcion,
        departamento: ficha.departamento,
        unidad: "kg",
        disponibleKg: ficha.disponibleKg,
        precioKg: ficha.precioKg,
        certificados: [...ficha.certificados],
        presentacion: ficha.presentacion,
        estado: "aprobado",
      };
      return ok({ ...estado, fichas, productos: [...estado.productos, producto] });
    }

    case "setComision": {
      const pct = validarPorcentaje(accion.pct);
      if (!pct.ok) return fallo(pct.error);
      return ok({ ...estado, comisionPct: pct.valor });
    }

    case "setMarca":
      if (!esMarcaId(accion.marcaId)) return fallo("La marca no existe.");
      return ok({ ...estado, marcaId: accion.marcaId as MarcaId });

    case "setRol":
      if (typeof accion.rol !== "string" || !(ROLES as readonly string[]).includes(accion.rol)) {
        return fallo("El rol no existe.");
      }
      return ok({ ...estado, rol: accion.rol as Rol });
  }
}

/** Reductor de React: ante una acción inválida conserva el estado. */
export function reductor(estado: EstadoDemo, accion: Accion): EstadoDemo {
  const r = aplicarAccion(estado, accion);
  return r.ok ? r.valor : estado;
}
