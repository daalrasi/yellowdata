"use client";

import { usePathname } from "next/navigation";

/** En celular la demo tiene una barra fija de roles abajo: reserva su alto bajo el Footer para no taparlo. */
export default function ReservaBarraRoles() {
  const pathname = usePathname();
  if (!pathname?.startsWith("/sectores/agro/plataforma")) return null;
  return <div className="h-16 md:hidden" aria-hidden="true" />;
}
