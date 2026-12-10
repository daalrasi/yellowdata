import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Handshake, Layers, Route, ShieldCheck, ShoppingBasket, Store, Tag, Tractor, Users } from "lucide-react";

const TITULO = "Sector agro: plataforma de marca blanca para operadores | Yellowdata";
const DESCRIPCION =
  "La Plataforma Agro conecta productores y compradores bajo la marca de un operador: marketplace, moderación, logística y ofertas. Conoce el modelo y prueba la demo.";

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: "/sectores/agro" },
  openGraph: { title: TITULO, description: DESCRIPCION, url: "/sectores/agro", type: "website", locale: "es_CO" },
};

const PARA_QUIEN = [
  {
    icon: Handshake,
    titulo: "Operadores",
    texto: "Cooperativas, gremios y programas regionales que quieren ofrecer un mercado digital propio a sus productores, con su marca y sus reglas.",
  },
  {
    icon: Tractor,
    titulo: "Productores",
    texto: "Publican sus productos, fijan su precio y reciben ofertas de compra sin pagar por montar su propia tienda.",
  },
  {
    icon: ShoppingBasket,
    titulo: "Compradores",
    texto: "Restaurantes, tiendas y distribuidores que buscan producto del campo, ven el total con logística incluida y envían su oferta.",
  },
];

const MODELO = [
  {
    icon: Tag,
    titulo: "El operador paga y cobra",
    texto: "Paga a Yellowdata la implementación y una licencia de uso. A cambio define una comisión configurable sobre las ventas que se cierran en su plataforma.",
  },
  {
    icon: Store,
    titulo: "El productor publica y vende",
    texto: "Crea fichas de producto, el operador las revisa y las aprueba, y el productor acepta o rechaza las ofertas que llegan.",
  },
  {
    icon: Route,
    titulo: "El comprador compra con logística",
    texto: "Elige cantidad y ruta de entrega, y el sistema calcula subtotal, logística y total antes de enviar la oferta.",
  },
];

const INCLUYE = [
  { icon: Store, titulo: "Marketplace", texto: "Búsqueda y filtros por línea de producto y departamento." },
  { icon: ShieldCheck, titulo: "Moderación", texto: "El operador aprueba o rechaza cada ficha antes de publicarla." },
  { icon: Route, titulo: "Logística", texto: "Rutas de entrega con costo por kilo calculado en el servidor." },
  { icon: Handshake, titulo: "Ofertas", texto: "Flujo de oferta, aceptación y seguimiento entre comprador y productor." },
  { icon: Layers, titulo: "Marca blanca", texto: "Nombre, color y logo del operador en toda la experiencia." },
  { icon: Users, titulo: "Paneles por rol", texto: "Vistas separadas para comprador, productor y operador." },
];

const BTN = "inline-flex min-h-11 items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-opacity";

export default function PaginaSectorAgro() {
  return (
    <main>
      <section className="theme-navy relative overflow-hidden bg-gradient-navy-brand">
        <div className="relative z-10 mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-medium text-foreground/90">
            Sector · Agro
          </span>
          <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Una plataforma agro con la marca de quien la opera
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
            La Plataforma Agro es un mercado digital de marca blanca: un operador (una cooperativa, un gremio o un programa regional)
            reúne a sus productores y a los compradores en un solo lugar, con catálogo, moderación, ofertas y logística.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/sectores/agro/plataforma" className={`${BTN} bg-primary text-primary-foreground hover:opacity-90`}>
              Probar la demo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/#contacto" className={`${BTN} border border-border text-foreground hover:bg-secondary`}>
              Hablemos de tu operación
            </Link>
          </div>
          <p className="mt-6 max-w-2xl text-sm text-muted-foreground">La demo usa datos ficticios y no requiere registro.</p>
        </div>
      </section>

      <section className="theme-yellow relative overflow-hidden bg-gradient-yellow-brand py-20">
        <div className="relative z-10 mx-auto max-w-6xl px-6">
          <span className="text-sm font-semibold text-primary">Para quién es</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">Tres actores, un mismo mercado</h2>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {PARA_QUIEN.map(({ icon: Icono, titulo, texto }) => (
              <li key={titulo} className="rounded-2xl border border-border bg-card p-6">
                <Icono className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-semibold text-foreground">{titulo}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="theme-navy relative overflow-hidden bg-gradient-navy-brand py-20">
        <div className="relative z-10 mx-auto max-w-6xl px-6">
          <span className="text-sm font-semibold text-primary">El modelo</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">Quién paga y qué recibe cada parte</h2>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {MODELO.map(({ icon: Icono, titulo, texto }) => (
              <li key={titulo} className="rounded-2xl border border-border bg-card/60 p-6">
                <Icono className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-semibold text-foreground">{titulo}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="theme-yellow relative overflow-hidden bg-gradient-yellow-brand py-20">
        <div className="relative z-10 mx-auto max-w-6xl px-6">
          <span className="text-sm font-semibold text-primary">Qué incluye</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">Lo necesario para operar desde el primer día</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {INCLUYE.map(({ icon: Icono, titulo, texto }) => (
              <li key={titulo} className="flex gap-4 rounded-2xl border border-border bg-card p-5">
                <Icono className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-foreground">{titulo}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="theme-navy relative overflow-hidden bg-gradient-navy-brand py-20">
        <div className="relative z-10 mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-foreground">Míralo funcionando</h2>
          <p className="mt-4 text-muted-foreground">
            Recorre la plataforma como comprador, productor u operador. Todo ocurre en tu navegador, con datos de ejemplo.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/sectores/agro/plataforma" className={`${BTN} bg-primary text-primary-foreground hover:opacity-90`}>
              Abrir la demo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/#contacto" className={`${BTN} border border-border text-foreground hover:bg-secondary`}>
              Contáctanos
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
