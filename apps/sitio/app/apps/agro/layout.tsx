import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Marco } from "@/components/agro/marco";

export const metadata: Metadata = {
  title: "Plataforma Agro · Demo | Yellowdata",
  description: "Demo navegable de una plataforma agro de marca blanca, con datos ficticios.",
};

export default function AgroLayout({ children }: { children: ReactNode }) {
  return <Marco>{children}</Marco>;
}
