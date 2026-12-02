import type { Metadata } from "next";
import Navbar from "@/components/ui/navbar";
import CaseTabs from "@/components/casos/case-tabs";
import GuiasSeguros from "@/components/casos/guias-seguros";

export const metadata: Metadata = {
  title: "Guías de seguros · Yellow Data",
  description: "Resúmenes y preguntas frecuentes de cada tema de seguros, con la página oficial de donde sale cada dato.",
};

export default function GuiasPage() {
  return (
    <main className="bg-background">
      <Navbar />
      <div className="pt-16">
        <CaseTabs active="guias" />
        <GuiasSeguros />
      </div>
    </main>
  );
}
