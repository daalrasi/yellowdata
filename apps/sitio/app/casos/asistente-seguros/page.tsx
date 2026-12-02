import type { Metadata } from "next";
import Navbar from "@/components/ui/navbar";
import Footer from "@/components/ui/footer";
import AsistenteSegurosCase from "@/components/casos/asistente-seguros";
import CaseTabs from "@/components/casos/case-tabs";

export const metadata: Metadata = {
  title: "Caso: asistente de conocimiento para seguros · Yellow Data",
  description:
    "Base de conocimiento trazable y asistente con IA que responde citando la fuente oficial, construido sobre información pública de una aseguradora.",
};

export default function AsistenteSegurosPage() {
  return (
    <main className="bg-background">
      <Navbar />
      <div className="pt-16">
        <CaseTabs active="caso" />
      </div>
      <AsistenteSegurosCase />
      <Footer />
    </main>
  );
}
