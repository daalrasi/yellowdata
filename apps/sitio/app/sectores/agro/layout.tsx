import type { ReactNode } from "react";
import Navbar from "@/components/ui/navbar";
import Footer from "@/components/ui/footer";
import ReservaBarraRoles from "@/components/sectores/reserva-barra-roles";
import SectorTabs from "@/components/sectores/sector-tabs";

/** Sección del sector Agro dentro del sitio: Navbar fijo, pestañas del sector y Footer (AGR-003). */
export default function SectorAgroLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background">
      <Navbar />
      <div className="pt-16">
        <SectorTabs />
      </div>
      {children}
      <Footer />
      <ReservaBarraRoles />
    </div>
  );
}
