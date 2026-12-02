import type { Metadata } from "next";
import Navbar from "@/components/ui/navbar";
import CaseTabs from "@/components/casos/case-tabs";
import RobotGuia from "@/components/robot/robot-guia";

export const metadata: Metadata = {
  title: "Yelo, el robot guía de seguros · Yellow Data",
  description:
    "Yelo te guía por los seguros: coberturas con la fuente oficial, recomendaciones según tu perfil y canales de atención.",
};

export default function RobotGuiaPage() {
  return (
    <main className="bg-background">
      <Navbar />
      <div className="pt-16">
        <CaseTabs active="chat" />
        <RobotGuia />
      </div>
    </main>
  );
}
