#!/usr/bin/env node
/**
 * Genera los datos sintéticos de la demo agro (AGR-002, R1 y R10).
 *
 *   node scripts/generar-datos-agro.mjs      (o: npm run datos:agro)
 *
 * Es determinista: usa un generador pseudoaleatorio propio con semilla fija y no escribe fechas
 * de generación, así que correrlo dos veces produce archivos idénticos. Todo es ficticio:
 * los nombres de fincas y asociaciones combinan palabras genéricas (nunca nombres de personas) y
 * los certificados solo indican el tipo, sin números.
 *
 * Salida (misma copia en ambos sitios):
 *   <repo>/sectores/agro/datos/{productores,productos,rutas,ofertas}.json
 *   apps/sitio/data/sectores/agro/{productores,productos,rutas,ofertas}.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SEMILLA = 20261103;

/** mulberry32: PRNG de 32 bits, suficiente para datos de muestra. Devuelve un número en [0, 1). */
export function crearPrng(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// [tipo, nombre, departamento, municipio]. Nombres genéricos: ninguna persona real.
const PRODUCTORES = [
  ["finca", "Finca El Arrayán", "Cundinamarca", "Choachí"],
  ["finca", "Finca Los Cerezos", "Boyacá", "Ventaquemada"],
  ["asociacion", "Asociación Brisas del Valle", "Valle del Cauca", "Dagua"],
  ["finca", "Finca Alto Verde", "Antioquia", "Marinilla"],
  ["finca", "Finca El Mirador", "Nariño", "Ipiales"],
  ["asociacion", "Asociación Manantial de Occidente", "Risaralda", "Pereira"],
  ["finca", "Finca La Ceiba", "Huila", "Pitalito"],
  ["finca", "Finca Los Almendros", "Tolima", "Chaparral"],
  ["asociacion", "Asociación Colinas del Sur", "Cauca", "Popayán"],
  ["finca", "Finca Piedra Azul", "Santander", "San Gil"],
  ["finca", "Finca El Guamo", "Meta", "Acacías"],
  ["asociacion", "Asociación Cumbres Verdes", "Caldas", "Chinchiná"],
  ["finca", "Finca Lomas del Sol", "Quindío", "Calarcá"],
  ["finca", "Finca El Páramo", "Boyacá", "Ramiriquí"],
  ["asociacion", "Asociación Productores del Altiplano", "Nariño", "Túquerres"],
  ["finca", "Finca Los Yarumos", "Antioquia", "El Retiro"],
  ["finca", "Finca Río Claro", "Cundinamarca", "Silvania"],
  ["asociacion", "Asociación Tierra Fértil", "Tolima", "Líbano"],
  ["finca", "Finca Campo Alegre", "Valle del Cauca", "Tuluá"],
  ["finca", "Finca El Cedro", "Norte de Santander", "Pamplona"],
  ["asociacion", "Asociación Vientos del Llano", "Meta", "Granada"],
  ["finca", "Finca Bosque Alto", "Huila", "Garzón"],
  ["finca", "Finca Los Guayacanes", "Santander", "Barichara"],
  ["asociacion", "Asociación Amanecer Campesino", "Cundinamarca", "Fusagasugá"],
  ["finca", "Finca Valle Dorado", "Risaralda", "Santa Rosa de Cabal"],
  ["finca", "Finca El Trigal", "Boyacá", "Sogamoso"],
  ["asociacion", "Asociación Horizonte Cafetero", "Caldas", "Manizales"],
  ["finca", "Finca La Cumbre", "Cauca", "Silvia"],
  ["finca", "Finca Los Naranjos", "Quindío", "Armenia"],
  ["asociacion", "Asociación Frailejones del Norte", "Norte de Santander", "Ocaña"],
];

// [nombre, precioBaseKg COP, presentación, descripción corta]
const CATALOGO = {
  hortalizas: {
    certificados: ["ICA", "Sanitario"],
    items: [
      ["Tomate chonto", 2800, "Canastilla de 20 kg", "Tomate de mesa, maduración pareja, calibre mediano."],
      ["Zanahoria", 1700, "Bulto de 50 kg", "Zanahoria lavada y clasificada, color intenso."],
      ["Cebolla de bulbo", 2200, "Bulto de 50 kg", "Cebolla cabezona seca, buena vida de anaquel."],
      ["Arveja verde", 3900, "Bulto de 25 kg", "Arveja en vaina recién cosechada."],
      ["Lechuga batavia", 2400, "Canastilla de 15 kg", "Lechuga fresca de cultivo a campo abierto."],
      ["Repollo", 1300, "Bulto de 40 kg", "Repollo blanco compacto, cabezas de 2 a 3 kg."],
      ["Habichuela", 3300, "Bulto de 20 kg", "Habichuela tierna seleccionada por tamaño."],
      ["Papa criolla", 3600, "Bulto de 50 kg", "Papa criolla amarilla lavada, tamaño uniforme."],
      ["Remolacha", 1900, "Bulto de 50 kg", "Remolacha de raíz firme, sin hojas."],
      ["Pimentón rojo", 4200, "Caja de 10 kg", "Pimentón de invernadero, pared gruesa."],
    ],
  },
  frutales: {
    certificados: ["ICA", "Sanitario"],
    items: [
      ["Aguacate Hass", 7200, "Caja de 10 kg", "Aguacate Hass de exportación, madurez de consumo."],
      ["Mora de Castilla", 6100, "Canastilla de 10 kg", "Mora fresca de cosecha reciente."],
      ["Lulo", 5300, "Canastilla de 12 kg", "Lulo de Castilla, calibre grande."],
      ["Fresa", 6800, "Canastilla de 5 kg", "Fresa dulce, cosechada en la mañana."],
      ["Maracuyá", 4600, "Caja de 18 kg", "Maracuyá amarillo, cáscara arrugada y dulce."],
      ["Tomate de árbol", 3500, "Caja de 20 kg", "Tomate de árbol rojo, ideal para jugo."],
      ["Gulupa", 9800, "Caja de 4 kg", "Gulupa morada, calibre de exportación."],
      ["Uchuva", 8400, "Canastilla de 4 kg", "Uchuva con capuchón, fruto firme."],
      ["Banano criollo", 1500, "Racimo de 22 kg", "Banano de consumo nacional."],
      ["Mango Tommy", 3900, "Caja de 15 kg", "Mango Tommy con color parejo."],
      ["Piña oro miel", 2300, "Estiba de 800 kg", "Piña dulce de bajo ácido."],
      ["Granadilla", 6400, "Caja de 12 kg", "Granadilla de cáscara dura y pulpa abundante."],
    ],
  },
  procesados: {
    certificados: ["INVIMA", "Sanitario"],
    items: [
      ["Panela orgánica", 5200, "Bulto de 25 kg", "Panela en bloque, sin aditivos."],
      ["Café tostado molido", 28000, "Caja de 12 kg", "Café de origen, tueste medio."],
      ["Mermelada de mora", 11500, "Caja de 12 kg", "Mermelada artesanal en frascos de vidrio."],
      ["Pulpa de lulo congelada", 8700, "Caja de 10 kg", "Pulpa sin conservantes, bolsas de 500 g."],
      ["Bocadillo veleño", 9600, "Caja de 10 kg", "Bocadillo de guayaba en hoja de bijao."],
      ["Miel de abeja", 24000, "Caja de 8 kg", "Miel multifloral filtrada."],
      ["Cacao en grano", 16500, "Bulto de 30 kg", "Cacao fermentado y secado al sol."],
      ["Salsa de ají", 13000, "Caja de 6 kg", "Salsa de ají picante en frasco."],
      ["Harina de plátano", 7900, "Bulto de 20 kg", "Harina de plátano verde, sin gluten."],
      ["Aceite de coco", 21000, "Caja de 10 kg", "Aceite de coco prensado en frío."],
    ],
  },
  lacteos: {
    certificados: ["INVIMA", "Sanitario"],
    items: [
      ["Queso campesino", 17500, "Caja de 10 kg", "Queso fresco de leche entera, pasta blanda."],
      ["Queso doble crema", 21500, "Caja de 8 kg", "Queso de pasta hilada, ideal para derretir."],
      ["Cuajada", 14000, "Caja de 10 kg", "Cuajada fresca de hacienda."],
      ["Yogur natural", 6800, "Caja de 12 kg", "Yogur sin azúcar añadida."],
      ["Mantequilla", 26000, "Caja de 5 kg", "Mantequilla con sal en barras de 250 g."],
      ["Kumis", 5900, "Caja de 12 kg", "Leche fermentada tradicional."],
      ["Arequipe", 12500, "Caja de 10 kg", "Dulce de leche de cocción lenta."],
      ["Leche entera pasteurizada", 2600, "Canasta de 24 kg", "Leche pasteurizada en bolsa."],
    ],
  },
  granos: {
    certificados: ["ICA"],
    items: [
      ["Frijol cargamanto", 9200, "Bulto de 50 kg", "Frijol cargamanto rojo, grano grande."],
      ["Maíz amarillo", 1900, "Bulto de 50 kg", "Maíz amarillo seco, humedad menor al 14 %."],
      ["Arroz paddy", 1800, "Bulto de 50 kg", "Arroz paddy seco listo para trilla."],
      ["Lenteja", 5600, "Bulto de 25 kg", "Lenteja seleccionada, sin piedras."],
      ["Arveja seca", 4300, "Bulto de 50 kg", "Arveja seca partida y entera."],
      ["Quinua", 9800, "Bulto de 25 kg", "Quinua blanca lavada."],
      ["Garbanzo", 6900, "Bulto de 25 kg", "Garbanzo de grano grueso."],
      ["Maíz blanco", 2100, "Bulto de 50 kg", "Maíz blanco para arepa y mazamorra."],
      ["Frijol bola roja", 7900, "Bulto de 50 kg", "Frijol bola roja de cosecha reciente."],
      ["Cebada", 2000, "Bulto de 50 kg", "Cebada en grano para molienda."],
    ],
  },
};

const LINEAS = Object.keys(CATALOGO);
const PRODUCTOS_POR_LINEA = 12;
const DESTINOS = ["Bogotá", "Medellín", "Cali", "Barranquilla", "Bucaramanga", "Cartagena", "Pereira", "Cúcuta"];
const ESTADOS_OFERTA = ["pendiente", "pendiente", "aceptada", "aceptada", "rechazada"];

const pad = (n, largo) => String(n).padStart(largo, "0");
const entero = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const elegir = (rng, lista) => lista[Math.floor(rng() * lista.length)];
const aMultiplo = (n, m) => Math.max(m, Math.round(n / m) * m);

/** Genera todos los conjuntos de datos. Pura: misma semilla, mismo resultado. */
export function generarDatos(semilla = SEMILLA) {
  const rng = crearPrng(semilla);

  const productores = PRODUCTORES.map(([tipo, nombre, departamento, municipio], i) => ({
    id: `prd-${pad(i + 1, 3)}`,
    tipo,
    nombre,
    departamento,
    municipio,
  }));

  const productos = [];
  for (const linea of LINEAS) {
    const { certificados: posibles, items } = CATALOGO[linea];
    for (let k = 0; k < PRODUCTOS_POR_LINEA; k++) {
      const [nombre, base, presentacion, descripcion] = items[k % items.length];
      const productor = elegir(rng, productores);
      const variacion = 0.9 + rng() * 0.2;
      // El primer certificado siempre; el segundo con probabilidad 0,6.
      const certificados = posibles.filter((_, idx) => idx === 0 || rng() < 0.6);
      productos.push({
        id: `pro-${pad(productos.length + 1, 3)}`,
        productorId: productor.id,
        nombre,
        linea,
        descripcion,
        departamento: productor.departamento,
        unidad: "kg",
        disponibleKg: aMultiplo(entero(rng, 200, 4000), 10),
        precioKg: aMultiplo(base * variacion, 50),
        certificados,
        presentacion,
        estado: "aprobado",
      });
    }
  }

  // Rutas: orígenes tomados de productores existentes (coherencia por construcción).
  const origenes = [];
  for (const p of productores) {
    if (!origenes.some((o) => o.departamento === p.departamento)) origenes.push(p);
  }
  const rutas = Array.from({ length: 10 }, (_, i) => {
    const origen = origenes[(i * 3 + 1) % origenes.length];
    return {
      id: `rut-${pad(i + 1, 2)}`,
      origen: { municipio: origen.municipio, departamento: origen.departamento },
      destino: DESTINOS[i % DESTINOS.length],
      costoKg: aMultiplo(entero(rng, 150, 900), 10),
      capacidadKg: aMultiplo(entero(rng, 2000, 20000), 500),
      activa: i !== 4 && i !== 8,
    };
  });

  // Ofertas: la suma comprometida por producto nunca excede su disponibilidad.
  const comprometido = new Map();
  const ofertas = [];
  for (let i = 0; i < 20; i++) {
    const producto = productos[entero(rng, 0, productos.length - 1)];
    const usado = comprometido.get(producto.id) ?? 0;
    const maximo = Math.min(Math.floor(producto.disponibleKg * 0.4), producto.disponibleKg - usado);
    if (maximo < 10) {
      i--;
      continue;
    }
    const cantidadKg = aMultiplo(entero(rng, 10, maximo), 10);
    if (usado + cantidadKg > producto.disponibleKg) {
      i--;
      continue;
    }
    comprometido.set(producto.id, usado + cantidadKg);
    const ruta = elegir(
      rng,
      rutas.filter((r) => r.activa),
    );
    ofertas.push({
      id: `ofe-${pad(i + 1, 3)}`,
      productoId: producto.id,
      rutaId: ruta.id,
      cantidadKg,
      precioKg: producto.precioKg,
      estado: elegir(rng, ESTADOS_OFERTA),
      fecha: `2026-11-${pad(entero(rng, 1, 28), 2)}T${pad(entero(rng, 7, 18), 2)}:${pad(entero(rng, 0, 59), 2)}:00-05:00`,
      comprador: `Comprador demo ${pad(entero(rng, 1, 12), 2)}`,
    });
  }

  verificarCoherencia({ productores, productos, rutas, ofertas });
  return { productores, productos, rutas, ofertas };
}

function verificarCoherencia({ productores, productos, rutas, ofertas }) {
  const deptos = new Set(productores.map((p) => p.departamento));
  for (const r of rutas) {
    if (!deptos.has(r.origen.departamento)) throw new Error(`Ruta ${r.id} con origen sin productores`);
  }
  const porId = new Map(productos.map((p) => [p.id, p]));
  const sumas = new Map();
  for (const o of ofertas) {
    const prod = porId.get(o.productoId);
    if (!prod) throw new Error(`Oferta ${o.id} con producto inexistente`);
    sumas.set(o.productoId, (sumas.get(o.productoId) ?? 0) + o.cantidadKg);
    if (sumas.get(o.productoId) > prod.disponibleKg) throw new Error(`Oferta ${o.id} excede el disponible`);
  }
}

/** Serialización estable: 2 espacios y salto de línea final. */
export function serializar(valor) {
  return JSON.stringify(valor, null, 2) + "\n";
}

function escribir() {
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  const sitio = path.resolve(aqui, "..");
  const repo = path.resolve(sitio, "..", "..");
  const destinos = [path.join(repo, "sectores", "agro", "datos"), path.join(sitio, "data", "sectores", "agro")];
  const datos = generarDatos();
  for (const dir of destinos) {
    mkdirSync(dir, { recursive: true });
    for (const [nombre, valor] of Object.entries(datos)) {
      writeFileSync(path.join(dir, `${nombre}.json`), serializar(valor));
    }
    console.log(`Datos agro → ${path.relative(process.cwd(), dir) || "."}`);
  }
  console.log(
    `${datos.productores.length} productores, ${datos.productos.length} productos, ${datos.rutas.length} rutas, ${datos.ofertas.length} ofertas`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) escribir();
