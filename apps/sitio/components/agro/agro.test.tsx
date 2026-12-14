import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgroProvider } from "@/lib/agro/contexto";
import { PRODUCTOS_SEMILLA, RUTAS } from "@/lib/agro/datos";
import { CLAVE_ESTADO } from "@/lib/agro/estado-guardado";
import { DetalleProducto } from "./detalle-producto";
import { FichaPasos } from "./ficha-pasos";
import { Marketplace } from "./marketplace";
import { PanelOperador } from "./panel-operador";
import { PanelProductor } from "./panel-productor";
import { Simulador } from "./simulador";
import { TarjetaProducto } from "./tarjeta-producto";

const XSS = "<script>alert(1)</script>";
const producto = PRODUCTOS_SEMILLA[0];
const rutaActiva = RUTAS.find((r) => r.activa)!;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("tarjeta y simulador", () => {
  it("la tarjeta muestra precio por kilo y disponible, y es un enlace al detalle", () => {
    render(<TarjetaProducto producto={producto} />);
    const enlace = screen.getByRole("link");
    expect(enlace).toHaveAttribute("href", `/sectores/agro/plataforma/producto/${producto.id}`);
    const precio = `$${new Intl.NumberFormat("es-CO").format(producto.precioKg)}/kg`;
    expect(within(enlace).getByText(precio)).toBeInTheDocument();
    expect(within(enlace).getByText(/disponibles/)).toBeInTheDocument();
  });

  it("el simulador calcula el total correcto (producto + logística)", async () => {
    const user = userEvent.setup();
    render(
      <AgroProvider>
        <Simulador producto={producto} />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Cantidad (kg)"), "100");
    const esperado = 100 * producto.precioKg + 100 * rutaActiva.costoKg;
    expect(screen.getByTestId("total-estimado")).toHaveTextContent(`$${new Intl.NumberFormat("es-CO").format(esperado)}`);
  });

  it("muestra errores en línea para cantidades inválidas y no envía", async () => {
    const user = userEvent.setup();
    render(
      <AgroProvider>
        <Simulador producto={producto} />
      </AgroProvider>,
    );
    const campo = screen.getByLabelText("Cantidad (kg)");
    for (const malo of ["0", "abc", "-5", String(producto.disponibleKg + 1)]) {
      await user.clear(campo);
      await user.type(campo, malo);
      expect(screen.getByRole("status", { name: "" })).toBeInTheDocument();
      expect(screen.getByTestId("total-estimado")).toHaveTextContent("—");
    }
    await user.click(screen.getByRole("button", { name: /Enviar oferta/ }));
    expect(screen.queryByText(/Oferta enviada/)).not.toBeInTheDocument();
  });

  it("al enviar queda «Oferta enviada · pendiente»", async () => {
    const user = userEvent.setup();
    render(
      <AgroProvider>
        <Simulador producto={producto} />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Cantidad (kg)"), "10");
    await user.click(screen.getByRole("button", { name: /Enviar oferta/ }));
    expect(await screen.findByText("Oferta enviada · pendiente")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver como productor" })).toHaveAttribute("href", "/sectores/agro/plataforma/productor");
  });
});

describe("AC3: texto del visitante se muestra como texto", () => {
  it("una ficha con <script> se ve escapada en moderación y en el marketplace, sin crear scripts", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AgroProvider>
        <FichaPasos />
        <PanelOperador />
        <Marketplace />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Nombre del producto"), XSS);
    await user.type(screen.getByLabelText("Descripción corta"), XSS);
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.type(screen.getByLabelText("Cantidad disponible (kg)"), "300");
    await user.type(screen.getByLabelText("Precio por kilo (COP)"), "2500");
    await user.type(screen.getByLabelText("Presentación"), "Bulto");
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByLabelText("ICA"));
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByRole("button", { name: "Enviar a moderación" }));
    expect(await screen.findByText(/Pendiente de moderación/)).toBeInTheDocument();

    // Moderación: nombre y descripción como texto.
    expect(screen.getAllByText(XSS).length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector("script")).toBeNull();

    // Al aprobar, aparece en el marketplace como texto.
    await user.click(screen.getByRole("button", { name: `Aprobar ficha ${XSS}` }));
    const enMarketplace = await screen.findAllByRole("heading", { name: XSS });
    expect(enMarketplace.length).toBeGreaterThan(0);
    expect(container.querySelector("script")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
  });

  it("la ficha aprobada abre su detalle y muestra el texto sin ejecutarlo", async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <AgroProvider>
        <FichaPasos />
        <PanelOperador />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Nombre del producto"), XSS);
    await user.type(screen.getByLabelText("Descripción corta"), "ok");
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.type(screen.getByLabelText("Cantidad disponible (kg)"), "50");
    await user.type(screen.getByLabelText("Precio por kilo (COP)"), "1000");
    await user.type(screen.getByLabelText("Presentación"), "Caja");
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByRole("button", { name: "Enviar a moderación" }));
    await user.click(await screen.findByRole("button", { name: `Aprobar ficha ${XSS}` }));
    unmount();
    cleanup();

    // El estado quedó en localStorage; el detalle del producto nuevo (pro-061) se abre.
    render(
      <AgroProvider>
        <DetalleProducto id="pro-061" />
      </AgroProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1, name: XSS })).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
  });

  it("una nota de oferta con <script> se muestra como texto en las ofertas recibidas", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AgroProvider>
        <Simulador producto={producto} />
        <PanelProductor />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Cantidad (kg)"), "10");
    await user.type(screen.getByLabelText(/Nota para el productor/), XSS);
    await user.click(screen.getByRole("button", { name: /Enviar oferta/ }));
    expect(await screen.findByText(XSS)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
  });
});

describe("detalle", () => {
  it("un id desconocido muestra un aviso amable con enlace de vuelta", async () => {
    render(
      <AgroProvider>
        <DetalleProducto id="no-existe" />
      </AgroProvider>,
    );
    expect(await screen.findByRole("heading", { name: /No encontramos este producto/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Volver al marketplace/ })).toHaveAttribute("href", "/sectores/agro/plataforma");
  });

  it("un producto de la semilla muestra ficha, certificados ficticios y simulador", () => {
    render(
      <AgroProvider>
        <DetalleProducto id={producto.id} />
      </AgroProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: producto.nombre })).toBeInTheDocument();
    expect(screen.getByText(/Certificado ficticio de demostración/)).toBeInTheDocument();
    expect(screen.getByLabelText("Cantidad (kg)")).toBeInTheDocument();
  });
});

describe("AC4: localStorage corrupto", () => {
  it.each([
    ["JSON roto", "{no es json"],
    ["tipos incorrectos", JSON.stringify({ version: 1, ofertas: "x", productos: 5 })],
    ["rol inválido", JSON.stringify({ version: 1, rol: "admin" })],
  ])("con %s el marketplace renderiza con la semilla", async (_n, valor) => {
    localStorage.setItem(CLAVE_ESTADO, valor);
    render(
      <AgroProvider>
        <Marketplace />
      </AgroProvider>,
    );
    await waitFor(() => {
      const tarjetas = screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/sectores/agro/plataforma/producto/"));
      expect(tarjetas).toHaveLength(PRODUCTOS_SEMILLA.length);
    });
    expect(screen.getByRole("heading", { name: "Marketplace" })).toBeInTheDocument();
  });

  it("la búsqueda sin resultados muestra el estado vacío", async () => {
    const user = userEvent.setup();
    render(
      <AgroProvider>
        <Marketplace />
      </AgroProvider>,
    );
    await user.type(screen.getByLabelText("Buscar productos"), "zzzzzz");
    expect(screen.getByText(/No encontramos productos/)).toBeInTheDocument();
  });
});

describe("flujo AC1 en componentes", () => {
  it("oferta enviada, aceptada por el productor y reflejada en ventas del operador", async () => {
    const user = userEvent.setup();
    render(
      <AgroProvider>
        <Simulador producto={producto} />
        <PanelProductor />
        <PanelOperador />
      </AgroProvider>,
    );
    const ventasAntes = screen.getByText("Ventas del mes").parentElement!.nextElementSibling!.textContent;
    await user.type(screen.getByLabelText("Cantidad (kg)"), "10");
    await user.click(screen.getByRole("button", { name: /Enviar oferta/ }));
    await user.click(await screen.findByRole("button", { name: `Aceptar oferta de ${producto.nombre}`, hidden: false }));
    const ventasDespues = screen.getByText("Ventas del mes").parentElement!.nextElementSibling!.textContent;
    expect(ventasDespues).not.toBe(ventasAntes);
  });
});
