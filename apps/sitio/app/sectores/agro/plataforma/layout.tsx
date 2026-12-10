import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Marco } from "@/components/agro/marco";

const TITULO = "Plataforma Agro · Demo | Yellowdata";
const DESCRIPCION = "Demo navegable de una plataforma agro de marca blanca, con datos ficticios.";

export const metadata: Metadata = {
  title: TITULO,
  description: DESCRIPCION,
  alternates: { canonical: "/sectores/agro/plataforma" },
  openGraph: { title: TITULO, description: DESCRIPCION, url: "/sectores/agro/plataforma", type: "website", locale: "es_CO" },
};

export default function PlataformaAgroLayout({ children }: { children: ReactNode }) {
  return (
    <Marco>{children}</Marco>
  );
}
